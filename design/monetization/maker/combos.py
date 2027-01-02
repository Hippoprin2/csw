# '동작 만들기' 시안용 조합 실험 (의견 단계, 앱 클립 아님): 다리·몸 = 기본 움직임, 팔 = 소품. 서로 따로 정해서 아무거나 섞음
# blender -b --python combos.py -- <prop> <tmp_dir> [move,move…]  → <tmp>/<prop>_<move>.blend (32프레임 반복) → render_clip.py
import os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
args = sys.argv[sys.argv.index("--") + 1:]
prop, tmp = args[:2]
MOVES = args[2].split(",") if len(args) > 2 else ["stand", "walk", "hop", "sit", "sway"]
sys.argv = ["x", "--", os.path.join(ROOT, "design/character/3d/rig"), "pose", "0"]
src = open(os.path.join(ROOT, "scripts/blender/anim_actions.py")).read().split("\nACTIONS = ")[0]
g = {"__file__": os.path.join(ROOT, "scripts/blender/anim_actions.py"), "__name__": "aa"}
exec(compile(src, "aa", "exec"), g)
globals().update({k: v for k, v in g.items() if not k.startswith("__")})
import bmesh
m = props.mat
CORAL, WOOD, MINT, OFF = (0.93, .36, .38), (.86, .69, .50), (.62, .84, .76), (.99, .97, .93)
YEL, SKY, BROWN, LAV, ORANGE = (.98, .78, .25), (.55, .82, .98), (.345, .21, .157), (.80, .70, .92), (.93, .60, .34)
HIPPO = bpy.data.objects["Hippo"]
FACE = math.radians(19)
F, PI = 32, math.pi


def cyl(name, r, h, loc, mt, rot=(0, 0, 0), par=None, r2=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=36, radius1=r, radius2=r if r2 is None else r2, depth=h)
    for f in bm.faces: f.smooth = True
    o = props.obj_from_bm(bm, name, [mt]); o.location = loc; o.rotation_euler = rot
    b = o.modifiers.new("b", "BEVEL"); b.width = min(r, h) * .3; b.segments = 3; b.limit_method = "ANGLE"
    if par: o.parent = par
    return o


def ball(name, r, loc, mt, sc_=(1, 1, 1), par=None):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=r)
    for f in bm.faces: f.smooth = True
    o = props.obj_from_bm(bm, name, [mt]); o.location = loc; o.scale = sc_
    if par: o.parent = par
    return o


def box(name, size, loc, mt, par=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(size) * .28, segments=4, affect="EDGES", profile=.5)
    for f in bm.faces: f.smooth = True
    o = props.obj_from_bm(bm, name, [mt]); o.location = loc
    if par: o.parent = par
    return o


def torus(name, R_, r, loc, mt, par, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R_, minor_radius=r, major_segments=56, minor_segments=16)
    o = bpy.context.active_object; o.name = name; o.data.materials.append(mt)
    for f in o.data.polygons: f.use_smooth = True
    o.parent = par; o.location = loc; o.scale = scale; o.rotation_euler = (math.radians(90), 0, 0)
    return o


def empty(name):
    o = bpy.data.objects.new(name, None); sc.collection.objects.link(o); return o


def belly(x, z):   # 정면에서 본 몸 표면의 y
    dg = bpy.context.evaluated_depsgraph_get(); ev = HIPPO.evaluated_get(dg); mi = HIPPO.matrix_world.inverted()
    hit, loc, _, _ = ev.ray_cast(mi @ Vector((x, -2, z)), (mi.to_3x3() @ Vector((0, 1, 0))).normalized())
    return (HIPPO.matrix_world @ loc).y if hit else -.2


