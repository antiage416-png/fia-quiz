export type CategoryCode = 'BASIC' | 'VALUATION' | 'FINANCE' | 'LAW_ETHICS';
export type GameMode = 'CATEGORY' | 'MIXED';
export type Difficulty = 1 | 2 | 3;

/** 문제 원본. answerIndex는 섞기 전 choices 기준이다. */
export interface Question {
  id: string;
  category: CategoryCode;
  subtopic: string;
  difficulty: Difficulty;
  question: string;
  choices: [string, string, string, string];
  answerIndex: number;
  explanation: string;
  source: string;
  reviewed: boolean;
  /** 기준 법령 시점(YYYY-MM). LAW_ETHICS 문제는 필수(검증 스크립트에서 검사), 나머지는 선택 */
  lawAsOf?: string;
}

/** 한 판에 출제되는 문제. 보기는 섞인 순서이고 answerIndex도 섞인 순서 기준이다. */
export interface QuizItem {
  question: Question;
  choices: string[];
  answerIndex: number;
}

export interface AnswerRecord {
  questionId: string;
  category: CategoryCode;
  /** 섞인 보기 기준 인덱스. 시간 초과면 null. */
  selectedIndex: number | null;
  correct: boolean;
  timedOut: boolean;
  remainingSec: number;
  elapsedMs: number;
  points: number;
}

export type CategoryStats = Partial<Record<CategoryCode, { correct: number; total: number }>>;

/** 완료한 한 판의 기록. 2단계에서 Supabase 테이블 행과 1:1로 대응한다. */
export interface GameRecord {
  nickname: string;
  mode: GameMode;
  category: CategoryCode | null;
  score: number;
  correctCount: number;
  totalTimeSec: number;
  categoryStats: CategoryStats;
  createdAt: string;
}
