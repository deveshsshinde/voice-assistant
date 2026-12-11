# Map and battle-diagram renderers for episode 2, used by anim.py (anim sets MP.A to itself for shared helpers).
import math, os
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

A = None  # set by anim.py
W, H = 1920, 1080
OUT = os.path.dirname(os.path.abspath(__file__)) + "/frames/"
SAFF, SIKH, TURK, ARAB = (236, 150, 40), (80, 130, 210), (190, 45, 35), (170, 60, 40)

EXT = {"route": (30, 94, 2, 44), "tigris": (40.0, 48.0, 31.5, 38.6), "euphrates": (41.6, 48.6, 29.6, 34.4), "india": (50.0, 94.0, 8.0, 37.0)}
TIGRIS = [(43.13, 36.34), (43.25, 35.5), (43.43, 35.2), (43.68, 34.6), (43.87, 34.2), (44.36, 33.31), (45.0, 32.9), (45.82, 32.5), (47.15, 31.84), (47.43, 31.0)]
EUPHR = [(41.1, 34.4), (42.82, 33.64), (43.3, 33.42), (43.78, 33.35), (44.29, 32.78), (44.42, 32.48), (45.28, 31.31), (46.26, 31.05), (47.0, 31.0), (47.43, 31.0)]
LZAB = [(44.6, 36.1), (44.0, 35.7), (43.43, 35.2)]

def xy(name, lon, lat):
    e = EXT[name]; return ((lon - e[0]) / (e[1] - e[0]) * W, (1 - (lat - e[2]) / (e[3] - e[2])) * H)

def world_png(name, rivers):
    path = OUT + f"base_{name}.png"
    if os.path.exists(path): return Image.open(path).convert("RGB")
    import geopandas as gpd, matplotlib
    matplotlib.use("Agg"); import matplotlib.pyplot as plt
    world = gpd.read_file(gpd.datasets.get_path("naturalearth_lowres"))
    e = EXT[name]
    fig = plt.figure(figsize=(W / 100, H / 100), dpi=100); ax = fig.add_axes([0, 0, 1, 1])
    ax.set_facecolor("#1b2a35"); fig.patch.set_facecolor("#1b2a35")
    world.plot(ax=ax, color="#c9b48a", edgecolor="#7a6648", linewidth=1.2)
    if rivers:
        for r in (TIGRIS, EUPHR, LZAB): ax.plot(*zip(*r), color="#3d6f8f", lw=6, solid_capstyle="round")
    ax.set_xlim(e[0], e[1]); ax.set_ylim(e[2], e[3]); ax.set_aspect("auto"); ax.axis("off")
    fig.savefig(path, dpi=100); plt.close(fig)
    return Image.open(path).convert("RGB")

def base(name):
    if name == "butaniya":
        bg = A.sand_bg(); d = ImageDraw.Draw(bg)
        # Euphrates (schematic) along the lower part, a canal / nullah up the middle
        river = [(0, 790), (300, 770), (600, 800), (900, 760), (1200, 790), (1500, 760), (1920, 790)]
        d.line(river, fill=(70, 110, 140), width=46, joint="curve"); d.line(river, fill=(95, 140, 170), width=26, joint="curve")
        for i in range(40):
            x = (i * 137) % 1900; y = 300 + (i * 89) % 420
            d.ellipse([x, y, x + 26, y + 10], fill=(150, 130, 90))
        bg = ImageEnhance.Brightness(bg).enhance(0.8)
        return bg, {}
    return world_png(name, name in ("tigris", "euphrates")), {}

# ---------------------------------------------------------------- generic marker helpers
def dot(d, p, r=14, col=(255, 244, 214), edge=(179, 38, 30), a=1.0):
    if a <= 0: return
    r2 = r * (0.6 + 0.4 * a)
    d.ellipse([p[0] - r2, p[1] - r2, p[0] + r2, p[1] + r2], fill=col + (int(255 * a),), outline=edge + (int(255 * a),), width=5)

def label(ov, text, p, a, size=44, dx=26, dy=0, col=(255, 244, 214)):
    if a <= 0: return
    im = A.text_img(text, size, col, A.FB, A.LATB, 4)
    x = p[0] + dx if dx >= 0 else p[0] + dx - im.width
    A.paste(ov, im, (x, p[1] + dy - im.height / 2), a)

