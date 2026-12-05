-- 닉네임 금칙어 서버 검사
-- 실행 순서: 20261205140000_ranking_period.sql 다음에 Supabase SQL Editor에서 한 번 실행한다.
-- 클라이언트 src/lib/bannedWords.ts와 같은 목록·규칙이다 (부분 일치, 영문 대소문자 무시, 숫자를 지운 문자열도 검사).
-- 앱 화면을 거치지 않고 저장 함수를 직접 호출하는 경우를 막는다. 이미 저장된 기록에는 영향이 없다.

create or replace function public.is_banned_nickname(p_nickname text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select exists (
    select 1
    from unnest(array[
      'admin', '운영자', '관리자',
      '시발', '씨발', '씨빨', '쓰발', '썅', '병신', '븅신', '빙신', '개새', '개색', '개세', '새끼', '좆', '존나', '졸라',
      '지랄', '미친놈', '미친년', '엠창', '애미', '느금', '니미', '닥쳐', '꺼져', '등신', '창녀', '틀딱', '일베',
      '섹스', '보지', '자지', '야동',
      'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'porn', 'nigger', 'nigga', 'faggot', 'cunt', 'slut', 'whore'
    ]) as w(word)
    where strpos(lower(p_nickname), w.word) > 0
       or strpos(regexp_replace(lower(p_nickname), '[0-9]', '', 'g'), w.word) > 0
  );
$$;

-- 저장 직전에 검사한다. 오류 메시지 접두어 INVALID_RECORD는 클라이언트가 '다시 시도해도 안 되는 오류'로 분류한다.
create or replace function public.scores_reject_banned_nickname()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_banned_nickname(new.nickname) then
    raise exception 'INVALID_RECORD: 사용할 수 없는 닉네임입니다' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists scores_reject_banned_nickname on public.scores;
create trigger scores_reject_banned_nickname
  before insert or update of nickname on public.scores
  for each row execute function public.scores_reject_banned_nickname();

revoke all on function public.is_banned_nickname(text) from public;
revoke all on function public.scores_reject_banned_nickname() from public;
