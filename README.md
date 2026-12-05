# 금융투자분석사 4지선다 퀴즈

**금융투자분석사** 시험을 준비하며 짧은 시간에 반복 학습할 수 있는 4지선다 퀴즈 게임입니다.
**▶ 바로 플레이: https://fia-quiz.vercel.app**

한 판에 20문제를 풀고, 문제마다 바로 정답과 해설을 확인합니다. 빨리, 연속으로 맞힐수록 점수가 올라가고 온라인 랭킹으로 다른 사람과 겨룰 수 있습니다.

<table>
  <tr>
    <td align="center"><img src="docs/images/start.png" width="240" alt="시작 화면: 닉네임 입력과 게임 모드 선택"></td>
    <td align="center"><img src="docs/images/quiz.png" width="240" alt="퀴즈 화면: 오답을 고르면 정답과 해설이 바로 표시됨"></td>
    <td align="center"><img src="docs/images/category-dark.png" width="240" alt="카테고리 선택 화면(다크 모드)"></td>
  </tr>
  <tr>
    <td align="center">시작 화면</td>
    <td align="center">정답·해설 피드백</td>
    <td align="center">카테고리 선택 (다크 모드)</td>
  </tr>
</table>

> 학습 보조용 비공식 퀴즈입니다. 문제는 AI가 초안을 작성한 자체 출제 문제로, 전문가 검수를 거치지 않았습니다. 틀린 문제를 발견하면 GitHub Issues로 알려 주세요. 법규 문제는 **2026년 12월 법령**을 기준으로 작성했으므로, 실제 시험 전에는 최신 법령과 공식 교재로 확인하세요.

## 퀴즈 소개

### 게임 방법

1. **닉네임**(한글·영문·숫자 2~12자)을 입력하고 게임 모드를 고릅니다.
   - **카테고리 모드**: 한 과목을 골라 집중 학습. 그 과목에서 무작위로 최대 20문제
   - **종합 모드**: 4과목에서 5문제씩 총 20문제, 실전처럼 점검
2. 문제마다 **30초** 안에 보기 4개 중 하나를 고릅니다. 시간이 지나면 오답으로 처리됩니다.
3. 고르는 즉시 정답 여부, 얻은 점수, **해설**이 나옵니다. 다음 문제로 넘어가면 다시 30초가 시작됩니다.
4. 20문제를 마치면 결과 화면에서 총점, 정답 수, 소요 시간, **과목별 정답률**, **틀린 문제 다시 보기**를 확인합니다.
5. 완료한 판은 자동으로 랭킹에 저장됩니다. 중간에 나가면 기록되지 않습니다.

보기 순서는 매번 섞이므로 위치를 외워서는 맞힐 수 없습니다.

### 출제 범위

| 과목 | 세부 단원 |
| --- | --- |
| 증권분석기초 | 계량분석 · 증권경제 · 기업금융·포트폴리오 관리 |
| 가치평가론 | 주식평가 · 채권평가 · 파생상품평가 · 파생결합증권 |
| 재무분석론 | 재무제표 이해 · 재무비율 분석 · 기업가치평가 |
| 증권법규 및 직무윤리 | 자본시장법 · 회사법 · 금융위원회 규정 · 직무윤리 |

과목마다 100문제(난이도 하 30 · 중 50 · 상 20), 총 400문제를 준비했습니다. 계산 문제는 해설에 풀이 과정을, 법규 문제는 근거 조문을 적었습니다.

### 점수 규칙

| 항목 | 점수 |
| --- | --- |
| 정답 | 100점 |
| 시간 보너스 | 남은 시간에 비례해 최대 50점 (남은 초 × 50 ÷ 30, 소수점 버림) |
| 연속 정답 보너스 | 3연속째부터 정답마다 +20점 |
| 오답·시간 초과 | 0점, 연속 정답 끊김 |

- 20문제를 모두 즉시 맞히면 **만점은 3,360점**입니다 (20 × 150 + 18 × 20).
- 예: 남은 시간 18초에 맞힌 4연속째 정답 → 100 + 30 + 20 = **150점**

### 랭킹

