import type { CategoryCode } from './types';

export const CATEGORY_CODES: readonly CategoryCode[] = ['BASIC', 'VALUATION', 'FINANCE', 'LAW_ETHICS'];

export const CATEGORY_LABELS: Record<CategoryCode, string> = {
  BASIC: '증권분석기초',
  VALUATION: '가치평가론',
  FINANCE: '재무분석론',
  LAW_ETHICS: '증권법규 및 직무윤리',
};

export const CATEGORY_DESCRIPTIONS: Record<CategoryCode, string> = {
  BASIC: '계량분석 · 증권경제 · 포트폴리오 관리',
  VALUATION: '주식 · 채권 · 파생상품 · 파생결합증권',
  FINANCE: '재무제표 · 재무비율 · 기업가치평가',
  LAW_ETHICS: '자본시장법 · 회사법 · 직무윤리',
};

export function isCategoryCode(value: unknown): value is CategoryCode {
  return typeof value === 'string' && (CATEGORY_CODES as readonly string[]).includes(value);
}
