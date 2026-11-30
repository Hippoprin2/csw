-- 2026-11-30 계정 삭제·재가입 정리 (대표 결정 D1·D3, STATUS 결정 사항 2026-11-30)
-- 1) trial_guard: 탈퇴한 정식 계정의 로그인 식별값 HMAC 1년 보관 → 1년 안 같은 로그인 계정 재가입 = 무료 없음
--    hash = HMAC-SHA256(Vault 'trial_guard_key', provider || ':' || 식별값). 식별값 = identities.provider_id, email = lower(이메일)
--    비밀키는 Vault에만 (scripts/set_trial_guard_key.py, .env.local TRIAL_GUARD_KEY 백업). 이 파일·git에는 없음
-- 2) apple_tokens: Apple 로그인 refresh token (계정 삭제 때 Apple auth/revoke용, 가이드라인 5.1.1(v)). 서버 전용
-- 3) 1년 지난 줄 매일 정리 (pg_cron)

create table if not exists public.trial_guard (
  hash text primary key,
  deleted_at timestamptz not null default now()
);
alter table public.trial_guard enable row level security; -- 정책 없음 = 앱에서 못 읽고 못 씀
revoke all on public.trial_guard from public, anon, authenticated;

create table if not exists public.apple_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);
alter table public.apple_tokens enable row level security;
revoke all on public.apple_tokens from public, anon, authenticated;

-- 식별값 하나 → hash (키 없으면 오류: 조용히 빈 값이 저장되지 않게)
create or replace function public.trial_guard_hash(p_provider text, p_ident text) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
declare k text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'trial_guard_key';
  if k is null or k = '' then raise exception 'no_trial_guard_key'; end if;
  return encode(extensions.hmac(convert_to(p_provider || ':' || p_ident, 'UTF8'), convert_to(k, 'UTF8'), 'sha256'), 'hex');
end $$;

-- 그 계정의 로그인 식별값 hash 전부 (연결된 로그인 방식마다 한 줄)
create or replace function public.trial_guard_hashes(p_uid uuid) returns setof text
language sql stable security definer set search_path = public, auth as $$
  select distinct public.trial_guard_hash(x.provider, x.ident) from (
    select i.provider,
           case when i.provider = 'email' then lower(coalesce(i.identity_data ->> 'email', u.email)) else i.provider_id end as ident
      from auth.identities i join auth.users u on u.id = i.user_id
     where i.user_id = p_uid
    union
    -- 익명 → 이메일 연결 중(아직 email identity 전)도 같은 값으로 보이게
    select 'email', lower(u.email) from auth.users u
     where u.id = p_uid and u.email is not null and u.email <> ''
       and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'email')
  ) x where x.ident is not null and x.ident <> ''
$$;

-- 탈퇴 때 기록: 무료를 받은 정식 계정만 (가입 전 임시 계정·7일 정리·claim-anon 병합은 기록 안 함)
create or replace function public.trial_guard_record(p_uid uuid) returns int
language plpgsql security definer set search_path = public, auth as $$
declare n int := 0;
begin
  if not exists (select 1 from public.profiles p join auth.users u on u.id = p.id
                  where p.id = p_uid and p.signed_up_at is not null and not coalesce(u.is_anonymous, false)) then
    return 0;
  end if;
  insert into public.trial_guard (hash, deleted_at)
  select h, now() from public.trial_guard_hashes(p_uid) h
  on conflict (hash) do update set deleted_at = excluded.deleted_at;
  get diagnostics n = row_count;
  return n;
end $$;

-- 가입·로그인 방식 연결 때 확인: 1년 안 탈퇴한 같은 로그인 계정이면 무료 없음 (trial_ends_at = now())
create or replace function public.trial_guard_apply(p_uid uuid) returns boolean
language plpgsql security definer set search_path = public, auth as $$
begin
  if not exists (select 1 from public.trial_guard g
                  where g.deleted_at > now() - interval '1 year'
                    and g.hash in (select public.trial_guard_hashes(p_uid))) then
    return false;
  end if;
  update public.profiles set trial_ends_at = now()
   where id = p_uid and (trial_ends_at is null or trial_ends_at > now());
  return true;
end $$;

-- 로그인 방식이 새로 붙을 때 (카카오·구글·Apple 가입/연결, 이메일 가입). users insert 때는 identity가 아직 없어서 여기서 봄
create or replace function public.handle_identity_added() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.trial_guard_apply(new.user_id);
  return new;
exception when others then
  return new; -- 확인이 실패해도 로그인은 막지 않음
end $$;
drop trigger if exists on_auth_identity_added on auth.identities;
create trigger on_auth_identity_added after insert on auth.identities
  for each row execute function public.handle_identity_added();

-- 익명 → 정식 연결: 기존 동작 + 마지막에 확인 (identity가 먼저 붙었으면 위 트리거가 이미 처리, coalesce가 now() 유지)
create or replace function public.handle_user_linked()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(old.is_anonymous, false) and not coalesce(new.is_anonymous, false) then
    update public.profiles
       set signed_up_at = coalesce(signed_up_at, now()),
           trial_ends_at = coalesce(trial_ends_at, public.trial_end_for(now())),
           onboarded_at = case when consented_at is not null then coalesce(onboarded_at, now()) else onboarded_at end
     where id = new.id;
    if exists (select 1 from public.profiles where id = new.id and consented_at is not null) then
      insert into public.seed_ledger (user_id, delta, reason) values (new.id, 6, 'onboarding_gift') on conflict do nothing;
    end if;
    begin
      perform public.trial_guard_apply(new.id);
    exception when others then null;
    end;
  end if;
  return new;
end $$;

-- 예전 RPC도 기록은 하게 (앱은 이제 Edge Function delete-account를 씀: 기록 → 카카오 unlink → Apple revoke → 삭제)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  perform public.trial_guard_record(auth.uid());
  delete from auth.users where id = auth.uid();
end $$;

-- 1년 지난 줄 삭제
create or replace function public.purge_trial_guard() returns int
language sql security definer set search_path = public as $$
  with d as (delete from public.trial_guard where deleted_at < now() - interval '1 year' returning 1)
  select count(*)::int from d
$$;

revoke execute on function public.trial_guard_hash(text, text), public.trial_guard_hashes(uuid), public.trial_guard_record(uuid),
  public.trial_guard_apply(uuid), public.purge_trial_guard(), public.handle_identity_added() from public, anon, authenticated;
grant execute on function public.trial_guard_record(uuid), public.purge_trial_guard() to service_role;

select cron.unschedule('purge-trial-guard-1y') where exists (select 1 from cron.job where jobname = 'purge-trial-guard-1y');
select cron.schedule('purge-trial-guard-1y', '47 3 * * *', 'select public.purge_trial_guard()');
