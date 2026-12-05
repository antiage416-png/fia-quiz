export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 12;

const NICKNAME_PATTERN = /^[가-힣a-zA-Z0-9]+$/;

/** 금칙어 (부분 일치, 대소문자 무시). 운영하면서 보강한다. */
const BANNED_WORDS = ['admin', '운영자', '관리자', '시발', '씨발', '병신', '개새', '좆', 'fuck', 'shit'];

/** 오류 메시지를 반환한다. 유효하면 null. */
export function validateNickname(input: string): string | null {
  const value = input.trim();
  if (value.length === 0) return '닉네임을 입력해 주세요.';
  if (value.length < NICKNAME_MIN || value.length > NICKNAME_MAX) {
    return `닉네임은 ${NICKNAME_MIN}~${NICKNAME_MAX}자로 입력해 주세요.`;
  }
  if (!NICKNAME_PATTERN.test(value)) return '한글(완성형), 영문, 숫자만 쓸 수 있어요.';
  const lower = value.toLowerCase();
  if (BANNED_WORDS.some((word) => lower.includes(word))) return '사용할 수 없는 단어가 포함되어 있어요.';
  return null;
}
