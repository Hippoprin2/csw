-- S1 (2026-12-07, 대표 OK): AI 분류 서비스 전체 하루 상한(차단기).
-- 사용자·IP 한도는 계정/IP를 바꾸면 우회되므로, 오늘(KST) OpenAI까지 간 호출 총수를 센다.
-- 분류 함수(classify)가 service role로만 부른다. 넘으면 그날은 429 → 앱은 키워드 분류로 저장(기록은 그대로).
-- tripped_at = 그날 처음 상한을 넘은 시각 (알림 감시 스크립트가 읽음). 본문·사용자 ID는 저장하지 않는다.
create table if not exists public.classify_global_usage (
  day date primary key,
  count int not null default 0,
  tripped_at timestamptz
);
alter table public.classify_global_usage enable row level security;
revoke all on public.classify_global_usage from public, anon, authenticated;

create or replace function public.bump_classify_global(p_limit int) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.classify_global_usage (day, count) values (public.kst_today(), 1)
  on conflict (day) do update set count = classify_global_usage.count + 1
  returning count into n;
  if p_limit is not null and n > p_limit then
    update public.classify_global_usage set tripped_at = now()
     where day = public.kst_today() and tripped_at is null;
  end if;
  delete from public.classify_global_usage where day < public.kst_today() - 90;
  return n;
end $$;
revoke execute on function public.bump_classify_global(int) from public, anon, authenticated;
grant execute on function public.bump_classify_global(int) to service_role;

-- S2: 보안 점검 경고(function_search_path_mutable) 정리. 둘 다 security definer 아님, 동작 변화 없음
alter function public.kst_today() set search_path = public;
alter function public.zone_price(int) set search_path = public;
