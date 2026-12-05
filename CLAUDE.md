# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

금융투자분석사 시험 대비 4지선다 퀴즈 게임. 요구사항 원문은 `docs/PRD.md`. 3단계 완료: 문제은행 400문제(검수 완료 40), Supabase 온라인 랭킹(전체/이번 주), 콤보 효과·다크 모드, Vercel 배포 설정. 사용자용 안내는 `README.md`, GitHub `antiage416-png/fia-quiz`.

## Commands

```bash
npm run dev          # Vite 개발 서버
npm run build        # validate:questions → tsc -b → vite build (문제 데이터 오류면 빌드 실패)
npm run test         # vitest run (전체)
npm run validate:questions                    # 문제은행 검증 (작성 중엔 -- --allow-incomplete)
npm run review:approve -- VALUATION-037 ...   # reviewed=true로 변경 (서식 유지 텍스트 치환)
npx vitest run src/lib/scoring.test.ts      # 파일 하나
npx vitest run -t "만점"                     # 테스트 이름으로 필터
```

스택: React 19 + Vite + TypeScript + Tailwind CSS v4(`@tailwindcss/vite`, 설정 파일 없음, `src/index.css`의 `@import "tailwindcss"`). 상태 관리는 `useReducer` + Context만 사용 (외부 상태 라이브러리 금지). 게임 상태는 `GameContext`, 설정(테마·콤보 효과)은 `SettingsContext`. `scripts/*.ts`는 tsx로 실행하며 `tsconfig.node.json`에 포함된다. 테스트는 `src/**/*.test.ts`, node 환경.

## Architecture

**순수 로직과 UI 분리.** 게임 규칙은 전부 `src/lib/`와 `src/state/gameReducer.ts`의 순수 함수에 있고 테스트로 고정되어 있다. 화면(`src/screens/`)은 상태를 읽고 `useGame().actions`를 호출할 뿐이다.

