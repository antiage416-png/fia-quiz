/**
 * 개발 전용 문제 검수 화면 (/review). 프로덕션 빌드에는 포함되지 않는다(main.tsx 참고).
 * 브라우저에서는 파일을 고칠 수 없으므로, 고른 문제의 승인 명령을 만들어 복사해 터미널에서 실행한다.
 */
import { useMemo, useState } from 'react';
import { RAW_QUESTION_SOURCES } from '../data/questionBank';
import { CATEGORY_CODES, CATEGORY_LABELS } from '../lib/categories';
import { formatLawAsOf } from '../lib/format';
import { validateQuestion } from '../lib/questionSchema';
import {
  approveCommand,
  filterQuestions,
  isCategoryReady,
  MIN_REVIEWED_TO_PLAY,
  type ReviewFilter,
  type ReviewedFilter,
} from '../lib/reviewApproval';
import type { CategoryCode, Difficulty, Question } from '../lib/types';

function loadAll(): { questions: Question[]; invalid: { category: CategoryCode; id: string; errors: string[] }[] } {
  const questions: Question[] = [];
  const invalid: { category: CategoryCode; id: string; errors: string[] }[] = [];
  for (const category of CATEGORY_CODES) {
    const raw = RAW_QUESTION_SOURCES[category];
    if (!Array.isArray(raw)) continue;
    for (const item of raw) {
      const errors = validateQuestion(item, category);
      if (errors.length === 0) questions.push(item as Question);
      else invalid.push({ category, id: String((item as { id?: unknown })?.id ?? '?'), errors });
    }
  }
  return { questions, invalid };
}

const { questions: ALL, invalid: INVALID } = loadAll();

const REVIEWED_OPTIONS: { value: ReviewedFilter; label: string }[] = [
  { value: 'PENDING', label: '검수 전' },
  { value: 'REVIEWED', label: '검수 완료' },
  { value: 'ALL', label: '전체' },
];
const DIFFICULTY_LABEL: Record<Difficulty, string> = { 1: '하', 2: '중', 3: '상' };
const PAGE_SIZE = 20;

const selectClass =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200';