def boxtext(ov, text, p, a, size=32):
    im = A.text_img(text, size, (255, 255, 255), A.FB, A.LATB, 2); A.paste(ov, im, (p[0] - im.width / 2, p[1] - im.height / 2), a)

def ship(d, p, ang, a=1.0, s=1.0):
    c, sn = math.cos(ang), math.sin(ang)
    def R(x, y): return (p[0] + (x * c - y * sn) * s, p[1] + (x * sn + y * c) * s)
    hull = [R(-30, -10), R(34, -10), R(22, 10), R(-24, 10)]
    d.polygon(hull, fill=(40, 30, 20, int(255 * a)), outline=(255, 244, 214, int(255 * a)))
    d.polygon([R(-6, -10), R(-6, -40), R(18, -12)], fill=(255, 244, 214, int(255 * a)))

def along(pts, frac):
    seg = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]; L = sum(seg) * min(max(frac, 0), 1)
    for i, s in enumerate(seg):
        if L <= s or i == len(seg) - 1:
            a = L / s if s else 0
            return (pts[i][0] + (pts[i + 1][0] - pts[i][0]) * a, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * a), math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])
        L -= s

def badge(ov, d, text, p, a, col=(179, 38, 30), size=46):
    if a <= 0: return
    im = A.text_img(text, size, (255, 255, 255), A.FB, A.LATB, 0)
    x0, y0 = p[0] - im.width / 2 - 24, p[1] - im.height / 2 - 10
    d.rounded_rectangle([x0, y0, x0 + im.width + 48, y0 + im.height + 20], radius=20, fill=col + (int(235 * a),), outline=(255, 244, 214, int(255 * a)), width=3)
    A.paste(ov, im, (p[0] - im.width / 2, p[1] - im.height / 2), a)

def star(d, c, r, a, col=(222, 170, 80)):
    pts = []
    for i in range(8):
        ang = -math.pi / 2 + i * math.pi / 4; rr = r if i % 2 == 0 else r * 0.45
        pts.append((c[0] + rr * math.cos(ang), c[1] + rr * math.sin(ang)))
    d.polygon(pts, fill=col + (int(255 * a),), outline=(90, 60, 20, int(255 * a)))

# ---------------------------------------------------------------- map scenes
def render_map(fr, ov, d, t, ctx, s, st):
    {"route": map_route, "butaniya": map_butaniya, "tigris": map_tigris, "euphrates": map_euphrates, "india": map_india}[s["map"]](fr, ov, d, t, ctx)

def map_route(fr, ov, d, t, ctx):
    P = lambda lon, lat: xy("route", lon, lat)
    dhaka, jhelum, bannu, karachi, basra = P(90.4, 23.8), P(73.73, 32.94), P(70.6, 32.99), P(67.0, 24.86), P(47.8, 30.5)
    land1 = [dhaka, P(84, 26.5), P(78, 29), jhelum]
    sea = [jhelum, P(70.5, 28), karachi, P(62, 22.5), P(57.5, 24.6), P(54, 26.4), P(50.3, 28.6), basra]
    red = (179, 38, 30, 255)
    f1 = ctx.span(0, 1) * 1.15
    dot(d, dhaka, a=ease_in(t - ctx.ev(0), .5)); label(ov, "ढाका", dhaka, ease_in(t - ctx.ev(0), .5), dx=-26, dy=-40)
    A.arrow(d, land1, red, 9, 30, min(f1 * 1.6, 1))
    a_j = ease_in(t - ctx.ev(0) - 2.5, .5)
    dot(d, jhelum, a=a_j); label(ov, "झेलम", jhelum, a_j, dx=26, dy=-44)
    if f1 > .6:
        A.arrow(d, [jhelum, bannu], red, 7, 24, min((f1 - .6) / .4, 1))
        a_b = ease_in((f1 - .9) * 6, 1); dot(d, bannu, a=a_b); label(ov, "बन्नू (सरहद्द)", bannu, a_b, dx=-26, dy=10)
    if t >= ctx.ev(1):
        badge(ov, d, "डिसेंबर १९१५", P(60, 35), ease_in(t - ctx.ev(1), .6))
    fs = ctx.span(2, 3)
    if fs > 0:
        A.arrow(d, sea, (230, 210, 160, 255), 6, 0, fs, dash=True)
        p, ang = along(sea, fs); ship(d, p, ang, s=1.2)
    a_bs = ease_in(t - ctx.ev(2) - 3, .6)
    dot(d, basra, a=a_bs); label(ov, "बसरा", basra, a_bs, dx=-26, dy=40)
    if t >= ctx.ev(3):
        badge(ov, d, "३४ वी ब्रिगेड  ·  ११४ महरट्टाज", (W * .5, 820 - 90), ease_in(t - ctx.ev(3), .6), col=(40, 70, 110))
    if t >= ctx.ev(4):
        a = ease_in(t - ctx.ev(4), .8); star(d, (W * .5 + 330, 730), 70 * A.ease_back(min(1, (t - ctx.ev(4)) / .8)), a)

