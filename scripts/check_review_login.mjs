// 스토어 심사용 로그인(review@irumhq.com → 비밀번호) 화면 확인 + 스크린샷. 서버는 전부 가짜 응답(운영 DB·함수에 요청 0개, 계정 안 만듦)
// 사용: (cd mobile && npx expo export -p web --output-dir <dist>) 뒤  node scripts/check_review_login.mjs <dist> <outdir>
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [dist, outDir] = process.argv.slice(2);
if (!dist || !outDir) { console.error('사용: node scripts/check_review_login.mjs <dist> <outdir>'); process.exit(2); }
mkdirSync(outDir, { recursive: true });
const SB = readFileSync(join(ROOT, 'mobile/.env.local'), 'utf8').match(/EXPO_PUBLIC_SUPABASE_URL\s*=\s*(\S+)/)[1].replace(/\/$/, '');
const TOKEN_KEY = `sb-${SB.split('//')[1].split('.')[0]}-auth-token`;
const PORT = 9337, WEB = 8100, APP = `http://127.0.0.1:${WEB}`, W = 390;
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
const UID = '00000000-0000-4000-8000-000000000002';
const DAY = 86400000, KST = 9 * 3600000;
const kst0 = (n) => new Date(Math.floor((Date.now() + KST) / DAY) * DAY - KST + n * DAY).toISOString();
const PW = 'test-password-only-here';
const calls = [];
function fake(method, path, body) {
  const p = path.split('?')[0];
  if (p.startsWith('/auth/v1/')) calls.push(p + (path.includes('grant_type=') ? ':' + path.split('grant_type=')[1].split('&')[0] : ''));
  if (p === '/auth/v1/otp') return [200, {}];
  if (p === '/auth/v1/token') {
    const b = JSON.parse(body || '{}');
    return b.email === 'review@irumhq.com' && b.password === PW ? [200, session] : [400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
  }
  if (p === '/auth/v1/user') return [200, user];
  const T = {
    '/rest/v1/profiles': { id: UID, pet_name: '하몽', notify_enabled: false, notify_time: '21:00:00', consented_at: kst0(-20), onboarded_at: kst0(-20), first_crop_used: true, trial_ends_at: kst0(60), signed_up_at: kst0(-20) },
    '/rest/v1/rpc/access_state': { access: true, tester: false, trial_ends_at: kst0(60), sub_expires_at: null, sub_status: null },
    '/rest/v1/rpc/seed_balance': 9, '/rest/v1/rpc/jar_summary': { current_jar: 1, total: 0, jars: [] }, '/rest/v1/rpc/yard_state': { open: false, record_days: 3, zones: [], tester: false, dev_open: false },
    '/rest/v1/rpc/win_counts': { cats: {}, starred: 0 }, '/rest/v1/rpc/touch_seen': null, '/rest/v1/app_events': null,
  };
  return [200, p in T ? T[p] : []];
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 86400;
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'review@irumhq.com', is_anonymous: false, app_metadata: {}, user_metadata: {}, created_at: kst0(-20) };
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
async function shot(name) { await sleep(500); const { data } = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(outDir, name + '.png'), Buffer.from(data, 'base64')); }

async function fill(label, text) { await tap(label); await ev('document.activeElement.select?.()'); await send('Input.insertText', { text }); await sleep(200); }

async function main() {
  const target = await until(async () => { try { return (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { return null; } }, 'chrome');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', onMessage);
  await send('Page.enable'); await send('Runtime.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: SB + '/*' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: 844, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: APP + '/' });
  await tap('이미 계정이 있어요');
  await tap('이메일로 계속하기');
  // 보통 주소는 예전 그대로
  await fill('이메일', 'someone@example.com'); await tap('코드 받기');
  await until(() => has('메일함을 확인해줘'), '코드 화면');
  check('보통 주소: 메일 코드 요청', calls.includes('/auth/v1/otp'), calls);
  check('보통 주소: 비밀번호 칸 없음', !(await find('비밀번호')));
  await tap('뒤로');
  // 심사용 주소
  calls.length = 0;
  await fill('이메일', 'Review@irumhq.com'); await tap('코드 받기');
  await until(() => has('App Review'), '비밀번호 화면');
  check('심사용: 메일 안 보냄', !calls.includes('/auth/v1/otp'), calls);
  await shot('review_login');
  await fill('비밀번호', 'wrong'); await tap('로그인 · Sign in');
  check('틀린 비밀번호: 안내', await until(() => has('비밀번호가 맞지 않아.'), '안내'));
  await fill('비밀번호', PW); await tap('로그인 · Sign in');
  await until(() => has('설정'), '방 화면', 20000);
  check('맞는 비밀번호: 앱으로 들어감', !(await has('App Review')));
  check('비밀번호 로그인만 씀', calls.includes('/auth/v1/token:password') && !calls.includes('/auth/v1/otp'), calls);
  await shot('review_home');
  check('화면 오류 없음', errors.length === 0, errors);
}

main().catch((e) => { check('끝까지 실행: ' + e.message, false); }).finally(async () => {
  console.log(checks.every(Boolean) ? `ALL PASS ${checks.length}` : `FAIL ${checks.filter((x) => !x).length}/${checks.length}`);
  chrome.kill(); web.close(); await sleep(500); rmSync(prof, { recursive: true, force: true, maxRetries: 5 });
  process.exit(checks.every(Boolean) ? 0 : 1);
});
