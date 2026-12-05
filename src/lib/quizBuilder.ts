import { CATEGORY_CODES } from './categories';
import { QUESTIONS_PER_GAME } from './scoring';
import { shuffle, toQuizItem, type Rng } from './shuffle';
import type { CategoryCode, GameMode, Question, QuizItem } from './types';

export const MIXED_PER_CATEGORY = QUESTIONS_PER_GAME / CATEGORY_CODES.length; // 5

export interface QuizConfig {
  mode: GameMode;
  /** CATEGORY 모드에서 필수, MIXED 모드에서는 null */
  category: CategoryCode | null;
}

function pick(pool: readonly Question[], count: number, rng: Rng): Question[] {
  return shuffle(pool, rng).slice(0, Math.min(count, pool.length));
}

/**
 * 한 판 문제를 만든다. 검수 안 된 문제는 제외하고, 같은 판 안에서 같은 id는 한 번만 나온다.
 * - CATEGORY: 선택 카테고리에서 min(20, 보유 수)
 * - MIXED: 카테고리별 min(5, 보유 수)씩, 전체 순서를 다시 섞음
 */
export function buildQuiz(config: QuizConfig, questions: readonly Question[], rng: Rng = Math.random): QuizItem[] {
  const seen = new Set<string>();
  const pool = questions.filter((q) => {
    if (!q.reviewed || seen.has(q.id)) return false;
    seen.add(q.id);
    return true;
  });

  let picked: Question[];
  if (config.mode === 'CATEGORY') {
    if (!config.category) throw new Error('카테고리 모드에는 category가 필요합니다.');
    const category = config.category;
    picked = pick(
      pool.filter((q) => q.category === category),
      QUESTIONS_PER_GAME,
      rng,
    );
  } else {
    picked = shuffle(
      CATEGORY_CODES.flatMap((code) =>
        pick(
          pool.filter((q) => q.category === code),
          MIXED_PER_CATEGORY,
          rng,
        ),
      ),
      rng,
    );
  }
  return picked.map((q) => toQuizItem(q, rng));
}

/** 카테고리 모드에서 실제 출제될 문제 수 */
export function questionCountFor(available: number): number {
  return Math.min(QUESTIONS_PER_GAME, available);
}