- **보드 5개**: 종합 + 과목별 4개. 각 보드에서 닉네임마다 최고 기록 1개만 올라갑니다.
- **기간**: 전체 / 이번 주 (한국 시간 월요일 00:00부터)
- **순위**: 점수 → 정답 수 → 소요 시간이 짧은 순 → 먼저 기록한 순
- 상위 10명과 함께 내 순위를 보여 줍니다. 같은 기기에서는 10초 안에 다시 저장할 수 없고, 서버가 점수 범위를 검사해 비정상 기록을 막습니다.

### 편의 기능

- **키보드로 끝까지**: `1`~`4`로 보기 선택, `Enter`로 다음 문제, `Tab`으로 이동, `Esc`로 나가기 확인창 닫기
- **콤보 효과**: 3연속 정답부터 🔥 배지와 효과음. 설정에서 각각 끌 수 있고, 기기의 '동작 줄이기' 설정을 따릅니다.
- **다크 모드**: 기본은 기기 설정을 따르고, 설정에서 라이트/다크를 직접 고를 수 있습니다.
- **모바일 대응**: 360px 폭 휴대폰 화면에서도 가로 스크롤 없이 플레이할 수 있습니다.
- 정답·오답은 색 말고도 ✓/✗ 표시와 글자로 구분하며, 글자 대비는 라이트·다크 모두 WCAG AA 기준(4.5:1)을 맞췄습니다.

### 현재 상태

| 항목 | 상태 |
| --- | --- |
| 문제 | **400문제 모두 출제 중** (과목당 100). 전문가 검수 전이며, 확인이 필요한 문제는 [`docs/review-notes.md`](docs/review-notes.md)에 정리 |
| 카테고리 모드 | 4과목 모두 플레이 가능 |
| 종합 모드 | 플레이 가능 |
| 온라인 랭킹 | Supabase 연결 완료 |
| 공개 사이트 | https://fia-quiz.vercel.app (Vercel, `main`에 push하면 자동 재배포) |

---

아래는 개발·운영 안내입니다.

- 요구사항: [`docs/PRD.md`](docs/PRD.md)
- 문제 검수 메모: [`docs/review-notes.md`](docs/review-notes.md)
- 스택: React 19 + Vite + TypeScript + Tailwind CSS v4, 테스트 Vitest, 저장소 Supabase

## 로컬 실행

Node.js 22 이상이 필요하다.

