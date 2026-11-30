#!/usr/bin/env python3
"""계정 삭제·재가입 테스트 (2026-11-30 대표 결정 D1·D3).
① 정식 가입 → delete-account → 같은 이메일 재가입 → 무료 없음·기록 잠김
② trial_guard 줄 366일 전으로 → purge_trial_guard → 줄 삭제 → 재가입하면 무료 14일
③ 익명 계정 삭제 → trial_guard 변화 없음
④ RLS: 앱 토큰으로 trial_guard·apple_tokens 읽기/쓰기 불가, guard 함수 호출 불가
⑤ 삭제 뒤 subscriptions는 user_id null + 줄 유지
자기가 만든 사용자·trial_guard 줄·구독 줄은 finally에서 지움.
사용: python3 scripts/test_delete.py
"""
import hashlib, hmac, pathlib, re, sys, time
from datetime import datetime, timedelta, timezone


def parse_ts(v):
    # python 3.9 fromisoformat은 소수점 6자리만 읽음 (Postgres는 끝 0을 빼서 5자리 등으로 줌)
    m = re.match(r'(.*?\.)(\d+)(.*)', v)
    return datetime.fromisoformat(m.group(1) + m.group(2)[:6].ljust(6, '0') + m.group(3) if m else v)
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sb import req, SERVICE, ROOT, delete_user  # noqa: E402

KEY = re.search(r'^TRIAL_GUARD_KEY=(\S+)', (ROOT / '.env.local').read_text(), re.M).group(1)
fails = 0
made, hashes, subs = [], set(), []
def check(name, cond, extra=''):
    global fails
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails += 1
def svc(method, path, body=None): return req(method, path, body, token=SERVICE, key=SERVICE)
now = lambda: datetime.now(timezone.utc)
H = lambda provider, ident: hmac.new(KEY.encode(), f'{provider}:{ident}'.encode(), hashlib.sha256).hexdigest()

def login(email):
    """있으면 로그인, 없으면 만들고 로그인 (가입) → (token, uid)"""
    svc('POST', '/auth/v1/admin/users', {'email': email, 'email_confirm': True})
    _, link = svc('POST', '/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': email})
    otp = link.get('email_otp') or link.get('properties', {}).get('email_otp')
    _, sess = req('POST', '/auth/v1/verify', {'type': 'email', 'email': email, 'token': otp})
    req('POST', '/rest/v1/rpc/give_consent', {'p_version': '2026-11-30'}, token=sess['access_token'])
    made.append(sess['user']['id'])
    return sess['access_token'], sess['user']['id']
def profile(uid): return svc('GET', f'/rest/v1/profiles?id=eq.{uid}&select=*')[1][0]
def guard(h): return svc('GET', f'/rest/v1/trial_guard?hash=eq.{h}&select=*')[1]
def delete_account(T): return req('POST', '/functions/v1/delete-account', {}, token=T)
def win(T): return req('POST', '/rest/v1/rpc/record_win', {'p_text': '물 한 잔', 'p_category': 'eat', 'p_source': 'user'}, token=T)
def iso(t): return t.isoformat()

