# 구독 시안용 '새 동작' 한 장면씩 (의견 단계, 앱 클립 아님). 기존 하마 뼈대·소품 함수 재사용, 움직임은 안 만들고 포즈 1장만
# blender -b --python design/monetization/plus/motions.py -- <tennis|paint|hike> <tmp_dir>   → <tmp_dir>/hippo_x.blend → render_clip.py 로 렌더
import os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
which, tmp = sys.argv[sys.argv.index("--") + 1:][:2]
sys.argv = ["x", "--", os.path.join(ROOT, "design/character/3d/rig"), "pose", "0"]
src = open(os.path.join(ROOT, "scripts/blender/anim_actions.py")).read().split("\nACTIONS = ")[0]
g = {"__file__": os.path.join(ROOT, "scripts/blender/anim_actions.py"), "__name__": "aa"}
exec(compile(src, "aa", "exec"), g)
globals().update({k: v for k, v in g.items() if not k.startswith("__")})
import bmesh
m = props.mat
CORAL, WOOD, MINT, OFF = (0.93, .36, .38), (.86, .69, .50), (.62, .84, .76), (.99, .97, .93)
YEL, SKY = (.98, .78, .25), (.55, .82, .98)


def cyl(name, r, h, loc, mt, rot=(0, 0, 0), par=None):
    o = props.obj_from_bm(props.cylinder(r, h, 32), name, [mt]); o.location = loc; o.rotation_euler = rot
    b = o.modifiers.new("b", "BEVEL"); b.width = min(r, h) * .3; b.segments = 3; b.limit_method = "ANGLE"
    if par: o.parent = par
    return o


def ball(name, r, loc, mt, sc_=(1, 1, 1), par=None):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=r)
    for f in bm.faces: f.smooth = True
    o = props.obj_from_bm(bm, name, [mt]); o.location = loc; o.scale = sc_
    if par: o.parent = par
    return o


