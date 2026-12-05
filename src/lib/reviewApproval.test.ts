import { describe, expect, it } from 'vitest';
import {
  approveCommand,
  approveInJsonText,
  categoryOfId,
  filterQuestions,
  isCategoryReady,
  MIN_REVIEWED_TO_PLAY,
} from './reviewApproval';
import type { Question } from './types';

const FILE = `[
  {
    "id": "FINANCE-001",
    "choices": ["a", "b", "c", "d"],
    "reviewed": false
  },
  {
    "id": "FINANCE-002",
    "reviewed": true
  },
  {
    "id": "FINANCE-003",
    "reviewed": false,
    "lawAsOf": "2026-12"
  }
]
`;

describe('approveInJsonText', () => {
  it('지정한 문제의 reviewed만 true로 바꾸고 서식은 유지한다', () => {
    const r = approveInJsonText(FILE, ['FINANCE-003']);
    expect(r.approved).toEqual(['FINANCE-003']);
    expect(r.text).toBe(FILE.replace('"reviewed": false,\n    "lawAsOf"', '"reviewed": true,\n    "lawAsOf"'));
    const data = JSON.parse(r.text) as { id: string; reviewed: boolean }[];
    expect(data.map((q) => q.reviewed)).toEqual([false, true, true]);
  });

  it('이미 검수된 문제와 없는 문제를 따로 알려 준다', () => {
    const r = approveInJsonText(FILE, ['FINANCE-002', 'FINANCE-999', 'FINANCE-001', 'FINANCE-001']);
    expect(r.approved).toEqual(['FINANCE-001']);
    expect(r.alreadyReviewed).toEqual(['FINANCE-002']);
    expect(r.notFound).toEqual(['FINANCE-999']);
  });

  it('바꿀 것이 없으면 텍스트가 그대로다', () => {
    expect(approveInJsonText(FILE, ['FINANCE-002']).text).toBe(FILE);
  });
});

describe('categoryOfId', () => {
  it('CODE-### 형식만 인정한다', () => {
    expect(categoryOfId('LAW_ETHICS-012')).toBe('LAW_ETHICS');
    expect(categoryOfId('LAW-012')).toBeNull();
    expect(categoryOfId('BASIC-12')).toBeNull();
  });
});

describe('isCategoryReady', () => {
  it(`검수 완료 ${MIN_REVIEWED_TO_PLAY}문제부터 플레이 가능`, () => {
    expect(isCategoryReady(MIN_REVIEWED_TO_PLAY - 1)).toBe(false);
    expect(isCategoryReady(MIN_REVIEWED_TO_PLAY)).toBe(true);
  });
});

const q = (id: string, category: Question['category'], reviewed: boolean, question = '문제'): Question => ({
  id,
  category,
  subtopic: 's',
  difficulty: 2,
  question,
  choices: ['가', '나', '다', '라'],
  answerIndex: 0,
  explanation: '해설',
  source: '자체 출제',
  reviewed,
});

describe('filterQuestions', () => {
  const list = [q('BASIC-001', 'BASIC', true), q('BASIC-002', 'BASIC', false, 'WACC 계산'), q('FINANCE-001', 'FINANCE', false)];
  it('카테고리와 검수 상태로 거른다', () => {
    expect(filterQuestions(list, { category: 'BASIC', reviewed: 'PENDING' }).map((x) => x.id)).toEqual(['BASIC-002']);
    expect(filterQuestions(list, { category: 'ALL', reviewed: 'REVIEWED' }).map((x) => x.id)).toEqual(['BASIC-001']);
    expect(filterQuestions(list, { category: 'ALL', reviewed: 'ALL' })).toHaveLength(3);
  });
  it('검색어는 대소문자를 무시한다', () => {
    expect(filterQuestions(list, { category: 'ALL', reviewed: 'ALL', query: 'wacc' }).map((x) => x.id)).toEqual(['BASIC-002']);
  });
});

describe('approveCommand', () => {
  it('카테고리 순서와 번호 순으로 정렬하고 중복을 없앤다', () => {
    expect(approveCommand(['FINANCE-010', 'BASIC-002', 'FINANCE-003', 'BASIC-002'])).toBe(
      'npm run review:approve -- BASIC-002 FINANCE-003 FINANCE-010',
    );
  });
});
