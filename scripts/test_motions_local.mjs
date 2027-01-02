// 기록 무료·동작 만들기·결제 알림·방 바꾸기 서버 규칙 시험. 내 컴퓨터 안 임시 DB(PGlite)에 migration을 전부 올려서 봄 — 운영 DB에 접속하지 않음
// 준비: 아무 임시 폴더에서 npm i @electric-sql/pglite
// 사용: node scripts/test_motions_local.mjs <그 임시 폴더>
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = join(process.argv[2] ?? '', 'node_modules/@electric-sql/pglite/dist');
const { PGlite } = await import(pathToFileURL(join(pkg, 'index.js')));
const { pgcrypto } = await import(pathToFileURL(join(pkg, 'contrib/pgcrypto.js')));
const db = new PGlite({ extensions: { pgcrypto } });

// Supabase가 만들어 두는 것 중 migration이 쓰는 것만 흉내
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema extensions; create schema vault; create schema cron; create schema storage;
  create extension pgcrypto schema extensions;
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, is_anonymous boolean default false, raw_user_meta_data jsonb, raw_app_meta_data jsonb, created_at timestamptz default now());
  create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, provider text, provider_id text, identity_data jsonb);
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select auth.jwt() ->> 'role' $$;
  create table vault.secrets (name text, decrypted_secret text); insert into vault.secrets values ('trial_guard_key', 'local'), ('other', 'x'); create view vault.decrypted_secrets as select * from vault.secrets;
  create table cron.job (jobname text);
  create function cron.schedule(text, text, text) returns bigint language sql as $$ insert into cron.job values ($1); select 1::bigint $$;
  create function cron.unschedule(text) returns boolean language sql as $$ delete from cron.job where jobname = $1; select true $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
