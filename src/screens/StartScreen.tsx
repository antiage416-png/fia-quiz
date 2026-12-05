import { useId, useState, type FormEvent } from 'react';
import { SettingsPanel } from '../components/SettingsPanel';
import { questionBank } from '../data/questionBank';
import type { BoardKey } from '../lib/leaderboard';
import { NICKNAME_MAX, validateNickname } from '../lib/nickname';
import { QUESTIONS_PER_GAME } from '../lib/scoring';
import type { GameMode } from '../lib/types';
import { useGame } from '../state/GameContext';

const MODES: { value: GameMode; title: string; description: string }[] = [
  { value: 'CATEGORY', title: '카테고리 모드', description: '한 과목을 골라 집중 학습' },
  { value: 'MIXED', title: '종합 모드', description: '4과목에서 5문제씩, 실전 점검' },
];

export function StartScreen() {
  const { state, actions } = useGame();
  const [nickname, setNickname] = useState(state.nickname);
  const [mode, setMode] = useState<GameMode>(state.mode);
  const [touched, setTouched] = useState(false);
  const inputId = useId();
  const errorId = useId();

  const error = validateNickname(nickname);
  // 직전 판의 보드가 있으면 그 탭을, 없으면 종합 탭을 연다.
  const rankingBoard: BoardKey = state.category ?? 'MIXED';
  const showError = touched && error !== null;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (error) return;
    actions.setPlayer(nickname, mode);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-10">
      <header className="mb-8 text-center">
        <p className="text-sm font-semibold text-indigo-600">금융투자분석사 대비</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">4지선다 퀴즈</h1>
        <p className="mt-2 text-sm text-slate-600">
          한 판 {QUESTIONS_PER_GAME}문제 · 문제당 30초 · 빨리 맞힐수록 보너스
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6">
        <div>
          <label htmlFor={inputId} className="block text-sm font-semibold">
            닉네임
          </label>
          <input
            id={inputId}
            type="text"
            value={nickname}
            maxLength={NICKNAME_MAX + 4}
            autoComplete="nickname"
            placeholder="2~12자, 한글·영문·숫자"
            onChange={(e) => setNickname(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={showError}
            aria-describedby={showError ? errorId : undefined}
            className={`mt-2 w-full rounded-xl border px-4 py-3 text-base outline-none focus:ring-2 ${
              showError ? 'border-rose-500 focus:ring-rose-200' : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
            }`}
          />
          {showError && (
            <p id={errorId} role="alert" className="mt-2 text-sm text-rose-600">
              ⚠ {error}
            </p>
          )}
        </div>

        <fieldset>
          <legend className="text-sm font-semibold">게임 모드</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {MODES.map((m) => {
              const selected = mode === m.value;
              return (
                <label
                  key={m.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-300 ${
                    selected ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="mode"
                    value={m.value}
                    checked={selected}
                    onChange={() => setMode(m.value)}
                    className="mt-1 accent-indigo-600"
                  />
                  <span>
                    <span className="block font-bold">{m.title}</span>
                    <span className="block text-sm text-slate-600">{m.description}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={questionBank.questions.length === 0}
          className="w-full rounded-xl bg-indigo-600 px-4 py-4 text-lg font-bold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:bg-slate-300"
        >
          {mode === 'CATEGORY' ? '카테고리 고르기' : '시작하기'}
        </button>
      </form>

      <button
        type="button"
        onClick={() => actions.openRanking(rankingBoard, error ? undefined : nickname)}
        className="mx-auto mt-4 rounded-xl px-4 py-3 font-semibold text-indigo-700 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
      >
        🏅 랭킹 보기
      </button>

      <div className="mt-6">
        <SettingsPanel />
      </div>
    </main>
  );
}
