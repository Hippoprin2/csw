-- 2027-01-02 대표 결정 K0·K1·K3·L1: 기록은 계속 무료 / 구독 = '동작 만들기'(첫 하나 무료) / 출시 때 결제까지
-- 1) 기록 잠금 해제  2) 구독 권한에서 무료 14일 빼기  3) 동작 만들기 표·함수  4) 결제(RevenueCat) 알림 처리  5) 클립 저장소
-- 무료 14일 칸(trial_ends_at)과 재가입 확인(trial_guard)은 그대로 둠: 이제 아무것도 잠그지 않음. 없앨지는 D1 확인 뒤

-- ───────── 1) 기록 잠금 해제: 동의 · 가입 전 1개 한도는 그대로 ─────────
create or replace function public.record_win(p_text text, p_category text, p_source text default 'auto', p_win_date date default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  today date := public.kst_today();
  d date := coalesce(p_win_date, public.kst_today());
  created_today int;
  rewarded_today int;
  earned int := 0;
  w public.wins;
  first boolean;
  n int;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.has_consent(uid) then raise exception 'consent_required'; end if;
  if not public.is_member() then
    if exists (select 1 from public.wins where user_id = uid) then raise exception 'signup_required'; end if;
  end if;
  if d not in (today, today - 1) then raise exception 'invalid_date'; end if;
  if p_source not in ('auto','llm','user') then raise exception 'invalid_source'; end if;

  select count(*) into created_today from public.wins
   where user_id = uid and (created_at at time zone 'Asia/Seoul')::date = today;
  if created_today >= 50 then raise exception 'daily_limit'; end if;

  select not exists (select 1 from public.wins where user_id = uid) into first;

  -- 행 잠금으로 동시 기록에도 번호가 겹치지 않음
  update public.profiles set marbles_total = marbles_total + 1 where id = uid returning marbles_total into n;
  if n is null then raise exception 'not_found'; end if;

  insert into public.wins (user_id, text, category, category_source, win_date, jar_no)
  values (uid, btrim(p_text), p_category, p_source, d, (n - 1) / 50 + 1) returning * into w;

  select count(*) into rewarded_today from public.seed_ledger
   where user_id = uid and reason = 'win' and (created_at at time zone 'Asia/Seoul')::date = today;
  if rewarded_today < 5 then
    earned := 3;
    insert into public.seed_ledger (user_id, delta, reason, ref) values (uid, earned, 'win', w.id::text);
  end if;

  return json_build_object('win', row_to_json(w), 'earned', earned, 'balance', public.seed_balance(),
    'first', first, 'sealed', n % 50 = 0, 'capped', earned = 0);
end $$;

create or replace function public.claim_anon_data(p_anon uuid, p_target uuid)
returns json language plpgsql security definer set search_path = public, auth as $$
declare
  a_anon boolean; t_anon boolean;
  ap public.profiles; tp public.profiles;
  target_new boolean; with_seeds boolean; w record; n int; moved int := 0;
begin
  select is_anonymous into a_anon from auth.users where id = p_anon;
  select is_anonymous into t_anon from auth.users where id = p_target;
  if a_anon is distinct from true then raise exception 'not_anonymous'; end if;
  if t_anon is null or t_anon or p_anon = p_target then raise exception 'bad_target'; end if;
  select * into ap from public.profiles where id = p_anon;
  select * into tp from public.profiles where id = p_target for update;
  target_new := tp.onboarded_at is null; -- 방금 새로 만든 계정 = 가입과 같게 (선물·무료 안내)
  with_seeds := true; -- 기록이 무료라 씨앗도 늘 같이 옮김 (2027-01-02)

  for w in select id from public.wins where user_id = p_anon order by created_at loop
    update public.profiles set marbles_total = marbles_total + 1 where id = p_target returning marbles_total into n;
    update public.wins set user_id = p_target, jar_no = (n - 1) / 50 + 1 where id = w.id;
    moved := moved + 1;
  end loop;
  -- 기록한 날 수(텃밭·마당)는 seed_ledger 'win' 줄로 셈
  if with_seeds then
    update public.seed_ledger set user_id = p_target where user_id = p_anon and reason <> 'onboarding_gift';
  end if;
  update public.app_events set user_id = p_target where user_id = p_anon;

  if target_new then
    update public.profiles
       set pet_name = ap.pet_name,
           consented_at = coalesce(tp.consented_at, ap.consented_at),
           sensitive_consented_at = coalesce(tp.sensitive_consented_at, ap.sensitive_consented_at),
           consent_version = case when tp.consented_at is not null then tp.consent_version else ap.consent_version end,
           onboarded_at = case when coalesce(tp.consented_at, ap.consented_at) is not null then now() end
     where id = p_target;
    if ap.consented_at is not null then
      insert into public.seed_ledger (user_id, delta, reason) values (p_target, 6, 'onboarding_gift') on conflict do nothing;
    end if;
  elsif ap.pet_name not in ('하몽', '꼬마하마') and tp.pet_name in ('하몽', '꼬마하마') then
    update public.profiles set pet_name = ap.pet_name where id = p_target;
  end if;
  return json_build_object('moved', moved, 'target_new', target_new, 'seeds_moved', with_seeds);
end $$;

-- ───────── 2) 구독 권한 = 테스터 또는 유효한 구독 (무료 14일은 더 안 봄) ─────────
create or replace function public.has_access(p_uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.testers where user_id = p_uid)
      or exists (select 1 from public.subscriptions where user_id = p_uid
                  and status in ('active', 'cancelled', 'grace') and expires_at > now())
