import { describe, expect, it, vi } from 'vitest';
import { SaveError } from './recordStore';
import { SupabaseRecordStore, type RpcClient } from './supabaseRecordStore';
import type { GameRecord } from './types';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';

const record: GameRecord = {
  nickname: '분석왕',
  mode: 'MIXED',
  category: null,
  score: 1500,
  correctCount: 10,
  totalTimeSec: 200,
  categoryStats: {
    BASIC: { correct: 3, total: 5 },
    VALUATION: { correct: 2, total: 5 },
    FINANCE: { correct: 2, total: 5 },
    LAW_ETHICS: { correct: 3, total: 5 },
  },
  createdAt: '2026-12-05T04:20:00.000Z',
};

type RpcResult = Awaited<ReturnType<RpcClient['rpc']>>;
const ok = (data: unknown = null): RpcResult => ({ data, error: null });
const fail = (message: string): RpcResult => ({ data: null, error: { message } });

function setup(...responses: (RpcResult | Error)[]) {
  const rpc = vi.fn<RpcClient['rpc']>();
  for (const r of responses) {
    if (r instanceof Error) rpc.mockRejectedValueOnce(r);
    else rpc.mockResolvedValueOnce(r);
  }
  let n = 0;
  const store = new SupabaseRecordStore({ rpc }, DEVICE_ID, () => `id-${++n}`);
  return { rpc, store };
}

describe('SupabaseRecordStore.save', () => {
  it('성공: submit_score에 기록과 device_id를 넘긴다', async () => {
    const { rpc, store } = setup(ok('id-1'));
    await expect(store.save(record)).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith('submit_score', {
      p_id: 'id-1',
      p_device_id: DEVICE_ID,
      p_nickname: '분석왕',
      p_mode: 'MIXED',
      p_category: null,
      p_score: 1500,
      p_correct_count: 10,
      p_total_time_sec: 200,
      p_category_stats: record.categoryStats,
    });
  });

  it('실패(서버 오류 응답): 재시도 가능한 network 오류', async () => {
    const { store } = setup(fail('TypeError: Failed to fetch'));
    const err = await store.save(record).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SaveError);
    expect(err).toMatchObject({ reason: 'network', retryable: true });
  });

  it('실패(요청 자체가 예외, 예: 시간 초과): network 오류', async () => {
    const { store } = setup(new Error('The operation was aborted due to timeout'));
    await expect(store.save(record)).rejects.toMatchObject({ reason: 'network' });
  });

  it('10초 제한: RATE_LIMITED → rate_limited, 재시도 가능', async () => {
    const { store } = setup(fail('RATE_LIMITED: 10초 후 다시 시도하세요'));
    await expect(store.save(record)).rejects.toMatchObject({ reason: 'rate_limited', retryable: true });
  });

  it('서버 검증 실패: INVALID_RECORD → invalid, 재시도 불가', async () => {
    const { store } = setup(fail('INVALID_RECORD: 점수가 허용 범위를 벗어났습니다'));
    await expect(store.save(record)).rejects.toMatchObject({ reason: 'invalid', retryable: false });
  });

  it('재시도: 실패 후 다시 저장하면 같은 id로 보내 서버가 중복 저장하지 않게 한다', async () => {
    const { rpc, store } = setup(fail('Failed to fetch'), ok('id-1'));
    await expect(store.save(record)).rejects.toBeInstanceOf(SaveError);
    await expect(store.save(record)).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledTimes(2);
    const ids = rpc.mock.calls.map(([, args]) => args.p_id);
    expect(ids).toEqual(['id-1', 'id-1']);
  });

  it('다른 판은 다른 id를 쓴다', async () => {
    const { rpc, store } = setup(ok(), ok());
    await store.save(record);
    await store.save({ ...record });
    expect(rpc.mock.calls.map(([, args]) => args.p_id)).toEqual(['id-1', 'id-2']);
  });

  it('클라이언트 검증에서 걸리면 서버를 부르지 않는다', async () => {
    const { rpc, store } = setup();
    await expect(store.save({ ...record, score: 3360 })).rejects.toMatchObject({ reason: 'invalid' });
    await expect(store.save({ ...record, category: 'BASIC' })).rejects.toMatchObject({ reason: 'invalid' });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('SupabaseRecordStore 랭킹 조회', () => {
  const row = {
    rank: 12,
    nickname: '분석왕',
    score: 2480,
    correct_count: 17,
    total_time_sec: 312,
    created_at: '2026-12-05T04:20:00+00:00',
  };

  it('get_leaderboard 결과를 화면용 필드로 바꾼다', async () => {
    const { rpc, store } = setup(ok([row]));
    await expect(store.getLeaderboard('VALUATION')).resolves.toEqual([
      { rank: 12, nickname: '분석왕', score: 2480, correctCount: 17, totalTimeSec: 312, createdAt: row.created_at },
    ]);
    expect(rpc).toHaveBeenCalledWith('get_leaderboard', { p_board: 'VALUATION', p_limit: 10 });
  });

  it('get_player_rank: 기록이 없으면 null', async () => {
    const { rpc, store } = setup(ok([]));
    await expect(store.getPlayerRank('MIXED', '새내기')).resolves.toBeNull();
    expect(rpc).toHaveBeenCalledWith('get_player_rank', { p_board: 'MIXED', p_nickname: '새내기' });
  });

  it('이번 주는 p_period로 넘기고, 전체는 생략한다(마이그레이션 전 DB 호환)', async () => {
    const { rpc, store } = setup(ok([]), ok([]));
    await store.getLeaderboard('BASIC', 10, 'WEEK');
    await store.getPlayerRank('BASIC', '분석왕', 'WEEK');
    expect(rpc).toHaveBeenCalledWith('get_leaderboard', { p_board: 'BASIC', p_limit: 10, p_period: 'WEEK' });
    expect(rpc).toHaveBeenCalledWith('get_player_rank', { p_board: 'BASIC', p_nickname: '분석왕', p_period: 'WEEK' });
  });

  it('조회 오류는 예외로 올린다 (화면에서 오류 상태 표시)', async () => {
    const { store } = setup(fail('permission denied'));
    await expect(store.getLeaderboard('MIXED')).rejects.toThrow('permission denied');
  });
});
