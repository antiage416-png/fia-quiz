---
description: 온라인 랭킹을 조회(보드·기간별 순위, 닉네임 순위)하고 의심 기록을 점검하며, 삭제가 필요하면 SQL Editor용 쿼리를 만들어 준다
argument-hint: "[동작: show | rank | audit | remove | status] [보드: MIXED | BASIC | VALUATION | FINANCE | LAW_ETHICS] [기간: ALL | WEEK] ..."
allowed-tools: Bash(python:*), Read, Grep
---

온라인 랭킹(Supabase)을 관리한다. 조회·점검은 직접 하고, **기록 삭제는 직접 하지 않는다.**
앱의 anon 키로는 `scores`에 쓰거나 지울 수 없게 설계되어 있다(RLS + `submit_score` RPC만 허용). 삭제는 사용자가 Supabase SQL Editor에서 실행할 쿼리를 만들어 주는 것까지만 한다.

## 입력

입력 인자: `$ARGUMENTS` (동작 `$0`, 그다음 인자는 동작마다 다르다)
- 인자가 없으면 그 자리가 빈칸이거나 `$` 기호와 숫자가 그대로 남는다. 둘 다 "값 없음"으로 본다.

| 동작 (`$0`) | 함께 받는 이름 | 인자 | 내용 |
|---|---|---|---|
| `show` (기본값) | 조회, 순위표 | `$1` 보드(기본 전체 5개), `$2` 기간(기본 ALL), `$3` 개수(기본 10, 최대 100) | 보드별 순위표 |
| `rank` | 순위, 닉네임 | `$1` 닉네임(필수), `$2` 기간(기본 ALL) | 그 닉네임의 5개 보드 순위 |
| `audit` | 점검 | `$1` 기간(기본 ALL) | 의심·규칙 위반 기록 점검 |
| `remove` | 삭제 | `$1` 대상: `nickname <닉네임>` / `id <uuid>` / `banned` / `before <YYYY-MM-DD>` | SQL Editor용 조회·삭제 쿼리 생성 (실행 안 함) |
| `status` | 상태, 연결 | 없음 | 연결·마이그레이션 적용 여부 확인 |

- **보드**: `MIXED`(종합, 함께 받는 이름: 종합, mixed, all-in-one), `BASIC`(기초), `VALUATION`(가치평가), `FINANCE`(재무분석), `LAW_ETHICS`(law, 법규, 윤리). 대소문자 무시. `all`·`전체`·빈칸이면 5개 모두.
- **기간**: `ALL`(전체) 또는 `WEEK`(이번 주 = Asia/Seoul 월요일 00:00부터, DB `week_start_seoul`과 같음).
- 동작이나 인자가 위에 없는 값이면, 또는 `rank`에 닉네임이 없으면 실행하지 말고 사용법(`/quiz-leaderboard`, `/quiz-leaderboard show FINANCE WEEK 20`, `/quiz-leaderboard rank 홍길동`, `/quiz-leaderboard audit WEEK`, `/quiz-leaderboard remove nickname 테스트1`)을 보여 준 뒤 다시 입력해 달라고 한다.

## 연결

- `.env.local`에 `VITE_SUPABASE_URL`과 `VITE_SUPABASE_ANON_KEY`가 **둘 다** 있어야 한다. 없으면 앱이 localStorage 랭킹(브라우저마다 따로)을 쓰고 있어 여기서 관리할 수 없다고 알리고, `.env.example`·`README.md`의 설정 방법을 안내한 뒤 끝낸다. (`remove`는 연결 없이도 쿼리를 만들 수 있다.)
- **키를 화면·보고·파일에 출력하지 않는다.** Python 안에서 `.env.local`을 읽어 헤더에만 넣는다.
- **읽기 요청만 보낸다.** 랭킹 조회 RPC(`get_leaderboard`, `get_player_rank`)와 `scores` 조회(GET)만 쓴다. `submit_score` 호출, POST/PATCH/DELETE로 `scores`를 바꾸는 요청은 하지 않는다.

읽기 코드는 아래를 기준으로 쓴다 (임시 스크립트는 세션 scratchpad에 둔다).

