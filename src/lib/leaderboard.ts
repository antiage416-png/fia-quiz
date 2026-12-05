import { CATEGORY_CODES, CATEGORY_LABELS } from './categories';
import type { CategoryCode, GameRecord } from './types';

/** 랭킹 보드: 종합 1개 + 카테고리 4개 */
export type BoardKey = 'MIXED' | CategoryCode;

export const BOARD_KEYS: readonly BoardKey[] = ['MIXED', ...CATEGORY_CODES];

export const BOARD_LABELS: Record<BoardKey, string> = { MIXED: '종합', ...CATEGORY_LABELS };

export function boardOf(record: Pick<GameRecord, 'mode' | 'category'>): BoardKey {
  return record.mode === 'MIXED' || !record.category ? 'MIXED' : record.category;
}

/** 랭킹 기간: 전체 또는 이번 주(Asia/Seoul 월요일 00:00부터) */
export type RankingPeriod = 'ALL' | 'WEEK';

export const RANKING_PERIODS: readonly RankingPeriod[] = ['ALL', 'WEEK'];

export const PERIOD_LABELS: Record<RankingPeriod, string> = { ALL: '전체', WEEK: '이번 주' };

/** 한국 표준시는 서머타임이 없어 UTC+9로 고정이다. */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * now가 속한 주의 시작 시각 (Asia/Seoul 기준 월요일 00:00)을 UTC Date로 돌려준다.
 * DB의 public.week_start_seoul()과 같은 규칙이다.
 */
export function weekStartSeoul(now: Date): Date {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const daysSinceMonday = (kst.getUTCDay() + 6) % 7;
  const kstMidnight = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
  return new Date(kstMidnight - daysSinceMonday * DAY_MS - KST_OFFSET_MS);
}

/** 기간의 시작 시각. 전체 기간이면 null */
export function periodStart(period: RankingPeriod, now: Date): Date | null {
  return period === 'WEEK' ? weekStartSeoul(now) : null;
}

export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  score: number;
  correctCount: number;
  totalTimeSec: number;
  createdAt: string;
}

type Rankable = Pick<LeaderboardEntry, 'score' | 'correctCount' | 'totalTimeSec' | 'createdAt'>;

/**
 * 순위 비교 (PRD 순위 규칙). 음수면 a가 앞선다.
 * 점수 내림차순 → 정답 수 내림차순 → 소요 시간 오름차순 → 기록 시각 오름차순.
 * DB의 leaderboard view와 같은 규칙이어야 한다 (supabase/migrations 참고).
 */
export function compareEntries(a: Rankable, b: Rankable): number {
  return (
    b.score - a.score ||
    b.correctCount - a.correctCount ||
    a.totalTimeSec - b.totalTimeSec ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt)
  );
}

/**
 * 기록 목록으로 한 보드의 전체 순위를 만든다. 닉네임마다 최고 기록 1건만 남긴다.
 * since가 있으면 그 시각 이후(포함) 기록만 센다.
 */
export function buildLeaderboard(
  records: readonly GameRecord[],
  board: BoardKey,
  since: Date | null = null,
): LeaderboardEntry[] {
  const best = new Map<string, Omit<LeaderboardEntry, 'rank'>>();
  for (const r of records) {
    if (boardOf(r) !== board) continue;
    if (since && Date.parse(r.createdAt) < since.getTime()) continue;
    const entry = {
      nickname: r.nickname,
      score: r.score,
      correctCount: r.correctCount,
      totalTimeSec: r.totalTimeSec,
      createdAt: r.createdAt,
    };
    const current = best.get(r.nickname);
    if (!current || compareEntries(entry, current) < 0) best.set(r.nickname, entry);
  }
  return [...best.values()].sort(compareEntries).map((entry, i) => ({ ...entry, rank: i + 1 }));
}
