import { describe, expect, it } from 'vitest';
import { assertValidRecord, LocalStorageRecordStore, MemoryRecordStore, scoreRangeFor } from './recordStore';
import type { GameRecord } from './types';

function fakeStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

const record: GameRecord = {
  nickname: '분석왕',
  mode: 'CATEGORY',
  category: 'VALUATION',
  score: 1200,
  correctCount: 8,
  totalTimeSec: 120,
  categoryStats: { VALUATION: { correct: 8, total: 10 } },
  createdAt: '2026-12-05T04:20:00.000Z',
};

describe('assertValidRecord (서버 submit_score와 같은 규칙)', () => {
  it('정상 기록은 통과', () => {
    expect(() => assertValidRecord(record)).not.toThrow();
  });
  it('점수 범위: 정답 c개면 100c ~ 150c + 20·max(c−2, 0)', () => {
    expect(scoreRangeFor(20)).toEqual({ min: 2000, max: 3360 });
    expect(scoreRangeFor(0)).toEqual({ min: 0, max: 0 });
    expect(() => assertValidRecord({ ...record, score: 1321 })).toThrow();
    expect(() => assertValidRecord({ ...record, score: 799 })).toThrow();
  });
  it.each([
    ['종합 모드인데 카테고리 있음', { mode: 'MIXED' as const }],
    ['정답 수와 통계 불일치', { correctCount: 7, score: 800 }],
    ['소요 시간 초과', { totalTimeSec: 301 }],
    ['다른 카테고리 통계', { categoryStats: { BASIC: { correct: 8, total: 10 } } }],
    ['출제 수 21', { categoryStats: { VALUATION: { correct: 8, total: 21 } } }],
  ])('%s → 거부', (_, over) => {
    expect(() => assertValidRecord({ ...record, ...over })).toThrow();
  });
});

describe('LocalStorageRecordStore', () => {
  it('저장한 기록을 다시 읽는다', async () => {
    const store = new LocalStorageRecordStore(fakeStorage());
    await store.save(record);
    await store.save({ ...record, score: 900 });
    expect((await store.list()).map((r) => r.score)).toEqual([1200, 900]);
  });

  it('최고점을 넘는 기록은 거부한다', async () => {
    const store = new LocalStorageRecordStore(fakeStorage());
    await expect(store.save({ ...record, score: 3360 })).rejects.toThrow();
    expect(await store.list()).toEqual([]);
  });

  it('저장 데이터가 깨져 있으면 빈 목록', async () => {
    const storage = fakeStorage();
    storage.setItem('fia-quiz:records:v1', '{not json');
    expect(await new LocalStorageRecordStore(storage).list()).toEqual([]);
  });

  it('오프라인 랭킹: 닉네임별 최고 기록으로 순위와 내 순위를 낸다', async () => {
    const store = new LocalStorageRecordStore(fakeStorage());
    await store.save(record);
    await store.save({ ...record, score: 1300 });
    await store.save({ ...record, nickname: '경쟁자', score: 1250 });
    const top = await store.getLeaderboard('VALUATION');
    expect(top.map((e) => [e.rank, e.nickname, e.score])).toEqual([
      [1, '분석왕', 1300],
      [2, '경쟁자', 1250],
    ]);
    expect(await store.getPlayerRank('VALUATION', '경쟁자')).toMatchObject({ rank: 2 });
    expect(await store.getPlayerRank('MIXED', '경쟁자')).toBeNull();
  });
});

describe('로컬 저장소 기간 필터', () => {
  it("'이번 주'는 주입한 현재 시각 기준 월요일 00:00 KST 이후 기록만 보여 준다", async () => {
    const now = () => new Date('2026-12-05T04:00:00Z');
    const store = new MemoryRecordStore(now);
    const stats = { BASIC: { correct: 1, total: 1 } };
    const r = (nickname: string, createdAt: string) => ({
      nickname,
      mode: 'CATEGORY' as const,
      category: 'BASIC' as const,
      score: 150,
      correctCount: 1,
      totalTimeSec: 10,
      categoryStats: stats,
      createdAt,
    });
    await store.save(r('지난주', '2026-11-29T14:00:00Z'));
    await store.save(r('이번주', '2026-11-30T01:00:00Z'));
    expect((await store.getLeaderboard('BASIC', 10, 'WEEK')).map((e) => e.nickname)).toEqual(['이번주']);
    expect(await store.getLeaderboard('BASIC', 10, 'ALL')).toHaveLength(2);
    expect(await store.getPlayerRank('BASIC', '지난주', 'WEEK')).toBeNull();
  });
});
