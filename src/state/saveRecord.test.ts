import { describe, expect, it, vi } from 'vitest';
import type { RecordStore } from '../lib/recordStore';
import { SupabaseRecordStore, type RpcClient } from '../lib/supabaseRecordStore';
import type { GameRecord } from '../lib/types';
import { gameReducer, initialGameState, type GameAction, type GameState } from './gameReducer';
import { saveRecord } from './saveRecord';

const record: GameRecord = {
  nickname: '분석왕',
  mode: 'CATEGORY',
  category: 'FINANCE',
  score: 1100,
  correctCount: 8,
  totalTimeSec: 150,
  categoryStats: { FINANCE: { correct: 8, total: 10 } },
  createdAt: '2026-12-05T04:20:00.000Z',
};

/** 결과 화면에 막 도착한 상태 */
const resultState: GameState = { ...initialGameState, screen: 'result', nickname: '분석왕', record };

/** 리듀서를 실제로 돌리는 dispatch */
function harness(initial: GameState) {
  let state = initial;
  const history: GameState['saveStatus'][] = [];
  const dispatch = (action: GameAction) => {
    state = gameReducer(state, action);
    history.push(state.saveStatus);
  };
  return { dispatch, get state() { return state; }, history };
}

function mockSupabase(...results: { error: { message: string } | null }[]) {
  const rpc = vi.fn<RpcClient['rpc']>();
  for (const r of results) rpc.mockResolvedValueOnce({ data: null, ...r });
  return { rpc, store: new SupabaseRecordStore({ rpc }, 'device', () => 'game-id') };
}

describe('saveRecord 흐름 (Supabase 목)', () => {
  it('성공: saving → saved', async () => {
    const { store } = mockSupabase({ error: null });
    const h = harness(resultState);
    await saveRecord(store, record, h.dispatch);
    expect(h.history).toEqual(['saving', 'saved']);
    expect(h.state.screen).toBe('result');
  });

  it('실패 후 다시 시도해 성공: 결과 화면은 그대로이고 같은 id로 재전송', async () => {
    const { rpc, store } = mockSupabase({ error: { message: 'Failed to fetch' } }, { error: null });
    const h = harness(resultState);

    await saveRecord(store, record, h.dispatch);
    expect(h.state).toMatchObject({ screen: 'result', saveStatus: 'failed', saveError: 'network', record });

    await saveRecord(store, record, h.dispatch); // '다시 시도' 버튼
    expect(h.state).toMatchObject({ screen: 'result', saveStatus: 'saved', saveError: null });
    expect(h.history).toEqual(['saving', 'failed', 'saving', 'saved']);
    expect(rpc.mock.calls.map(([, a]) => a.p_id)).toEqual(['game-id', 'game-id']);
  });

  it('10초 제한에 걸리면 rate_limited 실패로 표시', async () => {
    const { store } = mockSupabase({ error: { message: 'RATE_LIMITED: 10초 후 다시 시도하세요' } });
    const h = harness(resultState);
    await saveRecord(store, record, h.dispatch);
    expect(h.state).toMatchObject({ saveStatus: 'failed', saveError: 'rate_limited' });
  });

  it('저장 도중 새 판을 시작하면 늦게 온 결과는 무시한다', async () => {
    let resolveSave!: () => void;
    const slowStore: RecordStore = {
      kind: 'remote',
      save: () => new Promise<void>((r) => (resolveSave = r)),
      getLeaderboard: async () => [],
      getPlayerRank: async () => null,
    };
    const h = harness(resultState);
    const pending = saveRecord(slowStore, record, h.dispatch);
    h.dispatch({ type: 'GO_HOME' });
    resolveSave();
    await pending;
    expect(h.state).toMatchObject({ screen: 'start', record: null, saveStatus: 'idle' });
  });
});