# ---------- 팔 자세 (t = 0..1 한 바퀴). None = 그 팔은 움직임이 정함
def s1(t, k=1): return math.sin(2 * PI * k * t)
ARMS = {
    "hike":   lambda t: (None, ((0, -30, -62 + 5 * s1(t)), (1.1, 1.4, 1.1))),
    "tennis": lambda t: (None, ((0, -58 + 16 * s1(t), -34 - 22 * s1(t)), (1.1, 1.35, 1.1))),
    "paint":  lambda t: (((0, 48, 78), (1.1, 1.4, 1.1)), ((0, -52 - 9 * s1(t, 2), -74 + 8 * s1(t)), (1.1, 1.4, 1.1))),
    "guitar": lambda t: (((0, 58, 66 + 4 * s1(t)), (1.1, 1.45, 1.1)), ((0, -22 - 10 * s1(t, 4), -84), (1.1, 1.3, 1.1))),
    "camera": lambda t: (((0, 50, 92), (1.1, 1.5, 1.1)), ((0, -50, -92), (1.1, 1.5, 1.1))),
    "weight": lambda t: (((0, 30 + 42 * max(0, s1(t)), 30), (1.1, 1.3, 1.1)), ((0, -30 - 42 * max(0, -s1(t)), -30), (1.1, 1.3, 1.1))),
    "mic":    lambda t: (((0, 62 + 22 * s1(t), 18), (1.05, 1.3, 1.05)), ((0, -74, -80), (1.1, 1.6, 1.1))),
    "umbrella": lambda t: (None, ((0, -48, -52), (1.1, 1.35, 1.1))),
}


def put_arms(f, t, free):
    l, r = ARMS[prop](t)
    for b, v, fr in (("arm.L", l, free[0]), ("arm.R", r, free[1])):
        if v: R(f, b, *v[0]); S(f, b, v[1])
        else: R(f, b, *fr, order="YXZ"); S(f, b, (1, 1, 1))


# ---------- 기본 움직임 (몸·다리·머리 + 빈 팔)
def move(kind):
    a = bpy.data.actions.new(f"{prop}_{kind}"); rig.animation_data.action = a
    for f in range(1, F + 2, 2):
        t = (f - 1) / F; w = s1(t)
        rest(f, ("body", "head", "ear.L", "ear.R", "leg.L", "leg.R", "tail", "root"))
        fl, fr = (0, 0, 0), (0, 0, 0)
        if kind == "stand":
            S(f, "body", (1 + .012 * w, 1 - .012 * w, 1 + .012 * w)); R(f, "head", 3 * s1(t), 4 * w, 0); fl = (0, -6, 0)
        if kind == "walk":
            R(f, "leg.L", x=-24 * w); R(f, "leg.R", x=24 * w); L(f, "root", .022 * abs(s1(t)))
            R(f, "body", 0, 3 * w, 5 * w); R(f, "head", 0, -3 * w, -4 * w); fl = (26 * w, -22, 0); fr = (-26 * w, 22, 0)
        if kind == "hop":
            u = (t * 2) % 1; h = max(0, math.sin(PI * min(1, max(0, (u - .2) / .6)))); sq = 1 if u < .15 or u > .88 else 0
            L(f, "root", .095 * h - .015 * sq); S(f, "body", (1 + .05 * sq, 1 - .07 * sq, 1 + .05 * sq))
            R(f, "leg.L", x=-14 * h); R(f, "leg.R", x=10 * h); R(f, "ear.L", y=12 * h - 8 * sq); R(f, "ear.R", y=-12 * h + 8 * sq); fl = (-30 * h, 30, 0)
        if kind == "sit":
            _sit_pose(f, .006 + .006 * w, 4); R(f, "head", 3, 6 * w, 0); fl = (0, 0, 10)
        if kind == "sway":
            R(f, "body", 0, 8 * w, 6 * w); R(f, "head", 0, 6 * w, 0); L(f, "root", .018 * abs(s1(t))); R(f, "leg.L", x=-6 * max(0, w)); R(f, "leg.R", x=-6 * max(0, -w)); fl = (0, 22 + 14 * w, 24)
        R(f, "tail", z=14 * s1(t, 2))
        put_arms(f, t, (fl, fr))
    shut = prop in ("guitar", "mic", "hike", "umbrella")
    eyes([(1, 1)] if shut else [(1, 0), (25, 0), (26, 1), (28, 1), (29, 0), (F, 0)])
    sc.frame_start, sc.frame_end = 1, F


