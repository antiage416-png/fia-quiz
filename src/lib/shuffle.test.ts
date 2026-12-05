import { describe, expect, it } from 'vitest';
import { isCorrect, seededRng, shuffle, toQuizItem } from './shuffle';
import { makeQuestion } from './testFixtures';

describe('shuffle', () => {
  it('원본을 바꾸지 않고 같은 원소를 모두 유지한다', () => {
    const original = [1, 2, 3, 4, 5, 6, 7, 8];
    const result = shuffle(original, seededRng(1));
    expect(original).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...result].sort((a, b) => a - b)).toEqual(original);
  });
});

describe('toQuizItem (보기 섞기 후 정답 판정)', () => {
  it('원래 정답 위치가 어디든, 섞은 뒤 answerIndex가 가리키는 보기는 원래 정답 문장이다', () => {
    for (let answerIndex = 0; answerIndex < 4; answerIndex++) {
      const choices: [string, string, string, string] = ['가', '나', '다', '라'];
      const q = makeQuestion('BASIC', 1, { choices, answerIndex });
      for (let seed = 0; seed < 200; seed++) {
        const item = toQuizItem(q, seededRng(seed));
        expect(item.choices).toHaveLength(4);
        expect([...item.choices].sort()).toEqual([...choices].sort());
        expect(item.choices[item.answerIndex]).toBe(choices[answerIndex]);
        expect(isCorrect(item, item.answerIndex)).toBe(true);
        for (let i = 0; i < 4; i++) {
          if (i !== item.answerIndex) expect(isCorrect(item, i)).toBe(false);
        }
        expect(isCorrect(item, null)).toBe(false);
      }
    }
  });

  it('보기 순서가 실제로 바뀐다 (정답 위치가 여러 곳에 나타남)', () => {
    const q = makeQuestion('BASIC', 1);
    const positions = new Set(Array.from({ length: 100 }, (_, seed) => toQuizItem(q, seededRng(seed)).answerIndex));
    expect(positions.size).toBe(4);
  });
});