def ease_in(x, dur): return A.ease(x / dur) if dur > 0 else float(x >= 0)

def map_butaniya(fr, ov, d, t, ctx):
    nas, but, col0 = (1150, 820), (1000, 600), (880, 380)
    dot(d, nas, 18, a=1); label(ov, "नासिरिया", nas, 1, dx=30, dy=40)
    dot(d, but, 14, a=1); label(ov, "बुटानिया", but, 1, dx=30)
    label(ov, "युफ्रेटिस", (1650, 760), .8, 36, col=(200, 225, 240))
    # British column
    a_c = ease_in(t - ctx.ev(2), .6)
    gp = col0
    f_ret = ease_in(t - ctx.ev(5), 3.0)
    if f_ret > 0: gp = (col0[0] + (but[0] - 260 - col0[0]) * f_ret, col0[1] + (but[1] - 90 - col0[1]) * f_ret)
    if a_c > 0:
        d.rounded_rectangle([gp[0] - 110, gp[1] - 34, gp[0] + 110, gp[1] + 34], radius=14, fill=SIKH + (int(240 * a_c),), outline=(255, 255, 255, int(255 * a_c)), width=3)
        boxtext(ov, "ब्रिटिश तुकडी", gp, a_c)
    # Arab attack arrows
    fa = ease_in(t - ctx.ev(2) - .8, 2.5)
    if fa > 0:
        fade = 1 - .7 * f_ret
        for src in ((250, 250), (220, 520), (1650, 300), (1600, 560), (600, 160)):
            mid = ((src[0] + gp[0]) / 2, (src[1] + gp[1]) / 2 - 40)
            A.arrow(d, [src, mid, (gp[0] + (src[0] - gp[0]) * .28, gp[1] + (src[1] - gp[1]) * .28)], ARAB + (int(230 * fade),), 9, 32, fa)
        badge(ov, d, "सुमारे ३,००० अरब योद्धे", (380, 640), fa * fade, col=ARAB)
    # 114th column comes up from Nasiriya
    f_up = ease_in(t - ctx.ev(3), 3.0)
    if f_up > 0:
        meet = (gp[0], gp[1] + 110)
        if f_ret > 0: meet = (gp[0], gp[1] + 110)
        start = nas
        p = (start[0] + (meet[0] - start[0]) * f_up, start[1] + (meet[1] - start[1]) * f_up) if f_ret == 0 else meet
        if f_ret == 0: A.arrow(d, [start, p], SAFF + (200,), 8, 0, 1)
        pulse = .5 + .5 * math.sin((t - ctx.ev(4)) * 5) if t > ctx.ev(4) else 0
        d.rounded_rectangle([p[0] - 120, p[1] - 34, p[0] + 120, p[1] + 34], radius=14, fill=SAFF + (245,),
                            outline=(255, 255, 255, int(160 + 95 * pulse)), width=int(3 + 6 * pulse))
        boxtext(ov, "११४ महरट्टाज", p, 1)
        if t > ctx.ev(4) and f_ret < 1:
            badge(ov, d, "पिछाडीचं रक्षण", (p[0] + 380, p[1]), ease_in(t - ctx.ev(4), .5) * (1 - f_ret), col=(150, 90, 20), size=40)
    if f_ret > 0:
        A.arrow(d, [(col0[0] + 140, col0[1]), (but[0] - 40, but[1] - 20)], (255, 255, 255, int(200 * min(1, f_ret * 3))), 6, 26, f_ret)
        clock(ov, d, (1500, 470), ease_in(t - ctx.ev(5), .6))
    a_ok = ease_in(t - ctx.ev(5) - 3.2, .6)
    if a_ok > 0: badge(ov, d, "सगळे सुरक्षित पोहोचले", (W / 2, 330), a_ok, col=(40, 110, 60))