- `state/gameReducer.ts`: 시각(`now`)을 항상 액션으로 받아 남은 시간·점수를 계산한다 (리듀서 안에서 `Date.now()` 금지). `ANSWER`/`TIMEOUT`/`NEXT`는 `index`를 함께 받아 타이머·키보드·클릭이 겹쳐 생긴 늦은 중복 액션을 무시한다. 30초가 지난 뒤 도착한 ANSWER는 시간 초과로 처리된다.
- `state/GameContext.tsx`: 출제(`buildQuiz`)처럼 난수·시각이 필요한 부분만 여기서 처리해 리듀서에 넘긴다.
- `lib/shuffle.ts`: 원본 `Question.answerIndex`는 섞기 전 기준, `QuizItem.answerIndex`는 섞은 뒤 기준. 정답 판정은 항상 `QuizItem` 기준(`isCorrect`). 난수 함수는 주입 가능하며 테스트는 `seededRng`를 쓴다.
- `lib/scoring.ts`: 점수 정책 상수와 함수. 남은 초는 화면 카운트다운과 같게 올림(`remainingSecFromElapsed`). 20문제 만점 3,360점 (`maxScore`).
- `lib/recordStore.ts`: `RecordStore` 인터페이스(save / getLeaderboard / getPlayerRank)와 localStorage·메모리 구현. `assertValidRecord`는 서버 `submit_score`와 같은 검사(정답 수 c개면 점수 100c ~ 150c + 20·max(c−2, 0) 등)를 한다. 한쪽 규칙을 바꾸면 다른 쪽도 바꿀 것.
- `lib/supabaseRecordStore.ts`: Supabase 구현. supabase-js 전체가 아니라 `RpcClient`(rpc 한 메서드) 인터페이스에만 의존하므로 테스트는 `vi.fn()`으로 목을 만든다. 판(기록 객체)마다 UUID를 하나 만들어 `p_id`로 보내고 재시도 때 재사용한다 → 서버가 같은 id를 멱등 처리. 오류 메시지 접두어(`RATE_LIMITED`, `INVALID_RECORD`)로 `SaveError.reason`을 나눈다.
- `lib/recordStoreInstance.ts`: `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`가 있으면 Supabase, 없으면 localStorage 저장소를 쓴다. `GameProvider`의 `store` prop으로 바꿔 끼울 수 있다.
- `lib/leaderboard.ts`: 보드 키(`'MIXED'` 또는 카테고리 코드)와 순위 비교 `compareEntries`(점수↓ → 정답 수↓ → 소요 시간↑ → 기록 시각↑). DB의 `ranked_board` 함수와 같은 규칙이며, 오프라인 저장소의 랭킹 계산에 쓴다. 기간(`RankingPeriod` ALL/WEEK)의 '이번 주'는 Asia/Seoul 월요일 00:00부터(`weekStartSeoul` = DB `week_start_seoul`). 로컬 저장소는 `now`를 주입받고, Supabase는 서버 시계로 계산한다. 기간 필터는 RankingScreen의 로컬 UI 상태다.
- supabase-js는 `recordStoreInstance.ts`에서 첫 rpc 때 동적 import한다(초기 번들 분리). `p_period`는 'WEEK'일 때만 보내 기간 마이그레이션 전 DB와도 호환된다.
- 저장 흐름: 결과 화면 도착(`saveStatus: 'idle'`) → `GameProvider` 이펙트가 `state/saveRecord.ts`로 자동 저장 → SAVE_START/SUCCESS/FAILURE. 저장 액션은 대상 `record`를 함께 받아, 그사이 새 판을 시작했으면 무시한다. 완료한 판만 저장되고 `QUIT`은 기록을 버린다.
- 랭킹 화면은 `OPEN_RANKING`(시작·결과 화면에서 진입)과 `SELECT_BOARD`(탭 전환)를 구분한다.
- 설정: `lib/settings.ts`(순수 파싱·리듀서, localStorage `fia-quiz:settings:v1`) + `state/SettingsContext.tsx`. 테마는 `<html class="dark">`로 적용하며 `index.html`의 인라인 스크립트가 첫 렌더 전에 같은 규칙으로 클래스를 붙인다(두 곳을 함께 바꿀 것).
- 콤보: `lib/combo.ts`(3연속부터), `components/ComboBurst.tsx`, `components/comboSound.ts`(Web Audio, 파일 없음). `prefers-reduced-motion`이면 애니메이션 없이 배지만.
- 다크 모드는 `dark:` 클래스를 쓰지 않고 `src/index.css`의 `.dark` 블록에서 사용 중인 색 계열(slate·indigo·emerald·rose·amber, white)의 명도 단계를 뒤집는다. 새 색 계열을 쓰면 그 블록에 추가할 것. 주요 글자/바탕 대비(WCAG AA)는 `lib/themeContrast.test.ts`가 라이트·다크 모두 검사한다.
- 화면 전환 시 `App.tsx`가 새 화면 `h1`로 포커스를 옮긴다(퀴즈 화면은 자체 관리).
- `/review`(개발 서버 전용 검수 화면, `screens/ReviewScreen.tsx`)는 `main.tsx`에서 `import.meta.env.DEV`일 때만 lazy import되어 프로덕션 번들에 없다.

## Question data

