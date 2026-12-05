import { describe, expect, it } from 'vitest';
import { validateNickname } from './nickname';

describe('validateNickname', () => {
  it.each(['분석왕', 'ab', 'Analyst2026', '가나다라마바사아자차카타'])('%s → 허용', (name) => {
    expect(validateNickname(name)).toBeNull();
  });
  it.each(['', ' ', '가', '가나다라마바사아자차카타파', '분석 왕', '분석왕!', 'ㅋㅋㅋ', 'admin12', 'Fuck'])('"%s" → 거부', (name) => {
    expect(validateNickname(name)).not.toBeNull();
  });
});
