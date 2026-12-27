// 구독 시트·설정 표시·입력 잠금 화면 확인 + 스크린샷. 서버는 전부 가짜 응답(운영 DB·함수에 요청 0개, 계정 안 만듦)
// 사용: (cd mobile && npx expo export -p web --output-dir <dist>) 뒤  node scripts/check_subscribe.mjs <dist> <outdir>
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [dist, outDir] = process.argv.slice(2);
if (!dist || !outDir) { console.error('사용: node scripts/check_subscribe.mjs <dist> <outdir>'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const SB = readFileSync(join(ROOT, 'mobile/.env.local'), 'utf8').match(/EXPO_PUBLIC_SUPABASE_URL\s*=\s*(\S+)/)[1].replace(/\/$/, '');
const TOKEN_KEY = `sb-${SB.split('//')[1].split('.')[0]}-auth-token`;
const PORT = 9336, WEB = 8099, APP = `http://127.0.0.1:${WEB}`, W = 390;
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
let S; // 지금 상황
let recordCalls = 0;
const unknown = [];
function fake(method, path, body) {
  const p = path.split('?')[0];
  const trial = S.trial ?? null;
  const T = {
    '/rest/v1/profiles': { id: UID, pet_name: '하몽', notify_enabled: true, notify_time: '21:00:00', consented_at: kst0(-20), onboarded_at: kst0(-20), first_crop_used: true, trial_ends_at: trial, signed_up_at: kst0(-20) },
    '/rest/v1/wins': [], '/rest/v1/items': [], '/rest/v1/crops': [], '/rest/v1/owned_items': [], '/rest/v1/harvest_bag': [], '/rest/v1/harvest_unlocks': [],
    '/rest/v1/subscriptions': S.sub ? [S.sub] : [],
    '/rest/v1/rpc/access_state': { access: true, tester: !!S.tester, trial_ends_at: trial, sub_expires_at: S.sub?.expires_at ?? null, sub_status: S.sub?.status ?? null },
    '/rest/v1/rpc/seed_balance': 9, '/rest/v1/rpc/jar_summary': { current_jar: 1, total: 0, jars: [] }, '/rest/v1/rpc/garden_state': [],
    '/rest/v1/rpc/yard_state': { open: false, record_days: 3, zones: [], tester: false, dev_open: false }, '/rest/v1/rpc/touch_seen': null,
    '/rest/v1/rpc/win_counts': { cats: {}, starred: 0 }, '/rest/v1/app_events': null,
    '/functions/v1/classify': { category: 'care', self_harm: false },
  };
  if (p === '/rest/v1/rpc/access_state' && S.accessFails) return [500, { message: 'boom' }];
  if (p === '/rest/v1/rpc/record_win') { recordCalls++; return [400, { code: 'P0001', message: 'subscription_required' }]; }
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
  '1_settings_trial': '설정 · 무료 중', '2_sheet_trial': '구독 둘러보기 (무료 중)', '3_home_ended': '무료 끝 · 홈은 그대로', '4_sheet_ended': '무료 끝 · 입력창을 누르면',
  '5_sheet_annual': '연간을 고르면', '7_not_ready': '구독 버튼 (결제 연결 전 안내)', '8_settings_monthly': '설정 · 월간 구독 중', '9_settings_annual': '설정 · 연간 구독 중',
  '10_settings_cancelled': '설정 · 해지함', '11_settings_grace': '설정 · 결제 실패', '12_settings_none': '설정 · 구독 없음',
};
async function shot(name) { await sleep(500); const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(outDir, name + '.png'), Buffer.from(data, 'base64')); }
async function open(state, path, ready, h = 844) {
  S = state;
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: h, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: APP + path });
  await until(() => has(ready), ready, 30000);
  await sleep(700);
}

const TRIAL = { trial: kst0(6) }, ENDED = { trial: kst0(-1) };
const sub = (product_id, status, days) => ({ trial: kst0(-1), sub: { product_id, status, expires_at: kst0(days) } });
const END = '기록을 이어가려면 구독이 필요해';