# ---------- 소품: 서 있는 자세(1프레임)에서 붙임
move("stand"); sc.frame_set(1); bpy.context.view_layer.update()
hl, hr = props.hand_pos(rig, "arm.L", 1), props.hand_pos(rig, "arm.R", 1)
print("HANDS", prop, [round(v, 3) for v in hl], [round(v, 3) for v in hr])
AT = []     # (object, bone)
if prop == "hike":
    st = hr + Vector((.03, -.05, 0)); top, bot = st.z + .14, -.49; e = empty("StickRoot"); e.location = (st.x, st.y, 0); bpy.context.view_layer.update()
    cyl("Stick", .0155, top - bot, (0, 0, (top + bot) / 2), m("Stick", WOOD, .7), par=e); ball("StickTop", .03, (0, 0, top), m("Cor", CORAL, .5), par=e)
    k = empty("PackRoot")
    ball("Pack", .2, (0, .22, -.05), m("Pack", MINT, .8), (1.25, .7, 1.15), par=k); cyl("Roll", .05, .5, (0, .2, .17), m("Cor8", CORAL, .8), (0, PI / 2, 0), par=k)
    h = empty("HatRoot")
    ball("HatTop", .12, (0, .02, .43), m("Hat", YEL, .8), (1, .95, .72), par=h); ball("HatBrim", .19, (0, .01, .41), m("Hat", YEL, .8), (1, .92, .09), par=h); ball("HatBand", .124, (0, .02, .425), m("Cor", CORAL, .5), (1, .95, .2), par=h)
    AT = [(e, "arm.R"), (k, "body"), (h, "head")]
if prop == "tennis":
    rk = empty("Racket")
    cyl("RkGrip", .017, .15, (0, 0, .02), m("Wood", WOOD, .7), par=rk); cyl("RkNeck", .011, .08, (0, 0, .13), m("Cor", CORAL, .5), par=rk)
    torus("RkRim", .10, .0135, (0, 0, .285), m("Cor", CORAL, .5), rk, (.92, 1.2, 1))
    for i in range(-3, 4):
        z = math.sqrt(1 - (i / 4) ** 2)
        cyl(f"RkV{i}", .0026, .235 * z, (i * .0235, 0, .285), m("Off", OFF, .6), par=rk); cyl(f"RkH{i}", .0026, .18 * z, (0, 0, .285 + i * .03), m("Off", OFF, .6), (0, PI / 2, 0), par=rk)
    rk.location = hr + Vector((0, -.05, 0)); rk.rotation_euler = (math.radians(8), math.radians(24), FACE)
    hb = props.headband(HIPPO); AT = [(rk, "arm.R"), (hb, "head")]
if prop == "paint":
    p = empty("PalRoot"); p.location = hl + Vector((.02, -.09, 0)); p.rotation_euler = (math.radians(-14), 0, FACE)
    ball("Palette", .14, (0, 0, 0), m("Wood", WOOD, .7), (1.15, .13, .85), par=p)
    for i, c in enumerate((CORAL, YEL, MINT, SKY, LAV)):
        a = math.radians(190 - i * 50); ball(f"Dot{i}", .026, (math.cos(a) * .1, -.016, math.sin(a) * .07), m(f"Dot{i}", c, .5), (1, .5, 1), par=p)
    b = empty("Brush"); cyl("BrH", .0115, .26, (0, 0, .06), m("Wood", WOOD, .6), par=b); cyl("BrF", .015, .035, (0, 0, .2), m("Yel", YEL, .4), par=b); ball("BrT", .024, (0, 0, .24), m("Sky", SKY, .6), (.9, .9, 1.6), par=b)
    b.location = hr + Vector((.01, -.05, 0)); b.rotation_euler = (math.radians(10), math.radians(22), FACE)
    h = empty("BeretRoot"); ball("Beret", .125, (-.03, .02, .425), m("Cor8", CORAL, .8), (1.15, 1, .42), par=h); ball("BeretTip", .018, (-.03, .02, .482), m("Cor8", CORAL, .8), par=h)
    AT = [(p, "arm.L"), (b, "arm.R"), (h, "head")]
if prop == "guitar":
    gt = empty("Guitar")      # 몸통 가운데가 원점, 목은 -x(왼손) 쪽 위로
    ball("GtA", .125, (.05, 0, 0), m("Gt", ORANGE, .5), (1, .34, 1), par=gt); ball("GtB", .098, (-.075, 0, .0), m("Gt", ORANGE, .5), (1, .40, 1), par=gt)
    cyl("GtHole", .036, .012, (-.02, -.042, 0), m("Brown", BROWN, .6), (PI / 2, 0, 0), par=gt); box("GtBridge", (.018, .02, .07), (.085, -.042, 0), m("Brown", BROWN, .6), par=gt)
    box("GtNeck", (.27, .026, .034), (-.27, -.022, 0), m("Wood2", (.70, .50, .34), .6), par=gt); box("GtHead", (.075, .03, .06), (-.43, -.022, 0), m("Brown", BROWN, .6), par=gt)
    for i in range(3): cyl(f"GtS{i}", .0022, .44, (-.15, -.051, -.010 + i * .010), m("Off", OFF, .4), (0, PI / 2, 0), par=gt)
    y = belly(.03, -.16); gt.location = (.045, y - .055, -.17); gt.rotation_euler = (math.radians(-6), math.radians(24), math.radians(8)); AT = [(gt, "body")]
