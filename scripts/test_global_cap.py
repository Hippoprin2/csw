#!/usr/bin/env python3
"""S1 전체 하루 상한 확인: 호출이 세지는지, 상한 넘으면 429(scope=global), 사용자 토큰으로 RPC 못 부름. 오늘 카운트는 원복.
사용: python3 scripts/test_global_cap.py"""
import sys, pathlib
R = pathlib.Path.home() / "projects/csw"
sys.path.insert(0, str(R / "scripts"))
from sb import req, temp_user, delete_user
env = dict(l.split("=", 1) for l in (R / ".env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
import psycopg2
c = psycopg2.connect(host="aws-0-ap-northeast-1.pooler.supabase.com", port=5432, dbname="postgres",
                     user="postgres.xbifxrvgdimwwijijthl", password=env["SUPABASE_DB_PASSWORD"].strip().strip('"'))
c.autocommit = True
cur = c.cursor()
def g():
    cur.execute("select count, tripped_at from public.classify_global_usage where day = public.kst_today()")
    return cur.fetchone()
print("before", g())
T, uid = temp_user()
try:
    s, r = req("POST", "/functions/v1/classify", {"text": "설거지 했다"}, token=T); print("call1", s, r)
    print("after1", g())
    # 일시적으로 오늘 카운트를 상한 근처로 올려 차단 확인 후 원복
    cur.execute("select count from public.classify_global_usage where day = public.kst_today()"); orig = cur.fetchone()[0]
    cur.execute("update public.classify_global_usage set count = 10000 where day = public.kst_today()")
    s, r = req("POST", "/functions/v1/classify", {"text": "산책했다"}, token=T); print("over-cap call", s, r)
    print("tripped", g())
    cur.execute("update public.classify_global_usage set count = %s, tripped_at = null where day = public.kst_today()", (orig,))
    print("restored", g())
    # 정식 RPC는 일반 사용자 토큰으로 못 부름
    s, r = req("POST", "/rest/v1/rpc/bump_classify_global", {"p_limit": 1}, token=T); print("user rpc", s, str(r)[:80])
finally:
    delete_user(uid)
