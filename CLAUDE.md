# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

금융투자분석사 시험 대비 4지선다 퀴즈 게임. 요구사항 원문은 `docs/PRD.md`. 현재 2단계(카테고리당 샘플 10문제 + Supabase 온라인 랭킹). 3단계 400문제, 4단계 Vercel 배포 예정.

## Commands

```bash
npm run dev          # Vite 개발 서버
npm run build        # tsc -b (타입 검사) + vite build
npm run test         # vitest run (전체)
npx vitest run src/lib/scoring.test.ts      # 파일 하나
npx vitest run -t "만점"                     # 테스트 이름으로 필터
```

스택: React 19 + Vite + TypeScript + Tailwind CSS v4(`@tailwindcss/vite`, 설정 파일 없음, `src/index.css`의 `@import "tailwindcss"`). 상태 관리는 `useReducer` + Context만 사용 (외부 상태 라이브러리 금지). 테스트는 `src/**/*.test.ts`, node 환경.

## Architecture

**순수 로직과 UI 분리.** 게임 규칙은 전부 `src/lib/`와 `src/state/gameReducer.ts`의 순수 함수에 있고 테스트로 고정되어 있다. 화면(`src/screens/`)은 상태를 읽고 `useGame().actions`를 호출할 뿐이다.

- `state/gameReducer.ts`: 시각(`now`)을 항상 액션으로 받아 남은 시간·점수를 계산한다 (리듀서 안에서 `Date.now()` 금지). `ANSWER`/`TIMEOUT`/`NEXT`는 `index`를 함께 받아 타이머·키보드·클릭이 겹쳐 생긴 늦은 중복 액션을 무시한다. 30초가 지난 뒤 도착한 ANSWER는 시간 초과로 처리된다.
- `state/GameContext.tsx`: 출제(`buildQuiz`)처럼 난수·시각이 필요한 부분만 여기서 처리해 리듀서에 넘긴다.
- `lib/shuffle.ts`: 원본 `Question.answerIndex`는 섞기 전 기준, `QuizItem.answerIndex`는 섞은 뒤 기준. 정답 판정은 항상 `QuizItem` 기준(`isCorrect`). 난수 함수는 주입 가능하며 테스트는 `seededRng`를 쓴다.
- `lib/scoring.ts`: 점수 정책 상수와 함수. 남은 초는 화면 카운트다운과 같게 올림(`remainingSecFromElapsed`). 20문제 만점 3,360점 (`maxScore`).
- `lib/recordStore.ts`: `RecordStore` 인터페이스(save / getLeaderboard / getPlayerRank)와 localStorage·메모리 구현. `assertValidRecord`는 서버 `submit_score`와 같은 검사(정답 수 c개면 점수 100c ~ 150c + 20·max(c−2, 0) 등)를 한다. 한쪽 규칙을 바꾸면 다른 쪽도 바꿀 것.
- `lib/supabaseRecordStore.ts`: Supabase 구현. supabase-js 전체가 아니라 `RpcClient`(rpc 한 메서드) 인터페이스에만 의존하므로 테스트는 `vi.fn()`으로 목을 만든다. 판(기록 객체)마다 UUID를 하나 만들어 `p_id`로 보내고 재시도 때 재사용한다 → 서버가 같은 id를 멱등 처리. 오류 메시지 접두어(`RATE_LIMITED`, `INVALID_RECORD`)로 `SaveError.reason`을 나눈다.
- `lib/recordStoreInstance.ts`: `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`가 있으면 Supabase, 없으면 localStorage 저장소를 쓴다. `GameProvider`의 `store` prop으로 바꿔 끼울 수 있다.
- `lib/leaderboard.ts`: 보드 키(`'MIXED'` 또는 카테고리 코드)와 순위 비교 `compareEntries`(점수↓ → 정답 수↓ → 소요 시간↑ → 기록 시각↑). DB의 `leaderboard` view와 같은 규칙이며, 오프라인 저장소의 랭킹 계산에 쓴다.
- 저장 흐름: 결과 화면 도착(`saveStatus: 'idle'`) → `GameProvider` 이펙트가 `state/saveRecord.ts`로 자동 저장 → SAVE_START/SUCCESS/FAILURE. 저장 액션은 대상 `record`를 함께 받아, 그사이 새 판을 시작했으면 무시한다. 완료한 판만 저장되고 `QUIT`은 기록을 버린다.
- 랭킹 화면은 `OPEN_RANKING`(시작·결과 화면에서 진입)과 `SELECT_BOARD`(탭 전환)를 구분한다.

## Question data

- `src/data/questions/{basic,valuation,finance,law_ethics}.json` (카테고리 코드 BASIC / VALUATION / FINANCE / LAW_ETHICS). 스키마는 PRD '문제 데이터' 참고.
- `src/data/questionBank.ts`가 로드하며 `lib/questionSchema.ts`로 검증한다. 스키마 오류·중복 id·`reviewed: false` 문제는 출제에서 빠진다. `questionSchema.test.ts`가 실제 JSON 파일도 검증하므로 문제를 추가·수정한 뒤에는 `npm run test`를 돌릴 것.
- 보기를 섞으므로 "모두 옳다", "①과 ②" 같은 보기 순서에 의존하는 표현은 금지 (테스트로 검사함). `answerIndex`는 원본 순서 기준이라 JSON에서 정답이 0번에 몰려 있어도 화면에서는 섞인다.
- 현재 40문제는 AI 초안(`source`에 표시)이며 사람 검수 전이다. 법규 문제는 `source`에 기준 조문을 적는다.

## Supabase

- 스키마는 `supabase/migrations/*.sql`. CLI 없이 Supabase SQL Editor에서 직접 실행하고, 확인 쿼리는 `supabase/manual_checks.sql`에 있다.
- `scores`는 RLS로 조회만 공개하고(`device_id` 컬럼 제외 컬럼 단위 grant), 쓰기는 `security definer` RPC `submit_score`로만 받는다. 이 RPC가 값 범위, 같은 기기 10초 제한(advisory lock으로 직렬화), id 멱등 처리를 한다.
- 랭킹 조회는 `get_leaderboard(p_board, p_limit)`, `get_player_rank(p_board, p_nickname)`.
- 키는 `.env.local`(gitignore됨)에만 둔다. `.env.example` 참고.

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
