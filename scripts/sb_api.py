"""Supabase Management API 도우미 (npx supabase CLI 대신; 최신 CLI가 config.toml inbucket 키로 실패함).
토큰: macOS 키체인 'Supabase CLI' (supabase login 이 저장한 값).
사용: python3 scripts/sb_api.py deploy <함수이름> [--no-verify-jwt]
      python3 scripts/sb_api.py get <경로>          예) get /config/auth
"""
import base64, json, os, subprocess, sys, urllib.error, urllib.request, uuid

REF = "xbifxrvgdimwwijijthl"
API = f"https://api.supabase.com/v1/projects/{REF}"


def token():
    t = subprocess.run(["security", "find-generic-password", "-s", "Supabase CLI", "-w"],
                       capture_output=True, text=True, check=True).stdout.strip()
    if t.startswith("go-keyring-base64:"):
        t = base64.b64decode(t.split(":", 1)[1]).decode()
    return t


def call(method, path, body=None, headers=None, raw=None):
    h = {"Authorization": f"Bearer {token()}", "User-Agent": "csw-sb-api"}
    data = raw
    if body is not None:
        data = json.dumps(body).encode()
        h["Content-Type"] = "application/json"
    h.update(headers or {})
    req = urllib.request.Request(API + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            txt = r.read().decode()
            return r.status, (json.loads(txt) if txt else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:800]


def deploy(name, verify_jwt=True):
    root = os.path.join(os.path.dirname(__file__), "..", "supabase", "functions")
    files = []
    for d in (name, "_shared"):
        p = os.path.join(root, d)
        if not os.path.isdir(p):
            continue
        for f in sorted(os.listdir(p)):
            if f.endswith(".ts"):
                files.append((f"{d}/{f}", open(os.path.join(p, f), "rb").read()))
    meta = {"name": name, "entrypoint_path": f"{name}/index.ts", "verify_jwt": verify_jwt}
    b = uuid.uuid4().hex
    parts = [f'--{b}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n{json.dumps(meta)}\r\n'.encode()]
    for fn, content in files:
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{fn}"\r\n'
                     f'Content-Type: application/typescript\r\n\r\n'.encode() + content + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    return call("POST", f"/functions/deploy?slug={name}", raw=b"".join(parts),
                headers={"Content-Type": f"multipart/form-data; boundary={b}"})


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "deploy":
        s, r = deploy(sys.argv[2], "--no-verify-jwt" not in sys.argv)
        print(s, json.dumps(r, ensure_ascii=False)[:500] if not isinstance(r, str) else r)
    elif cmd == "get":
        s, r = call("GET", sys.argv[2])
        print(s, json.dumps(r, ensure_ascii=False, indent=1)[:6000] if not isinstance(r, str) else r)
