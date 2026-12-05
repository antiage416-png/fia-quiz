import { describe, expect, it } from 'vitest';
import { buildQuiz, questionCountFor } from './quizBuilder';
import { seededRng } from './shuffle';
import { makePool, makeQuestion } from './testFixtures';

const ids = (quiz: ReturnType<typeof buildQuiz>) => quiz.map((item) => item.question.id);

describe('buildQuiz', () => {
  it('카테고리 모드: 보유 문제가 많으면 20문제, 같은 판 안에서 중복 없음', () => {
    const pool = makePool(100);
    for (let seed = 0; seed < 50; seed++) {
      const quiz = buildQuiz({ mode: 'CATEGORY', category: 'VALUATION' }, pool, seededRng(seed));
      expect(quiz).toHaveLength(20);
      expect(new Set(ids(quiz)).size).toBe(20);
      expect(quiz.every((item) => item.question.category === 'VALUATION')).toBe(true);
    }
  });

  it('카테고리 모드: 샘플이 10문제뿐이면 10문제만 출제', () => {
    const quiz = buildQuiz({ mode: 'CATEGORY', category: 'BASIC' }, makePool(10), seededRng(3));
    expect(quiz).toHaveLength(10);
    expect(new Set(ids(quiz)).size).toBe(10);
    expect(questionCountFor(10)).toBe(10);
    expect(questionCountFor(100)).toBe(20);
  });

  it('종합 모드: 카테고리별 5문제씩 20문제, 중복 없음', () => {
    const pool = makePool(10);
    for (let seed = 0; seed < 50; seed++) {
      const quiz = buildQuiz({ mode: 'MIXED', category: null }, pool, seededRng(seed));
      expect(quiz).toHaveLength(20);
      expect(new Set(ids(quiz)).size).toBe(20);
      for (const code of ['BASIC', 'VALUATION', 'FINANCE', 'LAW_ETHICS']) {
        expect(quiz.filter((item) => item.question.category === code)).toHaveLength(5);
      }
    }
  });

  it('종합 모드: 문제 순서가 카테고리별로 뭉치지 않고 섞인다', () => {
    const quiz = buildQuiz({ mode: 'MIXED', category: null }, makePool(10), seededRng(7));
    const firstFive = quiz.slice(0, 5).map((item) => item.question.category);
    expect(new Set(firstFive).size).toBeGreaterThan(1);
  });

  it('reviewed=false 문제는 출제하지 않는다', () => {
    const pool = [
      ...Array.from({ length: 5 }, (_, i) => makeQuestion('FINANCE', i + 1)),
      ...Array.from({ length: 5 }, (_, i) => makeQuestion('FINANCE', i + 6, { reviewed: false })),
    ];
    const quiz = buildQuiz({ mode: 'CATEGORY', category: 'FINANCE' }, pool, seededRng(1));
    expect(quiz).toHaveLength(5);
    expect(quiz.every((item) => item.question.reviewed)).toBe(true);
  });

  it('입력에 같은 id가 섞여 있어도 한 판에 한 번만 나온다', () => {
    const q = makeQuestion('BASIC', 1);
    const quiz = buildQuiz({ mode: 'CATEGORY', category: 'BASIC' }, [q, { ...q }, makeQuestion('BASIC', 2)], seededRng(1));
    expect(ids(quiz).sort()).toEqual(['BASIC-001', 'BASIC-002']);
  });

  it('카테고리 모드에 category가 없으면 오류', () => {
    expect(() => buildQuiz({ mode: 'CATEGORY', category: null }, makePool(5))).toThrow();
  });
});
