# 금융투자분석사 4지선다 퀴즈

금융투자분석사 시험 대비 퀴즈 게임. 한 판 20문제, 문제당 30초, 빨리·연속으로 맞힐수록 점수가 올라가며 Supabase 온라인 랭킹(전체 / 이번 주)을 제공한다.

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
| `npm run build` | 문제 검증 → 타입 검사 → 프로덕션 빌드(`dist/`) |
| `npm run preview` | 빌드 결과를 로컬에서 확인 (http://localhost:4173) |
| `npm run test` | 전체 테스트 |
| `npm run validate:questions` | 문제은행 검증 (카테고리당 100문제, 난이도 30/50/20 등) |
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
3. `supabase/manual_checks.sql` — 확인용 쿼리. 각 블록 주석에 적힌 기대 결과와 맞는지 본다 (검증 데이터는 `rollback`으로 지워진다)

2번을 실행하기 전에도 앱은 동작하지만, 랭킹 화면의 '이번 주'만 불러오기 오류가 난다.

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
