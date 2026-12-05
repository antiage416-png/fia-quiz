import { CATEGORY_CODES } from './categories';
import { buildLeaderboard, periodStart, type BoardKey, type LeaderboardEntry, type RankingPeriod } from './leaderboard';
import { BASE_POINTS, MAX_TIME_BONUS, QUESTION_TIME_SEC, QUESTIONS_PER_GAME, STREAK_BONUS, STREAK_BONUS_FROM } from './scoring';
import type { GameRecord } from './types';

/**
 * 기록 저장소. 화면 코드는 이 인터페이스만 쓴다.
 * - SupabaseRecordStore (supabaseRecordStore.ts): 온라인 랭킹
 * - LocalStorageRecordStore: Supabase 환경변수가 없을 때 쓰는 오프라인 대체
 */
export interface RecordStore {
  readonly kind: 'remote' | 'local';
  save(record: GameRecord): Promise<void>;
  getLeaderboard(board: BoardKey, limit?: number, period?: RankingPeriod): Promise<LeaderboardEntry[]>;
  /** 해당 보드·기간에서 닉네임의 순위. 기록이 없으면 null */
  getPlayerRank(board: BoardKey, nickname: string, period?: RankingPeriod): Promise<LeaderboardEntry | null>;
}

export type SaveErrorReason = 'invalid' | 'rate_limited' | 'network';

export class SaveError extends Error {
  readonly reason: SaveErrorReason;

  constructor(reason: SaveErrorReason, message: string) {
    super(message);
    this.name = 'SaveError';
    this.reason = reason;
  }

  /** 다시 시도하면 성공할 수 있는 오류인가 */
  get retryable(): boolean {
    return this.reason !== 'invalid';
  }
}

export function toSaveError(err: unknown): SaveError {
  if (err instanceof SaveError) return err;
  return new SaveError('network', err instanceof Error ? err.message : String(err));
}

/** 정답 수로 가능한 점수 범위. DB의 submit_score 검사와 같은 규칙이다. */
export function scoreRangeFor(correctCount: number): { min: number; max: number } {
  const streakCount = Math.max(0, correctCount - (STREAK_BONUS_FROM - 1));
  return {
    min: correctCount * BASE_POINTS,
    max: correctCount * (BASE_POINTS + MAX_TIME_BONUS) + streakCount * STREAK_BONUS,
  };
}

/** 저장 전 검사 (PRD 부정 방지). 서버도 같은 검사를 다시 한다. */
export function assertValidRecord(record: GameRecord): void {
  const fail = (message: string) => {
    throw new SaveError('invalid', message);
  };
  if ((record.mode === 'MIXED') !== (record.category === null)) fail('모드와 카테고리가 맞지 않습니다.');

  let total = 0;
  let correct = 0;
  for (const [code, s] of Object.entries(record.categoryStats)) {
    if (!(CATEGORY_CODES as readonly string[]).includes(code) || !s) fail('카테고리별 통계가 올바르지 않습니다.');
    if (record.mode === 'CATEGORY' && code !== record.category) fail('카테고리별 통계가 올바르지 않습니다.');
    if (!Number.isInteger(s!.total) || !Number.isInteger(s!.correct) || s!.total < 1 || s!.correct < 0 || s!.correct > s!.total) {
      fail('카테고리별 통계가 올바르지 않습니다.');
    }
    total += s!.total;
    correct += s!.correct;
  }
  if (total < 1 || total > QUESTIONS_PER_GAME) fail('출제 수가 올바르지 않습니다.');
  if (record.correctCount !== correct) fail('정답 수가 카테고리별 통계와 다릅니다.');
  if (record.totalTimeSec < 0 || record.totalTimeSec > total * QUESTION_TIME_SEC) fail('소요 시간이 올바르지 않습니다.');
  const { min, max } = scoreRangeFor(record.correctCount);
  if (record.score < min || record.score > max) fail(`점수가 허용 범위를 벗어났습니다: ${record.score}`);
}

export const LOCAL_STORAGE_KEY = 'fia-quiz:records:v1';

export class LocalStorageRecordStore implements RecordStore {
  readonly kind = 'local' as const;

  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'>,
    private readonly key: string = LOCAL_STORAGE_KEY,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(): Promise<GameRecord[]> {
    const raw = this.storage.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as GameRecord[]) : [];
    } catch {
      return [];
    }
  }

  async save(record: GameRecord): Promise<void> {
    assertValidRecord(record);
    const records = await this.list();
    records.push(record);
    try {
      this.storage.setItem(this.key, JSON.stringify(records));
    } catch (err) {
      throw toSaveError(err);
    }
  }

  async getLeaderboard(board: BoardKey, limit = 10, period: RankingPeriod = 'ALL'): Promise<LeaderboardEntry[]> {
    return buildLeaderboard(await this.list(), board, periodStart(period, this.now())).slice(0, limit);
  }

  async getPlayerRank(board: BoardKey, nickname: string, period: RankingPeriod = 'ALL'): Promise<LeaderboardEntry | null> {
    const entries = buildLeaderboard(await this.list(), board, periodStart(period, this.now()));
    return entries.find((e) => e.nickname === nickname) ?? null;
  }
}

/** localStorage를 못 쓰는 환경용 메모리 저장소 */
export class MemoryRecordStore implements RecordStore {
  readonly kind = 'local' as const;
  private records: GameRecord[] = [];

  constructor(private readonly now: () => Date = () => new Date()) {}

  async save(record: GameRecord): Promise<void> {
    assertValidRecord(record);
    this.records.push(record);
  }

  async getLeaderboard(board: BoardKey, limit = 10, period: RankingPeriod = 'ALL'): Promise<LeaderboardEntry[]> {
    return buildLeaderboard(this.records, board, periodStart(period, this.now())).slice(0, limit);
  }

  async getPlayerRank(board: BoardKey, nickname: string, period: RankingPeriod = 'ALL'): Promise<LeaderboardEntry | null> {
    const entries = buildLeaderboard(this.records, board, periodStart(period, this.now()));
    return entries.find((e) => e.nickname === nickname) ?? null;
  }
}

export function createLocalRecordStore(): RecordStore {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return new LocalStorageRecordStore(window.localStorage);
    }
  } catch {
    // 사파리 프라이빗 모드 등에서 localStorage 접근이 막힐 수 있다.
  }
  return new MemoryRecordStore();
}