`);
const sqlOf = (f) => readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8').replace(/^create extension.*$/gim, '');
const files = readdirSync(join(ROOT, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
for (const f of files) {
  try { await db.exec(sqlOf(f)); } catch (e) { console.error('migration 실패', f, e.message); process.exit(1); }
}
for (const f of files.slice(-4)) await db.exec(sqlOf(f)); // 두 번 적용해도 되는지
console.log(`migration ${files.length}개 적용`);

let bad = 0, count = 0;
const check = (name, ok, extra) => { count++; if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || extra === undefined ? '' : `  [${JSON.stringify(extra)}]`)); };
const q = async (sql, p = []) => (await db.query(sql, p)).rows;
async function as(uid, sql, p = [], anon = false) { // 앱에서 부르는 것처럼 (RLS·권한 적용)
  try {
    return await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated', is_anonymous: anon })]);
      await tx.exec('set local role authenticated');
      return { rows: (await tx.query(sql, p)).rows };
    });
  } catch (e) { return { err: e.message }; }
}
const user = async (anon = false) => (await q(`insert into auth.users (email, is_anonymous) values ($1, $2) returning id`, [anon ? null : `u${Math.random()}@example.com`, anon]))[0].id;
const member = async () => { const u = await user(); await as(u, `select give_consent('2027-01-02', true)`); return u; };
const win = (u, t = '등산 다녀왔다', anon = false) => as(u, `select record_win($1, 'move', 'user') r`, [t], anon);
const teach = (u, c, w) => as(u, `select * from teach_motion($1, $2)`, [c, w]);
const DAY = 86400000, now = Date.now();
let seq = 0;
const ev = (type, uid, o = {}) => ({ id: `e${++seq}`, type, app_user_id: uid, original_app_user_id: uid, aliases: [uid], event_timestamp_ms: now + seq, product_id: 'csw.monthly',
  store: 'APP_STORE', environment: 'SANDBOX', transaction_id: 't1', original_transaction_id: 'o1', purchased_at_ms: now - DAY, expiration_at_ms: now + 29 * DAY, price: 2.1, ...o });
const apply = async (e) => (await q(`select apply_subscription_event($1) r`, [e]))[0].r;
const access = async (u) => (await as(u, `select access_state() a`)).rows[0].a;

// 1. 기록은 무료
const A = await member();
check('무료 14일이 지나고 구독이 없어도 기록됨', !(await win(A)).err);
check('구독 권한은 없음', (await access(A)).access === false);
const N = await user(true);
check('동의 전에는 기록 안 됨', (await win(N, 'x', true)).err?.includes('consent_required'));
await as(N, `select give_consent('2027-01-02')`, [], true);
check('가입 전 첫 기록', !(await win(N, 'x', true)).err);
check('가입 전 두 번째는 가입 필요', (await win(N, 'x', true)).err?.includes('signup_required'));
const mv = (await q(`select claim_anon_data($1, $2) r`, [N, A]))[0].r;
check('가입 전 기록 옮기기: 씨앗도 옮김', mv.moved === 1 && mv.seeds_moved === true, mv);

// 2. 동작 만들기
const clips = (await as(A, `select id from maker_clips`)).rows;
check('고를 수 있는 조합 36개', clips.length === 36, clips.length);
const webp = readdirSync(join(ROOT, 'design/character/export/maker/v1')).filter((f) => f.endsWith('.webp') && !f.includes('.thumb.')).map((f) => f.slice(0, -5)).sort();
check('클립 파일이 조합마다 하나씩 있음', JSON.stringify(webp) === JSON.stringify(clips.map((c) => c.id).sort()), webp.length);
const first = await teach(A, 'hike_walk', '  등산  ');
check('첫 동작은 무료', first.rows?.[0].word === '등산', first);
check('두 번째는 구독 필요', (await teach(A, 'tennis_hop', '테니스')).err?.includes('subscription_required'));
const ch = (id, c, w, u = A) => as(u, `select * from change_motion($1, $2, $3)`, [id, c, w]);
check('무료 동작은 못 바꿈 (다른 동작·말만·모습만)', (await Promise.all([['tennis_hop', '테니스'], ['hike_walk', '산책'], ['hike_stand', '등산']].map(([c, w]) => ch(first.rows[0].id, c, w)))).every((r) => r.err?.includes('subscription_required')));
check('거절된 뒤에도 가르친 그대로', JSON.stringify((await as(A, `select clip_id, word from user_motions`)).rows) === JSON.stringify([{ clip_id: 'hike_walk', word: '등산' }]));
await q(`insert into testers (user_id) values ($1)`, [A]); // 권한 있는 동안 바꾸기
check('권한이 있으면 바꿀 수 있음', (await ch(first.rows[0].id, 'tennis_hop', '테니스')).rows?.[0].clip_id === 'tennis_hop');
check('없는 조합 거절', (await ch(first.rows[0].id, 'tennis_sit', '테니스')).err?.includes('bad_clip'));
check('21자·빈 말 거절', (await ch(first.rows[0].id, 'mic_sway', 'ㄱ'.repeat(21))).err?.includes('bad_word') && (await ch(first.rows[0].id, 'mic_sway', ' ')).err?.includes('bad_word'));
const B = await member(); await q(`insert into testers (user_id) values ($1)`, [B]);
check('남의 동작은 안 보이고 못 바꿈', (await as(B, `select * from user_motions`)).rows.length === 0 && (await ch(first.rows[0].id, 'mic_sway', 'x', B)).err?.includes('not_found'));
await q(`delete from testers where user_id in ($1, $2)`, [A, B]);
check('표에 바로 넣기·고치기·지우기 안 됨', (await as(B, `insert into user_motions (user_id, clip_id, word) values ($1, 'mic_sway', 'x')`, [B])).err && (await as(A, `update user_motions set word = 'x'`)).err && (await as(A, `delete from user_motions`)).err);
check('조합 표는 앱에서 못 고침', !!(await as(A, `update maker_clips set public_name = 'x'`)).err);
const N2 = await user(true); await as(N2, `select give_consent('2027-01-02')`, [], true);
check('가입 전에는 못 가르침', (await as(N2, `select * from teach_motion('hike_walk', '등산')`, [], true)).err?.includes('signup_required'));
await q(`insert into testers (user_id) values ($1)`, [B]);
await teach(B, 'hike_walk', '등산');
check('테스터는 여러 개', !(await teach(B, 'mic_sway', '노래')).err);
check('같은 말은 하나만', (await teach(B, 'mic_sway', '등산')).err?.includes('word_taken'));

check('원하는 소품 알려주기 저장', !(await as(B, `select request_motion('낚싯대', 'prop')`)).err && (await q(`select keyword, category from motion_requests`))[0]?.category === 'prop', await as(B, `select request_motion('연', 'prop')`));

// 3. 다른 단짝들이 배운 동작
for (let i = 0; i < 4; i++) await teach(await member(), 'hike_walk', `말${i}`);
const shared = async (u) => (await as(u, `select * from shared_motions()`)).rows;
check('5명이 골라도 이름 확인 전에는 안 나옴', (await shared(A)).length === 0);
await q(`update maker_clips set public_name = '등산' where id = 'hike_walk'`);
check('이름을 확인하면 나옴 (이름만)', JSON.stringify(await shared(A)) === JSON.stringify([{ clip_id: 'hike_walk', name: '등산' }]), await shared(A));
check('이미 배운 사람에게는 안 나옴', (await shared(B)).length === 0);
await q(`update maker_clips set public_name = '노래' where id = 'mic_sway'`);
check('한 명만 고른 조합은 이름이 있어도 안 나옴', (await shared(A)).length === 1);

// 4. 결제 알림
check('앱에서는 결제 알림 함수를 못 부름', !!(await as(A, `select apply_subscription_event('{}')`)).err);
const e1 = ev('INITIAL_PURCHASE', A);
check('구독 시작', (await apply(e1)) === 'active' && (await access(A)).access === true);
check('같은 알림 두 번', (await apply(e1)) === 'duplicate' && (await q(`select count(*)::int n from subscriptions`))[0].n === 1);
check('구독 중에는 더 가르침', !(await teach(A, 'guitar_sit', '기타')).err);
const old = ev('INITIAL_PURCHASE', A, { event_timestamp_ms: 1 });
check('해지: 기간 끝까지 씀', (await apply(ev('CANCELLATION', A, { cancel_reason: 'UNSUBSCRIBE' }))) === 'cancelled' && (await access(A)).access === true);
check('늦게 온 옛 알림은 무시', (await apply(old)) === 'stale' && (await access(A)).sub_status === 'cancelled');
check('해지 취소', (await apply(ev('UNCANCELLATION', A))) === 'active');
check('갱신은 새 줄', (await apply(ev('RENEWAL', A, { transaction_id: 't2', expiration_at_ms: now + 59 * DAY }))) === 'active' && (await q(`select count(*)::int n from subscriptions`))[0].n === 2);
check('결제 실패 + 유예', (await apply(ev('BILLING_ISSUE', A, { transaction_id: 't2', expiration_at_ms: now - DAY, grace_period_expiration_at_ms: now + 15 * DAY }))) === 'grace');
await apply(ev('EXPIRATION', A, { transaction_id: 't1', expiration_at_ms: now - DAY }));
check('유예 중에는 권한 있음', (await access(A)).access === true);
check('결제 실패 해지 알림은 유예를 안 덮음', (await apply(ev('CANCELLATION', A, { transaction_id: 't2', cancel_reason: 'BILLING_ERROR' }))) === 'ignored' && (await access(A)).access === true);
check('만료', (await apply(ev('EXPIRATION', A, { transaction_id: 't2', expiration_at_ms: now - 1000 }))) === 'expired' && (await access(A)).access === false);
check('끝나도 가르친 동작은 그대로', (await as(A, `select word from user_motions order by id`)).rows.length === 2);
check('끝나면 새로 가르치기도 바꾸기도 구독 필요', (await teach(A, 'mic_sway', '노래')).err?.includes('subscription_required') && (await ch(first.rows[0].id, 'hike_walk', '등산')).err?.includes('subscription_required'));
check('끝나도 기록됨', !(await win(A)).err);
await apply(ev('INITIAL_PURCHASE', A, { transaction_id: 't3' }));
check('환불되면 권한 없음', (await apply(ev('CANCELLATION', A, { transaction_id: 't3', cancel_reason: 'CUSTOMER_SUPPORT', price: -2.1 }))) === 'refunded' && (await access(A)).access === false);
check('환불 취소', (await apply(ev('REFUND_REVERSED', A, { transaction_id: 't3' }))) === 'active' && (await access(A)).access === true);
const D = await member();
check('다른 계정에서 구매 복원하면 옮겨짐', (await apply({ id: 'tr1', type: 'TRANSFER', event_timestamp_ms: now, transferred_from: [A], transferred_to: [D] })) === 'transferred:1' && (await access(D)).access === true && (await access(A)).access === false);
await apply(ev('RENEWAL', D, { transaction_id: 't4', expiration_at_ms: now + 89 * DAY }));
await q(`delete from auth.users where id = $1`, [D]);
check('계정을 지워도 결제 기록은 남고 연결만 끊김', (await q(`select count(*)::int n from subscriptions where user_id is null and user_deleted_at is not null`))[0].n >= 1);
const E = await member();
const tr = await apply({ id: 'tr2', type: 'TRANSFER', event_timestamp_ms: now, transferred_from: [D], transferred_to: [E] });
check('지운 계정의 구독도 새 계정에서 복원', tr.startsWith('transferred:') && (await access(E)).access === true, tr);
check('모르는 계정: 보관만', (await apply(ev('INITIAL_PURCHASE', '$RCAnonymousID:abc', { transaction_id: 't9', original_transaction_id: 'o9' }))) === 'no_user');
check('시험 알림: 보관만', (await apply({ id: 'x1', type: 'TEST', app_user_id: 'x', event_timestamp_ms: now, store: 'APP_STORE' })) === 'ignored');
check('앱에서 구독 표·알림 표 못 고침', !!(await as(E, `update subscriptions set expires_at = now() + interval '9 years'`)).err && !!(await as(E, `select * from subscription_events`)).err);
check('클립 저장소 = 공개 읽기, webp만', JSON.stringify(await q(`select public, allowed_mime_types t from storage.buckets where id = 'motions'`)) === JSON.stringify([{ public: true, t: ['image/webp'] }]));

// 5. 방 바꾸기
const room = (u, r, anon = false) => as(u, `select set_room($1) r`, [r], anon);
const now2 = async (u) => (await as(u, `select room_theme, room_kept from profiles`)).rows[0];
const usedAt = async (u) => (await q(`select room_used_at t from profiles where id = $1`, [u]))[0].t;
const R = await member();
check('처음에는 처음 방', JSON.stringify(await now2(R)) === JSON.stringify({ room_theme: 'basic', room_kept: null }));
check('구독 없이 바닷가 방 안 됨', (await room(R, 'sea')).err?.includes('subscription_required') && (await now2(R)).room_theme === 'basic');
check('처음 방은 누구나', !(await room(R, 'basic')).err);
check('처음 방·거절된 방은 구독 기능 쓴 시각이 안 남음', (await usedAt(R)) === null);
check('없는 방·빈 값 거절', (await room(R, 'forest')).err?.includes('bad_room') && (await room(R, null)).err?.includes('bad_room'));
check('프로필을 직접 고쳐서 바꿀 수 없음', !!(await as(R, `update profiles set room_theme = 'sea'`)).err && !!(await as(R, `update profiles set room_kept = 'sea'`)).err);
const N3 = await user(true); await as(N3, `select give_consent('2027-01-02')`, [], true);
check('가입 전에는 못 바꿈', (await room(N3, 'basic', true)).err?.includes('signup_required'));
await apply(ev('INITIAL_PURCHASE', R, { transaction_id: 'r1', original_transaction_id: 'r1' }));
const s1 = await room(R, 'sea');
check('구독 중에는 바꿈', JSON.stringify(s1.rows?.[0].r) === JSON.stringify({ room_kept: 'sea', room_theme: 'sea' }), s1);
const t1 = await usedAt(R);
check('구독용 방을 고르면 시각이 남음 (환불 확인용)', !!t1);
check('그 시각은 앱에서 못 고침', !!(await as(R, `update profiles set room_used_at = null`)).err);
await apply(ev('EXPIRATION', R, { transaction_id: 'r1', original_transaction_id: 'r1', expiration_at_ms: now - 1000 }));
check('구독이 끝나도 쓰던 방 그대로', (await access(R)).access === false && (await now2(R)).room_theme === 'sea');
check('처음 방으로 갔다가 쓰던 방으로 돌아올 수 있음', !(await room(R, 'basic')).err && !(await room(R, 'sea')).err && (await now2(R)).room_theme === 'sea');
check('쓰던 방으로 돌아온 것은 시각이 안 바뀜', String(await usedAt(R)) === String(t1));
check('다른 사람 방은 그대로', (await now2(E)).room_theme === 'basic');

// 6. 무료 기간·재가입 확인용 변환값 없음 (2027-01-02 D1 A)
const gone = (await q(`select to_regclass('public.trial_guard') t, (select count(*)::int from pg_proc where proname like '%trial%') f,
  (select count(*)::int from information_schema.columns where table_schema = 'public' and column_name = 'trial_ends_at') c,
  (select count(*)::int from cron.job where jobname = 'purge-trial-guard-1y') j, (select string_agg(name, ',') from vault.secrets) v`))[0];
check('변환값 표·함수·무료 끝나는 날·예약 작업·비밀키 없음 (다른 비밀값은 그대로)', gone.t === null && gone.f === 0 && gone.c === 0 && gone.j === 0 && gone.v === 'other', gone);
const mail = 'again@example.com';
const joinAs = async () => { const u = (await q(`insert into auth.users (email) values ($1) returning id`, [mail]))[0].id;
  await q(`insert into auth.identities (user_id, provider, provider_id, identity_data) values ($1::uuid, 'email', $1::uuid::text, jsonb_build_object('email', $2::text))`, [u, mail]);
  await as(u, `select give_consent('2027-01-02', true)`); return u; };
const D1 = await joinAs(); await win(D1);
check('앱에서 계정 삭제', !(await as(D1, `select delete_my_account()`)).err && (await q(`select 1 from auth.users where id = $1`, [D1])).length === 0);
const D2 = await joinAs();
check('같은 이메일로 다시 가입: 새 계정, 기록 됨, 첫 동작도 무료', !(await win(D2)).err && (await q(`select count(*)::int n from wins where user_id = $1`, [D2]))[0].n === 1 && !(await teach(D2, (await q(`select id from maker_clips limit 1`))[0].id, '등산')).err);
const L = await user(true); await as(L, `select give_consent('2027-01-02')`, [], true); await win(L, '물 한 잔', true);
await q(`update auth.users set is_anonymous = false, email = 'link@example.com' where id = $1`, [L]);
const lp = (await q(`select signed_up_at, onboarded_at, (select sum(delta)::int from seed_ledger where user_id = p.id) s from profiles p where id = $1`, [L]))[0];
check('임시 계정 → 가입: 가입 시각·온보딩·선물 씨앗 6 + 기록 3', lp.signed_up_at && lp.onboarded_at && lp.s === 9, lp);

console.log(bad ? `${bad} FAILED` : `ALL PASS ${count}`);
process.exit(bad ? 1 : 0);
