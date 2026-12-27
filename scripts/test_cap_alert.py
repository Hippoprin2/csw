#!/usr/bin/env python3
"""H3 상한 알림 메일 확인: 오늘 카운트를 70% 직전·상한으로 잠깐 올려 classify를 부르면 메일 2통(70%·상한)이 가야 함. 카운트는 원복.
메일은 ALERT_EMAIL_TO(기본 contact@irumhq.com → 대표 Gmail)로 실제로 감. 사용: python3 scripts/test_cap_alert.py"""
import sys, pathlib, math
R = pathlib.Path.home() / "projects/csw"
sys.path.insert(0, str(R / "scripts"))
from sb import req, temp_user, delete_user
env = dict(l.split("=", 1) for l in (R / ".env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
import psycopg2
LIMIT = 10000
c = psycopg2.connect(host="aws-0-ap-northeast-1.pooler.supabase.com", port=5432, dbname="postgres",
                     user="postgres.xbifxrvgdimwwijijthl", password=env["SUPABASE_DB_PASSWORD"].strip().strip('"'))
c.autocommit = True
cur = c.cursor()
def g():
    cur.execute("select count, tripped_at from public.classify_global_usage where day = public.kst_today()")
    return cur.fetchone()
T, uid = temp_user()
orig = None
try:
    s, r = req("POST", "/functions/v1/classify", {"text": "설거지 했다"}, token=T); print("call", s, r)
    orig, orig_trip = g()
    cur.execute("update public.classify_global_usage set count = %s where day = public.kst_today()", (math.ceil(LIMIT * 0.7) - 1,))
    s, r = req("POST", "/functions/v1/classify", {"text": "산책했다"}, token=T); print("70% call (warn mail)", s, r)
    cur.execute("update public.classify_global_usage set count = %s where day = public.kst_today()", (LIMIT,))
    s, r = req("POST", "/functions/v1/classify", {"text": "물 마셨다"}, token=T); print("over-cap call (trip mail)", s, r)
    ok = s == 429
finally:
    if orig is not None:
        cur.execute("update public.classify_global_usage set count = %s, tripped_at = %s where day = public.kst_today()", (orig, orig_trip))
    print("restored", g())
    delete_user(uid)
print("PASS (메일함 확인)" if ok else "FAIL")
