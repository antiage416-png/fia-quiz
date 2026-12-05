import type { Question, QuizItem } from './types';

/** [0, 1) 난수 함수. 테스트에서 시드 고정용으로 주입한다. */
export type Rng = () => number;

/** Fisher–Yates. 원본을 바꾸지 않고 새 배열을 반환한다. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** 보기 순서를 섞고, 섞인 순서 기준의 정답 인덱스를 다시 계산한다. */
export function toQuizItem(question: Question, rng: Rng = Math.random): QuizItem {
  const order = shuffle([0, 1, 2, 3], rng);
  return {
    question,
    choices: order.map((original) => question.choices[original]),
    answerIndex: order.indexOf(question.answerIndex),
  };
}

export function isCorrect(item: QuizItem, selectedIndex: number | null): boolean {
  return selectedIndex !== null && selectedIndex === item.answerIndex;
}

/** 재현 가능한 난수 (mulberry32). 테스트용. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
