-- =============================================================================
-- 랭킹 관리용 쿼리 (Supabase SQL Editor 전용)
-- SQL Editor는 관리자(postgres) 권한으로 실행되어 RLS를 거치지 않는다. 앱 사용자는 이 쿼리를 실행할 수 없다.
--
-- 사용법: 필요한 블록만 드래그로 선택해 실행한다 (선택하지 않고 Run을 누르면 파일 전체가 실행된다).
-- 삭제 쿼리는 실수로 전체 실행해도 지워지지 않도록 모두 주석(--) 처리해 두었다. 쓸 때 줄 앞의 '-- '를 지운다.
-- 삭제는 실행 즉시 확정되고 되돌릴 수 없다 (SQL Editor는 실행할 때마다 자동 커밋한다).
--   1) 먼저 같은 조건의 [조회] 쿼리로 대상과 개수를 확인하고
--   2) 삭제 쿼리를 실행한다. 지워진 행이 결과로 표시된다 (returning).
-- '여기를_바꾸세요' 부분을 실제 값으로 바꾼다.
-- =============================================================================


-- [조회 1] 최근 기록 50건 -------------------------------------------------------
select id, created_at at time zone 'Asia/Seoul' as 기록시각_kst,
       nickname, mode, category, score, correct_count, total_time_sec, device_id
from public.scores
order by created_at desc
limit 50;


-- [조회 2] 도배 의심: 최근 24시간 동안 기록이 많은 기기 ---------------------------
select device_id, count(*) as 기록수, count(distinct nickname) as 닉네임수,
       min(created_at) at time zone 'Asia/Seoul' as 처음, max(created_at) at time zone 'Asia/Seoul' as 마지막,
       array_agg(distinct nickname) as 닉네임들
from public.scores
where created_at > now() - interval '24 hours'
group by device_id
having count(*) >= 20
order by 기록수 desc;


-- [조회 3] 조작 의심: 점수가 매우 높은데 소요 시간이 지나치게 짧은 기록 ------------------
-- (20문제를 모두 맞히려면 문제를 읽는 시간만 해도 보통 1분 이상 걸린다)
select id, created_at at time zone 'Asia/Seoul' as 기록시각_kst, nickname, score, correct_count, total_time_sec, device_id
from public.scores
where correct_count >= 15 and total_time_sec < correct_count * 3
order by score desc;


-- [조회 4] 금칙어 닉네임 (20261205160000_nickname_filter.sql 실행 후 사용. 그 전에 저장된 기록 점검용) ----------
select id, nickname, score, created_at at time zone 'Asia/Seoul' as 기록시각_kst
from public.scores
where public.is_banned_nickname(nickname);


-- [삭제 1] 특정 닉네임의 기록 전부 ---------------------------------------------------
-- delete from public.scores where nickname = '여기를_바꾸세요' returning id, nickname, score;


-- [삭제 2] 기록 하나 (조회 결과의 id) ------------------------------------------------
-- delete from public.scores where id = '00000000-0000-0000-0000-000000000000' returning id, nickname, score;


-- [삭제 3] 도배한 기기의 기록 전부 (조회 2의 device_id) ---------------------------------
-- delete from public.scores where device_id = '00000000-0000-0000-0000-000000000000' returning id, nickname, score;


-- [삭제 4] 금칙어 닉네임 기록 전부 (조회 4 대상) -----------------------------------------
-- delete from public.scores where public.is_banned_nickname(nickname) returning id, nickname, score;


-- [삭제 5] 특정 시각 이전 기록 전부 (예: 테스트 기간 기록 정리) ----------------------------
-- delete from public.scores where created_at < '2026-12-06 00:00:00+09' returning id, nickname, score;


-- [전체 초기화] 모든 기록 삭제 — 정말 필요할 때만 ------------------------------------------
-- delete from public.scores;
