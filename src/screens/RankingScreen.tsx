import { useRef, useState, type KeyboardEvent } from 'react';
import { SaveStatusMessage } from '../components/SaveStatusMessage';
import { TOP_N, useLeaderboard } from '../components/useLeaderboard';
import { formatClock, formatNumber } from '../lib/format';
import {
  BOARD_KEYS,
  BOARD_LABELS,
  PERIOD_LABELS,
  RANKING_PERIODS,
  type LeaderboardEntry,
  type RankingPeriod,
} from '../lib/leaderboard';
import { useGame } from '../state/GameContext';

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

export function RankingScreen() {
  const { state, actions, store } = useGame();
  const board = state.rankingBoard;
  const nickname = state.nickname;
  const fromResult = state.rankingFrom === 'result' && state.record !== null;

  // 기간 필터는 이 화면 안에서만 쓰는 표시 옵션이라 게임 상태(리듀서)에 넣지 않는다.
  const [period, setPeriod] = useState<RankingPeriod>('ALL');
  // 저장이 끝나면 방금 기록이 반영되도록 다시 불러온다.
  const { state: lb, reload } = useLeaderboard(store, board, period, nickname, state.saveStatus === 'saved');
  const scopeLabel = period === 'WEEK' ? `${BOARD_LABELS[board]} · 이번 주` : BOARD_LABELS[board];

  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  function onTabKeyDown(e: KeyboardEvent, index: number) {
    const last = BOARD_KEYS.length - 1;
    const target =
      e.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : e.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (target === null) return;
    e.preventDefault();
    actions.selectBoard(BOARD_KEYS[target]);
    tabRefs.current[target]?.focus();
  }

  const meOutsideTop = lb.status === 'ready' && lb.me !== null && lb.me.rank > TOP_N ? lb.me : null;
  const meMissing = lb.status === 'ready' && nickname !== '' && lb.me === null;

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={actions.closeRanking}
          className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-200"
        >
          ← {fromResult ? '결과로' : '처음으로'}
        </button>
        {nickname && <span className="text-sm text-slate-500">{nickname}님</span>}
      </div>

      <h1 className="text-2xl font-extrabold">🏅 랭킹</h1>
      <p className="mt-1 text-xs text-slate-500">
        닉네임별 최고 기록 · 동점이면 정답 수 → 소요 시간 → 먼저 기록한 순
        {period === 'WEEK' && ' · 이번 주는 월요일 00:00(한국 시간)부터'}
      </p>
      {store.kind === 'local' && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          오프라인 모드: 온라인 랭킹 설정이 없어 이 기기의 기록만 보여 줍니다.
        </p>
      )}
      {fromResult && <SaveStatusMessage />}

      {/* 기간 선택 */}
      <fieldset className="mt-4">
        <legend className="sr-only">기간</legend>
        <div className="inline-flex rounded-xl bg-slate-200 p-1">
          {RANKING_PERIODS.map((p) => (
            <label
              key={p}
              className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-indigo-600 ${
                period === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <input
                type="radio"
                name="ranking-period"
                value={p}
                checked={period === p}
                onChange={() => setPeriod(p)}
                className="sr-only"
              />
              {PERIOD_LABELS[p]}
            </label>
          ))}
        </div>
      </fieldset>

      {/* 보드 탭 */}
      <div
        role="tablist"
        aria-label="랭킹 보드"
        className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]"
      >
        {BOARD_KEYS.map((key, i) => {
          const selected = key === board;
          return (
            <button
              key={key}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${key}`}
              aria-selected={selected}
              aria-controls="ranking-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => actions.selectBoard(key)}
              onKeyDown={(e) => onTabKeyDown(e, i)}
              className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
                selected ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              {BOARD_LABELS[key]}
            </button>
          );
        })}
      </div>

      <section
        id="ranking-panel"
        role="tabpanel"
        aria-labelledby={`tab-${board}`}
        aria-busy={lb.status === 'loading'}
        className="mt-3 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200"
      >
        {lb.status === 'loading' && <LoadingRows />}

        {lb.status === 'error' && (
          <div className="p-8 text-center">
            <p className="font-semibold text-rose-700">⚠ 랭킹을 불러오지 못했어요.</p>
            <p className="mt-1 text-xs text-slate-500">네트워크 상태를 확인하고 다시 시도해 주세요.</p>
            <button
              type="button"
              onClick={reload}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
            >
              다시 불러오기
            </button>
          </div>
        )}

        {lb.status === 'ready' && lb.top.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-3xl" aria-hidden>
              🏁
            </p>
            <p className="mt-2 font-semibold">{period === 'WEEK' ? '이번 주 기록이 아직 없어요.' : '아직 기록이 없어요.'}</p>
            <p className="mt-1 text-sm text-slate-500">{scopeLabel} 보드의 첫 기록을 남겨 보세요!</p>
          </div>
        )}

        {lb.status === 'ready' && lb.top.length > 0 && (
          <RankingTable entries={lb.top} nickname={nickname} caption={`${scopeLabel} 상위 ${TOP_N}명`} />
        )}
      </section>

      {meOutsideTop && (
        <section className="mt-3 rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          <h2 className="px-4 pt-3 text-xs font-bold text-slate-500">내 순위</h2>
          <RankingTable entries={[meOutsideTop]} nickname={nickname} caption="내 순위" hideHeader />
        </section>
      )}
      {meMissing && (
        <p className="mt-3 text-center text-xs text-slate-500">{nickname}님은 {period === 'WEEK' ? '이번 주 ' : ''}이 보드에 아직 기록이 없어요.</p>
      )}

      <div className={`mt-8 grid gap-3 ${fromResult ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {fromResult ? (
          <>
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
          </>
        ) : (
          <button
            type="button"
            onClick={actions.goHome}
            className="rounded-xl bg-indigo-600 px-4 py-4 font-bold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            처음으로
          </button>
        )}
      </div>
    </main>
  );
}

function RankingTable({
  entries,
  nickname,
  caption,
  hideHeader = false,
}: {
  entries: LeaderboardEntry[];
  nickname: string;
  caption: string;
  hideHeader?: boolean;
}) {
  return (
    <table className="w-full table-fixed text-sm">
      <caption className="sr-only">{caption}</caption>
      <colgroup>
        <col className="w-12" />
        <col />
        <col className="w-20" />
        <col className="w-12" />
        <col className="w-14" />
      </colgroup>
      <thead className={hideHeader ? 'sr-only' : 'border-b border-slate-100 text-xs text-slate-500'}>
        <tr>
          <th scope="col" className="py-2.5 pl-3 text-left font-semibold">순위</th>
          <th scope="col" className="py-2.5 text-left font-semibold">닉네임</th>
          <th scope="col" className="py-2.5 text-right font-semibold">점수</th>
          <th scope="col" className="py-2.5 text-right font-semibold">정답</th>
          <th scope="col" className="py-2.5 pr-3 text-right font-semibold">시간</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((e) => {
          const mine = nickname !== '' && e.nickname === nickname;
          return (
            <tr
              key={`${e.rank}-${e.nickname}`}
              aria-current={mine ? 'true' : undefined}
              className={`border-b border-slate-100 last:border-0 ${mine ? 'bg-indigo-50 font-bold text-indigo-900' : ''}`}
            >
              <td className="py-3 pl-3 tabular-nums">
                {MEDALS[e.rank] ? (
                  <span>
                    <span aria-hidden>{MEDALS[e.rank]}</span>
                    <span className="sr-only">{e.rank}위</span>
                  </span>
                ) : (
                  e.rank
                )}
              </td>
              <td className="truncate py-3">
                {e.nickname}
                {mine && (
                  <span className="ml-1.5 rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">나</span>
                )}
              </td>
              <td className="py-3 text-right tabular-nums">{formatNumber(e.score)}</td>
              <td className="py-3 text-right tabular-nums">{e.correctCount}</td>
              <td className="py-3 pr-3 text-right tabular-nums">{formatClock(e.totalTimeSec)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function LoadingRows() {
  return (
    <div className="p-3" aria-label="랭킹 불러오는 중">
      <p className="sr-only">랭킹을 불러오는 중입니다.</p>
      <ul className="space-y-2" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <li key={i} className="h-9 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </ul>
    </div>
  );
}