def torus(name, R_, r, loc, mt, par, scale=(1, 1, 1), rot=(math.radians(90), 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R_, minor_radius=r, major_segments=56, minor_segments=16)
    o = bpy.context.active_object; o.name = name; o.data.materials.append(mt)
    for f in o.data.polygons: f.use_smooth = True
    o.parent = par; o.location = loc; o.scale = scale; o.rotation_euler = rot
    return o


def base_pose(f=5):
    rest(1); rest(f); eyes([(1, 1), (f, 1)])


FACE = math.radians(19)      # 카메라가 살짝 옆이라 평평한 소품을 카메라로 돌리는 각도
if which == "tennis":
    base_pose()
    eyes([(1, 0), (5, 0)]); L(5, "root", 0.07); R(5, "leg.L", x=-16); R(5, "leg.R", x=12); R(5, "body", 0, 6, -8); R(5, "head", 0, -4, 0)
    R(5, "arm.R", 0, -62, -30); S(5, "arm.R", (1.1, 1.35, 1.1)); R(5, "arm.L", 0, 50, 20); S(5, "arm.L", (1.05, 1.2, 1.05))
    ears_bounce([(5, 12)])
    hb = props.headband(bpy.data.objects["Hippo"]); props.attach(hb, rig, "head", 1)
    h = props.hand_pos(rig, "arm.R", 5); print("HAND", tuple(h))
    rk = bpy.data.objects.new("Racket", None); sc.collection.objects.link(rk)
    cyl("RkGrip", .017, .15, (0, 0, .02), m("RkGrip", WOOD, .7), par=rk)
    cyl("RkNeck", .011, .08, (0, 0, .13), m("RkC", CORAL, .5), par=rk)
    torus("RkRim", .10, .0135, (0, 0, .285), m("RkC", CORAL, .5), rk, scale=(.92, 1.2, 1))
    for i in range(-3, 4):
        zz = math.sqrt(max(.0, 1 - (i / 4.0) ** 2))
        cyl(f"RkV{i}", .0026, .235 * zz, (i * .0235, 0, .285), m("RkS", OFF, .6), par=rk)
        cyl(f"RkH{i}", .0026, .18 * zz, (0, 0, .285 + i * .030), m("RkS", OFF, .6), rot=(0, math.radians(90), 0), par=rk)
    rk.location = h + Vector((.0, -.05, 0)); rk.rotation_euler = (math.radians(8), math.radians(24), FACE)
    ball("Ball", .042, (-.33, -.3, .44), m("Ball", (.80, .90, .36), .7))
if which == "paint":
    base_pose()
    eyes([(1, 0), (5, 0)]); R(5, "arm.R", 0, -52, -74); S(5, "arm.R", (1.1, 1.4, 1.1)); R(5, "arm.L", 0, 48, 78); S(5, "arm.L", (1.1, 1.4, 1.1))
    R(5, "head", 0, 7, 0); R(5, "body", 0, 2, 0); ears_bounce([(5, 6)])
    # 베레모
    bpy.context.view_layer.update()
    ball("Beret", .125, (-.03, .02, .425), m("Beret", CORAL, .8), (1.15, 1.0, .42)); ball("BeretTip", .018, (-.03, .02, .482), m("Beret", CORAL, .8))
    hl = props.hand_pos(rig, "arm.L", 5); hr = props.hand_pos(rig, "arm.R", 5); print("HANDS", tuple(hl), tuple(hr))
    pal = ball("Palette", .14, hl + Vector((.02, -.09, .0)), m("Pal", WOOD, .7), (1.15, .13, .85)); pal.rotation_euler = (math.radians(-14), 0, FACE)
    bpy.context.view_layer.update()
    for i, c in enumerate((CORAL, YEL, MINT, SKY, (.80, .70, .92))):
        a = math.radians(190 - i * 50); d = Matrix.Rotation(FACE, 3, "Z") @ Matrix.Rotation(math.radians(-14), 3, "X") @ Vector((math.cos(a) * .1, -.016, math.sin(a) * .07))
        ball(f"Dot{i}", .026, pal.location + d, m(f"Dot{i}", c, .5), (1, .5, 1))
    b = bpy.data.objects.new("Brush", None); sc.collection.objects.link(b)
    cyl("BrH", .0115, .26, (0, 0, .06), m("BrH", WOOD, .6), par=b); cyl("BrF", .015, .035, (0, 0, .2), m("BrF", YEL, .4), par=b)
    ball("BrT", .024, (0, 0, .24), m("BrT", SKY, .6), (.9, .9, 1.6), par=b)
    b.location = hr + Vector((.01, -.05, 0)); b.rotation_euler = (math.radians(10), math.radians(22), FACE)
if which == "hike":
    base_pose()
    R(5, "arm.L", 0, 88, 10); S(5, "arm.L", (1.05, 1.25, 1.05)); R(5, "arm.R", 0, -30, -62); S(5, "arm.R", (1.1, 1.4, 1.1))
    R(5, "leg.L", x=-14); R(5, "body", 0, -4, 0); R(5, "head", x=-6); ears_bounce([(5, 10)])
    hr = props.hand_pos(rig, "arm.R", 5); print("HAND", tuple(hr))
    st = hr + Vector((.03, -.05, 0)); top, bot = st.z + .14, -.49
    cyl("Stick", .0155, top - bot, (st.x, st.y, (top + bot) / 2), m("Stick", WOOD, .7)); ball("StickTop", .03, (st.x, st.y, top), m("StickTop", CORAL, .5))
    cyl("StickBand", .02, .03, (st.x, st.y, top - .07), m("StickTop", CORAL, .5))
    # 배낭: 등 뒤 + 어깨 위로 말린 담요
    ball("Pack", .2, (.0, .22, -.05), m("Pack", MINT, .8), (1.25, .7, 1.15))
    cyl("Roll", .05, .5, (0, .2, .17), m("Roll", CORAL, .8), rot=(0, math.radians(90), 0))
    # 등산 모자
    ball("HatTop", .12, (0, .02, .43), m("Hat", YEL, .8), (1, .95, .72)); ball("HatBrim", .19, (0, .01, .41), m("Hat", YEL, .8), (1, .92, .09)); ball("HatBand", .124, (0, .02, .425), m("HatB", CORAL, .7), (1, .95, .2))
sc.frame_start, sc.frame_end = 1, 5
os.makedirs(tmp, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(tmp, f"hippo_{which}.blend"))
