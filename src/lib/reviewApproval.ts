import { CATEGORY_CODES } from './categories';
import type { CategoryCode, Difficulty, Question } from './types';

/** 카테고리 화면에서 플레이 가능하려면 필요한 검수 완료 문제 수. 미만이면 '준비 중'으로 표시한다. */
export const MIN_REVIEWED_TO_PLAY = 20;

export function isCategoryReady(reviewedCount: number): boolean {
  return reviewedCount >= MIN_REVIEWED_TO_PLAY;
}

const ID_PATTERN = /^(BASIC|VALUATION|FINANCE|LAW_ETHICS)-\d{3}$/;

/** 'VALUATION-037' → 'VALUATION'. 형식이 틀리면 null. */
export function categoryOfId(id: string): CategoryCode | null {
  const m = ID_PATTERN.exec(id);
  return m ? (m[1] as CategoryCode) : null;
}

export interface ApproveResult {
  /** 수정된 JSON 텍스트 (바뀐 것이 없으면 입력과 같다) */
  text: string;
  approved: string[];
  alreadyReviewed: string[];
  notFound: string[];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 문제 JSON 텍스트에서 지정한 id들의 "reviewed": false를 true로 바꾼다.
 * 파일 서식(한 줄에 필드 하나, 보기는 한 줄)을 유지하기 위해 JSON을 다시 직렬화하지 않고
 * 해당 문제 객체 범위 안의 reviewed 값만 텍스트로 교체한다.
 */
export function approveInJsonText(text: string, ids: readonly string[]): ApproveResult {
  const data = JSON.parse(text) as { id?: unknown; reviewed?: unknown }[];
  if (!Array.isArray(data)) throw new Error('문제 파일 최상위는 배열이어야 합니다.');
  const byId = new Map(data.map((q) => [q.id, q]));

  let out = text;
  const approved: string[] = [];
  const alreadyReviewed: string[] = [];
  const notFound: string[] = [];

  for (const id of new Set(ids)) {
    const q = byId.get(id);
    if (!q) {
      notFound.push(id);
      continue;
    }
    if (q.reviewed === true) {
      alreadyReviewed.push(id);
      continue;
    }
    const idMatch = new RegExp(`"id"\\s*:\\s*"${escapeRegExp(id)}"`).exec(out);
    if (!idMatch) throw new Error(`${id}: 텍스트에서 id 위치를 찾지 못했습니다.`);
    // 다음 문제의 "id"가 나오기 전까지가 이 문제 객체의 범위다.
    const start = idMatch.index;
    const nextId = out.indexOf('"id"', start + idMatch[0].length);
    const end = nextId === -1 ? out.length : nextId;
    const block = out.slice(start, end);
    const replaced = block.replace(/"reviewed"(\s*):(\s*)false/, '"reviewed"$1:$2true');
    if (replaced === block) throw new Error(`${id}: "reviewed": false를 찾지 못했습니다.`);
    out = out.slice(0, start) + replaced + out.slice(end);
    q.reviewed = true;
    approved.push(id);
  }

  // 텍스트 치환이 구조를 깨뜨리지 않았는지 확인
  const check = JSON.parse(out) as { id: string; reviewed: boolean }[];
  for (const id of approved) {
    if (check.find((q) => q.id === id)?.reviewed !== true) throw new Error(`${id}: 승인 반영 확인 실패`);
  }
  return { text: out, approved, alreadyReviewed, notFound };
}

export type ReviewedFilter = 'ALL' | 'PENDING' | 'REVIEWED';

export interface ReviewFilter {
  category: CategoryCode | 'ALL';
  reviewed: ReviewedFilter;
  difficulty?: Difficulty | 'ALL';
  /** 문제·보기·해설·id에서 찾는 부분 문자열 (대소문자 무시) */
  query?: string;
}

export function filterQuestions(questions: readonly Question[], filter: ReviewFilter): Question[] {
  const query = filter.query?.trim().toLowerCase() ?? '';
  return questions.filter((q) => {
    if (filter.category !== 'ALL' && q.category !== filter.category) return false;
    if (filter.reviewed === 'PENDING' && q.reviewed) return false;
    if (filter.reviewed === 'REVIEWED' && !q.reviewed) return false;
    if (filter.difficulty && filter.difficulty !== 'ALL' && q.difficulty !== filter.difficulty) return false;
    if (query) {
      const haystack = [q.id, q.subtopic, q.question, ...q.choices, q.explanation].join('\n').toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

/** 선택한 id로 승인 명령을 만든다. id 순서는 카테고리 → 번호 순으로 정렬한다. */
export function approveCommand(ids: readonly string[]): string {
  const order = (id: string) => CATEGORY_CODES.indexOf(categoryOfId(id) ?? 'BASIC');
  const sorted = [...new Set(ids)].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  return `npm run review:approve -- ${sorted.join(' ')}`;
}
