#!/usr/bin/env python3
"""기록 무료·동작 만들기·구독 라이프사이클 테스트 (2026-11-18 DB 검토 B1~B7 → 2027-01-02 기록 계속 무료 K0·K3).
구독 없이 기록·첫 동작 → 구독 → 만료 → 재구독, 테스터 예외, 구독 없는 계정으로 익명 기록 옮기기,
계정 삭제 뒤 결제 기록 보관(B2). 구독 줄은 웹훅 대신 service_role로 직접 넣음.
사용: python3 scripts/test_access.py   (test_anon.py와 같은 준비 필요)
"""
import pathlib, sys
from datetime import datetime, timedelta, timezone
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sb import req, SERVICE, temp_user, delete_user  # noqa: E402

fails = 0
made = []
def check(name, cond, extra=''):
    global fails
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{extra}]' if extra and not cond else ''))
    if not cond: fails += 1

KST = timezone(timedelta(hours=9))
iso = lambda t: t.astimezone(timezone.utc).isoformat()
now = lambda: datetime.now(timezone.utc)
def rpc(T, name, body=None): return req('POST', f'/rest/v1/rpc/{name}', body or {}, token=T)
def svc(method, path, body=None): return req(method, path, body, token=SERVICE, key=SERVICE)
def win(T, text='물 한 잔', d=None):
    b = {'p_text': text, 'p_category': 'eat', 'p_source': 'user'}
    if d: b['p_win_date'] = d
    return rpc(T, 'record_win', b)
def sub(uid, start, end, status='active', tx='1'):
    s, r = svc('POST', '/rest/v1/subscriptions', {'user_id': uid, 'store': 'test', 'product_id': 'csw.monthly',
        'original_transaction_id': f'orig-{uid[:8]}', 'transaction_id': f'tx-{uid[:8]}-{tx}',
        'period_start': iso(start), 'expires_at': iso(end), 'status': status, 'environment': 'sandbox'})
    assert s in (200, 201), (s, r)
def anon():
    s, a = req('POST', '/auth/v1/signup', {})
    made.append(a['user']['id'])
    return a['access_token'], a['user']['id']

