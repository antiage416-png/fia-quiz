import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { questionBank } from '../data/questionBank';
import type { BoardKey } from '../lib/leaderboard';
import { buildQuiz } from '../lib/quizBuilder';
import type { RecordStore } from '../lib/recordStore';
import { recordStore as defaultRecordStore } from '../lib/recordStoreInstance';
import type { CategoryCode, GameMode, GameRecord } from '../lib/types';
import { gameReducer, initialGameState, type GameState } from './gameReducer';
import { saveRecord } from './saveRecord';

interface GameActions {
  setPlayer(nickname: string, mode: GameMode): void;
  startQuiz(category: CategoryCode | null): void;
  /** 같은 모드·카테고리로 새로 섞어서 다시 시작 */
  restart(): void;
  answer(selectedIndex: number): void;
  timeout(): void;
  next(): void;
  quit(): void;
  goHome(): void;
  retrySave(): void;
  openRanking(board: BoardKey, nickname?: string): void;
  selectBoard(board: BoardKey): void;
  closeRanking(): void;
}

interface GameContextValue {
  state: GameState;
  actions: GameActions;
  store: RecordStore;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children, store = defaultRecordStore }: { children: ReactNode; store?: RecordStore }) {
  const [state, dispatch] = useReducer(gameReducer, initialGameState);

  // 결과 화면에 도착하면 자동 저장. StrictMode에서 이펙트가 두 번 돌아도 한 번만 저장한다.
  const autoSaved = useRef(new WeakSet<GameRecord>());
  useEffect(() => {
    const record = state.record;
    if (!record || state.saveStatus !== 'idle' || autoSaved.current.has(record)) return;
    autoSaved.current.add(record);
    void saveRecord(store, record, dispatch);
  }, [state.record, state.saveStatus, store]);

  const startQuiz = useCallback((category: CategoryCode | null, mode: GameMode) => {
    const quiz = buildQuiz({ mode, category }, questionBank.questions);
    dispatch({ type: 'START_QUIZ', category, quiz, now: Date.now() });
  }, []);

  const actions = useMemo<GameActions>(
    () => ({
      setPlayer(nickname, mode) {
        dispatch({ type: 'SET_PLAYER', nickname, mode });
        if (mode === 'MIXED') startQuiz(null, 'MIXED');
      },
      startQuiz: (category) => startQuiz(category, state.mode),
      restart: () => startQuiz(state.category, state.mode),
      answer: (selectedIndex) => dispatch({ type: 'ANSWER', index: state.index, selectedIndex, now: Date.now() }),
      timeout: () => dispatch({ type: 'TIMEOUT', index: state.index, now: Date.now() }),
      next: () => dispatch({ type: 'NEXT', index: state.index, now: Date.now() }),
      quit: () => dispatch({ type: 'QUIT' }),
      goHome: () => dispatch({ type: 'GO_HOME' }),
      retrySave: () => {
        if (state.record && state.saveStatus === 'failed') void saveRecord(store, state.record, dispatch);
      },
      openRanking: (board, nickname) => dispatch({ type: 'OPEN_RANKING', board, nickname }),
      selectBoard: (board) => dispatch({ type: 'SELECT_BOARD', board }),
      closeRanking: () => dispatch({ type: 'CLOSE_RANKING' }),
    }),
    [startQuiz, store, state.mode, state.category, state.index, state.record, state.saveStatus],
  );

  const value = useMemo(() => ({ state, actions, store }), [state, actions, store]);
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame은 GameProvider 안에서만 쓸 수 있습니다.');
  return ctx;
}