def clock(ov, d, c, a, hour=6):
    if a <= 0: return
    r = 70
    d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=(255, 244, 214, int(240 * a)), outline=(40, 30, 20, int(255 * a)), width=6)
    for k in range(12):
        ang = k * math.pi / 6; d.line([(c[0] + .8 * r * math.sin(ang), c[1] - .8 * r * math.cos(ang)), (c[0] + .92 * r * math.sin(ang), c[1] - .92 * r * math.cos(ang))], fill=(40, 30, 20, int(255 * a)), width=4)
    ha = hour / 12 * 2 * math.pi
    d.line([c, (c[0] + .5 * r * math.sin(ha), c[1] - .5 * r * math.cos(ha))], fill=(40, 30, 20, int(255 * a)), width=8)
    d.line([c, (c[0], c[1] - .78 * r)], fill=(40, 30, 20, int(255 * a)), width=5)
    label(ov, "संध्या. ६", (c[0], c[1] + r + 34), a, 40, dx=-80)

def map_tigris(fr, ov, d, t, ctx):
    P = lambda lon, lat: xy("tigris", lon, lat)
    bag, fatha, zab, sharq, mosul = P(44.36, 33.31), P(43.6, 34.9), P(43.43, 35.2), P(43.25, 35.5), P(43.13, 36.34)
    route = [bag, P(43.87, 34.2), P(43.68, 34.6), fatha, zab, P(43.36, 35.33)]
    a0 = ease_in(t - ctx.ev(0), .6)
    for p, n, dx, dy in ((bag, "बगदाद", 30, 0), (mosul, "मोसूल", 30, 0), (P(47.8, 30.5) if False else P(46.26, 31.95), "", 0, 0)):
        if n: dot(d, p, a=a0); label(ov, n, p, a0, dx=dx, dy=dy)
    label(ov, "टायग्रिस", P(44.6, 33.0), a0 * .8, 36, col=(200, 225, 240))
    label(ov, "छोटी झाब", P(44.2, 35.85), a0 * .8, 34, col=(200, 225, 240))
    f = ctx.span(0, 2)
    A.arrow(d, route, (179, 38, 30, 255), 9, 30, f)
    # Turkish position astride the road to Mosul
    a_t = ease_in(t - ctx.ev(1), .6)
    if a_t > 0:
        for k in range(7):
            x = sharq[0] - 160 + k * 46; y = sharq[1] - 70 + (16 if k % 2 else -16)
            d.line([(x, y), (x + 46, sharq[1] - 70 + (-16 if k % 2 else 16))], fill=TURK + (int(255 * a_t),), width=10)
        badge(ov, d, "तुर्की सैन्य", (sharq[0] + 360, sharq[1] - 70), a_t, col=TURK, size=40)
        label(ov, "शरकत", sharq, a_t, dx=40, dy=10)
    # shells near the island, 26 Oct
    island = P(43.47, 35.1)
    a_i = ease_in(t - ctx.ev(3), .6)
    if t >= ctx.ev(2):
        badge(ov, d, "२६ ऑक्टोबर, सकाळ", (1500, 330), ease_in(t - ctx.ev(2), .5) * (1 - ease_in(t - ctx.ev(4), .5)), col=(40, 70, 110), size=40)
        for k in range(10):
            tt = (t - ctx.ev(2)) * 1.3 + k * .37
            ph = tt % 1.0
            if t > ctx.ev(4): break
            ex = island[0] + 120 * math.sin(k * 2.1 + int(tt) * 1.7); ey = island[1] + 70 * math.cos(k * 1.3 + int(tt) * 2.3)
            r = 10 + 46 * ph
            d.ellipse([ex - r, ey - r, ex + r, ey + r], fill=(255, 200, 120, int(170 * (1 - ph))))
    if a_i > 0:
        d.ellipse([island[0] - 34, island[1] - 18, island[0] + 34, island[1] + 18], fill=(201, 180, 138, int(255 * a_i)), outline=SAFF + (int(255 * a_i),), width=6)
        label(ov, "बेट  ·  ९:३० (अंदाजे जागा)", island, a_i, 36, dx=-50)
    if t >= ctx.ev(4):
        a = ease_in(t - ctx.ev(4), .5)
        badge(ov, d, "२७ ऑक्टोबर: शत्रू मागे हटला", (1500, 330), a * (1 - ease_in(t - ctx.ev(5), .5)), col=(40, 110, 60), size=40)
    if t >= ctx.ev(5):
        f2 = ease_in(t - ctx.ev(5), 3.0); a = ease_in(t - ctx.ev(5), .5)
        A.arrow(d, [P(43.36, 35.33), sharq], SAFF + (255,), 12, 36, f2)
        badge(ov, d, "११४ महरट्टाज : आघाडीवर", (1500, 330), a, col=(150, 90, 20), size=40)

