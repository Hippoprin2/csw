#!/usr/bin/env python3
"""'동작 만들기' 클립 뽑기: 소품×움직임마다 Blender 렌더(52장) → 반복 부분을 두 번 이어 84프레임 WebP + 카드용 정지 그림.
사용: ~/.venvs/csw/bin/python scripts/export_maker_clips.py <작업폴더> [<소품>_<움직임> …]   (없으면 36개 전부, 이미 있는 파일은 건너뜀)
결과: design/character/export/maker/v1/<id>.webp, <id>.thumb.webp, manifest.json
올리기(운영 Storage)는 scripts/upload_maker_clips.py. 소품을 더하면 PROPS에 한 줄, combos.py에 모양을 더하고 다시 실행.
"""
import glob, json, pathlib, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'design/character/export/maker/v1'
MOVES = [('stand', '가만히 서기'), ('walk', '걷기'), ('hop', '뛰기'), ('sit', '앉기'), ('sway', '몸 흔들기')]
PROPS = [('hike', '배낭·지팡이'), ('tennis', '라켓'), ('paint', '붓·팔레트'), ('guitar', '기타'),
         ('camera', '카메라'), ('weight', '아령'), ('mic', '마이크'), ('umbrella', '우산')]
SKIP = {'tennis_sit', 'weight_hop', 'paint_hop', 'umbrella_sit'}   # 팔·몸이 어색한 조합 (2027-01-02)
IN, LOOP, FPS = 10, 32, 24
ALL = [f'{p}_{m}' for p, _ in PROPS for m, _ in MOVES if f'{p}_{m}' not in SKIP]
run = lambda *a: subprocess.run([str(x) for x in a], check=True, capture_output=True, text=True)


def one(cid, tmp):
    dst = OUT / f'{cid}.webp'
    if dst.exists(): return cid, dst.stat().st_size, 0
    prop, mv = cid.split('_')
    d = tmp / cid; d.mkdir(parents=True, exist_ok=True)
    run('blender', '-b', '--python', ROOT / 'scripts/blender/maker_clips.py', '--', prop, tmp, mv)
    run('blender', '-b', tmp / f'{cid}.blend', '-P', ROOT / 'scripts/blender/render_clip.py', '--', d, '0.12')
    png = sorted(glob.glob(str(d / 'f_*.png')))
    assert len(png) == IN * 2 + LOOP, (cid, len(png))
    enc = []
    for f in png:
        w = f[:-4] + '.webp'; run('cwebp', '-quiet', '-q', 50, '-alpha_q', 30, '-m', 6, f, '-o', w); enc.append(w)
    seq = enc[:IN] + enc[IN:IN + LOOP] * 2 + enc[IN + LOOP:]
    args = ['webpmux']
    for i, w in enumerate(seq):
        ms = round((i + 1) * 1000 / FPS) - round(i * 1000 / FPS)
        args += ['-frame', w, f'+{ms}+0+0+0-b']
    run(*args, '-loop', 1, '-bgcolor', '0,0,0,0', '-o', dst)
    Image.open(png[IN + 9]).convert('RGBA').resize((450, 600), Image.LANCZOS).save(OUT / f'{cid}.thumb.webp', quality=82, method=6)
    edge = any(Image.open(f).convert('RGBA').getchannel('A').crop(b).getextrema()[1] > 8 for f in png for b in ((0, 0, 2, 800), (598, 0, 600, 800), (0, 0, 600, 2)))
    return cid, dst.stat().st_size, int(edge)


if __name__ == '__main__':
    tmp = pathlib.Path(sys.argv[1]).resolve(); OUT.mkdir(parents=True, exist_ok=True)
    ids = sys.argv[2:] or ALL
    with ThreadPoolExecutor(4) as ex:
        for cid, size, edge in ex.map(lambda c: one(c, tmp), ids):
            print(f'{cid:16s} {size // 1024} KB' + ('  ⚠ 화면 가장자리에 닿음' if edge else ''), flush=True)
    ms = round((IN * 2 + LOOP * 2) * 1000 / FPS)
    clips = [{'id': f'{p}_{m}', 'prop': p, 'move': m, 'duration_ms': ms, 'ver': 1} for p, _ in PROPS for m, _ in MOVES if (OUT / f'{p}_{m}.webp').exists()]
    json.dump({'props': [{'id': p, 'name': n} for p, n in PROPS], 'moves': [{'id': m, 'name': n} for m, n in MOVES], 'clips': clips},
              open(OUT / 'manifest.json', 'w'), ensure_ascii=False, indent=1)
    print('clips', len(clips))
