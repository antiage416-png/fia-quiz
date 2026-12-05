/**
 * 닉네임 금칙어 (부분 일치, 영문 대소문자 무시).
 * 서버도 같은 목록으로 검사한다: supabase/migrations/20261205160000_nickname_filter.sql
 * 목록을 바꾸면 두 곳을 함께 바꿀 것 (bannedWords.test.ts가 SQL 파일과 일치하는지 검사한다).
 * 숫자를 끼워 넣는 우회(예: 시1발)를 막기 위해 숫자를 지운 문자열도 함께 검사한다.
 * 지명·일상어와 겹치는 단어(시바견, 한남동, 물걸레 등)는 오탐이 커서 넣지 않았다.
 */
export const BANNED_WORDS: readonly string[] = [
  // 사칭
  'admin', '운영자', '관리자',
  // 욕설·비하
  '시발', '씨발', '씨빨', '쓰발', '썅', '병신', '븅신', '빙신', '개새', '개색', '개세', '새끼', '좆', '존나', '졸라',
  '지랄', '미친놈', '미친년', '엠창', '애미', '느금', '니미', '닥쳐', '꺼져', '등신', '창녀', '틀딱', '일베',
  // 성적 표현
  '섹스', '보지', '자지', '야동',
  // 영문
  'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'porn', 'nigger', 'nigga', 'faggot', 'cunt', 'slut', 'whore',
];

export function containsBannedWord(nickname: string): boolean {
  const lower = nickname.toLowerCase();
  const withoutDigits = lower.replace(/[0-9]/g, '');
  return BANNED_WORDS.some((word) => lower.includes(word) || withoutDigits.includes(word));
}
