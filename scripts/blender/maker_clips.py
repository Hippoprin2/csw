# '동작 만들기' 정식 클립: 소품 8 × 움직임 5 중 되는 36개. 시안에서 확정한 자세(design/monetization/maker/combos.py)를 그대로 씀
# 한 클립 = 가만히 선 자세 → (10프레임) 소품을 들고 → 32프레임 반복 → (10프레임) 가만히 선 자세
# blender -b --python maker_clips.py -- <prop> <out_dir> <move>  → <out_dir>/<prop>_<move>.blend (52프레임) → render_clip.py → maker_export.py가 반복을 두 번 이어 붙임
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "../../design/monetization/maker/combos.py")
g = {"__file__": SRC, "__name__": "combos"}
exec(compile(open(SRC).read().split("\nos.makedirs(tmp")[0], "combos", "exec"), g)   # 소품 만들고 손에 붙이는 데까지
bpy, sc, rig, fcurves, eyes, move, AT, prop, tmp, MOVES, F = (g[k] for k in "bpy sc rig fcurves eyes move AT prop tmp MOVES F".split())
IN, OUT = 10, 10
END = IN + F + OUT
base = {o.name: tuple(o.scale) for o, _ in AT}


def one_shot(kind):
    move(kind)
    for fc in fcurves(rig.animation_data.action):
        keep = 0.0
        if fc.data_path.endswith("scale") or (fc.data_path.endswith("rotation_quaternion") and fc.array_index == 0): keep = 1.0
        for kp in fc.keyframe_points:
            kp.co.x += IN; kp.handle_left.x += IN; kp.handle_right.x += IN
        for f in (1, 2, END - 1, END): fc.keyframe_points.insert(f, keep)
        fc.update()
    shut = prop in ("guitar", "mic", "hike", "umbrella")
    a, b = IN + 1, IN + F
    eyes([(1, 0), (a - 3, 1), (b + 4, 0), (END, 0)] if shut else [(1, 0), (4, 1), (7, 0), (a + 24, 0), (a + 25, 1), (a + 27, 1), (a + 28, 0), (END, 0)])
    for o, _ in AT:      # 팔이 거의 올라온 뒤 톡 나타나고, 팔이 내려가기 전에 사라짐 (큰 소품은 더 늦게: 팔이 벌어진 동안 화면 밖으로 나감)
        o.animation_data_clear()
        for f, k in ((1, 0), *(((8, 0), (11, 1)) if prop in ('tennis', 'umbrella') else ((6, 0), (9, 1.08), (11, 1))), (b + 1, 1), (b + 5, 0), (END, 0)):
            o.scale = [v * max(k, .001) for v in base[o.name]]; o.keyframe_insert("scale", frame=f)
    sc.frame_start, sc.frame_end = 1, END


os.makedirs(tmp, exist_ok=True)
for k in MOVES:
    one_shot(k)
    for n in ("Stick", "StickTop"):
        if n in bpy.data.objects: bpy.data.objects[n].hide_render = k == "sit"     # 앉으면 지팡이는 내려놓음 (바닥을 뚫음)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(tmp, f"{prop}_{k}.blend"), copy=True)
print("DONE", prop, END)