$$;
revoke execute on function public.has_access(uuid) from public, anon, authenticated;

-- ───────── 3) 동작 만들기 ─────────
-- 고를 수 있는 조합 (클립 1개 = 한 줄). 소품을 더하면 여기에 줄만 더하고 클립을 올리면 앱 업데이트 없이 나옴
create table if not exists public.maker_clips (
  id text primary key,                       -- '<소품>_<움직임>' = 파일 이름
  prop text not null, prop_name text not null, prop_sort int not null,
  move text not null, move_name text not null, move_sort int not null,
  duration_ms int not null check (duration_ms between 500 and 10000),
  ver int not null default 1,                -- 클립을 다시 뽑으면 올림 (파일 이름에 들어가 기기 캐시를 새로 받음)
  active boolean not null default true,
  public_name text check (char_length(public_name) between 1 and 20), -- '다른 단짝들이 배운 동작' 이름. 대표가 보고 적은 것만 공개
  unique (prop, move)
);
alter table public.maker_clips enable row level security;
drop policy if exists "maker clips read" on public.maker_clips;
create policy "maker clips read" on public.maker_clips for select to authenticated using (active);
revoke all on public.maker_clips from anon, authenticated;
grant select on public.maker_clips to authenticated;

-- 가르친 동작: 기록에 word가 나오면 단짝이 clip을 함. 구독이 끝나도 그대로 남음 (잃는 장치 없음)
create table if not exists public.user_motions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  clip_id text not null references public.maker_clips(id),
  word text not null check (char_length(word) between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists user_motions_word on public.user_motions (user_id, lower(word));
create index if not exists user_motions_clip on public.user_motions (clip_id);
alter table public.user_motions enable row level security;
drop policy if exists "own motions read" on public.user_motions;
create policy "own motions read" on public.user_motions for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.user_motions from anon, authenticated;
grant select on public.user_motions to authenticated;

create or replace function public.clean_motion_word(p_word text) returns text
language plpgsql immutable set search_path = public as $$
declare k text := btrim(regexp_replace(coalesce(p_word, ''), '\s+', ' ', 'g'));
begin
  if char_length(k) < 1 or char_length(k) > 20 then raise exception 'bad_word'; end if;
  return k;
end $$;
revoke execute on function public.clean_motion_word(text) from public, anon, authenticated;

-- 새로 가르치기: 첫 하나는 누구나, 그다음부터 구독
create or replace function public.teach_motion(p_clip text, p_word text) returns public.user_motions
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); k text; n int; r public.user_motions;
begin
  perform public.require_member();
  k := public.clean_motion_word(p_word);
  if not exists (select 1 from public.maker_clips where id = p_clip and active) then raise exception 'bad_clip'; end if;
  perform 1 from public.profiles where id = uid for update; -- 동시에 두 번 눌러도 무료는 하나
  select count(*) into n from public.user_motions where user_id = uid;
  if n >= 1 and not public.has_access(uid) then raise exception 'subscription_required'; end if;
  if n >= 300 then raise exception 'too_many'; end if; -- 자동 프로그램 막기용. 화면에 말하지 않음
  insert into public.user_motions (user_id, clip_id, word) values (uid, p_clip, k) returning * into r;
  return r;
