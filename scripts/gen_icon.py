#!/usr/bin/env python3
"""앱 아이콘·스플래시·파비콘 만들기 (크림 시안, 2027-01-02 대표 결정).
원본 design/icon/icon_{cream,mint}_1024.png — 배경색만 다른 같은 그림이라 두 장의 차이로 하마만 정확히 오려냄.
사용: ~/.venvs/csw/bin/python scripts/gen_icon.py   → mobile/assets/images/ 6장 (파일만 씀, 서버·배포 없음)
"""
import pathlib
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "design/icon", ROOT / "mobile/assets/images"
L = Image.LANCZOS
cream = Image.open(SRC / "icon_cream_1024.png").convert("RGB")
mint = Image.open(SRC / "icon_mint_1024.png").convert("RGB")
CREAM, MINT = cream.getpixel((5, 5)), mint.getpixel((5, 5))
N = 1024


def cutout():
    """C = a·F + (1-a)·B 를 두 배경에서 풀어 a(투명도)와 F(하마 색)를 구함."""
    ch = max(range(3), key=lambda i: abs(CREAM[i] - MINT[i]))      # 두 배경 차이가 가장 큰 색 채널
    span = CREAM[ch] - MINT[ch]
    out = Image.new("RGBA", (N, N))
    px = []
    for c, m in zip(cream.getdata(), mint.getdata()):
        a = 1 - (c[ch] - m[ch]) / span
        a = 0 if a < 0.02 else 1 if a > 0.98 else a
        px.append((0, 0, 0, 0) if a == 0 else
                  tuple(max(0, min(255, round((c[i] - (1 - a) * CREAM[i]) / a))) for i in range(3)) + (round(a * 255),))
    out.putdata(px)
    return out


def extend_down(im, extra):
    """몸이 그림 아래에서 끊기지 않게 마지막 줄을 아래로 늘림(안드로이드가 아이콘을 움직일 때만 보이는 여백)."""
    o = Image.new("RGBA", (im.width, im.height + extra))
    o.paste(im, (0, 0))
    o.paste(im.crop((0, im.height - 1, im.width, im.height)).resize((im.width, extra)), (0, im.height))
    return o


def adaptive(im, scale=0.60):
    """안드로이드: 108 칸 중 가운데 72 칸만 보이고 둥글게 잘림 → 귀가 안전 원(66 칸) 안, 몸은 보이는 영역 아래 끝까지."""
    s = round(N * scale)
    small = im.resize((s, s), L)
    top = round(N * 90 / 108) - s
    c = Image.new("RGBA", (N, N))
    c.alpha_composite(extend_down(small, N - top - s), ((N - s) // 2, top))
    return c


def circle(size):
    m = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(m).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    return m.resize((size, size), L)


def chin_line(h):
    """턱선 y(x): 얼굴 밑 밝은 테두리 → 목 그늘로 가장 크게 어두워지는 줄을 찾아 2차 곡선으로 맞춤."""
    g = h.convert("RGB").convert("L").filter(ImageFilter.GaussianBlur(1.5)); p = g.load()
    pts = []
    for x in range(330, 700, 2):
        y = max(range(915, 985), key=lambda y: p[x, y - 3] - p[x, y + 3])
        pts.append((x - 512, y))
    for _ in range(4):                                                 # 튀는 점은 빼고 다시 맞춤
        m = [[sum(x ** (i + j) for x, _ in pts) for j in (0, 1, 2)] + [sum(y * x ** i for x, y in pts)] for i in (0, 1, 2)]
        for i in range(3):
            m[i] = [v / m[i][i] for v in m[i]]
            for k in range(3):
                if k != i: m[k] = [v - m[k][i] * w for v, w in zip(m[k], m[i])]
        q = [r[3] for r in m]
        f = lambda x: q[0] + q[1] * (x - 512) + q[2] * (x - 512) ** 2
        pts = [(x, y) for x, y in pts if abs(f(x + 512) - y) < 6] or pts
    return f


def head_only(h):
    f = chin_line(h)
    m = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(m)
    d.rectangle((0, 0, N, 890), fill=255)
    d.polygon([(0, 889)] + [(x, max(890, f(x) - 1)) for x in range(0, N, 2)] + [(N, 889)], fill=255)
    o = h.copy()
    o.putalpha(ImageChops.multiply(h.getchannel("A"), m.filter(ImageFilter.GaussianBlur(1))))
    return o


def monochrome(h):
    """안드로이드 테마 아이콘: 한 색 실루엣 + 눈·눈썹·콧구멍·귀 안·턱선을 비움."""
    def hole(boxes, test):
        m = Image.new("L", (N, N), 0); src = h.load(); dst = m.load()
        for x0, y0, x1, y1 in boxes:
            for y in range(y0, y1):
                for x in range(x0, x1):
                    r, g, b, a = src[x, y]
                    if a > 250 and test(r, g, b): dst[x, y] = 255
        return m.filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(1.5))
    dark = hole(((315, 248, 440, 305), (596, 248, 718, 305), (355, 590, 405, 668), (618, 590, 665, 668)),
                lambda r, g, b: r < 215 and g < 160).filter(ImageFilter.MaxFilter(5))
    eyes = Image.new("L", (N * 2, N * 2), 0)                           # 눈은 작은 크기에서도 보이게 졸린 반달로 단순화
    half = [(289, 433), (447, 400), (446, 432), (432, 462), (405, 487), (365, 506), (325, 513), (300, 506), (289, 485)]
    for pts in (half, [(1034 - x, y) for x, y in half]):
        ImageDraw.Draw(eyes).polygon([(x * 2, y * 2) for x, y in pts], fill=255)
    eyes = eyes.filter(ImageFilter.GaussianBlur(10)).point(lambda v: max(0, min(255, (v - 118) * 12))).resize((N, N), L)
    pink = hole(((228, 72, 364, 250), (674, 72, 812, 250)), lambda r, g, b: r - g > 75)
    f = chin_line(h)
    chin = Image.new("L", (N, N), 0)
    ImageDraw.Draw(chin).line([(x, f(x)) for x in range(230, 800, 4)], fill=255, width=18, joint="curve")
    a = h.getchannel("A")
    for m in (dark, eyes, pink, chin.filter(ImageFilter.GaussianBlur(1))):
        a = ImageChops.subtract(a, m)
    o = Image.new("RGBA", (N, N), (255, 255, 255, 0))
    o.putalpha(a)
    return o


if __name__ == "__main__":
    hippo = cutout()
    cream.save(OUT / "icon.png", optimize=True)                       # iOS·스토어: 투명 없음, 모서리는 기기가 둥글게
    adaptive(hippo).save(OUT / "android-icon-foreground.png", optimize=True)
    Image.new("RGB", (N, N), CREAM).save(OUT / "android-icon-background.png", optimize=True)
    adaptive(monochrome(hippo)).save(OUT / "android-icon-monochrome.png", optimize=True)
    # 스플래시: 크림 바탕(app.json backgroundColor) 위 하마 얼굴만
    head = head_only(hippo); x0, y0, x1, y1 = head.getbbox(); side = max(x1 - x0, y1 - y0)
    sp = Image.new("RGBA", (side, side))
    sp.paste(head.crop((x0, y0, x1, y1)), ((side - x1 + x0) // 2, (side - y1 + y0) // 2))
    sp.resize((720, 720), L).save(OUT / "splash-icon.png", optimize=True)
    fav = cream.convert("RGBA"); fav.putalpha(circle(N)); fav.resize((96, 96), L).save(OUT / "favicon.png", optimize=True)
    print("OK", "#%02X%02X%02X" % CREAM)
