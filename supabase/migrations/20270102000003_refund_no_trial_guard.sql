-- 약관·처리방침 2027-01-02 수정에 서버를 맞춤 (대표 결정 R4 A·D1 A, MONETIZATION 7장)
-- 1) 환불 확인용: 구독 권한으로 방을 새로 고른 시각
-- 2) 없어진 무료 14일의 흔적 지우기: 무료 끝나는 날(profiles.trial_ends_at), 재가입 확인용 변환값(trial_guard)과 비밀키
-- ⚠ 적용 순서: Edge Function delete-account를 먼저 배포(trial_guard_record를 더 안 부름) → 이 파일

-- ───────── 1) 구독용 방을 새로 고른 시각 ─────────
alter table public.profiles add column if not exists room_used_at timestamptz; -- 이미 쓰던 방(room_kept)으로 돌아가는 것은 구독이 없어도 되므로 안 셈

create or replace function public.set_room(p_room text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); kept text; is_new boolean;
begin
  perform public.require_member();
  if p_room is null or p_room not in ('basic', 'sea') then raise exception 'bad_room'; end if; -- 방을 더하면 여기에도 더함
  select room_kept into kept from public.profiles where id = uid for update;
  is_new := p_room <> 'basic' and p_room is distinct from kept;
  if is_new and not public.has_access(uid) then raise exception 'subscription_required'; end if;
  update public.profiles
     set room_theme = p_room, room_kept = case when p_room = 'basic' then room_kept else p_room end,
         room_used_at = case when is_new then now() else room_used_at end
   where id = uid returning room_kept into kept;
  return jsonb_build_object('room_theme', p_room, 'room_kept', kept);
end $$;
revoke execute on function public.set_room(text) from public, anon;
grant execute on function public.set_room(text) to authenticated;

-- ───────── 2) 무료 14일 흔적 없애기 ─────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, signed_up_at)
  values (new.id, case when coalesce(new.is_anonymous, false) then null else now() end) on conflict do nothing;
  return new;
end $$;

create or replace function public.handle_user_linked()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(old.is_anonymous, false) and not coalesce(new.is_anonymous, false) then
    update public.profiles
       set signed_up_at = coalesce(signed_up_at, now()),
           onboarded_at = case when consented_at is not null then coalesce(onboarded_at, now()) else onboarded_at end
     where id = new.id;
    if exists (select 1 from public.profiles where id = new.id and consented_at is not null) then
      insert into public.seed_ledger (user_id, delta, reason) values (new.id, 6, 'onboarding_gift') on conflict do nothing;
    end if;
  end if;
  return new;
end $$;

create or replace function public.access_state() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'access', public.has_access(auth.uid()),
    'tester', exists (select 1 from public.testers where user_id = auth.uid()),
    'sub_expires_at', (select max(expires_at) from public.subscriptions where user_id = auth.uid()
                        and status in ('active', 'cancelled', 'grace')),
    'sub_status', (select status from public.subscriptions where user_id = auth.uid() order by expires_at desc limit 1)
  )
$$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;

select cron.unschedule('purge-trial-guard-1y') where exists (select 1 from cron.job where jobname = 'purge-trial-guard-1y');
drop trigger if exists on_auth_identity_added on auth.identities;
drop function if exists public.handle_identity_added();
drop function if exists public.trial_guard_apply(uuid);
drop function if exists public.trial_guard_record(uuid);
drop function if exists public.trial_guard_hashes(uuid);
drop function if exists public.trial_guard_hash(text, text);
drop function if exists public.purge_trial_guard();
drop table if exists public.trial_guard;
alter table public.profiles drop column if exists trial_ends_at;
drop function if exists public.trial_end_for(timestamptz);
do $$ begin
  if to_regclass('vault.secrets') is not null then delete from vault.secrets where name = 'trial_guard_key'; end if;
end $$;
