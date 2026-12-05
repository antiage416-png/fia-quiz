/**
 * 문제은행 출시 기준 검사 (scripts/validate-questions.ts에서 사용).
 * 런타임 스키마 검사(questionSchema.ts)에 더해 문제 수·난이도 분포·중복·보기 순서 의존 표현·법령 시점을 본다.
 * 문제 수와 난이도별 문제 수는 '최소' 기준이다. 문제를 추가해도(검수 전 포함) 출시 기준을 깨지 않는다.
 */
import { CATEGORY_CODES } from './categories';
import { isYearMonth, validateQuestion } from './questionSchema';
import type { CategoryCode, Difficulty } from './types';

export const QUESTION_FILES: Record<CategoryCode, string> = {
  BASIC: 'basic.json',
  VALUATION: 'valuation.json',
  FINANCE: 'finance.json',
  LAW_ETHICS: 'law_ethics.json',
};

/** 카테고리당 최소 문제 수 */
export const MIN_PER_CATEGORY = 100;
/** 카테고리당 난이도별 최소 문제 수 (하30·중50·상20) */
export const MIN_DIFFICULTY: Record<Difficulty, number> = { 1: 30, 2: 50, 3: 20 };
/** 난이도 비율 목표. 문제를 추가해 목표에서 이만큼(비율) 넘게 벗어나면 경고한다 */
export const DIFFICULTY_SHARE_TARGET: Record<Difficulty, number> = { 1: 0.3, 2: 0.5, 3: 0.2 };
export const DIFFICULTY_SHARE_TOLERANCE = 0.05;
/** 정답 위치 쏠림 경고 기준 (한 위치의 비율). 기대값은 25% */
export const ANSWER_SHARE_WARN = { min: 0.15, max: 0.35 };

/** 보기를 섞으면 의미가 깨지는 표현. 문제·보기·해설 모두 검사한다. */
export const ORDER_DEPENDENT_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /모두\s*옳/, label: "'모두 옳다'류 표현" },
  { pattern: /모두\s*틀/, label: "'모두 틀리다'류 표현" },
  { pattern: /모두\s*맞/, label: "'모두 맞다'류 표현" },
  { pattern: /위\s*의?\s*보기/, label: "'위 보기'류 표현" },
  { pattern: /[①②③④]/, label: '보기 번호(①~④) 참조' },
];

export interface QuestionFileInput {
  file: string;
  category: CategoryCode;
  /** JSON.parse 결과. 파싱에 실패했으면 parseError를 채운다. */
  data?: unknown;
  parseError?: string;
}

export interface AuditIssue {
  file: string;
  id: string;
  reason: string;
}

export interface CategoryReport {
  file: string;
  category: CategoryCode;
  count: number;
  reviewed: number;
  difficulty: Record<Difficulty, number>;
  /** 원본 answerIndex 0~3 위치별 개수 */
  answerIndex: [number, number, number, number];
  subtopics: Record<string, number>;
}

export interface AuditResult {
  issues: AuditIssue[];
  warnings: AuditIssue[];
  reports: CategoryReport[];
  total: number;
}

export interface AuditOptions {
  /** false면 최소 문제 수·난이도별 최소 문제 수 미달을 오류 대신 경고로 본다 (작성 중간 점검용) */
  requireComplete: boolean;
}

const normalizeText = (s: string) => s.replace(/\s+/g, ' ').trim();

