-- 마이그레이션 실행 후 SQL Editor에서 한 블록씩 실행해 확인한다.
-- SQL Editor는 관리자 권한으로 돌기 때문에, anon 권한 확인은 `set local role anon`으로 흉내 낸다.

-- [1] anon은 테이블에 직접 쓸 수 없어야 한다 → "permission denied" 오류가 나야 정상
begin;
set local role anon;
insert into public.scores (nickname, mode, category, score, correct_count, total_time_sec, device_id)
values ('테스트', 'MIXED', null, 100, 1, 10, gen_random_uuid());
rollback;

-- [2] anon은 device_id를 읽을 수 없어야 한다 → "permission denied" 오류가 나야 정상
begin;
set local role anon;
select device_id from public.scores limit 1;
rollback;

-- [3] RPC 저장 성공 → 1행 반환, 같은 기기 즉시 재저장 → RATE_LIMITED, 같은 id 재전송 → 성공(멱등)
begin;
set local role anon;
select public.submit_score('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000aa',
  '검증용', 'MIXED', null, 470, 3, 30,
  '{"BASIC":{"correct":3,"total":5},"VALUATION":{"correct":0,"total":5},"FINANCE":{"correct":0,"total":5},"LAW_ETHICS":{"correct":0,"total":5}}');
select public.submit_score('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000aa',
  '검증용', 'MIXED', null, 470, 3, 30,
  '{"BASIC":{"correct":3,"total":5},"VALUATION":{"correct":0,"total":5},"FINANCE":{"correct":0,"total":5},"LAW_ETHICS":{"correct":0,"total":5}}');
select * from public.get_leaderboard('MIXED', 10);
rollback;   -- 저장한 검증 데이터는 되돌린다

begin;
set local role anon;
select public.submit_score(gen_random_uuid(), '00000000-0000-4000-8000-0000000000bb',
  '검증용', 'MIXED', null, 100, 1, 10, '{"BASIC":{"correct":1,"total":5},"VALUATION":{"correct":0,"total":5},"FINANCE":{"correct":0,"total":5},"LAW_ETHICS":{"correct":0,"total":5}}');
select public.submit_score(gen_random_uuid(), '00000000-0000-4000-8000-0000000000bb',
  '검증용', 'MIXED', null, 100, 1, 10, '{"BASIC":{"correct":1,"total":5},"VALUATION":{"correct":0,"total":5},"FINANCE":{"correct":0,"total":5},"LAW_ETHICS":{"correct":0,"total":5}}');
-- ↑ 두 번째 호출에서 "RATE_LIMITED" 오류가 나야 정상
rollback;

-- [4] 범위 밖 점수 → "INVALID_RECORD: 점수가 허용 범위를 벗어났습니다"
begin;
set local role anon;
select public.submit_score(gen_random_uuid(), gen_random_uuid(), '검증용', 'CATEGORY', 'BASIC', 3361, 10, 100,
  '{"BASIC":{"correct":10,"total":10}}');
rollback;

-- [5] 20261205140000_ranking_period.sql 확인 -----------------------------------
-- 주 시작: 2026-12-05(토) 13:00 KST → 2026-11-30 00:00 KST (= 2026-11-29 15:00 UTC)
select public.week_start_seoul('2026-12-05 04:00:00+00') = '2026-11-29 15:00:00+00' as week_mid_ok,
       public.week_start_seoul('2026-11-29 15:00:00+00') = '2026-11-29 15:00:00+00' as monday_midnight_ok,
       public.week_start_seoul('2026-11-29 14:59:59+00') = '2026-11-22 15:00:00+00' as sunday_night_ok;
-- 세 값 모두 true여야 한다.

-- 기간별 조회 (anon 권한). 이번 주 결과는 전체 결과의 부분집합이어야 한다.
begin;
set local role anon;
select * from public.get_leaderboard('MIXED', 10, 'ALL');
select * from public.get_leaderboard('MIXED', 10, 'WEEK');
select * from public.get_leaderboard('MIXED');            -- 이전 클라이언트 방식(기간 생략) = ALL
select * from public.get_player_rank('MIXED', '검증용', 'WEEK');
rollback;

-- 잘못된 기간 → "INVALID_PERIOD" 오류가 나야 정상
select * from public.get_leaderboard('MIXED', 10, 'MONTH');