- `src/data/questions/{basic,valuation,finance,law_ethics}.json` (카테고리 코드 BASIC / VALUATION / FINANCE / LAW_ETHICS). 스키마는 PRD '문제 데이터' 참고.
- `src/data/questionBank.ts`가 로드하며 `lib/questionSchema.ts`로 검증한다. 스키마 오류·중복 id·`reviewed: false` 문제는 출제에서 빠진다. 프로덕션 빌드는 `vite.config.ts`의 플러그인이 검수 완료 문제만 번들에 넣는다(개발 서버·테스트는 전체).
- 출시 기준 검증은 `lib/questionAudit.ts` + `scripts/validate-questions.ts`: 카테고리당 최소 100문제, 난이도 1/2/3 각각 최소 30/50/20(검수 여부와 관계없이 센다. 비율이 30/50/20%에서 5%p 넘게 벗어나면 경고), `CODE-###` id, 중복 문제, 보기 4개 서로 다름, 보기 순서 의존 표현, LAW_ETHICS의 `lawAsOf`(YYYY-MM). 문제를 추가·수정한 뒤에는 `npm run validate:questions && npm run test`.
- 검수: `/review`에서 고른 id로 `npm run review:approve -- …`(`lib/reviewApproval.ts`). 검수 완료가 20개 미만인 카테고리는 카테고리 화면에서 '준비 중'(`MIN_REVIEWED_TO_PLAY`).
- 보기를 섞으므로 "모두 옳다", "①과 ②" 같은 보기 순서에 의존하는 표현은 금지 (테스트로 검사함). `answerIndex`는 원본 순서 기준이라 JSON에서 정답이 0번에 몰려 있어도 화면에서는 섞인다.
- 샘플 40문제(각 001~010)는 `reviewed: true`인 AI 초안, 신규 360문제는 `source: "자체 출제"`, `reviewed: false`. 법규 문제의 근거 조문은 해설에 적는다. 확신도가 낮은 문제와 출처 확인 상태는 `docs/review-notes.md`에 기록한다.
- 최상급 표현 점검은 `/quiz-validate`, 번호 구간 검토는 `/quiz-range`, 새 문제 추가는 `/quiz-add <카테고리> <난이도>`(`reviewed: false`로 추가), 정답 정확성 검증은 `/quiz-check [카테고리]`, 매일 보강(분포 진단 → 중복 체크 → 추가 → 검증 → `backups/questions/` 백업, 단계 실패 시 중단)은 `/quiz-daily [개수] [카테고리]`. 플레이 통계는 `/quiz-stats`(스냅숏은 `docs/stats/`), 선생님 모드(학생별 성적 비교)는 `/teacher-mode [기간]`이 `/teacher-roster`(명단) → 수집 → `/teacher-scores` → `/teacher-compare` → `/teacher-alert` → `/teacher-report`(마크다운 + `teacher.local/reports/teacher_report.html`) → (선택) `/export-report`(HTML → 표별 CSV·Edge/Chrome 헤드리스 PDF, `teacher.local/exports/`)를 차례로 실행한다. 집계 규칙은 전부 `scripts/teacher.py`(표준 라이브러리만, 읽기 전용)에 두고, 명단·캐시·보고서는 학생 실명이 들어가므로 gitignore된 `teacher.local/`에만 둔다(예시 `docs/teacher-roster.example.json`). 온라인 랭킹 조회·점검은 `/quiz-leaderboard`(삭제는 SQL Editor용 쿼리만 만들고 직접 지우지 않는다). 명령 파일(`.claude/commands/*.md`)의 위치 인자는 0부터 센다(`$0`이 첫 번째 인자).

## Supabase

- 스키마는 `supabase/migrations/*.sql`을 파일명 순서대로 실행한다(CLI 없이 Supabase SQL Editor). 확인 쿼리는 `supabase/manual_checks.sql`.
- `scores`는 RLS로 조회만 공개하고(`device_id` 컬럼 제외 컬럼 단위 grant), 쓰기는 `security definer` RPC `submit_score`로만 받는다. 이 RPC가 값 범위, 같은 기기 10초 제한(advisory lock으로 직렬화), id 멱등 처리를 한다.
- 랭킹 조회는 `get_leaderboard(p_board, p_limit, p_period)`, `get_player_rank(p_board, p_nickname, p_period)` (`p_period` 기본 'ALL', 내부적으로 `ranked_board`).
- 닉네임 금칙어는 `lib/bannedWords.ts`와 `20261205160000_nickname_filter.sql`(insert/update 트리거, `INVALID_RECORD` 접두어)에 같은 목록이 있고 `bannedWords.test.ts`가 일치를 검사한다. 관리용 조회·삭제 쿼리는 `supabase/admin_queries.sql`.
- 키는 `.env.local`(gitignore됨)에만 둔다. `.env.example` 참고. Vercel에는 같은 이름의 환경 변수로 넣고(`vercel.json`에 빌드·SPA rewrite 설정), `VITE_` 값은 빌드 시점에 들어가므로 바꾸면 재배포.

## 퀴즈 문제 교차 검증 가이드라인

모든 문제 작성 시 확인 사항
1. 정답이 하나뿐인가?
	- 다른 해석 가능 시 조건 명시
2. 최상급 표현에 기준이 있는가?
	- '가장 큰', '최초의' 등 표현에 측정 기준명시
3. 시간과 범위가 명확한가?
	- 변할수 있는 정보는 시점 명시
	- 지리적, 분류적 범위 한정
4. 교차 검증했는가?
	- 의심스러운 정보는 2개이상 출처 확인
	- 논란 있는 내용은 주류 학설 기준