# ---------------------------------------------------------------- battle diagram (Sharqat, 29 Oct 1918, schematic)
CREST_Y = 370
def battle_base(sand):
    bg = ImageEnhance.Brightness(sand).enhance(0.92); d = ImageDraw.Draw(bg, "RGBA")
    # ridge shading above the crest
    for y in range(0, CREST_Y + 40):
        d.line([(0, y), (1560, y)], fill=(90, 70, 40, int(70 * (1 - y / (CREST_Y + 40)))))
    # Tigris on the right
    river = [(1700, 0), (1660, 300), (1720, 600), (1680, 1080)]
    d.line(river, fill=(70, 110, 140), width=110, joint="curve"); d.line(river, fill=(95, 140, 170), width=70, joint="curve")
    # ravines
    for x0, y0 in ((300, 500), (420, 760), (1420, 520), (1300, 820), (200, 900)):
        d.line([(x0, y0), (x0 + 60, y0 + 50), (x0 + 30, y0 + 120), (x0 + 90, y0 + 190)], fill=(120, 95, 60), width=14, joint="curve")
    # Turkish trench zigzag on the crest
    pts = [(420 + k * 60, CREST_Y + (14 if k % 2 else -14)) for k in range(19)]
    d.line(pts, fill=(120, 30, 20), width=12)
    return bg

UNITS = {  # name: (color, label, [(event, delay, (x, y))...])
    "sikh1": (SIKH, "४५ शीख", [(-1, 0, (850, 1250)), (0, 0, (850, 500)), (4, 0, (560, 700))]),
    "sikh2": (SIKH, "४५ शीख", [(-1, 0, (1070, 1250)), (0, 0, (1070, 500)), (4, 0, (1360, 700))]),
    "f1": (SAFF, "११४ (पुढे)", [(-1, 0, (850, 1350)), (0, .6, (850, 610)), (4, .4, (600, 790)), (6, 1.0, (600, CREST_Y + 70))]),
    "f2": (SAFF, "११४ (पुढे)", [(-1, 0, (1070, 1350)), (0, .6, (1070, 610)), (4, .4, (1320, 790)), (6, 1.0, (1320, CREST_Y + 70))]),
    "r1": (SAFF, "११४ (मागे)", [(-1, 0, (850, 1450)), (0, 1.2, (850, 720)), (6, 0, (840, CREST_Y + 70))]),
    "r2": (SAFF, "११४ (मागे)", [(-1, 0, (1070, 1450)), (0, 1.2, (1070, 720)), (6, 0, (1080, CREST_Y + 70))]),
    "t1": (TURK, "तुर्क", [(-1, 0, (700, CREST_Y - 40)), (3, 0, (760, 440)), (4, .4, (780, 570)), (5, .3, (800, 600)), (6, 0, (700, CREST_Y - 160))]),
    "t2": (TURK, "तुर्क", [(-1, 0, (960, CREST_Y - 40)), (3, 0, (960, 430)), (4, .4, (960, 560)), (5, .3, (960, 590)), (6, 0, (960, CREST_Y - 160))]),
    "t3": (TURK, "तुर्क", [(-1, 0, (1220, CREST_Y - 40)), (3, 0, (1160, 440)), (4, .4, (1140, 570)), (5, .3, (1120, 600)), (6, 0, (1220, CREST_Y - 160))]),
}
MOVE = 2.2

def unit_pos(ctx, keys, t):
    pos = keys[0][2]
    for ev, delay, p in keys[1:]:
        t0 = ctx.ev(ev) + delay
        if t <= t0: break
        f = A.ease((t - t0) / MOVE); pos = (pos[0] + (p[0] - pos[0]) * f, pos[1] + (p[1] - pos[1]) * f)
    return pos

