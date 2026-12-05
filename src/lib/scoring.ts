/** 점수 정책 (PRD '점수 및 순위 정책'). 모두 순수 함수다. */

export const QUESTION_TIME_SEC = 30;
export const QUESTIONS_PER_GAME = 20;
export const BASE_POINTS = 100;
export const MAX_TIME_BONUS = 50;
export const STREAK_BONUS = 20;
/** 이 횟수째 연속 정답부터 보너스를 준다. */
export const STREAK_BONUS_FROM = 3;

/** 시간 보너스 = floor(남은 초 × 50 ÷ 30). 남은 초는 0~30으로 자른다. */
export function timeBonus(remainingSec: number): number {
  const clamped = Math.min(Math.max(remainingSec, 0), QUESTION_TIME_SEC);
  return Math.floor((clamped * MAX_TIME_BONUS) / QUESTION_TIME_SEC);
}

/** 경과 시간(ms)으로 남은 초를 구한다. 화면 카운트다운과 같게 올림한다. */
export function remainingSecFromElapsed(elapsedMs: number): number {
  const remainingMs = QUESTION_TIME_SEC * 1000 - elapsedMs;
  return Math.min(Math.max(Math.ceil(remainingMs / 1000), 0), QUESTION_TIME_SEC);
}

export interface AnswerInput {
  correct: boolean;
  remainingSec: number;
}

export interface AnswerScore {
  base: number;
  timeBonus: number;
  streakBonus: number;
  total: number;
  /** 이 문제를 반영한 뒤의 연속 정답 수 */
  streak: number;
}

/** 한 문제의 점수. streakBefore는 이 문제 직전까지의 연속 정답 수다. */
export function scoreAnswer(input: AnswerInput, streakBefore: number): AnswerScore {
  if (!input.correct) {
    return { base: 0, timeBonus: 0, streakBonus: 0, total: 0, streak: 0 };
  }
  const streak = streakBefore + 1;
  const base = BASE_POINTS;
  const bonus = timeBonus(input.remainingSec);
  const streakBonus = streak >= STREAK_BONUS_FROM ? STREAK_BONUS : 0;
  return { base, timeBonus: bonus, streakBonus, total: base + bonus + streakBonus, streak };
}

/** 한 판 전체 점수. */
export function scoreGame(answers: readonly AnswerInput[]): number {
  let streak = 0;
  let total = 0;
  for (const answer of answers) {
    const result = scoreAnswer(answer, streak);
    streak = result.streak;
    total += result.total;
  }
  return total;
}

/** 문제 수에 따른 이론상 최고점. 20문제면 3,360점. */
export function maxScore(questionCount: number = QUESTIONS_PER_GAME): number {
  const streakBonusCount = Math.max(0, questionCount - (STREAK_BONUS_FROM - 1));
  return questionCount * (BASE_POINTS + MAX_TIME_BONUS) + streakBonusCount * STREAK_BONUS;
}
