import type { BoardKey } from '../lib/leaderboard';
import type { SaveErrorReason } from '../lib/recordStore';
import { remainingSecFromElapsed, scoreAnswer, QUESTION_TIME_SEC } from '../lib/scoring';
import { isCorrect } from '../lib/shuffle';
import type { AnswerRecord, CategoryCode, CategoryStats, GameMode, GameRecord, QuizItem } from '../lib/types';

export type Screen = 'start' | 'category' | 'quiz' | 'result' | 'ranking';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed';
export type QuizPhase = 'answering' | 'feedback';

export interface GameState {
  screen: Screen;
  nickname: string;
  mode: GameMode;
  category: CategoryCode | null;
  quiz: QuizItem[];
  index: number;
  phase: QuizPhase;
  /** 현재 문제를 보여 준 시각(ms). 남은 시간 계산 기준 */
  questionStartedAt: number;
  answers: AnswerRecord[];
  score: number;
  streak: number;
  /** 완료한 판의 기록. 결과 화면에 도착하면 저장한다. */
  record: GameRecord | null;
  saveStatus: SaveStatus;
  saveError: SaveErrorReason | null;
  rankingBoard: BoardKey;
  /** 랭킹 화면에서 '돌아가기'로 갈 화면 */
  rankingFrom: 'start' | 'result';
}

/**
 * 시각(now)은 항상 액션으로 받는다. 리듀서를 순수 함수로 유지해 테스트하기 위해서다.
 * ANSWER·TIMEOUT·NEXT는 index를 함께 받아, 늦게 도착한 중복 액션(타이머·키보드·클릭 겹침)을 무시한다.
 */
export type GameAction =
  | { type: 'SET_PLAYER'; nickname: string; mode: GameMode }
  | { type: 'START_QUIZ'; category: CategoryCode | null; quiz: QuizItem[]; now: number }
  | { type: 'ANSWER'; index: number; selectedIndex: number; now: number }
  | { type: 'TIMEOUT'; index: number; now: number }
  | { type: 'NEXT'; index: number; now: number }
  | { type: 'QUIT' }
  | { type: 'GO_HOME' }
  // 저장 액션은 대상 기록을 함께 받아, 그사이 새 판을 시작했으면 무시한다.
  | { type: 'SAVE_START'; record: GameRecord }
  | { type: 'SAVE_SUCCESS'; record: GameRecord }
  | { type: 'SAVE_FAILURE'; record: GameRecord; reason: SaveErrorReason }
  | { type: 'OPEN_RANKING'; board: BoardKey; nickname?: string }
  | { type: 'SELECT_BOARD'; board: BoardKey }
  | { type: 'CLOSE_RANKING' };

export const initialGameState: GameState = {
  screen: 'start',
  nickname: '',
  mode: 'MIXED',
  category: null,
  quiz: [],
  index: 0,
  phase: 'answering',
  questionStartedAt: 0,
  answers: [],
  score: 0,
  streak: 0,
  record: null,
  saveStatus: 'idle',
  saveError: null,
  rankingBoard: 'MIXED',
  rankingFrom: 'start',
};

function resolveAnswer(state: GameState, selectedIndex: number | null, now: number): GameState {
  const item = state.quiz[state.index];
  const elapsedMs = Math.max(0, now - state.questionStartedAt);
  const remainingSec = remainingSecFromElapsed(elapsedMs);
  const timedOut = selectedIndex === null || elapsedMs >= QUESTION_TIME_SEC * 1000;
  const correct = !timedOut && isCorrect(item, selectedIndex);
  const result = scoreAnswer({ correct, remainingSec }, state.streak);

  const answer: AnswerRecord = {
    questionId: item.question.id,
    category: item.question.category,
    selectedIndex: timedOut ? null : selectedIndex,
    correct,
    timedOut,
    remainingSec: timedOut ? 0 : remainingSec,
    elapsedMs: Math.min(elapsedMs, QUESTION_TIME_SEC * 1000),
    points: result.total,
  };
  return {
    ...state,
    phase: 'feedback',
    answers: [...state.answers, answer],
    score: state.score + result.total,
    streak: result.streak,
  };
}

