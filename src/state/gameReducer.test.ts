import { describe, expect, it } from 'vitest';
import { buildQuiz } from '../lib/quizBuilder';
import { seededRng } from '../lib/shuffle';
import { makePool } from '../lib/testFixtures';
import { gameReducer, initialGameState, type GameState } from './gameReducer';

const T0 = 1_000_000;

function startMixed(): GameState {
  const s = gameReducer(initialGameState, { type: 'SET_PLAYER', nickname: ' 분석왕 ', mode: 'MIXED' });
  const quiz = buildQuiz({ mode: 'MIXED', category: null }, makePool(10), seededRng(1));
  return gameReducer(s, { type: 'START_QUIZ', category: null, quiz, now: T0 });
}

describe('gameReducer', () => {
  it('섞인 보기 기준 정답 인덱스로 판정하고 점수를 더한다', () => {
    let s = startMixed();
    const item = s.quiz[0];
    s = gameReducer(s, { type: 'ANSWER', index: 0, selectedIndex: item.answerIndex, now: T0 + 500 });
    expect(s.phase).toBe('feedback');
    expect(s.answers[0]).toMatchObject({ correct: true, remainingSec: 30, points: 150 });
    expect(s.score).toBe(150);
  });

  it('답을 확정한 뒤에는 바꿀 수 없다', () => {
    let s = startMixed();
    const wrongIndex = (s.quiz[0].answerIndex + 1) % 4;
    s = gameReducer(s, { type: 'ANSWER', index: 0, selectedIndex: wrongIndex, now: T0 + 1000 });
    const after = gameReducer(s, { type: 'ANSWER', index: 0, selectedIndex: s.quiz[0].answerIndex, now: T0 + 1500 });
    expect(after).toBe(s);
    expect(s.answers[0].correct).toBe(false);
  });

  it('시간 초과는 오답·0점, 연속 기록 초기화', () => {
    let s = startMixed();
    s = gameReducer(s, { type: 'TIMEOUT', index: 0, now: T0 + 30_000 });
    expect(s.answers[0]).toMatchObject({ correct: false, timedOut: true, selectedIndex: null, points: 0 });
    expect(s.streak).toBe(0);
  });

  it('30초가 지난 뒤 도착한 답은 시간 초과로 처리한다', () => {
    let s = startMixed();
    s = gameReducer(s, { type: 'ANSWER', index: 0, selectedIndex: s.quiz[0].answerIndex, now: T0 + 31_000 });
    expect(s.answers[0]).toMatchObject({ correct: false, timedOut: true, points: 0 });
  });

  it('지난 문제에 대한 늦은 NEXT·TIMEOUT은 무시한다', () => {
    let s = startMixed();
    s = gameReducer(s, { type: 'TIMEOUT', index: 0, now: T0 + 30_000 });
    s = gameReducer(s, { type: 'NEXT', index: 0, now: T0 + 31_000 });
    expect(s.index).toBe(1);
    expect(gameReducer(s, { type: 'NEXT', index: 0, now: T0 + 31_100 })).toBe(s);
    expect(gameReducer(s, { type: 'TIMEOUT', index: 0, now: T0 + 31_100 })).toBe(s);
  });

  it('20문제를 모두 풀면 결과 화면과 기록이 만들어진다', () => {
    let s = startMixed();
    let now = T0;
    for (let i = 0; i < 20; i++) {
      now += 2_000;
      s = gameReducer(s, { type: 'ANSWER', index: i, selectedIndex: s.quiz[i].answerIndex, now });
      s = gameReducer(s, { type: 'NEXT', index: i, now });
    }
    expect(s.screen).toBe('result');
    expect(s.record).toMatchObject({
      nickname: '분석왕',
      mode: 'MIXED',
      category: null,
      correctCount: 20,
      totalTimeSec: 40,
      // 남은 28초 → 보너스 46. 20×146 + 18×20
      score: 20 * 146 + 18 * 20,
      categoryStats: {
        BASIC: { correct: 5, total: 5 },
        VALUATION: { correct: 5, total: 5 },
        FINANCE: { correct: 5, total: 5 },
        LAW_ETHICS: { correct: 5, total: 5 },
      },
    });
  });

  it('나가기(QUIT)하면 진행 기록 없이 시작 화면으로', () => {
    let s = startMixed();
    s = gameReducer(s, { type: 'ANSWER', index: 0, selectedIndex: 0, now: T0 + 1000 });
    s = gameReducer(s, { type: 'QUIT' });
    expect(s).toMatchObject({ screen: 'start', answers: [], score: 0, record: null, nickname: '분석왕' });
  });
});

describe('랭킹 화면 이동', () => {
  it('결과 화면에서 열면 해당 보드로, 닫으면 결과 화면으로', () => {
    let s: GameState = { ...startMixed(), screen: 'result' };
    s = { ...s, record: { nickname: '분석왕', mode: 'MIXED', category: null, score: 0, correctCount: 0, totalTimeSec: 0, categoryStats: {}, createdAt: '' } };
    s = gameReducer(s, { type: 'OPEN_RANKING', board: 'MIXED' });
    expect(s).toMatchObject({ screen: 'ranking', rankingBoard: 'MIXED', rankingFrom: 'result' });
    expect(gameReducer(s, { type: 'OPEN_RANKING', board: 'FINANCE' })).toBe(s); // 이미 랭킹 화면이면 무시
    s = gameReducer(s, { type: 'SELECT_BOARD', board: 'FINANCE' }); // 탭 전환
    expect(s.rankingBoard).toBe('FINANCE');
    s = gameReducer(s, { type: 'CLOSE_RANKING' });
    expect(s.screen).toBe('result');
  });

  it('시작 화면에서 열면 닫을 때 시작 화면으로, 입력한 닉네임을 강조 대상으로', () => {
    let s = gameReducer(initialGameState, { type: 'OPEN_RANKING', board: 'MIXED', nickname: '새내기' });
    expect(s).toMatchObject({ screen: 'ranking', rankingFrom: 'start', nickname: '새내기' });
    s = gameReducer(s, { type: 'CLOSE_RANKING' });
    expect(s.screen).toBe('start');
  });

  it('퀴즈 중에는 랭킹을 열 수 없다', () => {
    const s = startMixed();
    expect(gameReducer(s, { type: 'OPEN_RANKING', board: 'MIXED' })).toBe(s);
  });
});