```bash
npm install
cp .env.example .env.local   # 온라인 랭킹을 쓸 때만. 값은 아래 '환경 변수' 참고
npm run dev                  # http://localhost:5173
```

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 서버 (`/review` 문제 검수 화면 포함) |
| `npm run dev:lan` | 개발 서버를 같은 Wi-Fi의 다른 기기에서도 열리게 켬. Windows에서는 `start-server.bat` 더블클릭으로도 실행 |
| `npm run build` | 문제 검증 → 타입 검사 → 프로덕션 빌드(`dist/`) |
| `npm run preview` | 빌드 결과를 로컬에서 확인 (http://localhost:4173) |
| `npm run test` | 전체 테스트 |
| `npm run validate:questions` | 문제은행 검증 (카테고리당 최소 100문제, 난이도별 최소 30/50/20 등) |
| `npm run review:approve -- <id> ...` | 문제를 검수 완료로 표시 |

## 환경 변수

| 이름 | 설명 |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase 프로젝트 URL (Project Settings → API) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon(public) 키 (Project Settings → API) |

- 로컬에서는 `.env.local`에 넣는다. 이 파일은 `.gitignore`(`*.local`)로 커밋되지 않는다.
- 둘 중 하나라도 없으면 온라인 랭킹 대신 이 기기의 localStorage에 저장하는 오프라인 모드로 동작한다 (랭킹 화면에 안내가 뜬다).
- anon 키는 브라우저에 그대로 노출되는 공개 키다. 쓰기는 RLS와 `submit_score` RPC 검사로만 허용되므로 service_role 키는 절대 넣지 않는다.
- `VITE_` 변수는 **빌드할 때** 코드에 들어간다. 값을 바꾸면 다시 빌드·배포해야 한다.

## Supabase 설정 (SQL 실행 순서)

CLI 없이 Supabase 대시보드의 **SQL Editor**에서 파일 내용을 붙여 넣어 순서대로 한 번씩 실행한다.

1. `supabase/migrations/20261205120000_create_scores.sql` — `scores` 테이블, RLS, 저장 RPC `submit_score`(점수 범위 검사·같은 기기 10초 제한·멱등 처리), 랭킹 view와 조회 함수
2. `supabase/migrations/20261205140000_ranking_period.sql` — 랭킹 기간 필터(전체 / 이번 주, Asia/Seoul 월요일 00:00 기준)로 조회 함수 교체
3. `supabase/migrations/20261205160000_nickname_filter.sql` — 닉네임 금칙어 서버 검사 (앱을 거치지 않은 저장도 막음)
4. `supabase/manual_checks.sql` — 확인용 쿼리. 각 블록 주석에 적힌 기대 결과와 맞는지 본다 (검증 데이터는 `rollback`으로 지워진다)

랭킹 기록 조회·정리(도배·조작 의심 기록 찾기, 닉네임·기기·기간별 삭제)는 `supabase/admin_queries.sql`을 쓴다. 삭제 쿼리는 실수 방지를 위해 주석 처리되어 있다.

2번을 실행하기 전에도 앱은 동작하지만, 랭킹 화면의 '이번 주'만 불러오기 오류가 난다.

## 운영 팁

### Supabase 키 이름
Supabase 대시보드(**Project Settings → API Keys**)에서는 공개용 키가 **Publishable key**(`sb_publishable_…`)로 표시된다. 예전 이름인 **anon public** 키(`eyJ…`, Legacy API Keys 탭)와 같은 역할이며 둘 중 하나를 `VITE_SUPABASE_ANON_KEY`에 넣는다.
**Secret key(`sb_secret_…`)와 `service_role` 키는 절대 GitHub·README·Vercel·`.env.local`에 넣지 않는다.** 이 키가 새면 RLS를 포함한 모든 보호 장치가 무력화된다.

### 무료 플랜
- **Vercel Hobby**: 개인·비상업용 무료. 카드 등록이 없어 한도를 넘어도 자동 과금되지 않는다. 광고·유료 서비스 등 상업적으로 쓰면 Pro 플랜이 필요하다.
- **Supabase Free**: 일정 기간(보통 1주일) 접속이 없으면 프로젝트가 **일시정지**될 수 있다. 이때 퀴즈는 열리지만 랭킹 저장·조회가 실패한다. 대시보드에서 프로젝트를 열고 **Restore**를 누르면 기록 그대로 복구된다.
- 정확한 한도는 바뀔 수 있으니 https://vercel.com/pricing , https://supabase.com/pricing 에서 확인한다.

### 같은 Wi-Fi의 다른 기기에서 개발 서버 열기
`start-server.bat`(또는 `npm run dev:lan`)을 실행하고, 창에 나오는 `Network:` 주소(`http://192.168.x.x:5173`)로 접속한다. 처음 실행할 때 **Windows 방화벽** 알림이 뜨면 Node.js를 **개인 네트워크**에만 허용한다. 개발 서버는 이 PC가 켜져 있을 때만 동작하며, 인터넷 어디서나 쓰려면 배포 주소를 쓴다.

### 보안 메모
- 이 저장소는 공개되어도 안전하도록 만들었다. Supabase URL과 Publishable 키는 원래 브라우저에 노출되는 값이고, 데이터는 RLS와 저장 함수(`submit_score`)의 검사로 보호한다 (테이블 직접 읽기·쓰기 차단, 점수 범위 검사, 같은 기기 10초 제한, 닉네임 금칙어).
- 한계: 범위 안의 그럴듯한 가짜 점수나 기기 ID를 바꿔 가며 하는 도배는 완전히 막지 못한다. `supabase/admin_queries.sql`로 찾아 지운다.
- 닉네임 금칙어 목록은 `src/lib/bannedWords.ts`와 `supabase/migrations/20261205160000_nickname_filter.sql` 두 곳에 있다. 바꿀 때는 둘 다 바꾸고(테스트가 일치 여부를 검사한다) SQL을 Supabase에서 다시 실행한다.

## 문제 추가

문제는 카테고리별 JSON 파일에 있다: `src/data/questions/{basic,valuation,finance,law_ethics}.json`

```jsonc
{
  "id": "FINANCE-101",          // CODE-### 형식, 중복 금지
  "category": "FINANCE",
  "subtopic": "재무비율 분석",
  "difficulty": 2,              // 1 하 · 2 중 · 3 상
  "question": "…",
  "choices": ["…", "…", "…", "…"],   // 서로 다른 4개
  "answerIndex": 0,             // 섞기 전 원본 순서 기준 (화면에서는 보기가 섞인다)
  "explanation": "…",           // 계산 문제는 풀이 과정을 적는다
  "source": "자체 출제",
  "reviewed": false,            // 새 문제는 항상 false로 넣는다
  "lawAsOf": "2026-12"          // LAW_ETHICS 문제는 필수 (기준 법령 시점 YYYY-MM)
}
```

- 보기가 섞이므로 "모두 옳다", "①과 ②", "위 보기 중"처럼 **보기 순서에 기대는 표현은 금지**다 (검증 스크립트가 잡는다).
- 작성 기준은 [`CLAUDE.md`](CLAUDE.md)의 '퀴즈 문제 교차 검증 가이드라인'을 따른다 (정답 유일성, 최상급 표현의 기준, 시점·범위, 2개 이상 출처 확인). Claude Code에서는 `/quiz-validate`로 최상급 표현을 점검할 수 있다.
- 추가·수정 후에는 반드시 실행한다:

```bash
npm run validate:questions   # 문제 수·난이도 분포·형식 검사 (작성 중에는 -- --allow-incomplete)
npm run test
```

## 문제 검수

`reviewed: true`인 문제만 출제된다. 프로덕션 빌드에는 검수 완료 문제만 들어간다.

1. `npm run dev` 후 http://localhost:5173/review 를 연다 (개발 서버 전용, 배포본에는 없다).
2. 카테고리·검수 상태·난이도·검색어로 거르며 문제, 정답, 해설, 출처를 확인한다.
3. 확인한 문제를 체크하면 아래에 승인 명령이 만들어진다. **명령 복사** 후 터미널에서 실행한다:

   ```bash
   npm run review:approve -- VALUATION-037 FINANCE-012
   ```

   없는 id나 형식이 틀린 id가 있으면 아무 파일도 고치지 않는다.
4. `npm run validate:questions && npm run test`로 확인하고 커밋한다.

카테고리 화면에서는 검수 완료 문제가 **20개 미만인 카테고리를 '준비 중'** 으로 막는다. 종합 모드는 카테고리당 5문제씩 출제한다.

## 배포 (Vercel)

설정은 `vercel.json`에 있다 (Vite, `npm ci`, `npm run build`, 출력 `dist`, SPA 라우팅 rewrite, 해시 붙은 정적 파일 1년 캐시).

1. 저장소를 GitHub에 올리고 Vercel에서 **Add New → Project**로 가져온다. 프레임워크는 Vite로 자동 인식된다.
2. **Settings → Environment Variables**에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`를 Production(필요하면 Preview도)에 추가한다.
3. 배포한다. 빌드 단계에서 `validate:questions`가 먼저 돌고, 문제 데이터에 오류가 있으면 배포가 실패한다.
4. 환경 변수를 바꾼 뒤에는 **Redeploy**해야 반영된다.

### 배포 전 점검

| 항목 | 방법 | 기준 |
| --- | --- | --- |
| 첫 화면 속도 | `npm run build && npm run preview` 후 Chrome DevTools Lighthouse, Mobile | 첫 화면(FCP·LCP) 2초 이내 |
| 360px 레이아웃 | DevTools 기기 모드 360×740에서 시작 → 퀴즈 → 결과 → 랭킹 | 가로 스크롤 없음, 글자·버튼 잘림 없음 |
| 키보드만으로 한 판 | Tab·Shift+Tab·방향키·Enter·1~4·Esc만 사용 | 닉네임 입력부터 결과·랭킹까지 진행, 포커스 표시가 항상 보임 |
| 다크 모드 | 설정에서 다크 선택, OS 다크 모드 | 정답/오답 색 구분, 글자 대비 (`src/lib/themeContrast.test.ts`) |
| 온라인 랭킹 | 배포본에서 한 판 완료 | 랭킹에 기록이 보이고, '이번 주' 탭도 열린다 |