try:
    T, U = temp_user(); made.append(U)
    p = svc('GET', f'/rest/v1/profiles?id=eq.{U}&select=*')[1][0]
    st = rpc(T, 'access_state')[1]
    check('구독 없음: access_state.access false', st.get('access') is False and st.get('tester') is False, st)
    s, r = win(T); check('구독 없음: 기록 됨 (기록은 무료, K0)', s == 200, (s, r))
    w1 = r['win']['id']

    # 첫 동작은 무료, 둘째부터 구독 (K3)
    yday = (datetime.now(KST).date() - timedelta(days=1)).isoformat()
    s, r = win(T, d=yday); check('구독 없음: 어제 기록도 됨', s == 200, (s, r))
    teach = lambda w, c='hike_walk', t=T: rpc(t, 'teach_motion', {'p_clip': c, 'p_word': w})
    s, r = teach('등산'); check('첫 동작은 무료', s == 200 and r.get('word') == '등산', (s, r))
    mid = r.get('id')
    s, r = teach('테니스', 'tennis_hop'); check('둘째 동작은 subscription_required', s >= 400 and 'subscription_required' in str(r), (s, r))
    s, r = rpc(T, 'change_motion', {'p_id': mid, 'p_clip': 'tennis_hop', 'p_word': '테니스'}); check('무료 동작 바꾸기는 subscription_required', s >= 400 and 'subscription_required' in str(r), (s, r))
    s, r = req('GET', '/rest/v1/maker_clips?select=id', token=T); check('고를 수 있는 조합 읽기', s == 200 and len(r) >= 36, (s, r))
    s, r = req('POST', '/rest/v1/user_motions', {'user_id': U, 'clip_id': 'mic_sway', 'word': 'x'}, token=T); check('동작 표에 직접 넣기 불가', s >= 400, s)
    s, r = rpc(T, 'apply_subscription_event', {'p_event': {}}); check('앱에서 결제 알림 함수 호출 불가', s >= 400, s)
    s, r = rpc(T, 'edit_win', {'p_id': w1, 'p_text': '물 두 잔', 'p_category': 'eat'}); check('구독 없음: 고치기는 됨', s == 200, (s, r))
    s, r = rpc(T, 'set_win_note', {'p_id': w1, 'p_note': '시원했다'}); check('구독 없음: 메모는 됨', s == 200, (s, r))
    s, r = rpc(T, 'set_win_star', {'p_id': w1, 'p_on': True}); check('구독 없음: ☆는 됨', s == 200, (s, r))
    s, r = rpc(T, 'plant', {'p_slot': 1, 'p_crop': 'sweet_potato'}); check('구독 없음: 심기는 됨', s == 200, (s, r))
    s, r = req('GET', f'/rest/v1/subscriptions?select=*', token=T); check('구독 이력: 본인 것만 읽기(아직 없음)', s == 200 and r == [], (s, r))

    # 방 바꾸기 (MONETIZATION 5-3): 처음 방은 누구나, 다른 방은 구독
    room = lambda r, t=T: rpc(t, 'set_room', {'p_room': r})
    s, r = room('basic'); check('구독 없음: 처음 방은 됨', s == 200 and r.get('room_theme') == 'basic', (s, r))
    s, r = room('sea'); check('구독 없음: 바닷가 방은 subscription_required', s >= 400 and 'subscription_required' in str(r), (s, r))
    s, r = room('없는방'); check('없는 방은 bad_room', s >= 400 and 'bad_room' in str(r), (s, r))
    req('PATCH', f'/rest/v1/profiles?id=eq.{U}', {'room_theme': 'sea', 'room_kept': 'sea'}, token=T)
    pr = svc('GET', f'/rest/v1/profiles?id=eq.{U}&select=room_theme,room_kept')[1][0]
    check('방 칸 앱에서 직접 수정 불가', pr == {'room_theme': 'basic', 'room_kept': None}, pr)

    # 구독 → 더 가르침
    sub(U, now() - timedelta(days=1), now() + timedelta(days=29), tx='1')
    s, r = teach('기타', 'guitar_sit'); check('구독 중: 더 가르침', s == 200, (s, r))
    st = rpc(T, 'access_state')[1]; check('구독 중: access_state에 만료일·상태', st.get('access') and st.get('sub_status') == 'active' and st.get('sub_expires_at'), st)
    s, r = rpc(T, 'change_motion', {'p_id': mid, 'p_clip': 'hike_walk', 'p_word': '산책'}); check('구독 중: 가르친 동작 바꾸기', s == 200, (s, r))
    used = lambda: svc('GET', f'/rest/v1/profiles?id=eq.{U}&select=room_used_at')[1][0]['room_used_at']
    check('방 고른 시각: 아직 없음', used() is None, used())
    s, r = room('sea'); check('구독 중: 바닷가 방', s == 200 and r.get('room_theme') == 'sea', (s, r))
    used1 = used(); check('방 고른 시각 남음 (환불 확인용)', used1 is not None, used1)
    s, r = svc('PATCH', f'/rest/v1/subscriptions?user_id=eq.{U}', {'status': 'cancelled'})
    s, r = teach('노래', 'mic_sway'); check('해지(자동 갱신 끔)해도 기간 끝까지 가르침', s == 200, (s, r))
    s, r = req('POST', '/rest/v1/subscriptions', {'user_id': U, 'store': 'test', 'product_id': 'x', 'original_transaction_id': 'x', 'transaction_id': 'x',
        'period_start': iso(now()), 'expires_at': iso(now() + timedelta(days=365)), 'status': 'active'}, token=T)
    check('구독 줄 앱에서 직접 insert 불가', s >= 400, s)
    s, r = req('PATCH', f'/rest/v1/subscriptions?user_id=eq.{U}', {'expires_at': iso(now() + timedelta(days=999))}, token=T)
    check('구독 줄 앱에서 직접 수정 불가', s >= 400 or r == [], (s, r))

    # 만료 → 새로 가르치기만 멈춤(기록·가르친 동작은 그대로), 결제 유예 → 됨, 환불 → 멈춤
    svc('PATCH', f'/rest/v1/subscriptions?user_id=eq.{U}', {'status': 'expired', 'expires_at': iso(now() - timedelta(minutes=1))})
    s, r = teach('우산', 'umbrella_walk'); check('구독 만료: 새 동작 거절', s >= 400 and 'subscription_required' in str(r), (s, r))
    s, r = win(T, '만료 뒤'); check('구독 만료: 기록 됨', s == 200, (s, r))
    s, r = req('GET', '/rest/v1/user_motions?select=word', token=T); check('구독 만료: 가르친 동작 그대로', s == 200 and len(r) == 3, (s, r))
    pr = req('GET', f'/rest/v1/profiles?id=eq.{U}&select=room_theme', token=T)[1]; check('구독 만료: 쓰던 방 그대로', pr and pr[0]['room_theme'] == 'sea', pr)
    room('basic'); s, r = room('sea'); check('구독 만료: 처음 방에 갔다가 쓰던 방으로 돌아옴', s == 200 and r.get('room_theme') == 'sea', (s, r))
    check('돌아온 것은 고른 시각이 안 바뀜', used() == used1, (used1, used()))
    sub(U, now() - timedelta(minutes=1), now() + timedelta(days=16), status='grace', tx='2')
    s, r = teach('우산', 'umbrella_walk'); check('결제 유예: 가르침', s == 200, (s, r))
    svc('PATCH', f'/rest/v1/subscriptions?transaction_id=eq.tx-{U[:8]}-2', {'status': 'refunded'})
    s, r = teach('사진', 'camera_sit'); check('환불: 새 동작 거절', s >= 400 and 'subscription_required' in str(r), (s, r))

    # 재구독 → 새 줄, 이력 그대로
    sub(U, now(), now() + timedelta(days=30), tx='3')
    s, r = teach('사진', 'camera_sit'); check('재구독: 가르침', s == 200, (s, r))
    rows = req('GET', '/rest/v1/subscriptions?select=transaction_id,status&order=id', token=T)[1]
    check('재구독: 이전 이력 3줄 그대로', [x['status'] for x in rows] == ['expired', 'refunded', 'active'], rows)

    # 테스터 예외: 구독 없어도 여러 개
    T2, U2 = temp_user(); made.append(U2)
    teach('등산', t=T2)
    s, r = teach('노래', 'mic_sway', T2); check('테스터 아님: 둘째 거절', s >= 400, (s, r))
    svc('POST', '/rest/v1/testers', {'user_id': U2})
    s, r = teach('노래', 'mic_sway', T2); check('테스터: 여러 개', s == 200, (s, r))
    svc('DELETE', f'/rest/v1/testers?user_id=eq.{U2}')

    # 구독 없는 계정으로 익명 기록 옮기기: 기록과 씨앗을 같이 옮김 (기록이 무료라 B5 제한이 없어짐)
    rpc(T2, 'give_consent', {'p_version': '2026-11-18', 'p_onboard': True})  # 이미 쓰던 계정 (새 계정 선물 대상 아님)
    bal_before = rpc(T2, 'seed_balance')[1]
    TA, A = anon()
    rpc(TA, 'give_consent', {'p_version': '2026-11-18'})
    s, r = win(TA, '익명으로 우회'); check('익명: 기록 1개', s == 200, (s, r))
    s, r = req('POST', '/functions/v1/claim-anon', {'anon_token': TA}, token=T2)
    check('구독 없는 계정으로 옮기기: 기록·씨앗 같이', s == 200 and r.get('moved') == 1 and r.get('seeds_moved') is True, (s, r))
    check('구독 없는 계정: 기록 1개의 씨앗 3개가 늘어남', rpc(T2, 'seed_balance')[1] == bal_before + 3, (bal_before, rpc(T2, 'seed_balance')[1]))
    texts = [w['text'] for w in req('GET', '/rest/v1/wins?select=text', token=T2)[1]]
    check('옮긴 기록은 남음', '익명으로 우회' in texts, texts)

    # 권한 있는 계정이면 씨앗도 옮김 (기존 동작)
    T3, U3 = temp_user(); made.append(U3)
    TB, B = anon(); rpc(TB, 'give_consent', {'p_version': '2026-11-18'}); win(TB, '익명 첫 기록')
    s, r = req('POST', '/functions/v1/claim-anon', {'anon_token': TB}, token=T3)
    check('권한 있는 계정으로 옮기기: 씨앗도 옮김', s == 200 and r.get('seeds_moved') is True, (s, r))

    # B2: 계정 삭제해도 결제 기록은 사용자 연결만 끊고 남음
    s, _ = rpc(T, 'delete_my_account'); check('계정 삭제', s in (200, 204), s)
    rows = svc('GET', f'/rest/v1/subscriptions?original_transaction_id=eq.orig-{U[:8]}&select=user_id,user_deleted_at')[1]
    check('삭제 뒤 결제 기록 3줄 보관, user_id 없음, 삭제 시각 있음', len(rows) == 3 and all(x['user_id'] is None and x['user_deleted_at'] for x in rows), rows)
    ev = svc('GET', f'/rest/v1/app_events?user_id=eq.{U}&select=id')[1]
    check('정식 계정 삭제: 이용 통계는 같이 삭제', ev == [], ev)
    svc('DELETE', f'/rest/v1/subscriptions?original_transaction_id=eq.orig-{U[:8]}')
finally:
    for u in made:
        delete_user(u)
    print(f'테스트 계정 {len(made)}개 정리')

print(f'\n{"ALL PASS" if not fails else f"{fails} FAIL"}')
sys.exit(1 if fails else 0)
