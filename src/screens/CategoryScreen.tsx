import { questionCountByCategory } from '../data/questionBank';
import { CATEGORY_CODES, CATEGORY_DESCRIPTIONS, CATEGORY_LABELS } from '../lib/categories';
import { questionCountFor } from '../lib/quizBuilder';
import { isCategoryReady, MIN_REVIEWED_TO_PLAY } from '../lib/reviewApproval';
import { useGame } from '../state/GameContext';

export function CategoryScreen() {
  const { state, actions } = useGame();

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <button
          type="button"
          onClick={actions.goHome}
          className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-200"
        >
          ← 처음으로
        </button>
        <span className="text-sm text-slate-500">{state.nickname}님</span>
      </div>
      <h1 className="text-2xl font-extrabold">카테고리를 고르세요</h1>
      <p className="mt-1 text-sm text-slate-600">선택한 과목에서 무작위로 출제합니다.</p>

      <ul className="mt-6 grid gap-3">
        {CATEGORY_CODES.map((code) => {
          const available = questionCountByCategory[code];
          const ready = isCategoryReady(available);
          const disabled = !ready;
          return (
            <li key={code}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => actions.startQuiz(code)}
                className="w-full rounded-2xl bg-white p-5 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-2 hover:ring-indigo-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:ring-1 disabled:hover:ring-slate-200"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-bold">{CATEGORY_LABELS[code]}</span>
                  {ready ? (
                    <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-sm font-semibold text-indigo-700">
                      {available}문제
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-600">
                      준비 중
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-sm text-slate-600">{CATEGORY_DESCRIPTIONS[code]}</span>
                <span className="mt-2 block text-xs text-slate-500">
                  {ready
                    ? `이번 판 ${questionCountFor(available)}문제 출제`
                    : `검수 완료 문제가 ${MIN_REVIEWED_TO_PLAY}개 이상이 되면 열립니다 (현재 ${available}개)`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
