#!/usr/bin/env python3
"""스토어 심사용 계정 (review@irumhq.com) 만들기·연장. ⚠ --apply를 붙이면 운영 DB에 씀 → 대표 OK 후.
앱: 이메일 로그인 화면에 이 주소를 넣으면 메일 코드 대신 비밀번호 칸이 나옴 (mobile/src/lib/auth.ts REVIEW_EMAIL).
비밀번호: .env.local REVIEW_PASSWORD (없으면 --apply 때 만들어 저장, 화면엔 안 찍음) → 스토어 심사 메모 칸에 대표가 붙여 넣기.
보통 사용자와 같은 권한. testers에는 넣지 않음(넣으면 구독 화면이 '테스트 계정'으로 보여 심사자가 결제를 못 봄).
사용: python3 scripts/review_account.py            할 일만 보여 줌 (아무것도 안 씀)
      python3 scripts/review_account.py --apply [--ended]    계정이 없으면 만들고, 있으면 비밀번호·무료 기간만 다시 맞춤 (제출할 때마다 1번)
        --ended = 무료가 끝난 상태로 (심사자가 결제 흐름 전체를 보려고 '만료된 계정'을 달라고 할 때)
"""
import datetime as dt, pathlib, re, secrets, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sb import req, SERVICE, ROOT  # noqa: E402

EMAIL, DAYS = 'review@irumhq.com', 90
SAMPLES = [('물 한 잔 마셨다', 'eat'), ('책상 정리했다', 'tidy'), ('15분 산책했다', 'move'), ('엄마한테 전화했다', 'people'),
           ('책 10쪽 읽었다', 'study'), ('일찍 잤다', 'care'), ('미뤘던 메일 보냈다', 'work'), ('방 청소했다', 'tidy')]  # 8일에 하나씩 → 마당(7일)까지 열림


def svc(method, path, body=None):
    s, r = req(method, path, body, token=SERVICE, key=SERVICE)
    assert s < 300, (method, path.split('?')[0], s, r)
    return r


def password():
    f = ROOT / '.env.local'
    m = re.search(r'^REVIEW_PASSWORD=(\S+)', f.read_text(), re.M)
    if m:
        return m.group(1)
    abc = 'abcdefghjkmnpqrstuvwxyz23456789'  # 헷갈리는 글자(i l o 0 1) 뺌
    pw = 'Hippo-' + '-'.join(''.join(secrets.choice(abc) for _ in range(5)) for _ in range(3))
    t = f.read_text()
    f.write_text(t + ('' if t.endswith('\n') else '\n') + f'REVIEW_PASSWORD={pw}\n')
    return pw


if '--apply' not in sys.argv:
    print(f'할 일: {EMAIL} 계정 만들기(있으면 비밀번호·무료 기간 {DAYS}일만 다시 맞춤), 예시 기록 {len(SAMPLES)}개. 실제로 하려면 --apply')
    sys.exit()

pw = password()
s, link = req('POST', '/auth/v1/admin/generate_link', {'type': 'recovery', 'email': EMAIL}, token=SERVICE, key=SERVICE)  # 있는지 확인용(메일 안 나감)
if s < 300:
    uid = link.get('id') or link['user']['id']
    svc('PUT', f'/auth/v1/admin/users/{uid}', {'password': pw, 'email_confirm': True})
    new = False
else:
    uid = svc('POST', '/auth/v1/admin/users', {'email': EMAIL, 'password': pw, 'email_confirm': True})['id']
    new = True
s, sess = req('POST', '/auth/v1/token?grant_type=password', {'email': EMAIL, 'password': pw})
assert s == 200, ('비밀번호 로그인 실패', s, sess)
T = sess['access_token']
ver = re.search(r"CONSENT_VERSION = '([\d-]+)'", (ROOT / 'mobile/src/lib/api.ts').read_text()).group(1)
s, r = req('POST', '/rest/v1/rpc/give_consent', {'p_version': ver, 'p_onboard': True}, token=T)
assert s < 300, r
svc('PATCH', f'/rest/v1/profiles?id=eq.{uid}', {'trial_ends_at': (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=DAYS)).isoformat()})  # 심사자가 지운 뒤 다시 만들면 무료가 없어서(1년 재가입 규칙) 먼저 열어 둠
if new and not svc('GET', f'/rest/v1/wins?user_id=eq.{uid}&select=id&limit=1'):
    today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()
    for i, (text, cat) in enumerate(SAMPLES):
        s, r = req('POST', '/rest/v1/rpc/record_win', {'p_text': text, 'p_category': cat}, token=T)
        assert s < 300, r
    for i, w in enumerate(svc('GET', f'/rest/v1/wins?user_id=eq.{uid}&select=id&order=id')):
        svc('PATCH', f"/rest/v1/wins?id=eq.{w['id']}", {'win_date': str(today - dt.timedelta(days=len(SAMPLES) - 1 - i))})
until = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=-1 if '--ended' in sys.argv else DAYS)).isoformat()
svc('PATCH', f'/rest/v1/profiles?id=eq.{uid}', {'trial_ends_at': until})
s, y = req('POST', '/rest/v1/rpc/yard_state', {}, token=T)
s2, a = req('POST', '/rest/v1/rpc/access_state', {}, token=T)
print('만듦' if new else '다시 맞춤', '· 무료', until[:10], '까지 · 로그인 OK · 기록 권한', a.get('access'), '· 마당', y.get('open'), '· 비밀번호는 .env.local REVIEW_PASSWORD')
