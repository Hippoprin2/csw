#!/usr/bin/env python3
"""방 테마 그림 → design/world/export/themes/<id>/ (WebP) + 앱 에셋 + mobile/src/data/roomThemes.ts 생성.
1) ROOM_THEME=<id> blender -b design/character/3d/rig/hippo_rig_idle.blend --python scripts/blender/export_world.py -- <png 폴더> room   (약 15분)
2) ~/.venvs/csw/bin/python scripts/gen_room_themes.py <id> <png 폴더>   (Pillow 필요. 폴더를 빼면 이미 있는 WebP로 앱 쪽만 다시 만듦)
앱 이름·바닥색은 아래 ROOMS. 서버 set_room의 목록에도 더해야 고를 수 있다."""
import json, pathlib, shutil, sys
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
EXP, APP = ROOT / 'design/world/export/themes', ROOT / 'mobile/assets/room_themes'
ROOMS = {'basic': '처음 방', 'sea': '바닷가 방'}   # 화면에 나오는 순서
CARD = (560, 330, 1640, 978)                        # 고르기 카드에 보이는 부분 (창문 + 침대 + 책장)
CARD_ITEMS = ['curtain', 'frame', 'wall_clock', 'string_lights', 'bookshelf', 'bed', 'rug', 'low_table', 'lamp', 'cushion', 'big_plant']

if len(sys.argv) > 2:
    tid, src = sys.argv[1], pathlib.Path(sys.argv[2])
    out = EXP / tid; shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)
    room = json.loads((src / 'manifest.json').read_text())['spaces']['room']
    gl = room['jar_cabinet']['glass']
    names = {'background': room['background'], 'cabinet_glass': gl['file'], **{i['id']: i['file'] for i in room['items']}}
    for k, f in names.items():
        im = Image.open(src / f)
        (im.convert('RGB') if k == 'background' else im).save(out / f'{k}.webp', quality=88, method=6)
    # 병 자리·단짝 자리·겹치는 순서는 처음 방과 같으므로(같은 카메라·가구) 그림마다 다른 것만 적는다
    slim = {'id': tid, 'glass': {k: gl[k] for k in 'xywh'}, 'items': [{k: i[k] for k in ('id', 'slot', 'z', 'x', 'y', 'w', 'h')} for i in room['items']]}
    (out / 'manifest.json').write_text(json.dumps(slim, ensure_ascii=False, indent=1) + '\n')


def layers(tid):
    if tid == 'basic':
        d = ROOT / 'design/world/export/v1'; r = json.loads((d / 'manifest.json').read_text())['spaces']['room']
        return d / r['background'], (d / r['jar_cabinet']['glass']['file'], r['jar_cabinet']['glass']), [(d / i['file'], i) for i in r['items']]
    d = EXP / tid; r = json.loads((d / 'manifest.json').read_text())
    return d / 'background.webp', (d / 'cabinet_glass.webp', r['glass']), [(d / f"{i['id']}.webp", i) for i in r['items']]


def compose(tid, ids):
    bg, glass, items = layers(tid)
    im = Image.open(bg).convert('RGBA')
    for f, r in [glass] + [x for x in items if x[1]['id'] in ids]:
        im.alpha_composite(Image.open(f).convert('RGBA'), (r['x'], r['y']))
    return im.convert('RGB')


if __name__ == '__main__':
    shutil.rmtree(APP, ignore_errors=True); (APP / 'cards').mkdir(parents=True)
    L = ['// 자동 생성: scripts/gen_room_themes.py → 수정하지 말고 다시 생성',
         '// 방 바꾸기 (MONETIZATION 5-3장). 테마 방 = 처음 방과 같은 자리·크기, 다른 그림. 병·단짝 자리는 ROOM 것을 그대로 씀',
         "import { ROOM } from './world';", '',
         "export type RoomArt = typeof ROOM;",
         'export const ROOMS = [']
    for tid, name in ROOMS.items():
        compose(tid, CARD_ITEMS).crop(CARD).save(APP / 'cards' / f'{tid}.webp', quality=86, method=6)
        L.append(f"  {{ id: '{tid}', name: '{name}', card: require('@/assets/room_themes/cards/{tid}.webp') }},")
    L += ['] as const;', "export type RoomId = (typeof ROOMS)[number]['id'];", '', "const ART_OF: Record<RoomId, RoomArt> = {", '  basic: ROOM,']
    for tid in ROOMS:
        if tid == 'basic': continue
        shutil.copytree(EXP / tid, APP / tid, ignore=shutil.ignore_patterns('manifest.json', '_*'))
        m = json.loads((EXP / tid / 'manifest.json').read_text()); q = lambda k: f"require('@/assets/room_themes/{tid}/{k}.webp')"
        g = m['glass']
        L += [f'  {tid}: {{', '    ...ROOM,', f"    background: {q('background')},", '    items: [']
        L += [f"      {{ id: '{i['id']}', slot: '{i['slot']}', z: {i['z']}, x: {i['x']}, y: {i['y']}, w: {i['w']}, h: {i['h']}, source: {q(i['id'])} }}," for i in m['items']]
        L += ['    ],', f"    jarCabinet: {{ ...ROOM.jarCabinet, glass: {{ source: {q('cabinet_glass')}, x: {g['x']}, y: {g['y']}, w: {g['w']}, h: {g['h']} }} }},", '  },']
    L += ['};', '', '// 모르는 방(앱보다 서버가 새것)이면 처음 방으로',
          'export const roomOf = (id?: string | null): RoomId => ROOMS.find((r) => r.id === id)?.id ?? \'basic\';',
          'export const roomArt = (id: RoomId): RoomArt => ART_OF[id];']
    (ROOT / 'mobile/src/data/roomThemes.ts').write_text('\n'.join(L) + '\n')
    print('rooms:', list(ROOMS), f"{sum(f.stat().st_size for f in APP.rglob('*.webp')) / 1e6:.2f} MB")
