import { ProgressBar } from '../components/ProgressBar';
import { CATEGORY_CODES, CATEGORY_LABELS } from '../lib/categories';
import { CHOICE_MARKS, formatDuration, formatLawAsOf, formatNumber } from '../lib/format';
import { boardOf } from '../lib/leaderboard';
import { maxScore } from '../lib/scoring';
import { useGame } from '../state/GameContext';
import { SaveStatusMessage } from '../components/SaveStatusMessage';

export function ResultScreen() {
  const { state, actions } = useGame();
  const record = state.record;

  if (!record) return null;

  const total = state.quiz.length;
  const wrong = state.quiz
    .map((item, i) => ({ item, answer: state.answers[i] }))
    .filter(({ answer }) => answer && !answer.correct);

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-8">
      <header className="text-center">
        <p className="text-sm font-semibold text-indigo-600">
          {record.mode === 'MIXED' ? '종합 모드' : `카테고리 모드 · ${record.category ? CATEGORY_LABELS[record.category] : ''}`}
        </p>
        <h1 className="mt-1 text-xl font-bold">{record.nickname}님의 결과</h1>
        <p className="mt-4 text-5xl font-extrabold tabular-nums text-indigo-700">
          {formatNumber(record.score)}
          <span className="text-2xl">점</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">최고 {formatNumber(maxScore(total))}점</p>
      </header>

      <dl className="mt-6 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white p-4 text-center shadow-sm ring-1 ring-slate-200">
          <dt className="text-xs font-semibold text-slate-500">정답 수</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">
            {record.correctCount} / {total}
          </dd>
        </div>
        <div className="rounded-2xl bg-white p-4 text-center shadow-sm ring-1 ring-slate-200">
          <dt className="text-xs font-semibold text-slate-500">소요 시간</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums">{formatDuration(record.totalTimeSec)}</dd>
        </div>
      </dl>

      <SaveStatusMessage />

      <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h2 className="font-bold">카테고리별 정답률</h2>
        <ul className="mt-4 space-y-4">
          {CATEGORY_CODES.filter((code) => record.categoryStats[code]).map((code) => {
            const s = record.categoryStats[code]!;
            const rate = Math.round((s.correct / s.total) * 100);
            return (
              <li key={code}>
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold">{CATEGORY_LABELS[code]}</span>
                  <span className="tabular-nums text-slate-600">
                    {s.correct}/{s.total} · {rate}%
                  </span>
                </div>
                <ProgressBar
                  value={s.correct}
                  max={s.total}
                  label={`${CATEGORY_LABELS[code]} 정답률`}
                  colorClass={rate >= 70 ? 'bg-emerald-500' : rate >= 40 ? 'bg-amber-500' : 'bg-rose-500'}
                />
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="font-bold">
          틀린 문제 <span className="text-slate-500">({wrong.length})</span>
        </h2>
        {wrong.length === 0 ? (
          <p className="mt-3 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">🎉 모두 맞혔어요!</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {wrong.map(({ item, answer }) => (
              <li key={item.question.id}>
                <details className="group rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
                  <summary className="flex cursor-pointer list-none items-start gap-2 p-4 focus-visible:outline-2 focus-visible:outline-indigo-600">
                    <span className="shrink-0 text-rose-600" aria-hidden>
                      {answer.timedOut ? '⏰' : '✗'}
                    </span>
                    <span className="flex-1 text-sm font-semibold leading-snug">{item.question.question}</span>
                    <span className="shrink-0 text-xs text-slate-400 group-open:rotate-180" aria-hidden>
                      ▼
                    </span>
                  </summary>
                  <div className="space-y-2 border-t border-slate-100 px-4 pb-4 pt-3 text-sm">
                    <p className="text-rose-700">
                      <span className="font-bold">✗ 내 답: </span>
                      {answer.selectedIndex === null
                        ? '시간 초과'
                        : `${CHOICE_MARKS[answer.selectedIndex]} ${item.choices[answer.selectedIndex]}`}
                    </p>
                    <p className="text-emerald-700">
                      <span className="font-bold">✓ 정답: </span>
                      {CHOICE_MARKS[item.answerIndex]} {item.choices[item.answerIndex]}
                    </p>
                    <p className="leading-relaxed text-slate-700">
                      <span className="font-bold">해설 </span>
                      {item.question.explanation}
                    </p>
                    <p className="text-xs text-slate-500">
                      {CATEGORY_LABELS[item.question.category]} · {item.question.subtopic} · {item.question.id}
                      {item.question.lawAsOf && ` · ${formatLawAsOf(item.question.lawAsOf)} 법령 기준`}
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-8 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => actions.openRanking(boardOf(record))}
          className="col-span-2 rounded-xl border-2 border-indigo-600 bg-white px-4 py-4 font-bold text-indigo-700 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          🏅 랭킹 보기
        </button>
        <button
          type="button"
          onClick={actions.goHome}
          className="rounded-xl border border-slate-300 bg-white px-4 py-4 font-bold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          처음으로
        </button>
        <button
          type="button"
          onClick={actions.restart}
          className="rounded-xl bg-indigo-600 px-4 py-4 font-bold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          다시 하기
        </button>
      </div>
    </main>
  );
}
