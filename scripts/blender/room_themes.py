# 방 테마 (구독 '방 바꾸기', MONETIZATION 5-3장). 카메라·가구 모양·자리는 처음 방과 똑같고, 색과 벽·창밖만 바뀜
# → 산 소품이 어느 방에서든 제자리에 맞음. export_world.py가 ROOM_THEME=<id>일 때 apply() → base() 뒤 decor()를 부름
import bpy, math
import room as R, room_wide as RW   # room_wide도 P를 채우므로 먼저 불러온 뒤 덮어씀
from room import M, P, rbox, sph, tri, group, FLOOR, YB, WALL_Y

THEMES = {
    "sea": {"wall": (0.80, 0.91, 0.95), "wainscot": (0.96, 0.95, 0.91), "floor": (0.93, 0.85, 0.70), "floor2": (0.88, 0.79, 0.63),
            "wood": (0.93, 0.89, 0.81), "wood2": (0.74, 0.83, 0.87), "pink": (0.40, 0.66, 0.83), "lav": (0.55, 0.79, 0.86),
            "mint": (0.45, 0.74, 0.80), "door": (0.45, 0.69, 0.82), "door2": (0.58, 0.79, 0.88), "yellow": (0.99, 0.82, 0.42),
            "cab_back": (0.90, 0.96, 0.98), "wall_cloud": (0.90, 0.96, 0.98), "sea_far": (0.36, 0.68, 0.80), "sea_near": (0.52, 0.80, 0.86)},
}


def apply(theme):
    assert not R._M, "색을 쓰기 전에 불러야 함"
    P.update(THEMES[theme])


def decor(theme):
    """벽에 붙는 것 + 창밖. 배경에 들어감"""
    return {"sea": _sea}[theme]()


def _sea():
    parts = []
    # 아랫벽 물결. 앞면이 문틀·유리장 뒤판(YB-0.045)보다 뒤라서 그 위로 새어 나오지 않음
    bpy.data.objects["Rail"].hide_render = True
    parts.append(rbox("WaveBand", (7, 0.03, 0.46), (0, YB - 0.02, FLOOR + 0.28), M("lav", 0.85), r=0.1))
    for i in range(31):
        parts.append(sph(f"Wave{i}", 0.125, (-3.375 + i * 0.225, YB - 0.022, FLOOR + 0.50), M("lav", 0.85), (1.0, 0.1, 0.72)))
    # 벽에 옅은 구름
    for i, (x, z, s) in enumerate([(-2.35, 1.5, 1.0), (-1.2, 1.28, .7), (0.95, 1.42, .9), (2.45, 1.75, 1.0), (-3.0, 1.2, .8)]):
        for j, (dx, dz, r) in enumerate(((-.11, 0, .075), (0, .035, .105), (.12, .0, .08))):
            parts.append(sph(f"WallCl{i}{j}", r * s, (x + dx * s, WALL_Y + 0.012, z + dz * s), M("wall_cloud", 0.9), (1.15, .05, .8)))
    # 창밖 바다: 유리 바로 앞, 창살 뒤
    w = R.WW - 0.1; z0 = R.WZ - R.WH / 2 + 0.05
    parts.append(rbox("ViewSeaFar", (w, 0.008, 0.19), (R.WX, YB - 0.062, z0 + 0.095), M("sea_far", 0.6, 0.35), r=0.05))
    parts.append(rbox("ViewSeaNear", (w, 0.008, 0.08), (R.WX, YB - 0.066, z0 + 0.04), M("sea_near", 0.6, 0.35), r=0.05))
    bx, bz = R.WX - 0.21, z0 + 0.155                    # 작은 돛단배 (왼쪽 칸: 창턱 수확물에 안 가림)
    parts.append(rbox("ViewBoatHull", (0.11, 0.01, 0.03), (bx, YB - 0.068, bz), M("coral", 0.7), r=0.42))
    sail = tri("ViewBoatSail", 0.085, 0.09, (bx, YB - 0.068, bz), M("off", 0.7, 0.3), thick=0.008)
    sail.rotation_euler = (0, math.pi, math.radians(-19)); sail.location = (bx, YB - 0.07, bz + 0.013)   # 뾰족한 쪽이 위로
    parts.append(sail)
    for o in parts:
        o.visible_shadow = False                         # 벽 그림이라 그림자를 만들지 않음
    return group("ThemeDecor", parts)
