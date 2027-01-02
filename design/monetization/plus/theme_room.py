# 구독 시안용 방 테마 (의견 단계, 앱 에셋 아님). 지금 방과 카메라·가구 자리는 그대로, 색 + 테마 소품 몇 개만 바꿈
# blender -b design/character/3d/rig/hippo_rig_idle.blend --python design/monetization/plus/theme_room.py -- <basic|sea|forest|night> <out.png>
import bpy, math, os, random, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
sys.path.insert(0, os.path.join(ROOT, "scripts/blender"))
import room as R, room_wide as RW
from room import M, P, rbox, sph, cyl, group, YB, FLOOR, WALL_Y, W as _W
from mathutils import Vector
theme, out = sys.argv[sys.argv.index("--") + 1:][:2]

THEMES = {
    "basic": {},
    "sea": {"wall": (0.80, 0.91, 0.95), "wainscot": (0.96, 0.95, 0.91), "floor": (0.93, 0.85, 0.70), "floor2": (0.88, 0.79, 0.63),
            "wood": (0.93, 0.89, 0.81), "wood2": (0.74, 0.83, 0.87), "pink": (0.40, 0.66, 0.83), "lav": (0.55, 0.79, 0.86),
            "mint": (0.45, 0.74, 0.80), "door": (0.45, 0.69, 0.82), "door2": (0.58, 0.79, 0.88), "yellow": (0.99, 0.82, 0.42), "cab_back": (0.90, 0.96, 0.98)},
    "forest": {"wall": (0.80, 0.87, 0.74), "wainscot": (0.64, 0.75, 0.58), "floor": (0.70, 0.52, 0.37), "floor2": (0.63, 0.46, 0.32),
               "wood": (0.72, 0.53, 0.37), "wood2": (0.60, 0.43, 0.30), "pink": (0.90, 0.62, 0.42), "lav": (0.60, 0.74, 0.50),
               "mint": (0.55, 0.72, 0.52), "door": (0.55, 0.40, 0.28), "door2": (0.66, 0.49, 0.34), "coral": (0.86, 0.38, 0.33), "cab_back": (0.90, 0.94, 0.84)},
    "night": {"wall": (0.45, 0.47, 0.70), "wainscot": (0.36, 0.38, 0.61), "floor": (0.62, 0.54, 0.66), "floor2": (0.55, 0.47, 0.60),
              "wood": (0.74, 0.65, 0.74), "wood2": (0.60, 0.52, 0.66), "pink": (0.70, 0.62, 0.88), "lav": (0.42, 0.46, 0.74),
              "mint": (0.58, 0.68, 0.88), "door": (0.50, 0.45, 0.68), "door2": (0.60, 0.55, 0.76), "skyglass": (0.20, 0.24, 0.47), "cab_back": (0.56, 0.58, 0.80)},
}
P.update(THEMES[theme])


def decor():
    """테마마다 벽에 붙는 것 몇 개. 가구 자리는 안 건드림"""
    y = WALL_Y
    if theme == "sea":            # 아랫벽 물결 + 벽에 조개·불가사리 대신 물방울
        for i in range(30):
            sph(f"Wave{i}", 0.125, (-3.3 + i * 0.225, y - 0.03, FLOOR + 0.50), M("lav", 0.85), (1.0, 0.1, 0.72))
        rbox("WaveBand", (7, 0.05, 0.46), (0, y - 0.02, FLOOR + 0.28), M("lav", 0.85), r=0.1)
        P["cloudw"] = (0.90, 0.96, 0.98)      # 벽에 옅은 구름
        for i, (x, z, s) in enumerate([(-2.35, 1.5, 1.0), (-1.2, 1.28, .7), (0.95, 1.42, .9), (2.45, 1.75, 1.0), (-3.0, 1.2, .8)]):
            for j, (dx, dz, r) in enumerate(((-.11, 0, .075), (0, .035, .105), (.12, .0, .08))):
                sph(f"Cl{i}{j}", r * s, (x + dx * s, y + 0.012, z + dz * s), M("cloudw", 0.9), (1.15, .05, .8))
    if theme == "forest":         # 벽에 나무 실루엣
        P["tree"] = (0.70, 0.80, 0.63); P["tree2"] = (0.74, 0.835, 0.67)
        for i, (x, h) in enumerate([(-2.95, 1.5), (-2.05, 1.9), (-1.05, 1.45), (-0.45, 1.95), (0.62, 1.75), (1.12, 1.4), (1.75, 1.9), (2.9, 1.6)]):
            k = "tree" if i % 2 else "tree2"
            cyl(f"Tr{i}", 0.035, h, (x, y + 0.012, FLOOR + 0.5 + h * .4), M(k, 0.9), bevel=0.2)
            for j, (dx, dz, r) in enumerate(((0, 0, .26), (-.16, -.16, .2), (.16, -.14, .21))):
                sph(f"Lf{i}{j}", r, (x + dx, y + 0.012, FLOOR + .45 + h * .8 + dz), M(k, 0.9), (1, .05, 1))
    if theme == "night":          # 별
        sph("Moon", 0.065, (R.WX + 0.13, YB - 0.052, R.WZ + 0.13), M("lemon", 0.6, 0.8), (1, .2, 1))
        for i in range(3): bpy.data.objects[f"Cloud{i}"].hide_render = True
        P["star"] = (1.0, 0.90, 0.58)
        rnd = random.Random(9)
        for i in range(46):
            sph(f"St{i}", rnd.choice((.009, .012, .018)), (rnd.uniform(-2.3, 2.3), y - 0.002, rnd.uniform(0.2, 2.0)), M("star", 0.5, 1.2), (1, .3, 1))


if __name__ == "__main__":
    for o in bpy.data.objects:      # 하마는 앱처럼 위에 따로 올림 (같은 방을 시안에서 재사용)
        if o.type == "MESH": o.hide_render = True
    sc, cam = R.setup_render(RW.WIDE, 1080, RW.ORTHO_W)
    cam.location = R.TARGET + Vector((0.35, -1, R.ELEV)).normalized() * 12
    cam.rotation_euler = (R.TARGET - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.frame_set(1)
    R.W = 3.0
    R.base(); R.calendar(); R.HARVEST["tulip"]()
    for i in ["bed", "bookshelf", "cushion", "lamp", "frame", "wall_clock", "string_lights", "curtain", "rug", "big_plant", "low_table", "aquarium"]:
        R.ITEMS[i]()
    RW.glass_cabinet(4); RW.garden_door(); decor()
    sc.render.filepath = os.path.abspath(out)
    bpy.ops.render.render(write_still=True)
