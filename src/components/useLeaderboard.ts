import { useCallback, useEffect, useState } from 'react';
import type { BoardKey, LeaderboardEntry, RankingPeriod } from '../lib/leaderboard';
import type { RecordStore } from '../lib/recordStore';

export type LeaderboardState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; top: LeaderboardEntry[]; me: LeaderboardEntry | null };

export const TOP_N = 10;

/** 보드·기간의 상위 10명과 내 순위를 함께 불러온다. refreshKey가 바뀌면 다시 불러온다. */
export function useLeaderboard(
  store: RecordStore,
  board: BoardKey,
  period: RankingPeriod,
  nickname: string,
  refreshKey: unknown,
) {
  const [state, setState] = useState<LeaderboardState>({ status: 'loading' });
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    Promise.all([
      store.getLeaderboard(board, TOP_N, period),
      nickname ? store.getPlayerRank(board, nickname, period) : Promise.resolve(null),
    ]).then(
      ([top, me]) => {
        if (!cancelled) setState({ status: 'ready', top, me });
      },
      (err: unknown) => {
        console.error('[랭킹 조회 실패]', err);
        if (!cancelled) setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
      },
    );
    // 탭을 빠르게 바꿀 때 늦게 도착한 이전 탭 응답을 버린다.
    return () => {
      cancelled = true;
    };
  }, [store, board, period, nickname, refreshKey, reloadCount]);

  return { state, reload };
}
