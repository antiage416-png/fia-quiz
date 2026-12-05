import { describe, expect, it } from 'vitest';
import { CATEGORY_CODES } from './categories';
import { auditQuestions, QUESTION_FILES, type QuestionFileInput } from './questionAudit';
import type { CategoryCode, Question } from './types';

/** 출시 기준을 만족하는 카테고리 100문제 (하30·중50·상20, 정답 위치 고르게) */
function fullCategory(category: CategoryCode): Question[] {
  return Array.from({ length: 100 }, (_, i) => ({
    id: `${category}-${String(i + 1).padStart(3, '0')}`,
    category,
    subtopic: '단원',
    difficulty: (i < 30 ? 1 : i < 80 ? 2 : 3) as 1 | 2 | 3,
    question: `${category} 문제 ${i + 1}`,
    choices: [`가${i}`, `나${i}`, `다${i}`, `라${i}`],
    answerIndex: i % 4,
    explanation: '해설',
    source: '자체 출제',
    reviewed: false,
    ...(category === 'LAW_ETHICS' ? { lawAsOf: '2026-12' } : {}),
  }));
}

function files(mutate?: (data: Record<CategoryCode, Question[]>) => void): QuestionFileInput[] {
  const data = Object.fromEntries(CATEGORY_CODES.map((c) => [c, fullCategory(c)])) as Record<CategoryCode, Question[]>;
  mutate?.(data);
  return CATEGORY_CODES.map((category) => ({ file: QUESTION_FILES[category], category, data: data[category] }));
}

const strict = { requireComplete: true };
const reasons = (input: QuestionFileInput[], opts = strict) => auditQuestions(input, opts).issues.map((i) => `${i.id}: ${i.reason}`);