def render_battle(fr, ov, d, t, ctx, s, st):
    a_t = 1 - .6 * ease_in(t - ctx.ev(6) - 1.0, 2.0)
    pos = {k: unit_pos(ctx, v[2], t) for k, v in UNITS.items()}
    # dust
    if t >= ctx.ev(2):
        dust = ease_in(t - ctx.ev(2), 1.5) * (1 - .6 * ease_in(t - ctx.ev(5), 2.0))
        for k in range(26):
            ph = (t * .25 + k * .13) % 1.0
            x = (k * 173 + t * 40 * (1 + k % 3)) % 1700; y = 420 + (k * 97) % 400
            r = 80 + 60 * math.sin(k + t * .5)
            d.ellipse([x - r, y - r * .6, x + r, y + r * .6], fill=(225, 205, 160, int(45 * dust * (0.6 + 0.4 * math.sin(ph * 6.28)))))
    # counter-attack arrows
    if t >= ctx.ev(3):
        f = ease_in(t - ctx.ev(3), 2.0) * (1 - ease_in(t - ctx.ev(6), 1.0))
        stop = 650 if t >= ctx.ev(5) else 640
        for x in (720, 960, 1200):
            A.arrow(d, [(x, CREST_Y - 10), (x + (960 - x) * .05, stop)], TURK + (int(220 * f),), 14, 44, min(1, ease_in(t - ctx.ev(3), 2.0)))
        badge(ov, d, "सुमारे १,००० तुर्क सैनिक", (330, CREST_Y + 130), f, col=TURK, size=40)
    # units
    for k, (col, lab, keys) in UNITS.items():
        x, y = pos[k]
        if y > H + 60: continue
        a = a_t if k.startswith("t") else 1.0
        glow = 0
        if k in ("r1", "r2") and ctx.ev(5) <= t < ctx.ev(6) + 2:
            glow = .5 + .5 * math.sin((t - ctx.ev(5)) * 6)
            d.rounded_rectangle([x - 112, y - 46, x + 112, y + 46], radius=20, outline=(255, 240, 160, int(220 * glow)), width=10)
        d.rounded_rectangle([x - 96, y - 32, x + 96, y + 32], radius=12, fill=col + (int(245 * a),), outline=(255, 255, 255, int(220 * a)), width=3)
        im = A.text_img(lab, 30, (255, 255, 255), A.FB, A.LATB, 2)
        A.paste(ov, im, (x - im.width / 2, y - im.height / 2), a)
    # labels for sentence 1
    if t >= ctx.ev(1):
        a = ease_in(t - ctx.ev(1), .6) * (1 - ease_in(t - ctx.ev(3), .6))
        badge(ov, d, "पुढे: ४५ वी शीख (५३० रायफली)", (420, 520), a, col=(40, 70, 110), size=36)
        badge(ov, d, "मागे: ११४ महरट्टाज (५२० रायफली)", (420, 660), a, col=(150, 90, 20), size=36)
    # pushed back
    if t >= ctx.ev(4):
        a = ease_in(t - ctx.ev(4) - .8, .6) * (1 - ease_in(t - ctx.ev(5), .6))
        badge(ov, d, "पुढच्या तुकड्या मागे ढकलल्या", (330, 590), a, col=(110, 40, 30), size=38)
    if t >= ctx.ev(5):
        a = ease_in(t - ctx.ev(5) - .4, .5) * (1 - ease_in(t - ctx.ev(6), .6))
        d.line([(760, 660), (1160, 660)], fill=(255, 240, 160, int(255 * a)), width=8)
        badge(ov, d, "मागच्या दोन कंपन्या : हल्ला थांबवला!", (380, 590), a, col=(150, 90, 20), size=40)
    # darkness + retaking the crest
    if t >= ctx.ev(6):
        dk = ease_in(t - ctx.ev(6), 3.0)
        ov.alpha_composite(Image.new("RGBA", (W, H), (5, 10, 30, int(130 * dk))))
        d2 = ImageDraw.Draw(ov)
        f = ease_in(t - ctx.ev(6) - .3, 2.5)
        for x in (820, 960, 1100):
            A.arrow(d2, [(x, 760), (x, CREST_Y + 110)], SAFF + (255,), 14, 44, f)
        a = ease_in(t - ctx.ev(6) - 2.5, .6)
        badge(ov, d2, "कडा पुन्हा जिंकला", (330, 590), a, col=(40, 110, 60), size=46)