export function ReviewScreen() {
  const [filter, setFilter] = useState<ReviewFilter>({ category: 'ALL', reviewed: 'PENDING', difficulty: 'ALL', query: '' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => filterQuestions(ALL, filter), [filter]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const command = selected.size > 0 ? approveCommand([...selected]) : '';

  function update(patch: Partial<ReviewFilter>) {
    setFilter((f) => ({ ...f, ...patch }));
    setPage(0);
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setCopied(false);
  }

  function selectVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const q of visible) if (!q.reviewed) next.add(q.id);
      return next;
    });
    setCopied(false);
  }

  async function copy() {
    await navigator.clipboard.writeText(command);
    setCopied(true);
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 pb-40">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-extrabold">문제 검수</h1>
        <a href="/" className="text-sm font-semibold text-indigo-700 hover:underline">
          게임으로 →
        </a>
      </header>
      <p className="mt-1 text-sm text-slate-600">
        개발 서버 전용 화면입니다. 검수할 문제를 고른 뒤 아래 명령을 터미널에서 실행하세요.
      </p>

      <section aria-label="카테고리별 검수 현황" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {CATEGORY_CODES.map((code) => {
          const inCat = ALL.filter((q) => q.category === code);
          const reviewed = inCat.filter((q) => q.reviewed).length;
          const ready = isCategoryReady(reviewed);
          return (
            <div key={code} className="rounded-xl bg-white p-3 text-sm shadow-sm ring-1 ring-slate-200">
              <p className="font-semibold">{CATEGORY_LABELS[code]}</p>
              <p className="mt-1 tabular-nums">
                검수 {reviewed} / {inCat.length}
              </p>
              <p className={`mt-1 text-xs font-semibold ${ready ? 'text-emerald-700' : 'text-slate-500'}`}>
                {ready ? '✓ 플레이 가능' : `준비 중 (${MIN_REVIEWED_TO_PLAY}개부터)`}
              </p>
            </div>
          );
        })}
      </section>

      {INVALID.length > 0 && (
        <div role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
          스키마 오류 {INVALID.length}건: {INVALID.map((x) => `${x.id}(${x.errors[0]})`).join(', ')}
        </div>
      )}

      <form className="mt-6 flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          카테고리
          <select
            className={selectClass}
            value={filter.category}
            onChange={(e) => update({ category: e.target.value as ReviewFilter['category'] })}
          >
            <option value="ALL">전체</option>
            {CATEGORY_CODES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          검수 상태
          <select
            className={selectClass}
            value={filter.reviewed}
            onChange={(e) => update({ reviewed: e.target.value as ReviewedFilter })}
          >
            {REVIEWED_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-slate-600">
          난이도
          <select
            className={selectClass}
            value={String(filter.difficulty)}
            onChange={(e) =>
              update({ difficulty: e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as Difficulty) })
            }
          >
            <option value="ALL">전체</option>
            <option value="1">하</option>
            <option value="2">중</option>
            <option value="3">상</option>
          </select>
        </label>
        <label className="grid flex-1 gap-1 text-xs font-semibold text-slate-600">
          검색 (id·문제·보기·해설)
          <input
            type="search"
            className={selectClass}
            value={filter.query}
            onChange={(e) => update({ query: e.target.value })}
          />
        </label>
      </form>

      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>{filtered.length}문제</span>
        <button type="button" onClick={selectVisible} className="font-semibold text-indigo-700 hover:underline">
          이 페이지의 검수 전 문제 모두 선택
        </button>
      </div>

      <ol className="mt-3 grid gap-4">
        {visible.map((q) => (
          <li key={q.id} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-2 font-mono text-sm font-bold">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={selected.has(q.id)}
                  disabled={q.reviewed}
                  onChange={() => toggle(q.id)}
                />
                {q.id}
              </label>
              <span className="rounded-full bg-slate-100 px-2 py-0.5">{q.subtopic}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5">난이도 {DIFFICULTY_LABEL[q.difficulty]}</span>
              {q.lawAsOf && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">
                  {formatLawAsOf(q.lawAsOf)} 법령 기준
                </span>
              )}
              <span
                className={`ml-auto rounded-full px-2 py-0.5 font-semibold ${
                  q.reviewed ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {q.reviewed ? '✓ 검수 완료' : '검수 전'}
              </span>
            </div>
            <p className="mt-3 font-semibold leading-relaxed">{q.question}</p>
            <ol className="mt-3 grid gap-1 text-sm">
              {q.choices.map((c, i) => (
                <li
                  key={i}
                  className={`rounded-lg px-3 py-1.5 ${i === q.answerIndex ? 'bg-emerald-50 font-semibold text-emerald-900' : ''}`}
                >
                  {i === q.answerIndex ? '✓ 정답 · ' : ''}
                  {c}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{q.explanation}</p>
            <p className="mt-2 text-xs text-slate-500">출처: {q.source}</p>
          </li>
        ))}
      </ol>

      {pageCount > 1 && (
        <nav aria-label="페이지" className="mt-6 flex items-center justify-center gap-3 text-sm">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg px-3 py-1.5 font-semibold ring-1 ring-slate-300 disabled:opacity-40"
          >
            이전
          </button>
          <span className="tabular-nums">
            {page + 1} / {pageCount}
          </span>
          <button
            type="button"
            disabled={page >= pageCount - 1}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg px-3 py-1.5 font-semibold ring-1 ring-slate-300 disabled:opacity-40"
          >
            다음
          </button>
        </nav>
      )}

      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
            <span className="text-sm font-semibold">{selected.size}문제 선택</span>
            <code className="min-w-0 flex-1 truncate rounded bg-slate-100 px-2 py-1 text-xs" title={command}>
              {command}
            </code>
            <button
              type="button"
              onClick={copy}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {copied ? '복사됨' : '명령 복사'}
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              선택 해제
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