if prop == "camera":
    c = empty("Cam"); mid = (hl + hr) / 2
    box("CamB", (.25, .085, .16), (0, 0, 0), m("Mint", MINT, .6), par=c); box("CamT", (.10, .07, .05), (0, 0, .09), m("Off", OFF, .6), par=c)
    cyl("CamL1", .062, .06, (0, -.06, -.005), m("Off", OFF, .5), (PI / 2, 0, 0), par=c); cyl("CamL2", .044, .02, (0, -.092, -.005), m("Sky", SKY, .2), (PI / 2, 0, 0), par=c); ball("CamDot", .016, (.09, -.04, .05), m("Cor", CORAL, .5), par=c)
    w_ = abs(hr.x - hl.x); c.scale = [max(1, min(1.45, (w_ - .03) / .25))] * 3; c.location = (0, min(mid.y, belly(0, mid.z) - .05) - .025, mid.z - .025); AT = [(c, "body")]
if prop == "weight":
    for side, h_, b in ((-1, hl, "arm.L"), (1, hr, "arm.R")):
        d = empty(f"Db{side}"); cyl(f"DbB{side}", .014, .17, (0, 0, 0), m("Off", OFF, .5), (0, PI / 2, 0), par=d)
        for q in (-1, 1): cyl(f"DbW{side}{q}", .058, .05, (q * .075, 0, 0), m("Sky", SKY, .6), (0, PI / 2, 0), par=d)
        d.location = h_ + Vector((side * .015, -.06, .0)); d.rotation_euler = (0, 0, FACE); AT.append((d, b))
    AT.append((props.headband(HIPPO), "head"))
if prop == "mic":
    c = empty("Mic"); cyl("MicH", .02, .16, (0, 0, 0), m("Lav", LAV, .5), par=c, r2=.027); cyl("MicR", .032, .02, (0, 0, .085), m("Yel", YEL, .4), par=c); ball("MicB", .045, (0, 0, .125), m("Off", OFF, .6), par=c)
    c.location = hr + Vector((-.02, -.06, .02)); c.rotation_euler = (math.radians(18), math.radians(-28), 0); AT = [(c, "arm.R")]
if prop == "umbrella":
    u = empty("Umb"); cyl("UmS", .012, .78, (0, 0, .30), m("Wood", WOOD, .6), par=u)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=.36)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < .02], context="VERTS")
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x); edge = 1 - v.co.z / .36; v.co.z = v.co.z * .55 - .022 * abs(math.cos(4 * a)) ** 3 * edge * 0 - .03 * edge * (1 - abs(math.sin(4 * a)))
    for f in bm.faces: f.smooth = True
    o = props.obj_from_bm(bm, "UmC", [m("Cor8", CORAL, .8)]); o.location = (0, 0, .50); o.parent = u; sd = o.modifiers.new("t", "SOLIDIFY"); sd.thickness = .012; o.visible_shadow = False
    ball("UmT", .02, (0, 0, .71), m("Wood", WOOD, .6), par=u)
    u.scale = [.92] * 3; u.location = hr + Vector((.02, -.04, 0)); u.rotation_euler = (math.radians(-6), math.radians(-24), 0); AT = [(u, "arm.R")]
bpy.context.view_layer.update()
for o, b in AT: props.attach(o, rig, b, 1)
os.makedirs(tmp, exist_ok=True)
for k in MOVES:
    move(k)
    for n in ("Stick", "StickTop"):     # 앉으면 지팡이는 내려놓음 (바닥을 뚫음)
        if n in bpy.data.objects: bpy.data.objects[n].hide_render = k == "sit"
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(tmp, f"{prop}_{k}.blend"), copy=True)
print("DONE", prop)