export function auditQuestions(files: readonly QuestionFileInput[], options: AuditOptions): AuditResult {
  const issues: AuditIssue[] = [];
  const warnings: AuditIssue[] = [];
  const reports: CategoryReport[] = [];
  const idOwner = new Map<string, string>();
  const textOwner = new Map<string, string>();
  const countProblem = options.requireComplete ? issues : warnings;

  for (const { file, category, data, parseError } of files) {
    const report: CategoryReport = {
      file,
      category,
      count: 0,
      reviewed: 0,
      difficulty: { 1: 0, 2: 0, 3: 0 },
      answerIndex: [0, 0, 0, 0],
      subtopics: {},
    };
    reports.push(report);

    if (parseError !== undefined) {
      issues.push({ file, id: '-', reason: `JSON 파싱 실패: ${parseError}` });
      continue;
    }
    if (!Array.isArray(data)) {
      issues.push({ file, id: '-', reason: '최상위가 배열이 아닙니다.' });
      continue;
    }

    data.forEach((raw, index) => {
      const q = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
      const id = typeof q.id === 'string' && q.id ? q.id : `[${index}]`;
      const add = (reason: string) => issues.push({ file, id, reason });

      for (const reason of validateQuestion(raw, category)) add(reason);

      if (typeof q.id === 'string') {
        const owner = idOwner.get(q.id);
        if (owner) add(`id 중복 (${owner}에도 있음)`);
        else idOwner.set(q.id, file);
      }
      if (typeof q.question === 'string' && q.question.trim()) {
        const key = normalizeText(q.question);
        const owner = textOwner.get(key);
        if (owner) add(`문제 문장 중복 (${owner}와 같음)`);
        else textOwner.set(key, id);
      }

      const texts: [string, unknown][] = [
        ['문제', q.question],
        ...(Array.isArray(q.choices) ? q.choices.map((c, i): [string, unknown] => [`보기 ${i + 1}`, c]) : []),
        ['해설', q.explanation],
      ];
      for (const [where, text] of texts) {
        if (typeof text !== 'string') continue;
        for (const { pattern, label } of ORDER_DEPENDENT_PATTERNS) {
          if (pattern.test(text)) add(`${where}에 보기 순서 의존 표현: ${label}`);
        }
      }

      if (category === 'LAW_ETHICS' && !isYearMonth(q.lawAsOf)) {
        add('LAW_ETHICS 문제는 lawAsOf(YYYY-MM)가 필요합니다.');
      }

      // 통계
      report.count++;
      if (q.reviewed === true) report.reviewed++;
      if (q.difficulty === 1 || q.difficulty === 2 || q.difficulty === 3) report.difficulty[q.difficulty]++;
      if (typeof q.answerIndex === 'number' && q.answerIndex >= 0 && q.answerIndex <= 3 && Number.isInteger(q.answerIndex)) {
        report.answerIndex[q.answerIndex]++;
      }
      if (typeof q.subtopic === 'string') report.subtopics[q.subtopic] = (report.subtopics[q.subtopic] ?? 0) + 1;
    });

    if (report.count < MIN_PER_CATEGORY) {
      countProblem.push({ file, id: '-', reason: `문제 수 ${report.count}개 (최소 ${MIN_PER_CATEGORY}개)` });
    }
    for (const d of [1, 2, 3] as const) {
      if (report.difficulty[d] < MIN_DIFFICULTY[d]) {
        countProblem.push({
          file,
          id: '-',
          reason: `난이도 ${d} 문제 ${report.difficulty[d]}개 (최소 ${MIN_DIFFICULTY[d]}개)`,
        });
      }
    }
    if (report.count > 0) {
      for (const d of [1, 2, 3] as const) {
        const share = report.difficulty[d] / report.count;
        if (Math.abs(share - DIFFICULTY_SHARE_TARGET[d]) > DIFFICULTY_SHARE_TOLERANCE + 1e-9) {
          warnings.push({
            file,
            id: '-',
            reason: `난이도 ${d} 비율 ${(share * 100).toFixed(0)}% (목표 ${DIFFICULTY_SHARE_TARGET[d] * 100}% ± ${DIFFICULTY_SHARE_TOLERANCE * 100}%p)`,
          });
        }
      }
    }
    if (report.count >= 20) {
      report.answerIndex.forEach((n, pos) => {
        const share = n / report.count;
        if (share < ANSWER_SHARE_WARN.min || share > ANSWER_SHARE_WARN.max) {
          warnings.push({ file, id: '-', reason: `정답 위치 ${pos}번 비율 ${(share * 100).toFixed(0)}% (권장 15~35%)` });
        }
      });
    }
  }

  const missing = CATEGORY_CODES.filter((c) => !files.some((f) => f.category === c));
  for (const c of missing) issues.push({ file: QUESTION_FILES[c], id: '-', reason: '파일이 없습니다.' });

  const total = reports.reduce((sum, r) => sum + r.count, 0);
  const minTotal = MIN_PER_CATEGORY * CATEGORY_CODES.length;
  if (total < minTotal) {
    countProblem.push({ file: '(전체)', id: '-', reason: `총 ${total}문제 (최소 ${minTotal}문제)` });
  }

  return { issues, warnings, reports, total };
}

function pad(s: string | number, n: number) {
  return String(s).padStart(n);
}

export function formatReport(result: AuditResult): string {
  const lines: string[] = [];
  lines.push('카테고리      파일              문제  검수  난이도(하/중/상)  정답 위치(0/1/2/3)');
  for (const r of result.reports) {
    lines.push(
      `${r.category.padEnd(12)}  ${r.file.padEnd(16)} ${pad(r.count, 4)}  ${pad(r.reviewed, 4)}  ` +
        `${pad(r.difficulty[1], 4)}/${pad(r.difficulty[2], 3)}/${pad(r.difficulty[3], 3)}       ` +
        r.answerIndex.map((n) => pad(n, 3)).join('/'),
    );
  }
  lines.push(`총 ${result.total}문제`);
  lines.push('');
  lines.push('세부 단원별 문제 수');
  for (const r of result.reports) {
    const parts = Object.entries(r.subtopics).map(([name, n]) => `${name} ${n}`);
    lines.push(`  ${r.category}: ${parts.join(' · ') || '-'}`);
  }

  const list = (title: string, items: AuditIssue[]) => {
    lines.push('');
    lines.push(`${title} (${items.length}건)`);
    for (const i of items) lines.push(`  - ${i.file} · ${i.id} · ${i.reason}`);
  };
  if (result.warnings.length > 0) list('경고', result.warnings);
  if (result.issues.length > 0) list('오류', result.issues);
  lines.push('');
  lines.push(result.issues.length === 0 ? '✓ 검증 통과' : `✗ 검증 실패: 오류 ${result.issues.length}건`);
  return lines.join('\n');
}