```python
import json, urllib.request, urllib.parse, urllib.error
env = {}
for line in open('.env.local', encoding='utf-8'):
    line = line.strip()
    if line and not line.startswith('#') and '=' in line:
        k, v = line.split('=', 1); env[k.strip()] = v.strip().strip('"').strip("'")
url, key = env.get('VITE_SUPABASE_URL'), env.get('VITE_SUPABASE_ANON_KEY')
assert url and key, 'Supabase 설정 없음'
H = {'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'}

def rpc(name, **params):  # 조회 전용 RPC만 부른다 (get_leaderboard, get_player_rank)
    assert name in ('get_leaderboard', 'get_player_rank')
    req = urllib.request.Request(f'{url}/rest/v1/rpc/{name}', data=json.dumps(params).encode(), headers=H, method='POST')
    return json.load(urllib.request.urlopen(req, timeout=20))

COLS = 'id,nickname,mode,category,score,correct_count,total_time_sec,category_stats,created_at'
def fetch_scores(since_iso=None):  # 1,000행씩 끝까지 읽는다
    rows, off = [], 0
    while True:
        q = {'select': COLS, 'order': 'created_at.asc,id.asc', 'limit': '1000', 'offset': str(off)}
        if since_iso: q['created_at'] = f'gte.{since_iso}'
        req = urllib.request.Request(f'{url}/rest/v1/scores?{urllib.parse.urlencode(q)}', headers=H)
        page = json.load(urllib.request.urlopen(req, timeout=20))
        rows += page; off += len(page)
        if len(page) < 1000: return rows
```

- RPC 인자 이름은 `p_board`, `p_limit`, `p_nickname`, `p_period`다. `p_period`는 `WEEK`일 때만 보낸다(앱과 같은 방식, 기간 마이그레이션 전 DB와도 호환).
- 요청이 실패하면 상태 코드와 메시지만 보여 준다. 함수가 없다는 오류(404 / `PGRST202`)면 `supabase/migrations/`의 해당 파일을 SQL Editor에서 실행했는지 확인하라고 안내한다.

## 동작별 절차

### `show`
- 보드마다 `get_leaderboard(p_board, p_limit[, p_period])`를 불러 순위표를 만든다. **순위는 서버 결과를 그대로 쓴다** (다시 계산하지 않는다).
- 순위 규칙을 함께 한 줄로 적는다: 닉네임별 최고 기록 1개, 점수↓ → 정답 수↓ → 소요 시간↑ → 기록 시각↑ (`lib/leaderboard.ts` `compareEntries` = DB `ranked_board`).
- 기록 시각은 KST로 바꿔 적는다.

### `rank`
- 5개 보드 각각 `get_player_rank(p_board, p_nickname[, p_period])`를 부른다. 닉네임은 정확히 일치해야 한다(대소문자 구분). 결과가 없는 보드는 "기록 없음".
- 기록이 있는 보드는 같은 보드의 1위 점수와의 차이, 바로 위 순위와의 점수 차이도 적는다 (`get_leaderboard`로 위 순위를 확인한다).

### `audit`
`fetch_scores`로 기간 안의 기록을 읽어 아래를 검사한다. 판정은 '의심'이며, 오탐일 수 있다는 점을 보고에 적는다.

| 검사 | 기준 |
|---|---|
| 점수 범위 위반 | 정답 c개 → 100c ≤ 점수 ≤ 150c + 20·max(c−2, 0) (`lib/recordStore.ts` `scoreRangeFor` = 서버 `submit_score`) |
| 통계 불일치 | `category_stats`의 correct 합 ≠ `correct_count`, total 합이 1~20을 벗어남, CATEGORY 판인데 다른 카테고리 키가 있음 |
| 시간 위반 | `total_time_sec` > total 합 × 30초 |
| 너무 빠른 고득점 | 정답 15개 이상이고 `total_time_sec` < 정답 수 × 3초 (`supabase/admin_queries.sql` 조회 3과 같은 기준) |
| 금칙어 닉네임 | `src/lib/bannedWords.ts`의 `BANNED_WORDS`를 읽어 `containsBannedWord`와 같은 규칙(소문자화, 숫자 지운 문자열도 검사, 부분 일치)으로 검사. 서버 트리거 적용 전에 들어간 기록 점검용 |
| 도배 의심 | 같은 닉네임이 1시간 안에 10판 이상 (`device_id`는 anon으로 볼 수 없어 닉네임 기준. 기기 기준 확인은 `admin_queries.sql` 조회 2) |
| 랭킹 영향 | 위에 걸린 기록 중 현재 어느 보드든 상위 10위 안에 든 것 (`get_leaderboard`로 확인) |

