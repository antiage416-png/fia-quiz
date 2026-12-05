import { STREAK_BONUS_FROM } from './scoring';

/** 콤보 효과는 연속 정답 보너스가 붙기 시작하는 시점(3연속)부터 보여 준다. */
export const COMBO_FROM = STREAK_BONUS_FROM;

export function isCombo(streak: number): boolean {
  return streak >= COMBO_FROM;
}

/** 콤보 문구. 콤보가 아니면 null */
export function comboMessage(streak: number): string | null {
  if (!isCombo(streak)) return null;
  if (streak >= 10) return `${streak}연속! 완벽해요`;
  if (streak >= 5) return `${streak}연속! 불붙었어요`;
  return `${streak}연속 정답!`;
}

/**
 * 효과음 음높이(Hz). 3음 상승 아르페지오이며, 콤보가 길수록 반음씩 올라간다(최대 7반음).
 * C5-E5-G5 기준.
 */
export function comboTones(streak: number): number[] {
  const step = Math.min(Math.max(streak - COMBO_FROM, 0), 7);
  const ratio = 2 ** (step / 12);
  return [523.25, 659.25, 783.99].map((f) => Math.round(f * ratio * 100) / 100);
}