async function main() {
  const target = await until(async () => { try { return (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { return null; } }, 'chrome');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', onMessage);
  await send('Page.enable'); await send('Runtime.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: SB + '/*' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem(${JSON.stringify(TOKEN_KEY)}, ${JSON.stringify(JSON.stringify(session))})` });

  // 1. 무료 기간 중
  await open(TRIAL, '/settings', '구독 둘러보기');
  check('무료 중 설정: 날짜 표시', await has(`${label(TRIAL.trial, 1)}까지 무료로 쓰는 중`));
  await shot('1_settings_trial');
  await tap('구독 둘러보기');
  check('무료 중 시트: 제목', await has('미리 구독할 수도 있어'));
  check('무료 중 시트: 오늘부터 결제 안내', await has(`오늘(${label(new Date().toISOString())})부터 결제`) && await has(`${label(TRIAL.trial, 1)}까지는`));
  check('처음 선택 = 월간', await has('월 3,000원으로 구독하기'));
  await shot('2_sheet_trial');
  await tap('나중에'); await sleep(500);
  check('나중에 = 닫힘', !(await has('미리 구독할 수도 있어')));
  await open(TRIAL, '/', '방');
  check('무료 중 홈: 입력 잠금 없음', !(await find('오늘 해낸 일 적기')));

  // 2. 무료 끝
  await open(ENDED, '/', '방');
  check('무료 끝: 앱을 열 때 막는 창 없음', !(await has(END)));
  await shot('3_home_ended');
  await tap('오늘 해낸 일 적기');
  check('무료 끝: 입력을 누르면 구독 시트', await has(END) && await has('구독하지 않아도 그대로야'));
  await shot('4_sheet_ended');
  await tap('연간 24,000원, 1년 · 월 2,000원꼴');
  check('연간 고르면 버튼·갱신 문구가 바뀜', await has('연 24,000원으로 구독하기') && await has('매년 같은 날 자동 갱신'));
  await shot('5_sheet_annual');
  await tap('이용약관'); await sleep(900);
  check('약관이 열리고 시트가 가리지 않음', !(await has('구매 복원')) && (await ev('location.pathname')) === '/legal/terms', await ev('location.pathname'));
  await shot('6_terms');
  await tap('닫기'); await sleep(900);
  check('돌아오면 고르던 그대로', await has('연 24,000원으로 구독하기'));
  await tap('연 24,000원으로 구독하기');
  check('구독 버튼: 결제 준비 중 안내', await has('결제는 아직 준비 중이야'));
  await shot('7_not_ready');

  // 3. 작은 폰 (iPhone SE 크기)에서 제목과 '나중에'가 다 보이는지
  await open(ENDED, '/', '방', 667);
  await tap('오늘 해낸 일 적기');
  const a = await find(END), b = await find('나중에');
  check('작은 폰: 시트가 화면 안에 다 들어옴', a?.top > 0 && b?.bottom <= 667, { a, b });
  await tap('월 3,000원으로 구독하기'); // 안내 문장이 붙어도
  const a2 = await find(END), b2 = await find('나중에');
  check('작은 폰: 안내가 떠도 들어옴', a2?.top > 0 && b2?.bottom <= 667, { a2, b2 });

  // 4. 앱을 켜 둔 사이 끝남 / 상태를 못 읽음 → 서버가 막고, 적던 글은 남음
  for (const [name, st] of [['켜 둔 사이 끝남', TRIAL], ['상태 못 읽음', { ...ENDED, accessFails: true }]]) {
    await open(st, '/', '방');
    const n = recordCalls;
    await tap('오늘 해낸 일');
    await send('Input.insertText', { text: '물 한 잔 마셨다' }); await sleep(300);
    await tap('기록');
    await until(() => has('나중에'), '구독 시트');
    check(`${name}: 서버가 막으면 구독 시트`, recordCalls === n + 1);
    check(`${name}: 적던 글은 남음`, (await ev(`[...document.querySelectorAll('input')].some((i) => i.value === '물 한 잔 마셨다')`)));
  }

  // 5. 설정 상태들
  const M = sub('csw.monthly', 'active', 20), Y = sub('csw.annual', 'active', 360), X = sub('csw.monthly', 'cancelled', 12), G = sub('csw.monthly', 'grace', 5);
  await open(M, '/settings', '구독 관리');
  check('월간 구독 중', await has('월간 구독 중') && await has('3,000원') && await has('다음 결제') && await has(label(M.sub.expires_at)) && !(await has('구독 둘러보기')));
  await shot('8_settings_monthly');
  await open(M, '/', '방');
  check('구독 중 홈: 입력 잠금 없음', !(await find('오늘 해낸 일 적기')));
  await open(Y, '/settings', '구독 관리');
  check('연간 구독 중 (다음 결제에 연도)', await has('연간 구독 중') && await has(`${new Date(new Date(Y.sub.expires_at).getTime() + KST).getUTCFullYear()}년 ${label(Y.sub.expires_at)}`));
  await shot('9_settings_annual');
  await open(X, '/settings', '구독 관리');
  check('해지함: 다음 결제라고 하지 않음', await has('이날까지 쓸 수 있어') && !(await has('다음 결제')));
  await shot('10_settings_cancelled');
  await open(G, '/settings', '구독 관리');
  check('결제 실패 유예', await has('결제 수단을 확인해 줘') && !(await has('다음 결제')));
  await shot('11_settings_grace');
  await open(ENDED, '/settings', '구독 둘러보기');
  check('구독 없음', await has('지금은 구독 없이 쓰는 중'));
  await shot('12_settings_none');
  await open({ tester: true }, '/settings', '구독 둘러보기');
  check('테스트 계정', await has('테스트 계정이라 무료로 쓰는 중'));
  await open({ ...ENDED, accessFails: true }, '/settings', '단짝');
  check('상태를 못 읽으면 구독 칸 숨김', !(await has('구독 둘러보기')) && !(await has('구독 관리')));

  check('화면 오류 없음', errors.length === 0, errors.slice(0, 3));
  check('가짜로 만들지 않은 서버 요청 없음', unknown.length === 0, [...new Set(unknown)]);
}
let fail = null;
try { await main(); } catch (e) { fail = e; try { await shot('99_error'); } catch {} }
ws?.close(); web.close(); chrome.kill(); await sleep(500);
rmSync(prof, { recursive: true, force: true, maxRetries: 5 });
writeFileSync(join(outDir, 'index.json'), JSON.stringify(Object.entries(TITLES).map(([f, title]) => ({ file: f + '.png', title })), null, 1) + '\n'); // 화면 보드 제목
if (fail) console.error('중단:', fail.message);
const bad = checks.filter((x) => !x).length;
console.log(fail || bad ? `${bad} FAILED` : `ALL PASS ${checks.length}`);
process.exit(fail || bad ? 1 : 0);
