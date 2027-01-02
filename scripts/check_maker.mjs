// 동작 만들기·방 바꾸기·구독 시트·축하 연결·설정 표시 화면 확인 + 스크린샷. 서버는 전부 가짜 응답(운영 DB·함수에 요청 0개, 계정 안 만듦)
// 사용: (cd mobile && npx expo export -p web --output-dir <dist>) 뒤  node scripts/check_maker.mjs <dist> <outdir>
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [dist, outDir, part] = process.argv.slice(2);
if (!dist || !outDir) { console.error('사용: node scripts/check_maker.mjs <dist> <outdir>'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
if (!part) { // 네 부분을 동시에 (따로 도는 크롬 4개, 약 40초)
  const codes = await Promise.all([1, 2, 3, 4].map((n) => new Promise((done) => {
    let out = '';
    const c = spawn(process.execPath, [fileURLToPath(import.meta.url), dist, outDir, String(n)]);
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => { process.stdout.write(`── ${n}\n${out}`); done(code); });
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const SB = readFileSync(join(ROOT, 'mobile/.env.local'), 'utf8').match(/EXPO_PUBLIC_SUPABASE_URL\s*=\s*(\S+)/)[1].replace(/\/$/, '');
const TOKEN_KEY = `sb-${SB.split('//')[1].split('.')[0]}-auth-token`;
const PORT = 9336 + Number(part), WEB = 8099 + Number(part), APP = `http://127.0.0.1:${WEB}`, W = 390;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.ttf': 'font/ttf', '.wasm': 'application/wasm' };
const web = createServer((q, r) => {
  let f = join(dist, normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(dist, 'index.html');
  r.writeHead(200, { 'Content-Type': MIME[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f));
}).listen(WEB, '127.0.0.1');

const checks = [];
const check = (name, ok, extra) => { checks.push(!!ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || extra === undefined ? '' : `  [${JSON.stringify(extra)}]`)); };

// ── 가짜 서버 ──
const UID = '00000000-0000-4000-8000-000000000001';
const DAY = 86400000, KST = 9 * 3600000;
const kst0 = (n) => new Date(Math.floor((Date.now() + KST) / DAY) * DAY - KST + n * DAY).toISOString(); // n일 뒤 0시(KST)
const label = (iso, back = 0) => { const d = new Date(new Date(iso).getTime() + KST - back); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };
const CLIPS = join(ROOT, 'design/character/export/maker/v1');
const man = JSON.parse(readFileSync(join(CLIPS, 'manifest.json'), 'utf8'));
const clipRow = (id) => { // 서버 maker_clips 줄 (manifest = 클립을 뽑은 스크립트가 적은 것)
  const c = man.clips.find((x) => x.id === id), pi = man.props.findIndex((x) => x.id === c.prop), mi = man.moves.findIndex((x) => x.id === c.move);
  return { ...c, prop_name: man.props[pi].name, prop_sort: pi + 1, move_name: man.moves[mi].name, move_sort: mi + 1, active: true, public_name: null };
};
let S; // 지금 상황
let calls = [];
const unknown = [];
function fake(method, path, body) {
  const p = path.split('?')[0], b = body ? JSON.parse(body) : {};
  calls.push([p.split('/').pop(), b]);
  const live = S.sub && S.sub.status !== 'expired' && (!S.subAfter || calls.filter((c) => c[0] === 'access_state').length >= S.subAfter); // subAfter = 결제 알림이 늦게 옴
  const T = {
    '/rest/v1/profiles': { id: UID, pet_name: '하몽', notify_enabled: true, notify_time: '21:00:00', consented_at: kst0(-20), onboarded_at: kst0(-20), first_crop_used: true, signed_up_at: kst0(-20), room_theme: S.room ?? 'basic', room_kept: S.kept ?? null },
    '/rest/v1/wins': S.wins, '/rest/v1/items': S.items ?? [], '/rest/v1/crops': [], '/rest/v1/owned_items': S.owned ?? [], '/rest/v1/harvest_bag': [], '/rest/v1/harvest_unlocks': [],
    '/rest/v1/subscriptions': live ? [S.sub] : [],
    '/rest/v1/rpc/access_state': { access: !!S.tester || !!live, tester: !!S.tester, sub_expires_at: live ? S.sub.expires_at : null, sub_status: live ? S.sub.status : null },
    '/rest/v1/rpc/seed_balance': 9, '/rest/v1/rpc/jar_summary': { current_jar: 1, total: 0, jars: [] }, '/rest/v1/rpc/garden_state': [],
    '/rest/v1/rpc/yard_state': { open: false, record_days: 3, zones: [], tester: false, dev_open: false }, '/rest/v1/rpc/touch_seen': null,
    '/rest/v1/rpc/win_counts': { cats: {}, starred: 0 }, '/rest/v1/app_events': null,
    '/functions/v1/classify': { category: S.category ?? 'move', self_harm: false },
    '/rest/v1/maker_clips': man.clips.map((c) => clipRow(c.id)).sort((a, z) => a.prop_sort - z.prop_sort || a.move_sort - z.move_sort),
    '/rest/v1/user_motions': [...S.motions].sort((a, z) => z.id - a.id).map((m) => ({ id: m.id, word: m.word, clip: clipRow(m.clip) })),
    '/rest/v1/rpc/shared_motions': S.shared ?? [], '/rest/v1/rpc/request_motion': null,
  };
  if (p === '/rest/v1/rpc/access_state' && S.accessFails) return [500, { message: 'boom' }];
  if (p === '/rest/v1/maker_clips' && S.clipsFail) return [500, { message: 'boom' }];
  if (p === '/rest/v1/rpc/record_win') {
    const win = { id: `w${S.wins.length}`, text: b.p_text, category: b.p_category, win_date: b.p_win_date ?? kst0(0).slice(0, 10), created_at: new Date().toISOString(), jar_no: 1, starred: false, note: null, source: 'auto' };
    S.wins = [win, ...S.wins];
    return [200, { win, earned: 3, balance: 12, first: false, sealed: false, capped: false }];
  }
  if (p === '/rest/v1/rpc/teach_motion' || p === '/rest/v1/rpc/change_motion') { // 규칙 자체는 scripts/test_motions_local.mjs가 진짜 SQL로 봄
    const same = S.motions.find((m) => m.word === b.p_word && m.id !== b.p_id);
    if (same) return [400, { code: 'P0001', message: 'word_taken' }];
    if (b.p_id && !S.tester && !live) return [400, { code: 'P0001', message: 'subscription_required' }];
    if (b.p_id) S.motions = S.motions.map((m) => (m.id === b.p_id ? { ...m, word: b.p_word, clip: b.p_clip } : m));
    else if (S.motions.length && !S.tester && !live) return [400, { code: 'P0001', message: 'subscription_required' }];
    else S.motions = [...S.motions, { id: S.motions.length + 1, word: b.p_word, clip: b.p_clip }];
    return [200, null];
  }
  if (p === '/rest/v1/rpc/set_room') { // 규칙 자체는 scripts/test_motions_local.mjs가 진짜 SQL로 봄
    if (b.p_room !== 'basic' && b.p_room !== S.kept && !S.tester && !live) return [400, { code: 'P0001', message: 'subscription_required' }];
    S.room = b.p_room; if (b.p_room !== 'basic') S.kept = b.p_room;
    return [200, { room_theme: S.room, room_kept: S.kept ?? null }];
  }
  if (p in T) return [200, T[p]];
  unknown.push(method + ' ' + p);
  return [404, { message: 'not mocked' }];
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 86400;
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'preview@example.com', is_anonymous: false, app_metadata: {}, user_metadata: {}, created_at: kst0(-20) };
const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated' })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };

// ── 브라우저 ──
const prof = mkdtempSync(join(tmpdir(), 'csw-sub-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let ws, seq = 0;
const pending = new Map();
const send = (method, params = {}) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => pending.set(id, { res, rej, method })); };
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
}
const errors = [];
function onMessage(m) {
  const d = JSON.parse(m.data);
  if (d.id) { const p = pending.get(d.id); pending.delete(d.id); if (p) d.error ? p.rej(new Error(p.method + ' ' + d.error.message)) : p.res(d.result); return; }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
  if (d.method === 'Fetch.requestPaused') {
    const { requestId, request } = d.params;
    const cors = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile, x-supabase-api-version' }, { name: 'Access-Control-Allow-Methods', value: '*' }, { name: 'Content-Type', value: 'application/json' }];
    const clip = request.url.match(/\/object\/public\/motions\/(.+)\.v1(\.thumb)?\.webp$/);
    if (clip) {
      const f = join(CLIPS, clip[1] + (clip[2] ?? '') + '.webp'), ok = existsSync(f) && !(S.clipFileFails && !clip[2]);
      send('Fetch.fulfillRequest', { requestId, responseCode: ok ? 200 : 404, responseHeaders: [cors[0], { name: 'Content-Type', value: 'image/webp' }], body: ok ? readFileSync(f).toString('base64') : '' }).catch(() => {});
      return;
    }
    const [code, out] = request.method === 'OPTIONS' ? [200, null] : fake(request.method, request.url.slice(SB.length), request.postData);
    send('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: cors, body: Buffer.from(JSON.stringify(out)).toString('base64') }).catch(() => {});
  }
}
const FIND = `(q) => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  let best = null, area = 1e12;
  for (const e of document.querySelectorAll('body *')) {
    if (!(e.getAttribute('aria-label') === q || (e.innerText || '').trim() === q) || !vis(e)) continue;
    const r = e.getBoundingClientRect(), a = r.width * r.height;
    if (a < area) { area = a; best = e; }
  }
  if (!best) return null;
  const r = best.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom };
}`;
const find = (q) => ev(`(${FIND})(${JSON.stringify(q)})`);
const has = (q) => ev(`document.body.innerText.includes(${JSON.stringify(q)})`);
async function until(f, what, ms = 15000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await f(); if (v) return v; await sleep(150); } throw new Error('기다리다 끝남: ' + what); }
async function tap(q) {
  const p = await until(() => find(q), q);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(500);
}
const TITLES = {
  '1_shop_card': '꾸미기 · 동작 만들기 카드', '2_maker_first': '첫 동작 (무료)', '3_maker_pick': '소품을 바꾸면', '4_prop_ask': '찾는 소품이 없을 때', '5_maker_learned': '배운 동작',
  '6_home_motion': '기록하면 배운 동작으로', '7_sheet_second': '둘째 동작부터 구독', '8_not_ready': '결제 준비 중 안내', '9_after_buy': '구독 뒤 바로 배움', '10_maker_shared': '다른 단짝들이 배운 동작',
  '11_settings_none': '설정 · 구독 없음', '12_sheet_settings': '설정 · 구독 둘러보기', '13_settings_monthly': '설정 · 월간 구독 중', '14_settings_cancelled': '설정 · 해지함',
  '15_shop_rooms': '꾸미기 · 방 바꾸기 카드', '16_rooms_free': '방 바꾸기 (구독 없음)', '17_sheet_room': '방에서 연 구독 시트', '18_sea_room': '바닷가 방', '19_sea_stage': '바닷가 방 · 홈', '20_rooms_sea': '방 바꾸기 (바닷가 방 쓰는 중)', '21_first_confirm': '첫 동작을 가르치기 전 확인',
};
async function shot(name) { await sleep(500); const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(outDir, name + '.png'), Buffer.from(data, 'base64')); }
async function open(state, path, ready, h = 844) {
  S = { motions: [], wins: [], ...state }; calls = [];
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: h, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: APP + path });
  await until(() => has(ready), ready, 30000);
  await sleep(700);
}

const sub = (product_id, status, days) => ({ product_id, status, expires_at: kst0(days) });
const HIKE = { id: 1, word: '등산', clip: 'hike_walk' };
const NEED = '더 가르치려면 구독이 필요해';
const rpcs = (n) => calls.filter((c) => c[0] === n).map((c) => c[1]);
const fakeBuy = (v) => ev(`void (globalThis.__cswPurchases = ${JSON.stringify(v)})`);
const imgs = () => ev(`[...document.querySelectorAll('img')].map((i) => i.src).join(' ')`);
async function type(text) { // 지금 글을 지우고 새로 적기
  await ev(`(() => { const i = document.activeElement; if (i && i.select) i.select(); })()`);
  await send('Input.insertText', { text }); await sleep(300);
}
async function word(text) { await tap('이럴 때 해 줘, 기록에 나오는 말'); await type(text); }
async function record(text) {
  const el = await until(() => ev(`(() => { const e = [...document.querySelectorAll('input')].find((i) => i.placeholder.startsWith('오늘 해낸 거')); if (!e) return null; e.focus(); return true; })()`), '입력창');
  await type(text); await tap('기록'); return el;
}

async function main() {
  const target = await until(async () => { try { return (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { return null; } }, 'chrome');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', onMessage);
  await send('Page.enable'); await send('Runtime.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: SB + '/*' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem(${JSON.stringify(TOKEN_KEY)}, ${JSON.stringify(JSON.stringify(session))})` });

  if (part === '1') {
  // 1. 첫 동작 (구독 없음)
  await open({}, '/shop', '방 꾸미기');
  check('꾸미기에 동작 만들기 카드', await has('하몽에게 새 동작을 가르쳐 줘'));
  await shot('1_shop_card');
  await tap('동작 만들기');
  await until(() => has('첫 동작은 무료야'), '만들기 화면'); await sleep(1500);
  check('미리 보기가 고른 조합으로 움직임', (await imgs()).includes('hike_walk.v1.webp'));
  check('말을 적기 전에는 버튼이 안 눌림', await ev(`document.querySelector('[aria-disabled="true"]') !== null`));
  await sleep(4600); // 한 바퀴(3.5초 + 쉬기) 뒤 두 번째 재생
  const look = async () => (await send('Page.captureScreenshot', { format: 'jpeg', quality: 30, clip: { x: 20, y: 52, width: 350, height: 260, scale: 0.5 } })).data;
  const frames = new Set(); for (let k = 0; k < 16; k++) { frames.add(await look()); await sleep(250); }
  check('미리 보기가 되풀이해도 움직임', frames.size >= 8, frames.size);
  await tap('라켓');
  check('안 어울리는 조합은 못 고름 (라켓 + 앉기)', await ev(`document.querySelector('[aria-label="앉기"]').getAttribute('aria-disabled') === 'true'`));
  await tap('배낭·지팡이'); await tap('앉기'); await tap('우산');
  check('되는 움직임으로 바뀜 (앉기 → 우산)', await until(async () => /umbrella_(stand|walk)\.v1\.webp/.test(await imgs()), '우산'));
  await tap('배낭·지팡이'); await tap('걷기');
  await word('죽고 싶다'); await tap('하몽에게 알려주기');
  check('힘든 말은 저장하지 않음', (await has('다른 말로 알려줄래?')) && rpcs('teach_motion').length === 0);
  await word('등산'); await tap('몸 흔들기'); await tap('걷기'); await sleep(900); // 미리 보기를 처음부터 다시 → 움직이는 중에 찍힘
  await shot('2_maker_first');
  await tap('라켓'); await tap('뛰기'); await sleep(1600); await shot('3_maker_pick');
  await tap('배낭·지팡이'); await tap('걷기');
  await tap('찾는 소품이 없어'); await sleep(500);
  await tap('원하는 소품'); await type('낚싯대'); await shot('4_prop_ask');
  await tap('알려주기'); await sleep(600);
  check('원하는 소품은 짧은 말만 보냄', JSON.stringify(rpcs('request_motion')) === JSON.stringify([{ p_keyword: '낚싯대', p_category: 'prop' }]), rpcs('request_motion'));
  const ONE = '무료로는 하나만 가르칠 수 있어';
  check('힘든 말·소품 신청 때는 확인 창이 안 뜸', !(await has(ONE)));
  await tap('하몽에게 알려주기'); await until(() => has(ONE), '확인 창'); await sleep(500);
  check('가르치기 전에 말과 모습을 보여 주고 한 번 물음', rpcs('teach_motion').length === 0 && await has('기록에 등산이 나오면 걷기 + 배낭·지팡이 동작을 해 줄 거야') && await has('고치려면 구독이 필요해'));
  await shot('21_first_confirm');
  await tap('취소'); await sleep(500);
  check('취소하면 저장 안 하고 고르던 그대로', rpcs('teach_motion').length === 0 && !(await has(ONE)) && await ev(`[...document.querySelectorAll('input')].some((i) => i.value === '등산')`));
  await tap('하몽에게 알려주기'); await tap('이걸로 할래');
  await until(() => has('하몽이 배운 동작'), '배운 동작');
  check('구독이 없으면 배운 동작에 바꾸기가 없음', !(await find('등산 바꾸기')));
  check('첫 동작은 구독 없이 저장', JSON.stringify(rpcs('teach_motion')) === JSON.stringify([{ p_clip: 'hike_walk', p_word: '등산' }]) && !(await has(NEED)), rpcs('teach_motion'));
  check('배운 동작 카드', await has('걷기 + 배낭·지팡이') && await has('하몽이 등산을 배웠어!'));
  check('다른 단짝들 칸은 비었으면 안 보임', !(await has('다른 단짝들이 배운 동작')));
  await shot('5_maker_learned');

  // 2. 기록에 그 말이 나오면 그 동작
  await open({ motions: [HIKE] }, '/', '방');
  await record('친구랑 등 산 다녀왔다');
  await until(() => has('네가 알려 준 등산이야!'), '말풍선'); await sleep(1300);
  check('기록하면 가르친 동작이 나옴', (await imgs()).includes('hike_walk.v1.webp'));
  await shot('6_home_motion');
  await until(async () => !(await imgs()).includes('hike_walk.v1.webp'), '동작 끝', 9000);
  check('한 번 하고 끝남', true);
  await open({ motions: [HIKE] }, '/', '방');
  await record('책 읽었다'); await sleep(1500);
  check('다른 기록은 기본 동작', !(await imgs()).includes('hike_walk.v1.webp') && !(await has('네가 알려 준')));
  await open({ motions: [HIKE], category: 'endure' }, '/', '방');
  await record('등산 못 가고 버텼다'); await sleep(1500);
  check('버틴 하루에는 말이 나와도 곁에 앉음', !(await imgs()).includes('hike_walk.v1.webp') && !(await has('네가 알려 준')));
  await open({ motions: [HIKE], clipFileFails: true }, '/', '방');
  await record('등산 다녀왔다'); await sleep(2500);
  check('클립을 못 받으면 기본 동작으로 축하', /hippo_(?!idle)/.test(await imgs()), await imgs());
  await open({ motions: [HIKE], category: 'cheer' }, '/', '방');
  await record('머리 잘랐다');
  await tap('이 동작을 알려줄래? 동작 만들기');
  check('그 밖의 승리 뒤 버튼 → 동작 만들기', (await ev('location.pathname')) === '/maker');

  } else if (part === '2') {
  // 3. 둘째 동작 = 구독
  await open({ motions: [HIKE] }, '/maker', '하나 더 만들기');
  await tap('하나 더 만들기'); await tap('라켓'); await tap('뛰기'); await word('테니스'); await tap('하몽에게 알려주기');
  await until(() => has(NEED), '구독 시트'); await sleep(400);
  check('둘째부터 구독 시트', rpcs('teach_motion').length === 0 && await has('등산은 구독하지 않아도 그대로 네 거야') && await has('월 3,000원으로 구독하기'));
  check('아직 없는 것을 약속하지 않음', !(await has('방 바꾸기')) && !(await has('한 달 책')));
  await shot('7_sheet_second');
  await tap('연간 24,000원, 1년 · 월 2,000원꼴');
  check('연간 고르면 버튼·갱신 문구가 바뀜', await has('연 24,000원으로 구독하기') && await has('매년 자동 갱신'));
  await tap('이용약관'); await sleep(900);
  check('약관이 열리고 시트가 가리지 않음', !(await has('이전 구독 불러오기')) && (await ev('location.pathname')) === '/legal/terms', await ev('location.pathname'));
  await tap('닫기'); await sleep(900);
  check('돌아오면 고르던 그대로', await has('연 24,000원으로 구독하기'));
  await tap('연 24,000원으로 구독하기');
  check('결제 연결 전: 준비 중 안내', await has('결제는 아직 준비 중이야'));
  await shot('8_not_ready');
  for (const [v, t] of [['none', '불러올 구독을 찾지 못했어'], ['error', '결제가 끝나지 않았어']]) { await fakeBuy({ restore: v }); await tap('이전 구독 불러오기'); check(`복원 결과 ${v}`, await has(t)); }
  await fakeBuy({ buy: 'cancelled' }); await tap('연 24,000원으로 구독하기');
  check('결제창을 닫으면 아무 말 없이 그대로', await has(NEED) && !(await has('결제가 끝나지 않았어')));
  check('구독 없이 바꾸는 길이 없음', !(await ev(`/구독 없이/.test(document.body.innerText)`)) && rpcs('change_motion').length === 0);

  // 3-2. 구독 중에는 가르친 동작을 바꿀 수 있음 / 그사이 구독이 끝나면 시트
  await open({ motions: [HIKE], sub: sub('csw.monthly', 'active', 30) }, '/maker', '하나 더 만들기');
  await tap('등산 바꾸기');
  check('바꾸기 화면에 지금 것이 들어 있음', await has('이걸로 바꾸기') && await ev(`[...document.querySelectorAll('input')].some((i) => i.value === '등산')`));
  await tap('라켓'); await tap('뛰기'); await word('테니스'); await tap('이걸로 바꾸기');
  await until(() => has('하몽이 테니스를 배웠어!'), '바꿈');
  check('구독 중에는 바꾸기', JSON.stringify(rpcs('change_motion')) === JSON.stringify([{ p_id: 1, p_clip: 'tennis_hop', p_word: '테니스' }]) && rpcs('teach_motion').length === 0);
  await tap('테니스 바꾸기'); S.sub = null; await word('배드민턴'); await tap('이걸로 바꾸기');
  await until(() => has(NEED), '구독 시트');
  check('바꾸는 사이 구독이 끝났으면 구독 시트', S.motions[0].word === '테니스');
  await open({ sub: sub('csw.monthly', 'active', 30) }, '/maker', '첫 동작은 무료야');
  await word('등산'); await tap('하몽에게 알려주기'); await until(() => has('하몽이 등산을 배웠어!'), '구독 중 첫 동작');
  check('구독 중이면 첫 동작도 확인 없이 바로', rpcs('teach_motion').length === 1);

  } else if (part === '4') {
  // 8. 방 바꾸기
  const PLACED = ['curtain', 'frame', 'wall_clock', 'string_lights', 'bookshelf', 'bed', 'aquarium', 'rug', 'low_table', 'lamp', 'cushion', 'big_plant'];
  const owned = PLACED.map((item_id) => ({ item_id, placed: true }));
  const sea = async () => (await imgs()).match(/room_themes\/sea\/\w+/g)?.length ?? 0;
  await open({ owned }, '/shop', '방 꾸미기');
  check('꾸미기에 방 바꾸기 카드', await has('지금은 처음 방')); await shot('15_shop_rooms');
  await tap('방 바꾸기'); await until(() => has('방 분위기만 바뀌어'), '방 바꾸기 화면'); await sleep(800);
  check('지금 방과 구독 표시', await has('지금 이 방') && await has('구독하면 쓸 수 있어')); await shot('16_rooms_free');
  await tap('바닷가 방, 구독하면 쓸 수 있어'); await until(() => has('바닷가 방은 구독하면 쓸 수 있어'), '구독 시트'); await sleep(400);
  check('구독 시트: 끝나도 쓰던 방은 그대로', await has('구독이 끝나도 쓰던 방은 그대로야') && rpcs('set_room').length === 0);
  check('아직 없는 방을 약속하지 않음', !(await has('숲속')) && !(await has('밤하늘')) && !(await has('한 달 책'))); await shot('17_sheet_room');
  await tap('나중에'); await sleep(500);
  check('나중에 = 그대로', await has('방 분위기만 바뀌어') && rpcs('set_room').length === 0);

  await open({ owned, sub: sub('csw.monthly', 'active', 30), subAfter: 4 }, '/', '방'); // 실제 순서: 홈 → 꾸미기 → 방 바꾸기
  await fakeBuy({ buy: 'ok' });
  await tap('꾸미기'); await tap('방 바꾸기'); await tap('바닷가 방, 구독하면 쓸 수 있어'); await tap('월 3,000원으로 구독하기');
  await until(() => has('와, 창밖에 바다가 보여!'), '구독 뒤 바뀐 방', 15000); await sleep(1500);
  check('구독하면 고르던 방으로 바로 바뀌고 홈에서 보임', rpcs('set_room').length === 1 && (await ev('location.pathname')) === '/' && await sea() >= PLACED.length + 2, [await ev('location.pathname'), await sea()]);
  check('방 보기로 열려서 바뀐 방이 또렷하게 보임', !!(await find('단짝 보기')));
  check('처음 방 그림이 섞이지 않음', !/assets\/world\/room\/(?!jar_)/.test(await imgs())); await shot('18_sea_room');

  await open({ owned, room: 'sea', kept: 'sea' }, '/', '방'); await sleep(1200);
  check('구독이 끝나도 바닷가 방 그대로', await sea() >= PLACED.length + 2); await shot('19_sea_stage');
  await open({ owned, room: 'sea', kept: 'sea' }, '/rooms', '지금 이 방'); await sleep(600); await shot('20_rooms_sea');
  await tap('처음 방'); await until(() => has('역시 우리 방이 편하다!'), '처음 방'); await sleep(800);
  check('처음 방으로 돌아옴', await sea() === 0 && JSON.stringify(rpcs('set_room')) === JSON.stringify([{ p_room: 'basic' }]), await sea());
  await open({ owned, kept: 'sea' }, '/rooms', '지금 이 방');
  check('쓰던 방은 구독 없이 다시 고를 수 있음', !(await has('구독하면 쓸 수 있어'))); await tap('바닷가 방');
  await until(() => has('와, 창밖에 바다가 보여!'), '다시 바닷가 방');
  await open({ room: 'forest' }, '/', '방'); await sleep(800);
  check('앱이 모르는 방이면 처음 방', /assets\/world\/room\/background/.test(await imgs()));

  } else {
  // 4. 구독하면 바로 배움 (결제 알림이 조금 늦게 오는 경우)
  await open({ motions: [HIKE], sub: sub('csw.monthly', 'active', 30), subAfter: 4 }, '/maker', '하나 더 만들기');
  await fakeBuy({ buy: 'ok' });
  await tap('하나 더 만들기'); await tap('기타'); await tap('앉기'); await word('기타 연습'); await tap('하몽에게 알려주기');
  await tap('월 3,000원으로 구독하기');
  await until(() => has('하몽이 기타 연습을 배웠어!'), '구독 뒤 배움', 15000); await sleep(700);
  check('결제 확인 뒤 적던 동작을 바로 배움', rpcs('teach_motion').length === 1 && !(await has(NEED)), [rpcs('teach_motion'), await has(NEED)]);
  await sleep(500); await shot('9_after_buy');
  await tap('하나 더 만들기'); await word('등산'); await tap('하몽에게 알려주기');
  check('같은 말은 안내', await until(() => has('그 말은 이미 다른 동작이 쓰고 있어'), '같은 말'));

  // 5. 다른 단짝들이 배운 동작
  await open({ motions: [HIKE], shared: [{ clip_id: 'camera_sit', name: '사진 찍기' }, { clip_id: 'mic_sway', name: '노래' }] }, '/maker', '다른 단짝들이 배운 동작');
  await sleep(600); await shot('10_maker_shared');
  await tap('노래 배우기');
  check('배우기 = 채워진 만들기 화면', await ev(`[...document.querySelectorAll('input')].some((i) => i.value === '노래')`) && (await until(async () => (await imgs()).includes('mic_sway.v1.webp'), '노래 미리 보기')));
  await open({ clipsFail: true }, '/maker', '다시 불러오기');
  check('목록을 못 읽으면 다시 불러오기', true);

  // 6. 작은 폰 (iPhone SE 크기)
  await open({ motions: [HIKE] }, '/maker', '하나 더 만들기', 667);
  await tap('하나 더 만들기'); await ev(`document.querySelector('[aria-label="이럴 때 해 줘, 기록에 나오는 말"]').scrollIntoView()`);
  await word('산책'); await ev(`[...document.querySelectorAll('[role=button]')].find((e) => e.innerText === '하몽에게 알려주기').scrollIntoView()`);
  await tap('하몽에게 알려주기'); await until(() => has(NEED), '시트'); await tap('월 3,000원으로 구독하기');
  const a = await find(NEED), b = await find('나중에');
  check('작은 폰: 시트가 화면 안에 다 들어옴', a?.top > 0 && b?.bottom <= 667, { a, b });

  // 7. 설정
  const M = sub('csw.monthly', 'active', 20), Y = sub('csw.annual', 'active', 366), X = sub('csw.monthly', 'cancelled', 12), G = sub('csw.monthly', 'grace', 5);
  await open({}, '/settings', '구독 둘러보기');
  check('구독 없음', await has('지금은 구독 없이 쓰는 중') && !(await has('까지 무료')));
  await shot('11_settings_none');
  await tap('구독 둘러보기');
  check('설정에서 연 시트', await has('이런 걸 더 할 수 있어') && await has('첫 동작은 무료야') && !(await ev(`/구독 없이 .+ 바꾸기/.test(document.body.innerText)`)));
  await shot('12_sheet_settings');
  await tap('나중에'); await sleep(500);
  check('나중에 = 닫힘', !(await has('이런 걸 더 할 수 있어')));
  await open({ sub: M }, '/settings', '구독 관리');
  check('월간 구독 중', await has('월간 구독 중') && await has('3,000원') && await has('다음 결제') && await has(label(M.expires_at)) && !(await has('구독 둘러보기')));
  await shot('13_settings_monthly');
  await open({ sub: Y }, '/settings', '구독 관리');
  check('연간 구독 중 (다음 결제에 연도)', await has('연간 구독 중') && await has(`${new Date(new Date(Y.expires_at).getTime() + KST).getUTCFullYear()}년 ${label(Y.expires_at)}`));
  await open({ sub: X }, '/settings', '구독 관리');
  check('해지함: 다음 결제라고 하지 않음', await has('이날까지 쓸 수 있어') && !(await has('다음 결제')));
  await shot('14_settings_cancelled');
  await open({ sub: G }, '/settings', '구독 관리');
  check('결제 실패 유예', await has('결제 수단을 확인해 줘') && !(await has('다음 결제')));
  await open({ tester: true }, '/settings', '구독 둘러보기');
  check('테스트 계정', await has('테스트 계정이라 구독 없이 다 쓰는 중'));
  await open({ accessFails: true }, '/settings', '단짝');
  check('상태를 못 읽으면 구독 칸 숨김', !(await has('구독 둘러보기')) && !(await has('구독 관리')));

  }
  check('화면 오류 없음', errors.length === 0, errors.slice(0, 3));
  check('가짜로 만들지 않은 서버 요청 없음', unknown.length === 0, [...new Set(unknown)]);
}
let fail = null;
try { await main(); } catch (e) { fail = e; try { await shot('99_error'); } catch {} }
ws?.close(); web.close(); chrome.kill(); await sleep(500);
rmSync(prof, { recursive: true, force: true, maxRetries: 5 });
if (part === '1') writeFileSync(join(outDir, 'index.json'), JSON.stringify(Object.entries(TITLES).map(([f, title]) => ({ file: f + '.png', title })), null, 1) + '\n'); // 화면 보드 제목
if (fail) console.error('중단:', fail.message);
const bad = checks.filter((x) => !x).length;
console.log(fail || bad ? `${bad} FAILED` : `ALL PASS ${checks.length}`);
process.exit(fail || bad ? 1 : 0);
