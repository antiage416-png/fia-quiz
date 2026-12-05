import basic from './questions/basic.json';
import valuation from './questions/valuation.json';
import finance from './questions/finance.json';
import lawEthics from './questions/law_ethics.json';
import { CATEGORY_CODES } from '../lib/categories';
import { buildQuestionBank } from '../lib/questionSchema';
import type { CategoryCode } from '../lib/types';

/** 카테고리별 원본 JSON. 문제를 추가할 때는 해당 파일만 고치면 된다. */
export const RAW_QUESTION_SOURCES: Record<CategoryCode, unknown> = {
  BASIC: basic,
  VALUATION: valuation,
  FINANCE: finance,
  LAW_ETHICS: lawEthics,
};

/** 검증을 통과하고 reviewed=true인 문제만 담긴 문제은행 */
export const questionBank = buildQuestionBank(RAW_QUESTION_SOURCES);

if (questionBank.issues.length > 0) {
  console.error('[문제 데이터] 스키마 오류로 제외된 문제가 있습니다.', questionBank.issues);
}

export const questionCountByCategory: Record<CategoryCode, number> = Object.fromEntries(
  CATEGORY_CODES.map((code) => [code, questionBank.questions.filter((q) => q.category === code).length]),
) as Record<CategoryCode, number>;