try:
    email = f'csw-test-del-{int(time.time()*1000)}@example.com'
    h = H('email', email); hashes.add(h)
    T, U = login(email)
    p = profile(U)
    check('가입: 무료 14일', p['trial_ends_at'] and parse_ts(p['trial_ends_at']) > now() + timedelta(days=13), p['trial_ends_at'])
    # ⑤ 준비: 구독 줄
    tx = f'tx-del-{U[:8]}'
    s, r = svc('POST', '/rest/v1/subscriptions', {'user_id': U, 'store': 'test', 'product_id': 'csw.monthly', 'original_transaction_id': f'orig-del-{U[:8]}',
        'transaction_id': tx, 'period_start': iso(now() - timedelta(days=1)), 'expires_at': iso(now() - timedelta(minutes=5)), 'status': 'expired', 'environment': 'sandbox'})
    subs.append(tx); check('준비: 구독 줄', s in (200, 201), (s, r))

    # ④ RLS
    s, r = req('GET', '/rest/v1/trial_guard?select=*', token=T); check('RLS: 앱에서 trial_guard 읽기 불가', s >= 400 or r == [], (s, r))
    s, r = req('POST', '/rest/v1/trial_guard', {'hash': 'x' * 64}, token=T); check('RLS: 앱에서 trial_guard 쓰기 불가', s >= 400, (s, r))
    s, r = req('GET', '/rest/v1/apple_tokens?select=*', token=T); check('RLS: 앱에서 apple_tokens 읽기 불가', s >= 400 or r == [], (s, r))
    s, r = req('POST', '/rest/v1/rpc/trial_guard_record', {'p_uid': U}, token=T); check('앱에서 trial_guard_record 호출 불가', s >= 400, (s, r))
    s, r = req('POST', '/rest/v1/rpc/trial_guard_hash', {'p_provider': 'email', 'p_ident': email}, token=T); check('앱에서 hash 함수 호출 불가', s >= 400, (s, r))
    s, r = req('POST', '/rest/v1/rpc/purge_trial_guard', {}, token=T); check('앱에서 purge 호출 불가', s >= 400, (s, r))

    # ① 삭제 → 재가입
    s, r = delete_account(T); check('delete-account 200 + 삭제됨', s == 200 and r.get('deleted') is True and r.get('guard', 0) >= 1, (s, r))
    check('삭제: auth 사용자 없음', svc('GET', f'/auth/v1/admin/users/{U}')[0] == 404)
    g = guard(h); check('trial_guard에 email hash 1줄 (앱과 같은 HMAC)', len(g) == 1, g)
    s, sub = svc('GET', f'/rest/v1/subscriptions?transaction_id=eq.{tx}&select=user_id,user_deleted_at')
    check('⑤ 구독 줄 유지 + user_id null', len(sub) == 1 and sub[0]['user_id'] is None and sub[0]['user_deleted_at'], sub)

    T2, U2 = login(email)
    p2 = profile(U2)
    check('① 재가입: trial_ends_at <= now (무료 없음)', parse_ts(p2['trial_ends_at']) <= now(), p2['trial_ends_at'])
    s, r = win(T2); check('① 재가입: 기록 잠김 (subscription_required)', s >= 400 and 'subscription_required' in str(r), (s, r))
    st = req('POST', '/rest/v1/rpc/access_state', {}, token=T2)[1]; check('① 재가입: access_state.access false', st.get('access') is False, st)

    # ② 1년 지남 → 정리 → 재가입 무료
    svc('PATCH', f'/rest/v1/trial_guard?hash=eq.{h}', {'deleted_at': iso(now() - timedelta(days=366))})
    s, n = svc('POST', '/rest/v1/rpc/purge_trial_guard', {}); check('② purge 실행', s == 200 and n >= 1, (s, n))
    check('② 1년 지난 줄 삭제됨', guard(h) == [])
    delete_user(U2)  # 관리자 삭제 = 탈퇴 기록 안 함
    check('관리자 삭제는 trial_guard 기록 안 함', guard(h) == [])
    T3, U3 = login(email)
    p3 = profile(U3)
    check('② 1년 뒤 재가입: 무료 14일', parse_ts(p3['trial_ends_at']) > now() + timedelta(days=13), p3['trial_ends_at'])
    s, r = win(T3); check('② 1년 뒤 재가입: 기록 됨', s == 200, (s, r))

    # ③ 익명 계정 삭제 → 기록 안 함
    s, cnt0 = svc('POST', '/rest/v1/rpc/purge_trial_guard', {})  # 부수효과 없음 (1년 지난 줄 없음)
    s, a = req('POST', '/auth/v1/signup', {}); AU = a['user']['id']; made.append(AU)
    before = svc('GET', '/rest/v1/trial_guard?select=hash&deleted_at=gt.' + iso(now() - timedelta(minutes=10)))[1]
    s, r = delete_account(a['access_token']); check('③ 익명 delete-account 200', s == 200 and r.get('deleted') is True and r.get('guard') == 0, (s, r))
    after = svc('GET', '/rest/v1/trial_guard?select=hash&deleted_at=gt.' + iso(now() - timedelta(minutes=10)))[1]
    check('③ 익명 삭제: trial_guard 변화 없음', len(before) == len(after), (len(before), len(after)))

    # 익명 → 이메일 연결(가입)도 막힘: 다시 탈퇴 기록 만든 뒤 익명 계정에 같은 이메일 연결
    s, r = delete_account(T3); check('재탈퇴 200', s == 200 and r.get('guard', 0) >= 1, (s, r))
    s, a2 = req('POST', '/auth/v1/signup', {}); A2 = a2['user']['id']; made.append(A2)
    req('POST', '/rest/v1/rpc/give_consent', {'p_version': '2026-11-30', 'p_onboard': False}, token=a2['access_token'])
    # 앱은 updateUser(email) + 6자리 코드. 여기선 test_anon.py처럼 관리 API로 이메일 확인 → 안 바뀌면 DB에서 is_anonymous 전환(트리거 확인용)
    s, r = svc('PUT', f'/auth/v1/admin/users/{A2}', {'email': email, 'email_confirm': True})
    if svc('GET', f'/auth/v1/admin/users/{A2}')[1].get('is_anonymous'):
        import psycopg2
        pw = re.search(r'^SUPABASE_DB_PASSWORD=(\S+)', (ROOT / '.env.local').read_text(), re.M).group(1)
        c = psycopg2.connect(host='aws-0-ap-northeast-1.pooler.supabase.com', port=5432, user='postgres.xbifxrvgdimwwijijthl', password=pw, dbname='postgres')
        c.cursor().execute('update auth.users set is_anonymous = false where id = %s', (A2,)); c.commit(); c.close()
    pa = profile(A2)
    linked = svc('GET', f'/auth/v1/admin/users/{A2}')[1]
    check('익명 → 이메일 연결 성공', s == 200 and not linked.get('is_anonymous'), (s, r))
    check('익명 → 이메일 연결(가입): 무료 없음', pa['trial_ends_at'] and parse_ts(pa['trial_ends_at']) <= now(), pa['trial_ends_at'])
finally:
    for u in made:
        delete_user(u)
    for h in hashes:
        svc('DELETE', f'/rest/v1/trial_guard?hash=eq.{h}')
    for tx in subs:
        svc('DELETE', f'/rest/v1/subscriptions?transaction_id=eq.{tx}')

print('ALL PASS' if not fails else f'{fails} FAIL')
sys.exit(1 if fails else 0)
