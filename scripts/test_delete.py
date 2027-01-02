#!/usr/bin/env python3
"""계정 삭제·재가입 테스트 (D3 로그인 연결 끊기, 2027-01-02 D1 A: 재가입 확인용 변환값 없앰).
① 정식 가입 → delete-account → 같은 이메일로 다시 가입 = 새 계정, 기록 됨, 첫 동작도 무료
② 재가입 확인용 표·함수·무료 끝나는 날 칸이 없음
③ 익명 계정 삭제
④ RLS: 앱 토큰으로 apple_tokens·naver_tokens 읽기/쓰기 불가
⑤ 삭제 뒤 subscriptions는 user_id null + 줄 유지
자기가 만든 사용자·구독 줄은 finally에서 지움.
⚠ 20270102000003 적용 + delete-account 배포 뒤에 통과함
사용: python3 scripts/test_delete.py
"""
import pathlib, sys, time
from datetime import datetime, timedelta, timezone
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sb import req, SERVICE, delete_user  # noqa: E402

fails = 0
made, subs = [], []
def check(name, cond, extra=''):
    global fails
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails += 1
def svc(method, path, body=None): return req(method, path, body, token=SERVICE, key=SERVICE)
now = lambda: datetime.now(timezone.utc)
iso = lambda t: t.isoformat()

def login(email):
    """있으면 로그인, 없으면 만들고 로그인 (가입) → (token, uid)"""
    svc('POST', '/auth/v1/admin/users', {'email': email, 'email_confirm': True})
    _, link = svc('POST', '/auth/v1/admin/generate_link', {'type': 'magiclink', 'email': email})
    otp = link.get('email_otp') or link.get('properties', {}).get('email_otp')
    _, sess = req('POST', '/auth/v1/verify', {'type': 'email', 'email': email, 'token': otp})
    made.append(sess['user']['id'])
    req('POST', '/rest/v1/rpc/give_consent', {'p_version': '2027-01-02'}, token=sess['access_token'])
    return sess['access_token'], sess['user']['id']
def profile(uid): return svc('GET', f'/rest/v1/profiles?id=eq.{uid}&select=*')[1][0]
def delete_account(T): return req('POST', '/functions/v1/delete-account', {}, token=T)
def win(T): return req('POST', '/rest/v1/rpc/record_win', {'p_text': '물 한 잔', 'p_category': 'eat', 'p_source': 'user'}, token=T)
def teach(T): return req('POST', '/rest/v1/rpc/teach_motion', {'p_clip': 'hike_walk', 'p_word': '등산'}, token=T)

try:
    email = f'csw-test-del-{int(time.time()*1000)}@example.com'
    T, U = login(email)
    p = profile(U)
    check('가입 시각 저장', p['signed_up_at'] is not None, p)
    check('② 무료 끝나는 날 칸 없음', 'trial_ends_at' not in p, p)
    s, r = win(T); check('기록 됨', s == 200, (s, r))
    s, r = teach(T); check('첫 동작 무료', s == 200, (s, r))
    # ⑤ 준비: 구독 줄
    tx = f'tx-del-{U[:8]}'
    s, r = svc('POST', '/rest/v1/subscriptions', {'user_id': U, 'store': 'test', 'product_id': 'csw.monthly', 'original_transaction_id': f'orig-del-{U[:8]}',
        'transaction_id': tx, 'period_start': iso(now() - timedelta(days=1)), 'expires_at': iso(now() - timedelta(minutes=5)), 'status': 'expired', 'environment': 'sandbox'})
    subs.append(tx); check('준비: 구독 줄', s in (200, 201), (s, r))

    # ④ 로그인 연결 해제용 토큰은 서버만
    for t in ('apple_tokens', 'naver_tokens'):
        s, r = req('GET', f'/rest/v1/{t}?select=*', token=T); check(f'④ 앱에서 {t} 읽기 불가', s >= 400 or r == [], (s, r))
        s, r = req('POST', f'/rest/v1/{t}', {'user_id': U, 'refresh_token': 'x'}, token=T); check(f'④ 앱에서 {t} 쓰기 불가', s >= 400, (s, r))

    # ② 재가입 확인용 표·함수 없음 (서버 키로 봐도 없음)
    s, r = svc('GET', '/rest/v1/trial_guard?select=*'); check('② 변환값 표 없음', s == 404, (s, r))
    s, r = svc('POST', '/rest/v1/rpc/trial_guard_record', {'p_uid': U}); check('② 변환값 저장 함수 없음', s == 404, (s, r))

    # ① 삭제 → 재가입
    s, r = delete_account(T); check('① delete-account 200 + 삭제됨, 변환값 단계 없음', s == 200 and r.get('deleted') is True and 'guard' not in r, (s, r))
    check('① 삭제: auth 사용자 없음', svc('GET', f'/auth/v1/admin/users/{U}')[0] == 404)
    s, sub = svc('GET', f'/rest/v1/subscriptions?transaction_id=eq.{tx}&select=user_id,user_deleted_at')
    check('⑤ 구독 줄 유지 + user_id null', len(sub) == 1 and sub[0]['user_id'] is None and sub[0]['user_deleted_at'], sub)
    T2, U2 = login(email)
    s, w = req('GET', '/rest/v1/wins?select=id', token=T2)
    check('① 재가입: 새 계정, 예전 기록 없음', U2 != U and w == [], w)
    s, r = win(T2); check('① 재가입: 기록 됨', s == 200, (s, r))
    s, r = teach(T2); check('① 재가입: 첫 동작 무료', s == 200, (s, r))

    # ③ 익명 계정 삭제
    s, a = req('POST', '/auth/v1/signup', {}); AU = a['user']['id']; made.append(AU)
    s, r = delete_account(a['access_token']); check('③ 익명 delete-account 200', s == 200 and r.get('deleted') is True, (s, r))
    check('③ 익명 사용자 없음', svc('GET', f'/auth/v1/admin/users/{AU}')[0] == 404)
finally:
    for u in made:
        delete_user(u)
    for tx in subs:
        svc('DELETE', f'/rest/v1/subscriptions?transaction_id=eq.{tx}')

print('ALL PASS' if not fails else f'{fails} FAIL')
sys.exit(1 if fails else 0)
