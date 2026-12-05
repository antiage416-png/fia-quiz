---
description: 퀴즈 게임 플레이 통계(판 수·점수·정답률·카테고리별 성적·일별 추이)를 집계하고 스냅숏으로 저장·비교한다
argument-hint: "[보기: summary | daily | category | bank | save] [기간: ALL | WEEK | <N>d]"
allowed-tools: Bash(python:*), Bash(git status:*), Read, Grep, Write
---

퀴즈 게임의 **플레이 통계**를 집계해 보여 주고, 원하면 스냅숏으로 저장해 이전과 비교한다.
이 명령은 **기록을 읽기만 한다.** 점수 기록(Supabase `scores`)과 문제 파일은 바꾸지 않는다. 파일을 쓰는 것은 `save`의 스냅숏(`docs/stats/`)뿐이다.

## 입력

입력 인자: `$ARGUMENTS` (보기 `$0`, 기간 `$1`)
- 인자가 없으면 그 자리가 빈칸이거나 `$` 기호와 숫자가 그대로 남는다. 둘 다 "값 없음"으로 본다.

- **보기**(`$0`, 비어 있으면 `summary`)

  | 값 | 함께 받는 이름 | 내용 |
  |---|---|---|
  | `summary` | 요약 | 전체 지표 + 보드별 표 + 카테고리 정답률 (아래 '지표' 전부의 요약) |
  | `daily` | 일별, 추이 | 날짜별(Asia/Seoul) 판 수·참가 닉네임 수·평균 점수, 시간대(0~23시)별 판 수 |
  | `category` | 카테고리, 과목 | 카테고리별 정답률(`category_stats` 합산), 보드별 점수 분포 |
  | `bank` | 문제은행, 문제 | 문제은행 현황 (기록 없이 문제 파일만 본다) |
  | `save` | 저장, 스냅숏 | `summary`를 계산해 `docs/stats/YYYY-MM-DD.md`로 저장하고 직전 스냅숏과 비교 |

- **기간**(`$1`, 비어 있으면 `ALL`): `ALL`(전체), `WEEK`(이번 주 = Asia/Seoul 월요일 00:00부터, `lib/leaderboard.ts`의 `weekStartSeoul`과 같은 규칙), `<N>d`(최근 N일, 예: `30d`).
- 위에 없는 값이면 집계하지 말고 사용법(`/quiz-stats`, `/quiz-stats daily 30d`, `/quiz-stats category WEEK`, `/quiz-stats save`)을 보여 준 뒤 다시 입력해 달라고 한다.

## 데이터 출처

1. `.env.local`에 `VITE_SUPABASE_URL`과 `VITE_SUPABASE_ANON_KEY`가 **둘 다** 있으면 Supabase `scores` 테이블을 읽는다.
2. 없으면 기록은 각 브라우저의 localStorage(`fia-quiz:records:v1`)에만 있어 여기서 읽을 수 없다. 이때는:
   - `bank`는 그대로 수행한다.
   - 다른 보기는 그 사실을 알리고, 브라우저 개발자 도구 콘솔에서 `copy(localStorage.getItem('fia-quiz:records:v1'))`로 복사해 파일로 저장한 뒤 경로를 알려 주면 그 파일(`GameRecord[]`, camelCase 필드)로 같은 집계를 하겠다고 안내한다.

### Supabase 읽기 규칙

- **키를 화면·보고·파일에 출력하지 않는다.** Python 안에서 `.env.local`을 읽어 헤더에만 넣는다 (anon 키는 원래 공개용이지만 로그에 남길 이유가 없다).
- anon 권한으로 볼 수 있는 컬럼만 쓴다: `id, nickname, mode, category, score, correct_count, total_time_sec, category_stats, created_at`. `device_id`는 조회 권한이 없으므로 **참가자 수는 닉네임 기준 근사치**로 적는다.
- PostgREST는 한 번에 최대 1,000행을 주므로 `limit`/`offset`으로 끝까지 나눠 읽는다.
- 쓰기 요청(POST/PATCH/DELETE, `submit_score` 호출)은 하지 않는다.

읽기 코드는 아래를 기준으로 쓴다 (임시 스크립트는 세션 scratchpad에 둔다).

```python
import json, urllib.request, urllib.parse
env = {}
for line in open('.env.local', encoding='utf-8'):
    line = line.strip()
    if line and not line.startswith('#') and '=' in line:
        k, v = line.split('=', 1); env[k.strip()] = v.strip().strip('"').strip("'")
url, key = env.get('VITE_SUPABASE_URL'), env.get('VITE_SUPABASE_ANON_KEY')
assert url and key, 'Supabase 설정 없음'
H = {'apikey': key, 'Authorization': f'Bearer {key}'}
COLS = 'id,nickname,mode,category,score,correct_count,total_time_sec,category_stats,created_at'

def fetch_scores(since_iso=None):
    rows, off = [], 0
    while True:
        q = {'select': COLS, 'order': 'created_at.asc,id.asc', 'limit': '1000', 'offset': str(off)}
        if since_iso: q['created_at'] = f'gte.{since_iso}'
        req = urllib.request.Request(f'{url}/rest/v1/scores?{urllib.parse.urlencode(q)}', headers=H)
        page = json.load(urllib.request.urlopen(req, timeout=20))
        rows += page; off += len(page)
        if len(page) < 1000: return rows
```

