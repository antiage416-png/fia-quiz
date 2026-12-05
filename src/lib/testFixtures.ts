import type { CategoryCode, Question } from './types';

export function makeQuestion(category: CategoryCode, n: number, overrides: Partial<Question> = {}): Question {
  return {
    id: `${category}-${String(n).padStart(3, '0')}`,
    category,
    subtopic: '테스트',
    difficulty: 1,
    question: `${category} 문제 ${n}`,
    choices: [`정답 ${n}`, `오답A ${n}`, `오답B ${n}`, `오답C ${n}`],
    answerIndex: 0,
    explanation: '해설',
    source: '테스트',
    reviewed: true,
    ...overrides,
  };
}

export function makePool(perCategory: number, categories: CategoryCode[] = ['BASIC', 'VALUATION', 'FINANCE', 'LAW_ETHICS']) {
  return categories.flatMap((c) => Array.from({ length: perCategory }, (_, i) => makeQuestion(c, i + 1)));
}
