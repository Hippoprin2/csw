"""네이버 로그인 제공자(custom:naver)를 Supabase Auth에 만들거나 고침. 키는 .env.local(NAVER_CLIENT_ID/SECRET).
사용: python3 scripts/setup_naver_provider.py          (있으면 PUT으로 갱신)
      python3 scripts/setup_naver_provider.py --show   (현재 설정만 보기, 비밀값 가림)
"""
import json, os, sys, urllib.error, urllib.request

ROOT = os.path.join(os.path.dirname(__file__), "..")
env = {}
for line in open(os.path.join(ROOT, ".env.local")):
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")

URL = env["SUPABASE_URL"].rstrip("/")
KEY = env.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("SUPABASE_SECRET_KEY")
ID = "custom:naver"


def call(method, path, body=None):
    h = {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
    req = urllib.request.Request(URL + "/auth/v1/admin/custom-providers" + path, method=method, headers=h,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            t = r.read().decode()
            return r.status, json.loads(t) if t else None
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:600]


def hide(d):
    if isinstance(d, dict):
        return {k: ("***" if "secret" in k else hide(v)) for k, v in d.items()}
    if isinstance(d, list):
        return [hide(x) for x in d]
    return d


s, cur = call("GET", "/" + ID)
if "--show" in sys.argv:
    print(s, json.dumps(hide(cur), ensure_ascii=False, indent=1) if not isinstance(cur, str) else cur)
    sys.exit()

cfg = {
    "name": "Naver",
    "client_id": env["NAVER_CLIENT_ID"],
    "client_secret": env["NAVER_CLIENT_SECRET"],
    "authorization_url": "https://nid.naver.com/oauth2.0/authorize",
    "token_url": "https://nid.naver.com/oauth2.0/token",
    "userinfo_url": f"{URL}/functions/v1/naver-userinfo",
    "scopes": [],
    # 네이버 '연락처 이메일'은 검증된 본인 메일이 아님 → 표준 email 칸에 안 넣고(자동 계정 합치기 방지) 이메일 없이 가입 허용
    "email_optional": True,
    "custom_claims_allowlist": ["naver_email"],
    "enabled": True,
}
if s == 200:
    s2, r = call("PUT", "/" + ID, cfg)
else:
    s2, r = call("POST", "", {"provider_type": "oauth2", "identifier": ID, **cfg})
print(s2, json.dumps(hide(r), ensure_ascii=False, indent=1) if not isinstance(r, str) else r)