- 기간 시작 시각은 Asia/Seoul 기준으로 계산해 UTC ISO 문자열로 넘긴다. 날짜·시간대 집계도 `created_at`을 Asia/Seoul로 바꾼 뒤 한다.
- 요청이 실패하면(네트워크, 401, 404 등) 상태 코드와 메시지만 보여 주고 끝낸다. 404면 마이그레이션(`supabase/migrations/`)을 실행했는지 확인하라고 안내한다.

## 지표

판 하나 = `scores` 한 행. 보드 = `mode`가 MIXED면 `MIXED`, 아니면 `category` (`lib/leaderboard.ts`와 같음).

- **전체**: 판 수, 참가 닉네임 수, 닉네임당 평균 판 수, 첫 기록·마지막 기록 시각(KST)
- **점수**: 평균·중앙값·최고, 만점(3,360점) 수, 점수 구간 분포(0~499, 500~999, …, 3,000~3,360)
- **정답**: 평균 정답 수(/20), 20문제 모두 맞힌 판 수, 정답 수 분포
- **시간**: 평균 소요 시간(초), 문제당 평균 소요 시간(소요 시간 ÷ 20)
- **보드별**: MIXED·BASIC·VALUATION·FINANCE·LAW_ETHICS 각각 판 수, 평균 점수, 최고 점수, 평균 정답 수
- **카테고리 정답률**: 모든 판의 `category_stats`에서 카테고리별 `correct` 합 ÷ `total` 합. MIXED 판의 문제도 포함되므로 "카테고리 모드만"과 "종합 포함" 두 줄로 나눠 적는다.
- **재방문**: 2판 이상 한 닉네임 수와 비율, 판 수 상위 5개 닉네임
- **이상치 참고**: 점수가 `lib/recordStore.ts`의 `scoreRangeFor` 범위(정답 c개 → 100c ~ 150c + 20·max(c−2, 0))를 벗어난 행, 정답 15개 이상인데 소요 시간이 정답 수 × 3초 미만인 행의 개수. 조치는 `/quiz-leaderboard audit`에서 한다고 안내한다.
- 표본이 30판 미만이면 비율·평균 옆에 "(표본 적음)"을 붙인다.
- **한계**: 기록에는 문제별 정답 여부가 없어 **문제별 정답률은 알 수 없다**. 사용자가 물으면 그렇게 답하고, 필요하면 기록 형식을 바꿔야 한다고만 안내한다(이 명령에서 스키마를 바꾸지 않는다).

## `bank` 보기

`npm run validate:questions`와 겹치지 않게 다음만 Python으로 집계한다 (파일은 `encoding='utf-8'`).
- 카테고리별 문제 수, 검수 완료 수와 비율, 출제 가능 여부(검수 완료 20개 이상 = `MIN_REVIEWED_TO_PLAY`)
- 카테고리 × subtopic × 난이도 표
- 미검수(`reviewed: false`) id 목록 (카테고리별, 20개 넘으면 범위로 요약)
- LAW_ETHICS `lawAsOf`별 문제 수 (오늘 기준 1년 넘은 시점은 표시)

## `save` 동작

1. `summary`와 같은 지표를 계산한다 (기간 인자가 있으면 그 기간).
2. `docs/stats/YYYY-MM-DD.md`(오늘 날짜, KST)에 아래 '보고 형식'의 표를 그대로 저장한다. 맨 위에 기준 시각(KST), 기간, 데이터 출처(Supabase / 파일 경로)를 적는다. 닉네임 외 개인정보는 넣지 않는다.
   - 같은 날짜 파일이 이미 있으면 덮어쓰지 말고 `YYYY-MM-DD-2.md`처럼 번호를 붙인다.
3. `docs/stats/`에 이전 스냅숏이 있으면 가장 최근 것과 비교해 판 수·참가 닉네임 수·평균 점수·카테고리 정답률의 변화량을 "변화" 표로 보고(와 파일)에 넣는다.
4. 커밋은 하지 않는다. 저장한 경로를 알려 준다.

## 보고 형식

```
## 퀴즈 통계: <보기> (기간: <ALL | 이번 주(월 00:00 KST~) | 최근 N일>, 기준 <YYYY-MM-DD HH:mm KST>, 출처: <Supabase | 파일>)

### 전체
| 판 수 | 참가 닉네임(근사) | 평균 점수 | 중앙값 | 최고 | 평균 정답 | 평균 소요 시간 |

### 보드별
| 보드 | 판 수 | 평균 점수 | 최고 | 평균 정답 |

### 카테고리 정답률
| 카테고리 | 카테고리 모드 | 종합 포함 | 문제 수(합) |

### 점수 분포
(구간별 판 수, 텍스트 막대 ███ 로 표시)

### (daily) 일별 추이 / 시간대별
### (bank) 문제은행 현황
### (save) 직전 스냅숏 대비 변화

### 눈여겨볼 점
- 2~4줄. 예: 정답률이 가장 낮은 카테고리(카테고리 정답률 기준)와 그 카테고리 문제 점검 제안(`/quiz-check <카테고리>`), 이상치 개수, 표본 크기 주의
```

- 보기에 해당하지 않는 절은 생략한다. 기록이 0건이면 표 대신 "기록 없음"이라고 적는다.