# ---------------------------------------------------------------- episode 3 maps
def map_euphrates(fr, ov, d, t, ctx):
    P = lambda lon, lat: xy("euphrates", lon, lat)
    basra, nas, sam, rum, diw, hil, bag = P(47.8, 30.5), P(46.26, 31.05), P(45.28, 31.31), P(45.2, 31.53), P(44.92, 31.99), P(44.42, 32.48), P(44.36, 33.31)
    a0 = ease_in(t - ctx.ev(0), .6)
    for p, n, dx, dy in ((bag, "बगदाद", 26, 0), (basra, "बसरा", 26, 20), (nas, "नासिरिया", 26, 30)):
        dot(d, p, r=10, a=a0 * .8); label(ov, n, p, a0 * .8, size=36, dx=dx, dy=dy)
    f = ctx.span(1, 2)
    if f > 0:
        path = [basra, nas, P(45.8, 31.2), sam]
        A.arrow(d, path, (179, 38, 30, 255), 8, 28, min(f * 1.5, 1))
    a1 = ease_in(t - ctx.ev(1) - 2.0, .6)
    dot(d, sam, r=18, a=a1); label(ov, "समावा", sam, a1, size=56, dx=-30, dy=40)
    a2 = ease_in(t - ctx.ev(2), .6)
    for p, n in ((rum, "रुमैथा"), (diw, "दिवानिया")):
        dot(d, p, r=12, a=a2); label(ov, n, p, a2, size=42, dx=26, dy=-6)
    if t >= ctx.ev(3):
        a3 = ease_in(t - ctx.ev(3), .7)
        badge(ov, d, "जनरल सर्व्हिस मेडल · क्लास्प “Iraq”", (W * .72, 330), a3, col=(40, 70, 110), size=44)
        badge(ov, d, "डिसेंबर १९१९ – नोव्हेंबर १९२०", (W * .72, 430), ease_in(t - ctx.ev(3) - 1.2, .7), size=40)

def map_india(fr, ov, d, t, ctx):
    P = lambda lon, lat: xy("india", lon, lat)
    bel, lor, que, shi, bom = P(74.5, 15.85), P(68.6, 30.37), P(66.99, 30.18), P(73.52, 17.53), P(72.88, 19.08)
    a0 = ease_in(t - ctx.ev(0), .6)
    dot(d, bel, a=a0); label(ov, "बेळगाव (१९२१)", bel, a0, dx=26, dy=20)
    a1 = ease_in(t - ctx.ev(1), .6)
    badge(ov, d, "क्र. 50698  ·  ५ वी मराठा लाइट इन्फंट्री", (W * .22, 500), a1, col=(40, 70, 110), size=42)
    f = ctx.span(2, 3)
    if f > 0:
        A.arrow(d, [bel, P(73.0, 22.0), P(70.0, 27.0), lor], (179, 38, 30, 255), 7, 26, min(f * 1.6, 1))
    a2 = ease_in(t - ctx.ev(2) - 1.5, .6)
    dot(d, lor, a=a2); label(ov, "लोरालाई (१९२७)", lor, a2, dx=26, dy=14)
    a2b = ease_in(t - ctx.ev(2) - 3.0, .6)
    dot(d, que, a=a2b); label(ov, "क्वेटा (१९२८–२९)", que, a2b, dx=-26, dy=14)
    f2 = ctx.prog(3, 3.0)
    if f2 > 0:
        A.arrow(d, [que, P(68.5, 24.5), P(72.0, 19.5), shi], (236, 150, 40, 255), 8, 30, f2)
    a3 = ease_in(t - ctx.ev(3) - 2.5, .7)
    dot(d, shi, r=18, col=(236, 150, 40), a=a3); label(ov, "शिरगाव, चिपळूण (१९२९)", shi, a3, size=50, dx=-30, dy=0)
    if a3 > 0: badge(ov, d, "₹ ५ दरमहा पेन्शन", (W * .72, 620), ease_in(t - ctx.ev(3) - 3.5, .7), size=46)
