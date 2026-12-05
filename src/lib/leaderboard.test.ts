import { describe, expect, it } from 'vitest';
import { boardOf, buildLeaderboard, compareEntries, periodStart, weekStartSeoul } from './leaderboard';
import type { GameRecord } from './types';

const base = { score: 2000, correctCount: 15, totalTimeSec: 300, createdAt: '2026-12-05T01:00:00.000Z' };

function rec(nickname: string, over: Partial<GameRecord> = {}): GameRecord {
  return {
    nickname,
    mode: 'MIXED',
    category: null,
    score: base.score,
    correctCount: base.correctCount,
    totalTimeSec: base.totalTimeSec,
    categoryStats: {},
    createdAt: base.createdAt,
    ...over,
  };
}

describe('compareEntries (동점 처리)', () => {
  it('점수가 높으면 앞선다', () => {
    expect(compareEntries({ ...base, score: 2100 }, base)).toBeLessThan(0);
  });
  it('점수가 같으면 정답 수가 많은 쪽이 앞선다', () => {
    expect(compareEntries({ ...base, correctCount: 16 }, base)).toBeLessThan(0);
  });
  it('점수·정답 수가 같으면 소요 시간이 짧은 쪽이 앞선다', () => {
    expect(compareEntries({ ...base, totalTimeSec: 299 }, base)).toBeLessThan(0);
  });
  it('모두 같으면 먼저 기록한 쪽이 앞선다', () => {
    expect(compareEntries({ ...base, createdAt: '2026-12-05T00:59:59.000Z' }, base)).toBeLessThan(0);
  });
  it('완전히 같으면 0', () => {
    expect(compareEntries(base, { ...base })).toBe(0);
  });
  it('우선순위: 점수가 높으면 정답 수·시간이 불리해도 앞선다', () => {
    expect(compareEntries({ ...base, score: 2001, correctCount: 1, totalTimeSec: 600 }, base)).toBeLessThan(0);
  });
  it('시간대 표기가 달라도 실제 시각으로 비교한다', () => {
    // 09:59 KST = 00:59 UTC → base(01:00 UTC)보다 먼저
    expect(compareEntries({ ...base, createdAt: '2026-12-05T09:59:00+09:00' }, base)).toBeLessThan(0);
  });
});

describe('buildLeaderboard', () => {
  it('정렬 규칙대로 1위부터 순위를 매긴다', () => {
    const board = buildLeaderboard(
      [
        rec('시간느림', { totalTimeSec: 400 }),
        rec('점수최고', { score: 2500 }),
        rec('정답많음', { correctCount: 16 }),
        rec('늦게기록', { createdAt: '2026-12-05T02:00:00.000Z' }),
        rec('먼저기록'),
      ],
      'MIXED',
    );
    expect(board.map((e) => [e.rank, e.nickname])).toEqual([
      [1, '점수최고'],
      [2, '정답많음'],
      [3, '먼저기록'],
      [4, '늦게기록'],
      [5, '시간느림'],
    ]);
  });

  it('같은 닉네임은 최고 기록 1건만 남긴다', () => {
    const board = buildLeaderboard(
      [rec('분석왕', { score: 1000 }), rec('분석왕', { score: 3000 }), rec('분석왕', { score: 3000, totalTimeSec: 100 }), rec('다른사람')],
      'MIXED',
    );
    expect(board).toHaveLength(2);
    expect(board[0]).toMatchObject({ nickname: '분석왕', score: 3000, totalTimeSec: 100, rank: 1 });
  });

  it('보드(모드+카테고리)별로 따로 집계한다', () => {
    const records = [
      rec('종합러'),
      rec('가치러', { mode: 'CATEGORY', category: 'VALUATION' }),
      rec('법규러', { mode: 'CATEGORY', category: 'LAW_ETHICS' }),
    ];
    expect(buildLeaderboard(records, 'MIXED').map((e) => e.nickname)).toEqual(['종합러']);
    expect(buildLeaderboard(records, 'VALUATION').map((e) => e.nickname)).toEqual(['가치러']);
    expect(buildLeaderboard(records, 'FINANCE')).toEqual([]);
  });

  it('boardOf: 종합은 MIXED, 카테고리 모드는 카테고리 코드', () => {
    expect(boardOf({ mode: 'MIXED', category: null })).toBe('MIXED');
    expect(boardOf({ mode: 'CATEGORY', category: 'BASIC' })).toBe('BASIC');
  });
});

describe('weekStartSeoul (Asia/Seoul 월요일 00:00)', () => {
  const iso = (d: Date) => d.toISOString();
  it('주 중간이면 그 주 월요일 00:00 KST (= 일요일 15:00 UTC)', () => {
    // 2026-12-05(토) 13:00 KST
    expect(iso(weekStartSeoul(new Date('2026-12-05T04:00:00Z')))).toBe('2026-11-29T15:00:00.000Z');
  });
  it('월요일 00:00 KST 정각은 새 주의 시작', () => {
    expect(iso(weekStartSeoul(new Date('2026-11-29T15:00:00Z')))).toBe('2026-11-29T15:00:00.000Z');
  });
  it('일요일 23:59 KST는 아직 지난주', () => {
    expect(iso(weekStartSeoul(new Date('2026-11-29T14:59:59Z')))).toBe('2026-11-22T15:00:00.000Z');
  });
  it('UTC로는 일요일이지만 KST로는 월요일인 시각', () => {
    // 2026-11-29(일) 20:00 UTC = 2026-11-30(월) 05:00 KST
    expect(iso(weekStartSeoul(new Date('2026-11-29T20:00:00Z')))).toBe('2026-11-29T15:00:00.000Z');
  });
  it('연도를 넘는 주', () => {
    // 2027-01-01(금) 10:00 KST → 2026-12-28(월)
    expect(iso(weekStartSeoul(new Date('2027-01-01T01:00:00Z')))).toBe('2026-12-27T15:00:00.000Z');
  });
});

describe('buildLeaderboard 기간 필터', () => {
  const since = new Date('2026-11-29T15:00:00Z');
  const records = [
    rec('지난주최고', { score: 3000, createdAt: '2026-11-29T14:59:59Z' }),
    rec('이번주', { score: 2000, createdAt: '2026-11-29T15:00:00Z' }),
    rec('둘다', { score: 2900, createdAt: '2026-11-25T00:00:00Z' }),
    rec('둘다', { score: 1500, createdAt: '2026-12-01T00:00:00Z' }),
  ];
  it('since 이후 기록만 세고, 그 안에서 닉네임별 최고 기록으로 순위를 매긴다', () => {
    expect(buildLeaderboard(records, 'MIXED', since).map((e) => [e.rank, e.nickname, e.score])).toEqual([
      [1, '이번주', 2000],
      [2, '둘다', 1500],
    ]);
  });
  it('since가 없으면 전체 기간', () => {
    expect(buildLeaderboard(records, 'MIXED').map((e) => e.nickname)).toEqual(['지난주최고', '둘다', '이번주']);
  });
});

describe('periodStart', () => {
  it('전체 기간은 null', () => {
    expect(periodStart('ALL', new Date())).toBeNull();
    expect(periodStart('WEEK', new Date('2026-12-05T04:00:00Z'))?.toISOString()).toBe('2026-11-29T15:00:00.000Z');
  });
});
