import { CATEGORY_CODES, isCategoryCode } from './categories';
import type { CategoryCode, Question } from './types';

export interface ValidationIssue {
  /** 문제 id, 없으면 파일 내 위치 */
  ref: string;
  message: string;
}

const ID_PATTERN = new RegExp(`^(${CATEGORY_CODES.join('|')})-\\d{3}$`);

/** YYYY-MM, 월은 01~12 */
export function isYearMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** 문제 1개의 스키마 오류 목록. 빈 배열이면 유효하다. */
export function validateQuestion(raw: unknown, expectedCategory?: CategoryCode): string[] {
  const errors: string[] = [];
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return ['문제는 객체여야 합니다.'];
  }
  const q = raw as Record<string, unknown>;

  if (!isNonEmptyString(q.id) || !ID_PATTERN.test(q.id)) {
    errors.push('id는 "카테고리코드-3자리숫자" 형식이어야 합니다.');
  }
  if (!isCategoryCode(q.category)) {
    errors.push(`category는 ${CATEGORY_CODES.join(', ')} 중 하나여야 합니다.`);
  } else {
    if (expectedCategory && q.category !== expectedCategory) {
      errors.push(`이 파일의 category는 ${expectedCategory}여야 합니다.`);
    }
    if (typeof q.id === 'string' && !q.id.startsWith(`${q.category}-`)) {
      errors.push('id 접두어가 category와 다릅니다.');
    }
  }
  if (!isNonEmptyString(q.subtopic)) errors.push('subtopic이 비어 있습니다.');
  if (q.difficulty !== 1 && q.difficulty !== 2 && q.difficulty !== 3) {
    errors.push('difficulty는 1, 2, 3 중 하나여야 합니다.');
  }
  if (!isNonEmptyString(q.question)) errors.push('question이 비어 있습니다.');

  if (!Array.isArray(q.choices) || q.choices.length !== 4) {
    errors.push('choices는 정확히 4개여야 합니다.');
  } else if (!q.choices.every(isNonEmptyString)) {
    errors.push('choices의 각 보기는 비어 있지 않은 문자열이어야 합니다.');
  } else if (new Set(q.choices.map((c: string) => c.trim())).size !== 4) {
    errors.push('choices에 중복된 보기가 있습니다.');
  }

  if (typeof q.answerIndex !== 'number' || !Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex > 3) {
    errors.push('answerIndex는 0~3 정수여야 합니다.');
  }
  if (!isNonEmptyString(q.explanation)) errors.push('explanation(해설)은 필수입니다.');
  if (!isNonEmptyString(q.source)) errors.push('source가 비어 있습니다.');
  if (typeof q.reviewed !== 'boolean') errors.push('reviewed는 true/false여야 합니다.');
  if (q.lawAsOf !== undefined && !isYearMonth(q.lawAsOf)) {
    errors.push('lawAsOf는 YYYY-MM 형식이어야 합니다.');
  }

  return errors;
}

export interface QuestionBankResult {
  /** 유효하고 reviewed=true인 문제 (출제 대상) */
  questions: Question[];
  issues: ValidationIssue[];
  /** 유효하지만 검수 전이라 제외된 문제 수 */
  unreviewedCount: number;
}

/**
 * 카테고리별 원본 배열을 검증한다. 스키마 오류·중복 id 문제는 제외하고 issues에 담는다.
 * reviewed=false 문제도 제외한다.
 */
export function buildQuestionBank(sources: Partial<Record<CategoryCode, unknown>>): QuestionBankResult {
  const questions: Question[] = [];
  const issues: ValidationIssue[] = [];
  const ids = new Set<string>();
  let unreviewedCount = 0;

  for (const [category, raw] of Object.entries(sources) as [CategoryCode, unknown][]) {
    if (!Array.isArray(raw)) {
      issues.push({ ref: category, message: '문제 파일은 배열이어야 합니다.' });
      continue;
    }
    raw.forEach((item, index) => {
      const ref =
        typeof item === 'object' && item !== null && typeof (item as { id?: unknown }).id === 'string'
          ? (item as { id: string }).id
          : `${category}[${index}]`;
      const errors = validateQuestion(item, category);
      if (errors.length === 0 && ids.has(ref)) errors.push('id가 중복됩니다.');
      if (errors.length > 0) {
        errors.forEach((message) => issues.push({ ref, message }));
        return;
      }
      ids.add(ref);
      const question = item as Question;
      if (!question.reviewed) {
        unreviewedCount++;
        return;
      }
      questions.push(question);
    });
  }
  return { questions, issues, unreviewedCount };
}
