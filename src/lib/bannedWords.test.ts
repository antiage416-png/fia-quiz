/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BANNED_WORDS, containsBannedWord } from './bannedWords';

describe('containsBannedWord', () => {
  it.each(['시발왕', 'ADMIN', 'xFuCkx', '시1발', 'f4uck', '분석병신', '운영자123'])('"%s" → 금칙어', (name) => {
    expect(containsBannedWord(name)).toBe(true);
  });
  it.each(['분석왕', '시바견', '한남동', '물걸레', 'Analyst2026', '가치투자'])('"%s" → 허용', (name) => {
    expect(containsBannedWord(name)).toBe(false);
  });
});

it('서버 SQL 금칙어 목록과 클라이언트 목록이 같다', () => {
  const sql = readFileSync(
    fileURLToPath(new URL('../../supabase/migrations/20261205160000_nickname_filter.sql', import.meta.url)),
    'utf8',
  );
  const arrayBody = /array\[([\s\S]*?)\]/.exec(sql)?.[1] ?? '';
  const sqlWords = [...arrayBody.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  expect(sqlWords).toEqual([...BANNED_WORDS]);
  // 클라이언트 목록은 소문자여야 lower()와 같은 결과가 된다
  expect(BANNED_WORDS.every((w) => w === w.toLowerCase())).toBe(true);
});
