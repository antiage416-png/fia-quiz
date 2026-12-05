-- =============================================================================
-- 온라인 랭킹: scores 테이블, RLS, 저장 RPC, 랭킹 조회
-- Supabase SQL Editor에서 이 파일 전체를 한 번에 실행한다. (다시 실행해도 안전하도록 작성)
-- =============================================================================

-- 1. 테이블 -------------------------------------------------------------------
create table if not exists public.scores (
  -- 클라이언트가 판마다 만든 UUID. 재시도해도 같은 판이 두 번 저장되지 않게 하는 멱등 키
  id              uuid primary key default gen_random_uuid(),
  nickname        text        not null,
  mode            text        not null,
  category        text,
  score           integer     not null,
  correct_count   integer     not null,
  total_time_sec  integer     not null,
  category_stats  jsonb       not null default '{}'::jsonb,
  device_id       uuid        not null,
  created_at      timestamptz not null default now(),

  constraint scores_nickname_check
    check (char_length(nickname) between 2 and 12 and nickname ~ '^[가-힣A-Za-z0-9]+$'),
  constraint scores_mode_check
    check (mode in ('CATEGORY', 'MIXED')),
  constraint scores_category_check
    check (category is null or category in ('BASIC', 'VALUATION', 'FINANCE', 'LAW_ETHICS')),
  constraint scores_mode_category_check
    check ((mode = 'MIXED' and category is null) or (mode = 'CATEGORY' and category is not null)),
  constraint scores_score_check
    check (score between 0 and 3360),
  constraint scores_correct_count_check
    check (correct_count between 0 and 20),
  constraint scores_total_time_check
    check (total_time_sec between 0 and 600),          -- 20문제 × 30초
  constraint scores_category_stats_check
    check (jsonb_typeof(category_stats) = 'object')
);

-- 랭킹 조회(보드별 닉네임 최고점)와 기기별 저장 간격 검사용 인덱스
create index if not exists scores_board_idx
  on public.scores (mode, category, nickname, score desc, correct_count desc, total_time_sec, created_at);
create index if not exists scores_device_recent_idx
  on public.scores (device_id, created_at desc);

-- 2. 권한과 RLS ---------------------------------------------------------------
alter table public.scores enable row level security;

drop policy if exists "scores are readable by everyone" on public.scores;
create policy "scores are readable by everyone"
  on public.scores for select
  to anon, authenticated
  using (true);

-- insert/update/delete 정책을 만들지 않았으므로 RLS가 막지만, 권한도 함께 회수한다.
-- device_id는 공개하지 않도록 조회 권한은 컬럼 단위로만 준다.
revoke all on public.scores from anon, authenticated;
grant select (id, nickname, mode, category, score, correct_count, total_time_sec, category_stats, created_at)
  on public.scores to anon, authenticated;