- 앞의 세 검사(범위·통계·시간)는 서버가 저장 때 막으므로 걸리면 **검사 이전에 들어간 기록이거나 서버 규칙이 바뀐 것**이다. 그 경우 `supabase/migrations/`의 `submit_score`와 `lib/recordStore.ts`가 같은 규칙인지도 확인해 보고한다.
- 걸린 기록이 있으면 마지막에 `remove`로 쿼리를 만들 수 있다고 안내한다.

### `remove`
- **직접 삭제하지 않는다.** `supabase/admin_queries.sql`의 해당 블록을 바탕으로 SQL Editor에 붙여 넣을 쿼리를 만든다.
  - `nickname <닉네임>` → 삭제 1, `id <uuid>` → 삭제 2, `banned` → 삭제 4, `before <YYYY-MM-DD>` → 삭제 5 (`'YYYY-MM-DD 00:00:00+09'`, KST 자정).
  - 기기 단위 삭제(삭제 3)는 `device_id`가 필요하므로 조회 2를 먼저 SQL Editor에서 실행하라고 안내한다.
- 항상 **[1] 대상 확인용 select(개수 포함) → [2] delete … returning** 두 블록을 함께 준다. 값은 작은따옴표를 이스케이프(`'` → `''`)해서 넣는다. uuid·날짜는 형식이 맞지 않으면 쿼리를 만들지 말고 다시 물어본다.
- 연결이 있으면 [1]과 같은 조건의 행을 anon 조회로 미리 세어 "현재 대상 N건(최고 점수 …)"을 함께 보여 준다.
- 안내 문구: SQL Editor는 실행 즉시 확정되어 되돌릴 수 없다, 필요한 블록만 선택해 실행한다, 삭제 후 `/quiz-leaderboard show`로 반영을 확인한다.

### `status`
- `.env.local` 설정 유무(값은 출력하지 않고 있음/없음만), Supabase 응답 여부를 확인한다.
- 마이그레이션 적용 확인 (조회만으로 판단):
  - `20261205120000_create_scores.sql`: `scores` 조회와 `get_leaderboard(p_board='MIXED', p_limit=1)`가 되는가
  - `20261205140000_ranking_period.sql`: `p_period='WEEK'`를 넣은 `get_leaderboard`가 되는가
  - `20261205160000_nickname_filter.sql`: anon으로는 확인할 수 없다. `supabase/manual_checks.sql`의 해당 확인 쿼리를 SQL Editor에서 실행하라고 안내한다.
- 보드별 기록 수(전체 / 이번 주)와 가장 최근 기록 시각(KST)을 적는다.

## 보고 형식

~~~
## 랭킹 관리: <동작> (<보드> · 기간 <ALL | WEEK>, 기준 <YYYY-MM-DD HH:mm KST>)

(show) 보드마다
### <보드 이름> (<보드 코드>)
| 순위 | 닉네임 | 점수 | 정답 | 소요 시간 | 기록 시각(KST) |

(rank)
| 보드 | 순위 | 점수 | 정답 | 소요 시간 | 1위와 차이 | 바로 위와 차이 |

(audit)
요약: 점검 N건 · 의심 M건 (상위 10위 안 k건)
| 검사 | id | 닉네임 | 보드 | 점수 | 정답 | 시간 | 이유 |

(remove)
대상: … · 현재 N건 (연결 있을 때)
```sql
-- [1] 대상 확인
…
-- [2] 삭제 (되돌릴 수 없음)
…
```

(status)
| 항목 | 상태 | 비고 |
~~~

- 해당 항목이 없으면 표 대신 "해당 없음"이라고 적는다. 닉네임 외 개인정보(`device_id` 등)는 보고에 넣지 않는다.