exception when unique_violation then raise exception 'word_taken';
end $$;
revoke execute on function public.teach_motion(text, text) from public, anon;
grant execute on function public.teach_motion(text, text) to authenticated;

-- 바꾸기: 이미 가르친 것은 구독과 상관없이 언제든
create or replace function public.change_motion(p_id bigint, p_clip text, p_word text) returns public.user_motions
language plpgsql security definer set search_path = public as $$
declare k text; r public.user_motions;
begin
  perform public.require_member();
  k := public.clean_motion_word(p_word);
  if not exists (select 1 from public.maker_clips where id = p_clip and active) then raise exception 'bad_clip'; end if;
  update public.user_motions set clip_id = p_clip, word = k, updated_at = now()
   where id = p_id and user_id = auth.uid() returning * into r;
  if r.id is null then raise exception 'not_found'; end if;
  return r;
exception when unique_violation then raise exception 'word_taken';
end $$;
revoke execute on function public.change_motion(bigint, text, text) from public, anon;
grant execute on function public.change_motion(bigint, text, text) to authenticated;

-- 다른 단짝들이 배운 동작: 5명 이상이 고른 조합 + 대표가 이름을 확인한 것만. 인원수·만든 사람·각자 적은 말은 안 내보냄
create or replace function public.shared_motions() returns table (clip_id text, name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.public_name from public.maker_clips c
   where auth.uid() is not null and c.active and c.public_name is not null
     and (select count(distinct m.user_id) from public.user_motions m where m.clip_id = c.id) >= 5
     and not exists (select 1 from public.user_motions m where m.clip_id = c.id and m.user_id = auth.uid())
   order by c.prop_sort, c.move_sort
$$;
revoke execute on function public.shared_motions() from public, anon;
grant execute on function public.shared_motions() to authenticated;

insert into public.maker_clips (id, prop, prop_name, prop_sort, move, move_name, move_sort, duration_ms)
select p.id || '_' || m.id, p.id, p.name, p.s, m.id, m.name, m.s, 3500
  from (values ('hike', '배낭·지팡이', 1), ('tennis', '라켓', 2), ('paint', '붓·팔레트', 3), ('guitar', '기타', 4),
               ('camera', '카메라', 5), ('weight', '아령', 6), ('mic', '마이크', 7), ('umbrella', '우산', 8)) p(id, name, s)
 cross join (values ('stand', '가만히 서기', 1), ('walk', '걷기', 2), ('hop', '뛰기', 3), ('sit', '앉기', 4), ('sway', '몸 흔들기', 5)) m(id, name, s)
 where p.id || '_' || m.id not in ('tennis_sit', 'weight_hop', 'paint_hop', 'umbrella_sit') -- 몸이 어색한 조합
on conflict (id) do nothing;

-- ───────── 4) 결제 알림 (RevenueCat 웹훅 → Edge Function revenuecat-webhook → 여기) ─────────
alter table public.subscriptions add column if not exists last_event_ms bigint; -- 늦게 온 옛 알림이 새 상태를 덮지 않게

-- 같은 알림이 여러 번 와도 한 번만 처리. 표 저장과 반영이 한 트랜잭션이라 중간에 실패하면 다시 받아 처리됨
create or replace function public.apply_subscription_event(p_event jsonb) returns text
language plpgsql security definer set search_path = public, auth as $$
declare
  eid text := p_event ->> 'id'; t text := p_event ->> 'type';
  ts bigint := coalesce((p_event ->> 'event_timestamp_ms')::bigint, 0);
  ids text[]; uid uuid; st text; sto text; ends timestamptz; moved int; n int;