-- 3. 저장 RPC -----------------------------------------------------------------
-- 클라이언트는 오류 메시지 앞부분(INVALID_RECORD / RATE_LIMITED)으로 실패 종류를 구분한다.
create or replace function public.submit_score(
  p_id             uuid,
  p_device_id      uuid,
  p_nickname       text,
  p_mode           text,
  p_category       text,
  p_score          integer,
  p_correct_count  integer,
  p_total_time_sec integer,
  p_category_stats jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing_device uuid;
  v_key             text;
  v_val             jsonb;
  v_correct         integer;
  v_total           integer;
  v_question_count  integer := 0;
  v_correct_sum     integer := 0;
  v_max_score       integer;
begin
  if p_id is null or p_device_id is null then
    raise exception 'INVALID_RECORD: id와 device_id가 필요합니다' using errcode = '22023';
  end if;

  -- 같은 기기의 동시 요청을 한 줄로 세워 10초 제한을 우회하지 못하게 한다.
  perform pg_advisory_xact_lock(hashtextextended(p_device_id::text, 0));

  -- 멱등 처리: 같은 판(id)을 같은 기기가 다시 보내면 이미 저장된 것으로 성공 처리
  select s.device_id into v_existing_device from public.scores s where s.id = p_id;
  if found then
    if v_existing_device = p_device_id then
      return p_id;
    end if;
    raise exception 'INVALID_RECORD: 이미 사용된 id입니다' using errcode = '22023';
  end if;

  -- 닉네임·모드·카테고리
  if p_nickname is null
     or char_length(p_nickname) not between 2 and 12
     or p_nickname !~ '^[가-힣A-Za-z0-9]+$' then
    raise exception 'INVALID_RECORD: 닉네임 형식 오류' using errcode = '22023';
  end if;
  if p_mode is null or p_mode not in ('CATEGORY', 'MIXED') then
    raise exception 'INVALID_RECORD: mode 오류' using errcode = '22023';
  end if;
  if p_mode = 'MIXED' and p_category is not null then
    raise exception 'INVALID_RECORD: 종합 모드는 category가 없어야 합니다' using errcode = '22023';
  end if;
  if p_mode = 'CATEGORY'
     and (p_category is null or p_category not in ('BASIC', 'VALUATION', 'FINANCE', 'LAW_ETHICS')) then
    raise exception 'INVALID_RECORD: category 오류' using errcode = '22023';
  end if;

  -- 카테고리별 통계: {"BASIC": {"correct": 3, "total": 5}, ...}
  if p_category_stats is null or jsonb_typeof(p_category_stats) <> 'object' then
    raise exception 'INVALID_RECORD: category_stats 형식 오류' using errcode = '22023';
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_category_stats) loop
    if v_key not in ('BASIC', 'VALUATION', 'FINANCE', 'LAW_ETHICS')
       or (p_mode = 'CATEGORY' and v_key <> p_category) then
      raise exception 'INVALID_RECORD: category_stats 카테고리 오류' using errcode = '22023';
    end if;
    if coalesce(v_val->>'correct', '') !~ '^\d{1,2}$' or coalesce(v_val->>'total', '') !~ '^\d{1,2}$' then
      raise exception 'INVALID_RECORD: category_stats 값 오류' using errcode = '22023';
    end if;
    v_correct := (v_val->>'correct')::integer;
    v_total   := (v_val->>'total')::integer;
    if v_total < 1 or v_correct > v_total then
      raise exception 'INVALID_RECORD: category_stats 값 오류' using errcode = '22023';
    end if;
    v_question_count := v_question_count + v_total;
    v_correct_sum    := v_correct_sum + v_correct;
  end loop;

  if v_question_count not between 1 and 20 then
    raise exception 'INVALID_RECORD: 출제 수 오류' using errcode = '22023';
  end if;
  if p_correct_count is null or p_correct_count <> v_correct_sum then
    raise exception 'INVALID_RECORD: 정답 수가 카테고리별 통계와 다릅니다' using errcode = '22023';
  end if;
  if p_total_time_sec is null or p_total_time_sec not between 0 and v_question_count * 30 then
    raise exception 'INVALID_RECORD: 소요 시간 오류' using errcode = '22023';
  end if;

  -- 점수 범위: 정답 1개당 100~150점, 3연속째부터 +20. 20문제 만점이면 3,360점
  v_max_score := p_correct_count * 150 + greatest(p_correct_count - 2, 0) * 20;
  if p_score is null or p_score < p_correct_count * 100 or p_score > v_max_score then
    raise exception 'INVALID_RECORD: 점수가 허용 범위를 벗어났습니다' using errcode = '22023';
  end if;

  -- 같은 기기 10초 내 연속 저장 제한
  if exists (
    select 1 from public.scores s
    where s.device_id = p_device_id and s.created_at > now() - interval '10 seconds'
  ) then
    raise exception 'RATE_LIMITED: 10초 후 다시 시도하세요' using errcode = 'P0001';
  end if;

  insert into public.scores
    (id, nickname, mode, category, score, correct_count, total_time_sec, category_stats, device_id)
  values
    (p_id, p_nickname, p_mode, p_category, p_score, p_correct_count, p_total_time_sec, p_category_stats, p_device_id);

  return p_id;
end;
$$;

revoke all on function public.submit_score(uuid, uuid, text, text, text, integer, integer, integer, jsonb) from public;
grant execute on function public.submit_score(uuid, uuid, text, text, text, integer, integer, integer, jsonb)
  to anon, authenticated;

-- 4. 랭킹 view ----------------------------------------------------------------
-- board: 'MIXED' 또는 카테고리 코드. 보드별로 닉네임당 최고 기록 1건만 남기고 순위를 매긴다.
-- 정렬: 점수 내림차순 → 정답 수 내림차순 → 소요 시간 오름차순 → 기록 시각 오름차순 (→ id, 완전 동률 대비)
-- 클라이언트의 src/lib/leaderboard.ts(compareEntries)와 같은 규칙이다.
create or replace view public.leaderboard
with (security_invoker = true)
as
with boarded as (
  select
    case when s.mode = 'MIXED' then 'MIXED' else s.category end as board,
    s.id, s.nickname, s.score, s.correct_count, s.total_time_sec, s.created_at
  from public.scores s
),
best as (
  select distinct on (b.board, b.nickname) b.*
  from boarded b
  order by b.board, b.nickname, b.score desc, b.correct_count desc, b.total_time_sec asc, b.created_at asc, b.id asc
)
select
  best.board,
  row_number() over (
    partition by best.board
    order by best.score desc, best.correct_count desc, best.total_time_sec asc, best.created_at asc, best.id asc
  ) as rank,
  best.nickname,
  best.score,
  best.correct_count,
  best.total_time_sec,
  best.created_at
from best;

revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to anon, authenticated;

-- 5. 랭킹 조회 함수 -----------------------------------------------------------
create or replace function public.get_leaderboard(p_board text, p_limit integer default 10)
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
  select l.rank, l.nickname, l.score, l.correct_count, l.total_time_sec, l.created_at
  from public.leaderboard l
  where l.board = p_board
  order by l.rank
  limit least(greatest(coalesce(p_limit, 10), 1), 100);
$$;

create or replace function public.get_player_rank(p_board text, p_nickname text)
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
  select l.rank, l.nickname, l.score, l.correct_count, l.total_time_sec, l.created_at
  from public.leaderboard l
  where l.board = p_board and l.nickname = p_nickname;
$$;

revoke all on function public.get_leaderboard(text, integer) from public;
revoke all on function public.get_player_rank(text, text) from public;
grant execute on function public.get_leaderboard(text, integer) to anon, authenticated;
grant execute on function public.get_player_rank(text, text) to anon, authenticated;
