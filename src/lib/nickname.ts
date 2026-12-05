import { containsBannedWord } from './bannedWords';

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 12;

const NICKNAME_PATTERN = /^[가-힣a-zA-Z0-9]+$/;

/** 오류 메시지를 반환한다. 유효하면 null. */
export function validateNickname(input: string): string | null {
  const value = input.trim();
  if (value.length === 0) return '닉네임을 입력해 주세요.';
  if (value.length < NICKNAME_MIN || value.length > NICKNAME_MAX) {
    return `닉네임은 ${NICKNAME_MIN}~${NICKNAME_MAX}자로 입력해 주세요.`;
  }
  if (!NICKNAME_PATTERN.test(value)) return '한글(완성형), 영문, 숫자만 쓸 수 있어요.';
  if (containsBannedWord(value)) return '사용할 수 없는 단어가 포함되어 있어요.';
  return null;
}
