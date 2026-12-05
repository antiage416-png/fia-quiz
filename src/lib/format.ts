export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString('ko-KR');
}

export const CHOICE_MARKS = ['①', '②', '③', '④'];

/** 312 → "5:12" (표처럼 좁은 곳용) */
export function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** "2026-12" → "2026년 12월" */
export function formatLawAsOf(yearMonth: string): string {
  const [y, m] = yearMonth.split('-');
  return `${y}년 ${Number(m)}월`;
}
