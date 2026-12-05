-- 랭킹 기간 필터 (전체 / 이번 주)
-- 실행 순서: 20261205120000_create_scores.sql 다음에 Supabase SQL Editor에서 한 번 실행한다.
-- 이번 주 = Asia/Seoul 기준 월요일 00:00부터. 클라이언트 src/lib/leaderboard.ts(weekStartSeoul)와 같은 규칙이다.

-- 1. 주 시작 시각 ---------------------------------------------------------------
-- (p_now를 서울 벽시계 시각으로 바꿈) → 월요일 00:00으로 내림 → 다시 서울 기준 timestamptz로.
create or replace function public.week_start_seoul(p_now timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select date_trunc('week', p_now at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
$$;

-- 2. 기간별 순위 ----------------------------------------------------------------
-- leaderboard view와 같은 정렬·닉네임별 최고 기록 규칙을 기간 안의 기록에만 적용한다.
create or replace function public.ranked_board(p_board text, p_period text)
returns table (
  rank           bigint,
  nickname       text,
  score          integer,
  correct_count  integer,
  total_time_sec integer,
  created_at     timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_period is null or p_period not in ('ALL', 'WEEK') then
    raise exception 'INVALID_PERIOD: %', p_period;
  end if;

  return query
  with filtered as (
    select s.id, s.nickname, s.score, s.correct_count, s.total_time_sec, s.created_at
    from public.scores s
    where (case when s.mode = 'MIXED' then 'MIXED' else s.category end) = p_board
      and (p_period = 'ALL' or s.created_at >= public.week_start_seoul(now()))
  ),
  best as (
    select distinct on (f.nickname) f.*
    from filtered f
    order by f.nickname, f.score desc, f.correct_count desc, f.total_time_sec asc, f.created_at asc, f.id asc
  )
  select
    row_number() over (
      order by b.score desc, b.correct_count desc, b.total_time_sec asc, b.created_at asc, b.id asc
    ) as rank,
    b.nickname, b.score, b.correct_count, b.total_time_sec, b.created_at
  from best b;
end;
$$;

-- 3. 조회 함수 교체 -------------------------------------------------------------
-- 인자를 하나 늘리면 옛 함수와 이름이 겹쳐 호출이 모호해지므로 옛 함수를 지우고 다시 만든다.
-- p_period 기본값이 'ALL'이라 p_period를 보내지 않는 이전 클라이언트도 그대로 동작한다.
drop function if exists public.get_leaderboard(text, integer);
drop function if exists public.get_player_rank(text, text);

create or replace function public.get_leaderboard(p_board text, p_limit integer default 10, p_period text default 'ALL')
returns table (
  rank           bigint,
  nickname       text,
  score          integer,
  correct_count  integer,
  total_time_sec integer,
  created_at     timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.rank, r.nickname, r.score, r.correct_count, r.total_time_sec, r.created_at
  from public.ranked_board(p_board, p_period) r
  order by r.rank
  limit least(greatest(coalesce(p_limit, 10), 1), 100);
$$;

create or replace function public.get_player_rank(p_board text, p_nickname text, p_period text default 'ALL')
returns table (
  rank           bigint,
  nickname       text,
  score          integer,
  correct_count  integer,
  total_time_sec integer,
  created_at     timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select r.rank, r.nickname, r.score, r.correct_count, r.total_time_sec, r.created_at
  from public.ranked_board(p_board, p_period) r
  where r.nickname = p_nickname;
$$;

-- 이번 주 조회용 인덱스 (기간 조건으로 먼저 거른다)
create index if not exists scores_created_at_idx on public.scores (created_at desc);

revoke all on function public.week_start_seoul(timestamptz) from public;
revoke all on function public.ranked_board(text, text) from public;
revoke all on function public.get_leaderboard(text, integer, text) from public;
revoke all on function public.get_player_rank(text, text, text) from public;
grant execute on function public.week_start_seoul(timestamptz) to anon, authenticated;
grant execute on function public.ranked_board(text, text) to anon, authenticated;
grant execute on function public.get_leaderboard(text, integer, text) to anon, authenticated;
grant execute on function public.get_player_rank(text, text, text) to anon, authenticated;