export function buildCategoryStats(answers: readonly AnswerRecord[]): CategoryStats {
  const stats: CategoryStats = {};
  for (const a of answers) {
    const s = stats[a.category] ?? { correct: 0, total: 0 };
    s.total += 1;
    if (a.correct) s.correct += 1;
    stats[a.category] = s;
  }
  return stats;
}

export function buildRecord(state: GameState, now: number): GameRecord {
  const totalMs = state.answers.reduce((sum, a) => sum + a.elapsedMs, 0);
  return {
    nickname: state.nickname,
    mode: state.mode,
    category: state.mode === 'CATEGORY' ? state.category : null,
    score: state.score,
    correctCount: state.answers.filter((a) => a.correct).length,
    totalTimeSec: Math.round(totalMs / 1000),
    categoryStats: buildCategoryStats(state.answers),
    createdAt: new Date(now).toISOString(),
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'SET_PLAYER':
      return {
        ...initialGameState,
        nickname: action.nickname.trim(),
        mode: action.mode,
        // 종합 모드는 이어서 START_QUIZ가 quiz 화면으로 옮긴다.
        screen: action.mode === 'CATEGORY' ? 'category' : 'start',
      };

    case 'START_QUIZ':
      if (action.quiz.length === 0) return state;
      return {
        ...state,
        screen: 'quiz',
        category: action.category,
        quiz: action.quiz,
        index: 0,
        phase: 'answering',
        questionStartedAt: action.now,
        answers: [],
        score: 0,
        streak: 0,
        record: null,
        saveStatus: 'idle',
        saveError: null,
      };

    case 'ANSWER':
      if (state.screen !== 'quiz' || state.phase !== 'answering' || action.index !== state.index) return state;
      if (action.selectedIndex < 0 || action.selectedIndex >= state.quiz[state.index].choices.length) return state;
      return resolveAnswer(state, action.selectedIndex, action.now);

    case 'TIMEOUT':
      if (state.screen !== 'quiz' || state.phase !== 'answering' || action.index !== state.index) return state;
      return resolveAnswer(state, null, action.now);

    case 'NEXT': {
      if (state.screen !== 'quiz' || state.phase !== 'feedback' || action.index !== state.index) return state;
      const nextIndex = state.index + 1;
      if (nextIndex >= state.quiz.length) {
        return { ...state, screen: 'result', record: buildRecord(state, action.now), saveStatus: 'idle', saveError: null };
      }
      return { ...state, index: nextIndex, phase: 'answering', questionStartedAt: action.now };
    }

    case 'QUIT':
      // 중도 이탈: 진행 기록을 버리고 시작 화면으로 (닉네임은 유지)
      return { ...initialGameState, nickname: state.nickname, mode: state.mode };

    case 'GO_HOME':
      return { ...initialGameState, nickname: state.nickname, mode: state.mode };

    case 'SAVE_START':
      if (action.record !== state.record) return state;
      return { ...state, saveStatus: 'saving', saveError: null };

    case 'SAVE_SUCCESS':
      if (action.record !== state.record) return state;
      return { ...state, saveStatus: 'saved', saveError: null };

    case 'SAVE_FAILURE':
      if (action.record !== state.record) return state;
      return { ...state, saveStatus: 'failed', saveError: action.reason };

    case 'OPEN_RANKING':
      if (state.screen !== 'start' && state.screen !== 'result') return state;
      return {
        ...state,
        screen: 'ranking',
        rankingBoard: action.board,
        rankingFrom: state.screen,
        nickname: action.nickname?.trim() || state.nickname,
      };

    case 'SELECT_BOARD':
      if (state.screen !== 'ranking') return state;
      return { ...state, rankingBoard: action.board };

    case 'CLOSE_RANKING':
      if (state.screen !== 'ranking') return state;
      return { ...state, screen: state.rankingFrom === 'result' && state.record ? 'result' : 'start' };
  }
}