begin
  if coalesce(eid, '') = '' or coalesce(t, '') = '' then raise exception 'bad_event'; end if;

  -- 누구 것인지: 앱이 로그인 때 알려준 우리 계정 id (없는 계정이면 null로 보관만)
  ids := array_remove(array[p_event ->> 'app_user_id', p_event ->> 'original_app_user_id']
         || coalesce((select array_agg(x) from jsonb_array_elements_text(
              case when jsonb_typeof(p_event -> 'aliases') = 'array' then p_event -> 'aliases' else '[]'::jsonb end) x), '{}'), null);
  select u.id into uid from unnest(ids) with ordinality i(v, o) join auth.users u on u.id::text = lower(i.v) order by i.o limit 1;

  insert into public.subscription_events (id, user_id, type, payload) values (eid, uid, t, p_event) on conflict (id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return 'duplicate'; end if;
  update public.subscription_events set processed_at = now() where id = eid;

  -- 구매 복원으로 다른 계정에 옮겨짐: 남은 구독 줄을 새 계정으로. 지운 계정 것은 예전 알림의 거래 번호로 찾음
  if t = 'TRANSFER' then
    select u.id into uid from jsonb_array_elements_text(coalesce(p_event -> 'transferred_to', '[]'::jsonb)) v
      join auth.users u on u.id::text = lower(v) limit 1;
    if uid is null then return 'no_user'; end if;
    update public.subscription_events set user_id = uid where id = eid;
    update public.subscriptions s set user_id = uid, user_deleted_at = null, updated_at = now()
     where s.expires_at > now() and s.user_id is distinct from uid
       and (s.user_id::text in (select lower(v) from jsonb_array_elements_text(coalesce(p_event -> 'transferred_from', '[]'::jsonb)) v)
            or (s.user_id is null and s.original_transaction_id in (
                 select e.payload ->> 'original_transaction_id' from public.subscription_events e
                  where e.payload ->> 'app_user_id' in (select v from jsonb_array_elements_text(coalesce(p_event -> 'transferred_from', '[]'::jsonb)) v))));
    get diagnostics moved = row_count;
    return 'transferred:' || moved;
  end if;

  sto := case p_event ->> 'store' when 'APP_STORE' then 'app_store' when 'MAC_APP_STORE' then 'app_store'
                                  when 'PLAY_STORE' then 'play_store' when 'TEST_STORE' then 'test' end;
  st := case
    when t in ('INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'SUBSCRIPTION_EXTENDED', 'REFUND_REVERSED') then 'active'
    when t = 'CANCELLATION' and (p_event ->> 'cancel_reason' = 'CUSTOMER_SUPPORT' or coalesce((p_event ->> 'price')::numeric, 0) < 0) then 'refunded'
    when t = 'CANCELLATION' and p_event ->> 'cancel_reason' = 'BILLING_ERROR' then null -- 결제 실패는 BILLING_ISSUE가 처리
    when t = 'CANCELLATION' then 'cancelled'
    when t = 'BILLING_ISSUE' then case when p_event ->> 'grace_period_expiration_at_ms' is not null then 'grace' else 'billing_retry' end
    when t = 'EXPIRATION' then 'expired' end;
  ends := to_timestamp(coalesce(case when st = 'grace' then (p_event ->> 'grace_period_expiration_at_ms')::bigint end, (p_event ->> 'expiration_at_ms')::bigint) / 1000.0);
  if st is null or sto is null or ends is null or p_event ->> 'transaction_id' is null then return 'ignored'; end if; -- TEST, PRODUCT_CHANGE 등은 원본만 보관

  insert into public.subscriptions as s (user_id, store, product_id, original_transaction_id, transaction_id, period_start, expires_at, status, environment, last_event_ms)
  values (uid, sto, coalesce(p_event ->> 'product_id', ''), coalesce(p_event ->> 'original_transaction_id', p_event ->> 'transaction_id'), p_event ->> 'transaction_id',
          to_timestamp(coalesce((p_event ->> 'purchased_at_ms')::bigint, ts) / 1000.0), ends, st,
          case when p_event ->> 'environment' = 'SANDBOX' then 'sandbox' else 'production' end, ts)
  on conflict (store, transaction_id) do update
     set user_id = coalesce(excluded.user_id, s.user_id), product_id = excluded.product_id, expires_at = excluded.expires_at,
         status = excluded.status, last_event_ms = excluded.last_event_ms, updated_at = now()
   where coalesce(s.last_event_ms, 0) <= excluded.last_event_ms;
  get diagnostics n = row_count;
  return case when n = 0 then 'stale' when uid is null then 'no_user' else st end;
end $$;
revoke execute on function public.apply_subscription_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_subscription_event(jsonb) to service_role;

-- ───────── 5) 클립 저장소: 누구나 읽기(그림 파일뿐), 올리기는 service role만 ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('motions', 'motions', true, 2097152, array['image/webp'])
on conflict (id) do nothing;
