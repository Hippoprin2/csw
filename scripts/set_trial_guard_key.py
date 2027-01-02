#!/usr/bin/env python3
"""[더 안 씀, 2027-01-02 D1 A] trial_guard 비밀키(HMAC)를 Supabase Vault에 넣음 (2026-11-30 D1).
재가입 확인용 변환값을 없앴으므로(20270102000003) 실행하면 바로 끝남.
.env.local의 TRIAL_GUARD_KEY를 씀. 없으면 새로 만들어 .env.local에 백업한 뒤 Vault에 넣음.
키를 바꾸면 이미 저장된 hash와 대조가 안 되므로(1년치 무효) 바꾸지 말 것.
사용: python3 scripts/set_trial_guard_key.py
"""
import pathlib, re, secrets
import psycopg2

raise SystemExit('더 안 쓰는 스크립트 (2027-01-02 D1 A)')

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV = ROOT / '.env.local'
text = ENV.read_text()
m = re.search(r'^TRIAL_GUARD_KEY=(\S+)', text, re.M)
if m:
    key = m.group(1)
else:
    key = secrets.token_hex(32)
    ENV.write_text(text.rstrip('\n') + '\n# 계정 삭제 뒤 재가입 무료 방지 HMAC 키 (Vault trial_guard_key와 같음, 바꾸지 말 것)\nTRIAL_GUARD_KEY=' + key + '\n')
pw = re.search(r'^SUPABASE_DB_PASSWORD=(\S+)', text, re.M).group(1)
c = psycopg2.connect(host='aws-0-ap-northeast-1.pooler.supabase.com', port=5432, user='postgres.xbifxrvgdimwwijijthl', password=pw, dbname='postgres')
cur = c.cursor()
cur.execute("select id from vault.secrets where name = 'trial_guard_key'")
row = cur.fetchone()
if row:
    cur.execute("select vault.update_secret(%s, %s)", (row[0], key))
else:
    cur.execute("select vault.create_secret(%s, 'trial_guard_key', 'trial_guard HMAC key (D1)')", (key,))
c.commit()
print('vault trial_guard_key', 'updated' if row else 'created')
