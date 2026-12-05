import { describe, expect, it } from 'vitest';
import { RAW_QUESTION_SOURCES, questionBank, questionCountByCategory } from '../data/questionBank';
import { CATEGORY_CODES } from './categories';
import { buildQuestionBank, validateQuestion } from './questionSchema';
import { makeQuestion } from './testFixtures';

describe('validateQuestion', () => {
  const valid = makeQuestion('VALUATION', 37);

  it('올바른 문제는 오류가 없다', () => {
    expect(validateQuestion(valid)).toEqual([]);
  });

  it.each([
    ['보기가 3개', { choices: ['a', 'b', 'c'] }],
    ['보기가 5개', { choices: ['a', 'b', 'c', 'd', 'e'] }],
    ['보기 중복', { choices: ['a', 'b', 'b', 'c'] }],
    ['빈 보기', { choices: ['a', '', 'c', 'd'] }],
    ['answerIndex 4', { answerIndex: 4 }],
    ['answerIndex 음수', { answerIndex: -1 }],
    ['answerIndex 소수', { answerIndex: 1.5 }],
    ['difficulty 0', { difficulty: 0 }],
    ['difficulty 문자열', { difficulty: '2' }],
    ['해설 없음', { explanation: '' }],
    ['잘못된 카테고리', { category: 'ETC' }],
    ['id 형식 오류', { id: 'VALUATION-37' }],
    ['id 접두어와 카테고리 불일치', { id: 'BASIC-037' }],
    ['reviewed 누락', { reviewed: undefined }],
    ['문제 비어 있음', { question: '   ' }],
  ])('%s → 오류', (_, override) => {
    expect(validateQuestion({ ...valid, ...override }).length).toBeGreaterThan(0);
  });

  it('객체가 아니면 오류', () => {
    expect(validateQuestion(null)).not.toEqual([]);
    expect(validateQuestion('문제')).not.toEqual([]);
  });

  it('파일의 카테고리와 다른 문제는 오류', () => {
    expect(validateQuestion(valid, 'BASIC').length).toBeGreaterThan(0);
  });
});

describe('buildQuestionBank', () => {
  it('스키마 오류·중복 id·미검수 문제를 제외한다', () => {
    const result = buildQuestionBank({
      BASIC: [
        makeQuestion('BASIC', 1),
        makeQuestion('BASIC', 1), // 중복
        makeQuestion('BASIC', 2, { reviewed: false }),
        { ...makeQuestion('BASIC', 3), choices: ['a', 'b'] },
      ],
    });
    expect(result.questions.map((q) => q.id)).toEqual(['BASIC-001']);
    expect(result.unreviewedCount).toBe(1);
    expect(result.issues.map((i) => i.ref).sort()).toEqual(['BASIC-001', 'BASIC-003']);
  });

  it('파일이 배열이 아니면 오류', () => {
    expect(buildQuestionBank({ BASIC: {} }).issues).toHaveLength(1);
  });
});

describe('실제 문제 데이터 (src/data/questions/*.json)', () => {
  it('스키마 오류가 없다', () => {
    expect(questionBank.issues).toEqual([]);
  });

  it.each(CATEGORY_CODES)('%s: 10문제 이상, 모두 해당 카테고리', (code) => {
    const raw = RAW_QUESTION_SOURCES[code] as unknown[];
    expect(raw.length).toBeGreaterThanOrEqual(10);
    expect(questionCountByCategory[code]).toBeGreaterThanOrEqual(10);
  });

  it('보기 순서에 의존하는 표현("모두 옳다", "①과 ②" 등)이 없다', () => {
    const banned = /모두 옳|모두 틀|위의 것|위 보기|[①②③④]/;
    for (const q of questionBank.questions) {
      for (const choice of q.choices) expect(choice, q.id).not.toMatch(banned);
    }
  });
});
