import { useEffect, useRef, useState } from 'react';
import { ComboBurst } from '../components/ComboBurst';
import { playComboSound } from '../components/comboSound';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProgressBar } from '../components/ProgressBar';
import { useCountdown } from '../components/useCountdown';
import { CATEGORY_LABELS } from '../lib/categories';
import { isCombo } from '../lib/combo';
import { CHOICE_MARKS, formatLawAsOf, formatNumber } from '../lib/format';
import { BASE_POINTS, QUESTION_TIME_SEC, timeBonus } from '../lib/scoring';
import type { AnswerRecord } from '../lib/types';
import { useGame } from '../state/GameContext';
import { useSettings } from '../state/SettingsContext';

const DIFFICULTY_LABELS = { 1: '하', 2: '중', 3: '상' } as const;

type ChoiceState = 'idle' | 'correct' | 'wrong' | 'dimmed';

const CHOICE_STYLES: Record<ChoiceState, string> = {
  idle: 'border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50 active:bg-indigo-100',
  correct: 'border-emerald-600 bg-emerald-50 text-emerald-900',
  wrong: 'border-rose-600 bg-rose-50 text-rose-900',
  dimmed: 'border-slate-200 bg-white text-slate-500',
};

export function QuizScreen() {
  const { state, actions } = useGame();
  const { settings, reducedMotion } = useSettings();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const item = state.quiz[state.index];
  const total = state.quiz.length;
  const answering = state.phase === 'answering';
  const answer: AnswerRecord | undefined = answering ? undefined : state.answers[state.index];
  const isLast = state.index === total - 1;

  // 콤보(3연속 이상 정답) 효과음: 문제마다 한 번만 (StrictMode 이중 실행·리렌더에도 중복 재생 안 함)
  const comboActive = answer?.correct === true && isCombo(state.streak);
  const soundPlayedFor = useRef(-1);
  useEffect(() => {
    if (!comboActive || !settings.comboSound || soundPlayedFor.current === state.index) return;
    soundPlayedFor.current = state.index;
    playComboSound(state.streak);
  }, [comboActive, settings.comboSound, state.index, state.streak]);
  const showComboBurst = comboActive && (settings.comboAnimation || reducedMotion);
  const animateCombo = settings.comboAnimation && !reducedMotion;

  const remaining = useCountdown(state.questionStartedAt, answering, actions.timeout);

  // 새 문제가 나오면 문제 제목으로, 피드백이 나오면 '다음 문제' 버튼으로 포커스를 옮긴다.
  useEffect(() => {
    if (answering) questionRef.current?.focus();
    else nextRef.current?.focus();
  }, [answering, state.index]);

  // 키보드: 1~4 보기 선택, Enter 다음 문제
  useEffect(() => {
    if (confirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
      if (answering && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        actions.answer(Number(e.key) - 1);
      } else if (!answering && e.key === 'Enter') {
        // 버튼 기본 동작(클릭)과 겹치지 않도록 막고 직접 처리
        e.preventDefault();
        actions.next();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [answering, actions, confirmOpen]);

  // 새로고침·탭 닫기로 나가는 경우에도 경고
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  if (!item) return null;

  function choiceState(i: number): ChoiceState {
    if (!answer) return 'idle';
    if (i === item.answerIndex) return 'correct';
    if (i === answer.selectedIndex) return 'wrong';
    return 'dimmed';
  }

  const timerColor = remaining <= 5 ? 'bg-rose-500' : remaining <= 10 ? 'bg-amber-500' : 'bg-indigo-600';
  const shownRemaining = answer ? answer.remainingSec : remaining;

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-4 pb-8 pt-4">
      {/* 상단 상태 표시 */}
      <div className="sticky top-0 z-10 -mx-4 bg-slate-50/95 px-4 pb-3 pt-1 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-200"
          >
            ✕ 나가기
          </button>
          <p className="text-sm font-bold tabular-nums" aria-label={`${total}문제 중 ${state.index + 1}번째`}>
            {state.index + 1} / {total}
          </p>
          <p className="text-sm font-bold tabular-nums">
            <span className="sr-only">현재 점수 </span>
            <span aria-hidden>🏆 </span>
            {formatNumber(state.score)}점
          </p>
        </div>
        <div className="mt-2">
          <ProgressBar value={state.index + (answering ? 0 : 1)} max={total} label="진행률" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span aria-hidden className="text-sm">
            ⏱
          </span>
          <div className="flex-1">
            <ProgressBar value={shownRemaining} max={QUESTION_TIME_SEC} label="남은 시간" colorClass={timerColor} />
          </div>
          <span
            className={`w-10 text-right text-sm font-bold tabular-nums ${remaining <= 5 && answering ? 'text-rose-600' : ''}`}
            aria-label={`남은 시간 ${shownRemaining}초`}
          >
            {shownRemaining}초
          </span>
        </div>
        {state.streak >= 2 && (
          <p className="mt-1 text-right text-xs font-semibold text-amber-700">🔥 {state.streak}연속 정답</p>
        )}
      </div>

      {/* 문제 */}
      <section className="mt-3 flex-1">
        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-700">{CATEGORY_LABELS[item.question.category]}</span>
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-slate-700">{item.question.subtopic}</span>
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-slate-700">
            난이도 {DIFFICULTY_LABELS[item.question.difficulty]}
          </span>
          {item.question.lawAsOf && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">
              {formatLawAsOf(item.question.lawAsOf)} 법령 기준
            </span>
          )}
        </div>
        <h1 ref={questionRef} tabIndex={-1} className="mt-3 text-lg font-bold leading-relaxed outline-none sm:text-xl">
          <span className="sr-only">{state.index + 1}번 문제. </span>
          {item.question.question}
        </h1>

        <ol className="mt-5 grid gap-2.5">
          {item.choices.map((choice, i) => {
            const cs = choiceState(i);
            return (
              <li key={`${item.question.id}-${i}`}>
                <button
                  type="button"
                  disabled={!answering}
                  onClick={() => actions.answer(i)}
                  aria-describedby={cs === 'correct' || cs === 'wrong' ? `choice-tag-${i}` : undefined}
                  className={`flex w-full items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-default ${CHOICE_STYLES[cs]}`}
                >
                  <span className="shrink-0 font-bold" aria-hidden>
                    {CHOICE_MARKS[i]}
                  </span>
                  <span className="sr-only">{i + 1}번. </span>
                  <span className="flex-1 leading-snug">{choice}</span>
                  {cs === 'correct' && (
                    <span id={`choice-tag-${i}`} className="shrink-0 text-sm font-bold text-emerald-700">
                      ✓ 정답
                    </span>
                  )}
                  {cs === 'wrong' && (
                    <span id={`choice-tag-${i}`} className="shrink-0 text-sm font-bold text-rose-700">
                      ✗ 내 선택
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        {answering && <p className="mt-3 hidden text-xs text-slate-500 sm:block">키보드 1~4로 선택할 수 있어요.</p>}

        {/* 피드백 */}
        <div aria-live="polite">
          {answer && (
            <div
              className={`mt-5 rounded-2xl border-2 p-4 ${
                answer.correct ? 'border-emerald-600 bg-emerald-50' : 'border-rose-600 bg-rose-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className={`text-lg font-extrabold ${answer.correct ? 'text-emerald-800' : 'text-rose-800'}`}>
                  {answer.correct ? '✓ 정답!' : answer.timedOut ? '⏰ 시간 초과' : '✗ 오답'}
                  {answer.correct && <span className="ml-2 text-base">+{answer.points}점</span>}
                </p>
                {showComboBurst && <ComboBurst key={state.index} streak={state.streak} animate={animateCombo} />}
              </div>
              {answer.correct && <PointsBreakdown answer={answer} />}
              {!answer.correct && (
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  정답: {CHOICE_MARKS[item.answerIndex]} {item.choices[item.answerIndex]}
                </p>
              )}
              <p className="mt-3 text-sm leading-relaxed text-slate-800">
                <span className="font-bold">해설 </span>
                {item.question.explanation}
              </p>
            </div>
          )}
        </div>
      </section>

      {answer && (
        <div className="sticky bottom-0 -mx-4 mt-4 bg-slate-50/95 px-4 pb-2 pt-3 backdrop-blur">
          <button
            ref={nextRef}
            type="button"
            onClick={actions.next}
            className="w-full rounded-xl bg-indigo-600 px-4 py-4 text-lg font-bold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            {isLast ? '결과 보기' : '다음 문제'} <span className="text-sm font-normal opacity-80">(Enter)</span>
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="퀴즈를 그만할까요?"
        message="지금 나가면 이번 판 점수는 기록되지 않습니다. 타이머는 계속 흐릅니다."
        confirmLabel="나가기"
        cancelLabel="계속 풀기"
        onConfirm={() => {
          setConfirmOpen(false);
          actions.quit();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </main>
  );
}

function PointsBreakdown({ answer }: { answer: AnswerRecord }) {
  const bonus = timeBonus(answer.remainingSec);
  const streakBonus = answer.points - BASE_POINTS - bonus;
  return (
    <p className="mt-1 text-xs text-emerald-900">
      기본 {BASE_POINTS} · 시간 보너스 +{bonus}
      {streakBonus > 0 && ` · 연속 정답 +${streakBonus}`}
    </p>
  );
}
