import { describe, expect, it } from 'vitest';
import { maxScore, remainingSecFromElapsed, scoreAnswer, scoreGame, timeBonus } from './scoring';

describe('timeBonus', () => {
  it('30초 남으면 최대 50점', () => {
    expect(timeBonus(30)).toBe(50);
  });
  it('0초 남으면 0점', () => {
    expect(timeBonus(0)).toBe(0);
  });
  it('소수점은 버린다: 29초 → floor(29×50/30) = 48', () => {
    expect(timeBonus(29)).toBe(48);
    expect(timeBonus(1)).toBe(1);
    expect(timeBonus(15)).toBe(25);
  });
  it('범위 밖 값은 0~30으로 자른다', () => {
    expect(timeBonus(45)).toBe(50);
    expect(timeBonus(-3)).toBe(0);
  });
});

describe('remainingSecFromElapsed', () => {
  it('바로 답하면 30초, 30초 이후면 0초', () => {
    expect(remainingSecFromElapsed(0)).toBe(30);
    expect(remainingSecFromElapsed(30_000)).toBe(0);
    expect(remainingSecFromElapsed(45_000)).toBe(0);
  });
  it('화면 카운트다운처럼 올림한다', () => {
    expect(remainingSecFromElapsed(300)).toBe(30);
    expect(remainingSecFromElapsed(1_000)).toBe(29);
    expect(remainingSecFromElapsed(29_999)).toBe(1);
  });
});

describe('scoreAnswer', () => {
  it('오답·시간 초과는 0점이고 연속 기록이 초기화된다', () => {
    expect(scoreAnswer({ correct: false, remainingSec: 30 }, 5)).toEqual({
      base: 0,
      timeBonus: 0,
      streakBonus: 0,
      total: 0,
      streak: 0,
    });
  });
  it('1·2번째 연속 정답에는 연속 보너스가 없고 3번째부터 +20', () => {
    expect(scoreAnswer({ correct: true, remainingSec: 0 }, 0).streakBonus).toBe(0);
    expect(scoreAnswer({ correct: true, remainingSec: 0 }, 1).streakBonus).toBe(0);
    expect(scoreAnswer({ correct: true, remainingSec: 0 }, 2)).toMatchObject({ streakBonus: 20, total: 120, streak: 3 });
  });
});

describe('scoreGame', () => {
  const perfect = { correct: true, remainingSec: 30 };
  const wrong = { correct: false, remainingSec: 30 };

  it('20문제 모두 30초 남기고 맞히면 3,360점 (만점)', () => {
    expect(scoreGame(Array(20).fill(perfect))).toBe(3360);
    expect(maxScore(20)).toBe(3360);
    expect(maxScore()).toBe(3360);
  });

  it('오답이 나오면 연속 보너스가 다시 3번째 정답부터 붙는다', () => {
    // 정답 3개(150,150,170) → 오답(0) → 정답 3개(150,150,170)
    const answers = [perfect, perfect, perfect, wrong, perfect, perfect, perfect];
    expect(scoreGame(answers)).toBe(470 + 0 + 470);
  });

  it('오답 감점은 없다', () => {
    expect(scoreGame([wrong, wrong, wrong])).toBe(0);
  });

  it('문제 수가 적은 판의 최고점', () => {
    expect(maxScore(10)).toBe(10 * 150 + 8 * 20);
    expect(maxScore(2)).toBe(300);
    expect(maxScore(0)).toBe(0);
  });
});
