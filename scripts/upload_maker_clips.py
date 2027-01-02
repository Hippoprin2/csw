#!/usr/bin/env python3
"""'동작 만들기' 클립을 Supabase 공개 저장소 motions에 올림. ⚠ --apply를 붙이면 운영에 씀 → 대표 OK 후.
먼저: migration 20270102000001(저장소·maker_clips 표) 적용. 클립은 scripts/export_maker_clips.py가 뽑은 것.
파일 이름 = <id>.v<ver>.webp / <id>.v<ver>.thumb.webp. 기기가 1년 저장하므로 클립을 다시 뽑으면 덮어쓰지 말고 manifest와 maker_clips의 ver를 올림.
사용: python3 scripts/upload_maker_clips.py            올릴 것만 보여 줌
      python3 scripts/upload_maker_clips.py --apply    없는 파일만 올리고 전부 열리는지 확인"""
import json, pathlib, sys, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from sb import ROOT, SERVICE, URL  # noqa: E402

SRC = ROOT / 'design/character/export/maker/v1'
clips = json.loads((SRC / 'manifest.json').read_text())['clips']
files = [(SRC / f"{c['id']}{t}.webp", f"{c['id']}.v{c['ver']}{t}.webp") for c in clips for t in ('', '.thumb')]


def size(name):  # 공개 주소로 열리는 크기 (없으면 0)
    try:
        with urllib.request.urlopen(urllib.request.Request(f'{URL}/storage/v1/object/public/motions/{name}', method='HEAD'), timeout=30) as r:
            return int(r.headers.get('Content-Length') or 0)
    except urllib.error.HTTPError:
        return 0


def up(f):
    path, name = f
    if size(name): return 'skip'
    h = {'apikey': SERVICE, 'Authorization': f'Bearer {SERVICE}', 'Content-Type': 'image/webp', 'Cache-Control': 'max-age=31536000', 'x-upsert': 'false'}
    with urllib.request.urlopen(urllib.request.Request(f'{URL}/storage/v1/object/motions/{name}', data=path.read_bytes(), headers=h, method='POST'), timeout=120):
        return 'up'


print(f'조합 {len(clips)}개 · 파일 {len(files)}개 · {sum(p.stat().st_size for p, _ in files) / 1e6:.1f} MB')
if '--apply' not in sys.argv:
    sys.exit('올리려면 --apply')
with ThreadPoolExecutor(4) as ex:
    done = list(ex.map(up, files))
    ok = list(ex.map(lambda f: size(f[1]) == f[0].stat().st_size, files))
print(f"올림 {done.count('up')} · 이미 있음 {done.count('skip')} · 크기 확인 {sum(ok)}/{len(files)}")
sys.exit(0 if all(ok) else 1)
