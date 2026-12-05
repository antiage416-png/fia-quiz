import type { BoardKey, LeaderboardEntry, RankingPeriod } from './leaderboard';
import { assertValidRecord, SaveError, type RecordStore } from './recordStore';
import type { GameRecord } from './types';
import { randomUUID } from './uuid';

/** supabase-js 클라이언트 중 이 저장소가 쓰는 부분. 테스트에서는 이 인터페이스를 목으로 만든다. */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

interface LeaderboardRow {
  rank: number;
  nickname: string;
  score: number;
  correct_count: number;
  total_time_sec: number;
  created_at: string;
}

function toEntry(row: LeaderboardRow): LeaderboardEntry {
  return {
    rank: Number(row.rank),
    nickname: row.nickname,
    score: row.score,
    correctCount: row.correct_count,
    totalTimeSec: row.total_time_sec,
    createdAt: row.created_at,
  };
}

function periodArg(period: RankingPeriod): { p_period?: RankingPeriod } {
  return period === 'ALL' ? {} : { p_period: period };
}

/** submit_score가 던지는 오류 메시지 접두어로 실패 종류를 나눈다. */
function classifyError(message: string): SaveError {
  if (message.includes('RATE_LIMITED')) return new SaveError('rate_limited', message);
  if (message.includes('INVALID_RECORD')) return new SaveError('invalid', message);
  return new SaveError('network', message);
}

export class SupabaseRecordStore implements RecordStore {
  readonly kind = 'remote' as const;
  /** 판(기록 객체)마다 한 번 만든 id. 재시도할 때 같은 id를 보내 서버가 중복 저장하지 않게 한다. */
  private readonly recordIds = new WeakMap<GameRecord, string>();

  constructor(
    private readonly client: RpcClient,
    private readonly deviceId: string,
    private readonly newId: () => string = randomUUID,
  ) {}

  async save(record: GameRecord): Promise<void> {
    assertValidRecord(record);
    let id = this.recordIds.get(record);
    if (!id) {
      id = this.newId();
      this.recordIds.set(record, id);
    }

    let result: Awaited<ReturnType<RpcClient['rpc']>>;
    try {
      result = await this.client.rpc('submit_score', {
        p_id: id,
        p_device_id: this.deviceId,
        p_nickname: record.nickname,
        p_mode: record.mode,
        p_category: record.category,
        p_score: record.score,
        p_correct_count: record.correctCount,
        p_total_time_sec: record.totalTimeSec,
        p_category_stats: record.categoryStats,
      });
    } catch (err) {
      throw new SaveError('network', err instanceof Error ? err.message : String(err));
    }
    if (result.error) throw classifyError(result.error.message);
  }

  /**
   * 이번 주 범위는 서버 시계(Asia/Seoul)로 계산한다. 기기 시계가 틀려도 결과가 같다.
   * 전체 기간이면 p_period를 보내지 않는다 → 기간 마이그레이션(20261205140000) 적용 전 DB에서도 동작한다.
   */
  async getLeaderboard(board: BoardKey, limit = 10, period: RankingPeriod = 'ALL'): Promise<LeaderboardEntry[]> {
    const rows = await this.call<LeaderboardRow[]>('get_leaderboard', { p_board: board, p_limit: limit, ...periodArg(period) });
    return rows.map(toEntry);
  }

  async getPlayerRank(board: BoardKey, nickname: string, period: RankingPeriod = 'ALL'): Promise<LeaderboardEntry | null> {
    const rows = await this.call<LeaderboardRow[]>('get_player_rank', {
      p_board: board,
      p_nickname: nickname,
      ...periodArg(period),
    });
    return rows.length > 0 ? toEntry(rows[0]) : null;
  }

  private async call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.rpc(fn, args);
    if (error) throw new Error(error.message);
    return (data ?? []) as T;
  }
}