describe('auditQuestions', () => {
  it('출시 기준을 만족하면 오류·경고가 없다', () => {
    const result = auditQuestions(files(), strict);
    expect(result.issues).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.total).toBe(400);
    expect(result.reports[0]).toMatchObject({ count: 100, difficulty: { 1: 30, 2: 50, 3: 20 }, answerIndex: [25, 25, 25, 25] });
  });

  it('문제 수·난이도별 문제 수가 최소 기준에 못 미치면 오류, --allow-incomplete면 경고', () => {
    const input = files((d) => d.BASIC.pop());
    expect(reasons(input)).toEqual(
      expect.arrayContaining(['-: 문제 수 99개 (최소 100개)', '-: 난이도 3 문제 19개 (최소 20개)', '-: 총 399문제 (최소 400문제)']),
    );
    const loose = auditQuestions(input, { requireComplete: false });
    expect(loose.issues).toEqual([]);
    expect(loose.warnings.length).toBeGreaterThan(0);
  });

  it('최소 기준을 넘겨 문제를 추가해도 오류가 아니다 (검수 전 문제 포함)', () => {
    const input = files((d) => {
      d.BASIC.push({ ...d.BASIC[0], id: 'BASIC-101', question: 'BASIC 추가 문제', difficulty: 2, reviewed: false });
    });
    const result = auditQuestions(input, strict);
    expect(result.issues).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.total).toBe(401);
    expect(result.reports[0]).toMatchObject({ count: 101, difficulty: { 1: 30, 2: 51, 3: 20 } });
  });

  it('추가한 문제로 난이도 비율이 목표에서 5%p 넘게 벗어나면 경고 (오류는 아님)', () => {
    const input = files((d) => {
      for (let i = 101; i <= 120; i++) {
        d.FINANCE.push({ ...d.FINANCE[0], id: `FINANCE-${i}`, question: `FINANCE 추가 문제 ${i}`, difficulty: 1 });
      }
    });
    const result = auditQuestions(input, strict);
    expect(result.issues).toEqual([]);
    // 하 50/120 ≈ 42%, 중 50/120 ≈ 42%
    expect(result.warnings.map((w) => w.reason)).toEqual(
      expect.arrayContaining(['난이도 1 비율 42% (목표 30% ± 5%p)', '난이도 2 비율 42% (목표 50% ± 5%p)']),
    );
  });

  it('id 형식 오류·파일 간 id 중복', () => {
    const input = files((d) => {
      d.BASIC[0].id = 'BASIC-1';
      d.FINANCE[1].id = 'FINANCE-001';
    });
    const r = reasons(input);
    expect(r.some((s) => s.startsWith('BASIC-1:') && s.includes('형식'))).toBe(true);
    expect(r).toContain('FINANCE-001: id 중복 (finance.json에도 있음)');
  });

  it('문제 문장 중복 (공백 차이는 무시)', () => {
    const input = files((d) => {
      d.VALUATION[5].question = `  ${d.BASIC[3].question.replace(' ', '   ')} `;
    });
    expect(reasons(input)).toContain('VALUATION-006: 문제 문장 중복 (BASIC-004와 같음)');
  });

  it.each([
    ['보기 3개', (q: Question) => ((q as { choices: string[] }).choices = ['a', 'b', 'c'])],
    ['보기 중복', (q: Question) => (q.choices = ['a', 'a', 'b', 'c'])],
    ['answerIndex 4', (q: Question) => (q.answerIndex = 4)],
    ['해설 비어 있음', (q: Question) => (q.explanation = ' ')],
  ])('스키마 오류: %s', (_, mutate) => {
    const input = files((d) => mutate(d.FINANCE[0]));
    expect(reasons(input).some((s) => s.startsWith('FINANCE-001:'))).toBe(true);
  });

  it.each([
    ['보기', (q: Question) => (q.choices[2] = '위 보기 모두 옳다')],
    ['보기', (q: Question) => (q.choices[3] = '①과 ②')],
    ['보기', (q: Question) => (q.choices[1] = '모두 틀리다')],
    ['문제', (q: Question) => (q.question = '위의 보기 중 옳은 것은?')],
    ['해설', (q: Question) => (q.explanation = '정답은 ③이다.')],
  ])('보기 순서 의존 표현 금지 (%s)', (where, mutate) => {
    const input = files((d) => mutate(d.BASIC[9]));
    expect(reasons(input).some((s) => s.startsWith('BASIC-010:') && s.includes(where) && s.includes('보기 순서 의존'))).toBe(true);
  });

  it('LAW_ETHICS는 lawAsOf 필수, 형식은 YYYY-MM', () => {
    const missing = files((d) => delete d.LAW_ETHICS[0].lawAsOf);
    expect(reasons(missing)).toContain('LAW_ETHICS-001: LAW_ETHICS 문제는 lawAsOf(YYYY-MM)가 필요합니다.');
    const bad = files((d) => (d.LAW_ETHICS[1].lawAsOf = '2026-13'));
    expect(reasons(bad).filter((s) => s.startsWith('LAW_ETHICS-002:')).length).toBeGreaterThan(0);
    // 다른 카테고리는 선택
    expect(reasons(files())).toEqual([]);
  });

  it('정답 위치가 한쪽에 쏠리면 경고 (오류는 아님)', () => {
    const result = auditQuestions(files((d) => d.VALUATION.forEach((q) => (q.answerIndex = 0))), strict);
    expect(result.issues).toEqual([]);
    expect(result.warnings.map((w) => w.reason)).toContain('정답 위치 0번 비율 100% (권장 15~35%)');
  });

  it('JSON 파싱 실패·배열 아님', () => {
    const input = files();
    input[0] = { file: 'basic.json', category: 'BASIC', parseError: 'Unexpected token' };
    input[1] = { file: 'valuation.json', category: 'VALUATION', data: {} };
    const r = auditQuestions(input, strict).issues.map((i) => `${i.file}: ${i.reason}`);
    expect(r).toContain('basic.json: JSON 파싱 실패: Unexpected token');
    expect(r).toContain('valuation.json: 최상위가 배열이 아닙니다.');
  });
});
