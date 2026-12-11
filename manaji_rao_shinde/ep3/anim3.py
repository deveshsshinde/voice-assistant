# Episode-3 animation engine (copy of episode 2's): renders each scene of scenes2.py frame-by-frame with PIL, synced to edge-tts
# sentence boundaries, then concatenates and mixes music + countdown ticks.  Run: python anim.py [scene_id ...]
import asyncio, os, sys, json, math, random, subprocess, re
from functools import lru_cache
from multiprocessing import Pool
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
import edge_tts

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from scenes3 import SCENES, SOURCES

D = HERE + "/"
W, H, FPS, SR = 1920, 1080, 25, 48000
VOICE, RATE = "mr-IN-ManoharNeural", "+0%"
LEAD, TAIL = 0.6, 0.9
NOTO = "/usr/share/fonts/truetype/noto/"
FSER, FB, FR = NOTO + "NotoSerifDevanagari-Bold.ttf", NOTO + "NotoSansDevanagari-Bold.ttf", NOTO + "NotoSansDevanagari-Medium.ttf"
LAT, LATB = NOTO + "NotoSans-Medium.ttf", NOTO + "NotoSans-Bold.ttf"
CREAM, RED, GOLD, BLUE, INK = (255, 236, 196), (196, 58, 40), (222, 170, 80), (70, 140, 210), (20, 12, 4)
for d in ("audio", "frames", "clips"):
    os.makedirs(D + d, exist_ok=True)

# ---------------------------------------------------------------- text helpers
@lru_cache(None)
def F(path, size): return ImageFont.truetype(path, size)

def is_dev(ch): return "ऀ" <= ch <= "ॿ" or ch in "‌‍"

def runs_of(text):
    runs, cur, curdev = [], "", None
    for ch in text:
        if ch in "·→“”‘’₹°": dv = False
        elif ch.isspace() or ch in ".,:()–-|+%": dv = curdev
        else: dv = is_dev(ch)
        if curdev is None: curdev = dv
        if dv is not None and dv != curdev and cur:
            runs.append((cur, curdev)); cur = ""
        if dv is not None: curdev = dv
        cur += ch
    if cur: runs.append((cur, bool(curdev)))
    return runs

def mixed_width(d, text, dev, lat, size):
    return sum(d.textlength(t, font=F(dev if v else lat, size)) for t, v in runs_of(text))

def draw_mixed(d, xy, text, size, dev=FB, lat=LATB, anchor="l", **kw):
    x, y = xy
    if anchor in ("m", "r"):
        w = mixed_width(d, text, dev, lat, size); x -= w / 2 if anchor == "m" else w
    for t, v in runs_of(text):
        f = F(dev if v else lat, size)
        d.text((x, y), t, font=f, anchor="lm", **kw); x += d.textlength(t, font=f)

def wrap(d, text, size, maxw, dev=FB, lat=LATB):
    lines, cur = [], ""
    for w in text.split():
        t = (cur + " " + w).strip()
        if mixed_width(d, t, dev, lat, size) <= maxw: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

DEV_DIG = str.maketrans("0123456789", "०१२३४५६७८९")
def dev_num(n, plus=""):
    s = str(int(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2: parts.insert(0, head[-2:]); head = head[:-2]
        if head: parts.insert(0, head)
        s = ",".join(parts + [tail])
    return s.translate(DEV_DIG) + plus

def parse_dev(s):
    lat = s.translate(str.maketrans("०१२३४५६७८९", "0123456789"))
    m = re.fullmatch(r"([\d,]+)(\+?)", lat)
    return (int(m.group(1).replace(",", "")), m.group(2)) if m else (None, None)

def ease(x): x = min(max(x, 0), 1); return x * x * (3 - 2 * x)
def ease_back(x):
    x = min(max(x, 0), 1); c = 1.7
    return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

def alpha_lut(a): return [int(v * a) for v in range(256)]
def paste(frame, rgba, xy, a=1.0):
    if a <= 0.01: return
    if a < 0.99:
        rgba = rgba.copy(); rgba.putalpha(rgba.getchannel("A").point(alpha_lut(a)))
    frame.paste(rgba, (int(xy[0]), int(xy[1])), rgba)

@lru_cache(maxsize=4096)
def text_img(text, size, fill=CREAM, dev=FB, lat=LATB, stroke=3, maxw=None, align="m", lh=None):
    tmp = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    lines = wrap(tmp, text, size, maxw, dev, lat) if maxw else [text]
    lh = lh or int(size * 1.45)
    w = int(max(mixed_width(tmp, l, dev, lat, size) for l in lines)) + 2 * stroke + 8
    im = Image.new("RGBA", (w, lh * len(lines) + 2 * stroke + 10), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i, l in enumerate(lines):
        x = {"m": w / 2, "l": stroke + 4, "r": w - stroke - 4}[align]
        draw_mixed(d, (x, stroke + 5 + lh * i + lh / 2), l, size, dev, lat, anchor=align, fill=fill,
                   stroke_width=stroke, stroke_fill=INK)
    return im

# ---------------------------------------------------------------- backgrounds
def grad_bg(top=(26, 20, 14), bot=(58, 40, 24)):
    a = np.linspace(0, 1, H)[:, None, None]
    img = (np.array(top) * (1 - a) + np.array(bot) * a).repeat(W, 1)
    yy, xx = np.mgrid[0:H, 0:W]
    v = 1 - 0.55 * (((xx - W / 2) / (W * .7)) ** 2 + ((yy - H / 2) / (H * .75)) ** 2)
    noise = np.random.default_rng(1).normal(0, 6, (H, W, 1))
    return Image.fromarray(np.clip(img * v[..., None] + noise, 0, 255).astype(np.uint8))

def sand_bg():
    rng = np.random.default_rng(7)
    base = np.array([196, 168, 120], float)
    n = rng.normal(0, 1, (H // 8, W // 8)); n = np.array(Image.fromarray(((n - n.min()) / (n.max() - n.min()) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)) / 255.0
    img = base[None, None] * (0.85 + 0.25 * n[..., None]) + rng.normal(0, 5, (H, W, 1))
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

U_CROPS = {"dfa3a362": (38, 683, 885, 1316), "900349ef": (38, 683, 885, 1316),
           "fc3b6f04": (38, 437, 885, 1562), "03da0c08": (38, 437, 885, 1562)}
def load_photo(path, crop=None):
    im = Image.open(path).convert("RGB")
    if crop: return im.crop(crop)
    for k, b in U_CROPS.items():
        if k in os.path.basename(path): return im.crop(b)
    return im

def photo_canvas(path, crop=None, S=1.25):
    im = load_photo(path, crop); cw, ch = int(W * S), int(H * S)
    r = max(cw / im.width, ch / im.height)
    cover = im.resize((int(im.width * r) + 2, int(im.height * r) + 2), Image.BILINEAR)
    cover = cover.crop(((cover.width - cw) // 2, (cover.height - ch) // 2, (cover.width - cw) // 2 + cw, (cover.height - ch) // 2 + ch))
    cover = ImageEnhance.Brightness(cover.filter(ImageFilter.GaussianBlur(30))).enhance(0.4)
    r = min(cw * 0.8 / im.width, ch * 0.80 / im.height)
    fit = im.resize((int(im.width * r), int(im.height * r)), Image.LANCZOS)
    sh = Image.new("RGBA", (fit.width + 60, fit.height + 60), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rectangle([30, 30, fit.width + 30, fit.height + 30], fill=(0, 0, 0, 160))
    sh = sh.filter(ImageFilter.GaussianBlur(18))
    px, py = (cw - fit.width) // 2, (ch - fit.height) // 2 + int(ch * 0.02)
    cover.paste(sh, (px - 30 + 12, py - 30 + 16), sh); cover.paste(fit, (px, py))
    return cover

def vignette():
    yy, xx = np.mgrid[0:H, 0:W]
    v = np.clip((((xx - W / 2) / (W * .62)) ** 2 + ((yy - H / 2) / (H * .62)) ** 2) - 0.35, 0, 1) * 200
    a = np.zeros((H, W, 4), np.uint8); a[..., 3] = v.astype(np.uint8)
    return Image.fromarray(a)
VIG = None

# ---------------------------------------------------------------- shared overlays
def header_img(s):
    im = Image.new("RGBA", (W, 270), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for y in range(270):
        d.line([(0, y), (W, y)], fill=(10, 7, 4, int(190 * (1 - y / 270) ** 1.5)))
    draw_mixed(d, (90, 92), s["head"], 70, FSER, LATB, fill=CREAM, stroke_width=3, stroke_fill=INK)
    d.rectangle([90, 150, 210, 156], fill=RED)
    if s.get("sub"): draw_mixed(d, (90, 196), s["sub"], 38, FR, LAT, fill=(240, 225, 200), stroke_width=2, stroke_fill=INK)
    return im

def caption_img(text):
    tmp = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    lines = wrap(tmp, text, 44, W - 380)[:3]; lh = 66
    h = lh * len(lines) + 44
    im = Image.new("RGBA", (W - 280, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, W - 281, h - 1], radius=22, fill=(0, 0, 0, 155))
    for i, l in enumerate(lines):
        draw_mixed(d, ((W - 280) / 2, 22 + lh * i + lh / 2), l, 44, anchor="m", fill=(255, 255, 255))
    return im

class Particles:
    def __init__(self, n=70, seed=3, color=(255, 230, 190)):
        r = random.Random(seed)
        self.p = [(r.uniform(0, W), r.uniform(0, H), r.uniform(-8, 8), r.uniform(-14, -3), r.uniform(1.5, 4), r.uniform(0, 6.28)) for _ in range(n)]
        self.color = color
    def draw(self, d, t, alpha=110):
        for x, y, vx, vy, s, ph in self.p:
            xx = (x + vx * t + 12 * math.sin(t * .6 + ph)) % W; yy = (y + vy * t) % H
            a = int(alpha * (0.5 + 0.5 * math.sin(t * 1.3 + ph)))
            d.ellipse([xx - s, yy - s, xx + s, yy + s], fill=self.color + (a,))

def arrow(d, pts, color, width=10, head=34, frac=1.0, dash=False):
    """Draw polyline pts revealed up to frac (0..1) with an arrowhead at the tip."""
    if frac <= 0 or len(pts) < 2: return None
    seg = [math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]; L = sum(seg) * frac
    out = [pts[0]]
    for i, s in enumerate(seg):
        if L >= s: out.append(pts[i + 1]); L -= s
        else:
            a = L / s if s else 0
            out.append((pts[i][0] + (pts[i + 1][0] - pts[i][0]) * a, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * a)); break
    if dash:
        for i in range(len(out) - 1):
            (x0, y0), (x1, y1) = out[i], out[i + 1]; n = int(math.dist(out[i], out[i + 1]) // 26) + 1
            for k in range(n):
                if k % 2 == 0:
                    a0, a1 = k / n, min((k + 1) / n, 1)
                    d.line([(x0 + (x1 - x0) * a0, y0 + (y1 - y0) * a0), (x0 + (x1 - x0) * a1, y0 + (y1 - y0) * a1)], fill=color, width=width)
    else:
        d.line(out, fill=color, width=width, joint="curve")
    if head and len(out) >= 2:
        (x0, y0), (x1, y1) = out[-2], out[-1]; ang = math.atan2(y1 - y0, x1 - x0)
        p = [(x1 + head * .6 * math.cos(ang), y1 + head * .6 * math.sin(ang)),
             (x1 + head * math.cos(ang + 2.5), y1 + head * math.sin(ang + 2.5)),
             (x1 + head * math.cos(ang - 2.5), y1 + head * math.sin(ang - 2.5))]
        d.polygon(p, fill=color)
    return out[-1]

# ---------------------------------------------------------------- audio
def split_sents(text): return [s.strip() for s in re.split(r"(?<=[.?!])\s+", text.strip()) if s.strip()]

async def tts(s):
    mp3, js = D + f"audio/{s['id']}.mp3", D + f"audio/{s['id']}.json"
    if os.path.exists(js) and json.load(open(js)).get("key") == s["text"] + RATE: return
    c = edge_tts.Communicate(s["text"], VOICE, rate=RATE, proxy=os.environ.get("HTTPS_PROXY"), boundary="SentenceBoundary")
    sents, audio = [], bytearray()
    async for m in c.stream():
        if m["type"] == "audio": audio += m["data"]
        elif m["type"] == "SentenceBoundary":
            sents.append([m["offset"] / 1e7, (m["offset"] + m["duration"]) / 1e7, m["text"]])
    open(mp3, "wb").write(audio)
    json.dump({"key": s["text"] + RATE, "sents": sents}, open(js, "w"), ensure_ascii=False)


def quiet_point(a, t, win):
    """Sample index of the quietest 40 ms frame within +-win s of time t."""
    hop = int(.01 * SR); fl = int(.04 * SR); lo = max(0, int((t - win) * SR)); hi = min(len(a) - fl, int((t + win) * SR))
    if hi <= lo: return int(t * SR)
    best = min(range(lo, hi, hop), key=lambda i: float(np.mean(a[i:i + fl] ** 2)) + 1e-9 * abs(i - t * SR))
    return best + fl // 2

def resplit(sents, exp, a):
    """The voice service sometimes merges sentences; split merged boundaries by character share, snapped to pauses."""
    out, j = [], 0
    for st, en, tx in sents:
        group, L = [], len(tx.replace(" ", ""))
        while j < len(exp) and (not group or sum(len(g.replace(" ", "")) for g in group) < L * 0.97):
            group.append(exp[j]); j += 1
        tot = sum(len(g) for g in group); c = st
        for k, g in enumerate(group):
            e = en if k == len(group) - 1 else quiet_point(a, c + (en - st) * len(g) / tot, 0.45) / SR
            out.append([c, e, g]); c = e
    while j < len(exp): out.append([out[-1][1], out[-1][1] + .5, exp[j]]); j += 1
    return out

def scene_audio(s):
    """Decode narration, insert quiz pauses, add lead/tail. Returns (wav path, T, sentence list, pause list)."""
    js = json.load(open(D + f"audio/{s['id']}.json")); sents = js["sents"]
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", D + f"audio/{s['id']}.mp3", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"])
    a = np.frombuffer(raw, np.float32).copy()
    exp = split_sents(s["text"])
    if len(exp) != len(sents): sents = resplit(sents, exp, a)
    pauses = s.get("pauses", {}); pieces, out_sents, pause_list = [np.zeros(int(LEAD * SR), np.float32)], [], []
    cur, shift = 0, LEAD
    for k, (st, en, tx) in enumerate(sents):
        out_sents.append([st + shift, en + shift, tx])
        if k in pauses:
            nxt = sents[k + 1][0] if k + 1 < len(sents) else len(a) / SR
            cut = quiet_point(a, (en + nxt) / 2, 0.5); pieces.append(a[cur:cut]); cur = cut
            pt = cut / SR + shift; pause_list.append((pt, pauses[k]))
            pieces.append(np.zeros(int(pauses[k] * SR), np.float32)); shift += pauses[k]
    pieces.append(a[cur:]); pieces.append(np.zeros(int(TAIL * SR), np.float32))
    audio = np.concatenate(pieces); T = len(audio) / SR
    if s["kind"] == "sources": T = max(T, 20.0); audio = np.pad(audio, (0, int(T * SR) - len(audio)))
    wav = D + f"audio/{s['id']}_scene.wav"; sf.write(wav, audio, SR)
    return wav, T, out_sents, pause_list

# ---------------------------------------------------------------- map projection & data
import maps_ep3 as MP
MP.A = sys.modules[__name__]

# ---------------------------------------------------------------- scene renderers
class Ctx:
    def __init__(self, s, T, sents, pauses):
        self.s, self.T, self.sents, self.pauses = s, T, sents, pauses
    def ev(self, k):
        k = min(k, len(self.sents) - 1); return self.sents[k][0]
    def evend(self, k):
        k = min(k, len(self.sents) - 1); return self.sents[k][1]
    def prog(self, k, dur=1.0, delay=0): return ease((self.t - self.ev(k) - delay) / dur) if dur > 0 else float(self.t >= self.ev(k))
    def span(self, k0, k1):
        a, b = self.ev(k0), (self.ev(k1) if k1 < len(self.sents) else self.T - TAIL)
        return ease((self.t - a) / max(b - a, .1))

def make_renderer(s, ctx):
    k = s["kind"]
    header = header_img(s) if k not in ("title", "sources") else None
    caps = [caption_img(tx) for _, _, tx in ctx.sents]
    parts = Particles()
    static = {}
    if k == "title":
        static["bg"] = photo_canvas(s.get("img", SCENES[1]["img"]), S=1.15)
        static["bg"] = ImageEnhance.Brightness(static["bg"].filter(ImageFilter.GaussianBlur(6))).enhance(0.55)
        static["head"] = text_img(s["head"], 104, CREAM, FSER, LATB, 4)
        static["sub"] = text_img(s["sub"], 44, (240, 225, 200), FR, LAT, 2)
    elif k == "photo":
        static["bg"] = photo_canvas(s["img"], s.get("crop"))
    elif k in ("compare", "quiz", "stats", "checklist", "sources", "dots", "quote"):
        static["bg"] = grad_bg()
    elif k == "conditions":
        static["bg"] = ImageEnhance.Brightness(sand_bg()).enhance(0.62)
    elif k == "map":
        static["bg"], static["map"] = MP.base(s["map"])
    elif k == "battle":
        static["bg"] = MP.battle_base(sand_bg())

    def frame(t):
        ctx.t = t
        # ---- background
        if k in ("title", "photo"):
            bg = static["bg"]; S = bg.width / W
            z = (1 + (S - 1) * (t / ctx.T)) if int(s["id"]) % 2 else (S - (S - 1) * (t / ctx.T))
            cw, ch = W * S / z, H * S / z
            box = ((bg.width - cw) / 2, (bg.height - ch) / 2, (bg.width + cw) / 2, (bg.height + ch) / 2)
            fr = bg.resize((W, H), Image.BILINEAR, box=box)
        else:
            fr = static["bg"].copy()
        fr = fr.convert("RGBA") if fr.mode != "RGBA" else fr
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        # ---- kind specific
        R = RENDER[k]; R(fr, ov, d, t, ctx, s, static)
        if k in ("title", "quiz", "stats", "checklist", "dots", "compare"): parts.draw(d, t, 70)
        fr.alpha_composite(ov)
        fr.alpha_composite(VIG)
        if header is not None: paste(fr, header, (0, 0), ease((t - .2) / .8))
        # ---- captions (hidden during pauses)
        in_pause = any(p0 <= t < p0 + pd for p0, pd in ctx.pauses)
        if k != "sources" and not in_pause:
            for i, (st, en, _) in enumerate(ctx.sents):
                nxt = ctx.sents[i + 1][0] if i + 1 < len(ctx.sents) else en + .6
                if st <= t < min(nxt, en + .6) and not any(st < p0 < min(nxt, en + .6) and t >= p0 for p0, _ in ctx.pauses):
                    c = caps[i]; paste(fr, c, ((W - c.width) / 2, H - 46 - c.height)); break
        fr = fr.convert("RGB")
        fa = min(1, t / .5, (ctx.T - t) / .5)
        if fa < 1: fr = Image.blend(Image.new("RGB", (W, H)), fr, max(fa, 0))
        return fr
    return frame

# --- title
def R_title(fr, ov, d, t, ctx, s, st):
    h, sb = st["head"], st["sub"]
    a = ease((t - .4) / 1.2); paste(ov, h, ((W - h.width) / 2, 380 + 40 * (1 - a)), a)
    lw = 360 * ease((t - 1.2) / 1.0); d.rectangle([W / 2 - lw / 2, 560, W / 2 + lw / 2, 567], fill=RED + (255,))
    paste(ov, sb, ((W - sb.width) / 2, 600), ease((t - 1.8) / 1.0))

# --- photo: background only
def R_photo(fr, ov, d, t, ctx, s, st): pass

# --- compare
def R_compare(fr, ov, d, t, ctx, s, st):
    if s["cols"] is None:
        for i, (txt, kk) in enumerate(s["rows"]):
            a = ctx.prog(kk, .7, delay=.3 * (i % 2 if kk == s["rows"][i - 1][1] and i else 0))
            if a <= 0: continue
            y = 380 + i * 130; x = 560 - 60 * (1 - a)
            d.ellipse([x - 70, y - 22, x - 26, y + 22], fill=RED + (int(255 * a),))
            im = text_img(txt, 62, CREAM, FB, LATB, 3, align="l"); paste(ov, im, (x, y - im.height / 2), a)
    else:
        L, Rr = s["cols"]
        for cx, lab, col in ((560, L, GOLD), (1360, Rr, BLUE)):
            im = text_img(lab, 64, col, FSER, LATB, 3); paste(ov, im, (cx - im.width / 2, 300), ease((t - .8) / .8))
        d.line([(W / 2, 360), (W / 2, 900)], fill=(255, 255, 255, int(70 * ease((t - .8) / .8))), width=3)
        for i, ((lt, rt), kk) in enumerate(s["rows"]):
            a1 = ctx.prog(kk, .7); a2 = ctx.prog(kk, .7, delay=1.6)
            y = 440 + i * 140
            if a1 > 0:
                im = text_img(lt, 46, CREAM, FB, LATB, 3, maxw=640); paste(ov, im, (560 - im.width / 2 - 40 * (1 - a1), y - im.height / 2), a1)
            if a2 > 0:
                im = text_img(rt, 46, (210, 230, 255), FB, LATB, 3, maxw=640); paste(ov, im, (1360 - im.width / 2 + 40 * (1 - a2), y - im.height / 2), a2)
                arrow(d, [(W / 2 - 40, y), (W / 2 + 40, y)], (255, 255, 255, int(200 * a2)), 6, 22, a2)

# --- countdown ring for pauses
def countdown(ov, d, t, ctx, cx, cy, r, big=True):
    for p0, pd in ctx.pauses:
        if p0 <= t < p0 + pd:
            left = p0 + pd - t; frac = left / pd
            d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 60), width=14)
            d.arc([cx - r, cy - r, cx + r, cy + r], -90, -90 + 360 * frac, fill=GOLD + (255,), width=14)
            n = str(int(math.ceil(left))).translate(DEV_DIG)
            d.text((cx, cy), n, font=F(FB, int(r * 1.1)), fill=CREAM + (255,), anchor="mm")
            lab = "विचार करा…"; im = text_img(lab, 46, (240, 225, 200), FR, LAT, 2)
            paste(ov, im, (cx - im.width / 2, cy + r + 20))
            return True
    return False

def after_pause(t, ctx):
    return ctx.pauses and t >= ctx.pauses[0][0] + ctx.pauses[0][1]

# --- quiz
def R_quiz(fr, ov, d, t, ctx, s, st):
    q = text_img(s["question"], 66, CREAM, FSER, LATB, 3, maxw=1500)
    aq = ctx.prog(1, .8) if not s.get("thermo") else ctx.prog(1, .8)
    revealed = after_pause(t, ctx)
    qy = 330 if not revealed else 330 - 60 * ease((t - ctx.pauses[0][0] - ctx.pauses[0][1]) / .6)
    paste(ov, q, ((W - q.width) / 2, qy), aq)
    countdown(ov, d, t, ctx, W / 2, 640, 120)
    if revealed:
        tr = t - ctx.pauses[0][0] - ctx.pauses[0][1]; sc = max(ease_back(tr / .7), .01)
        A = text_img(s["answer"], int(200 * sc) + 1, GOLD, FB, LATB, 6)
        paste(ov, A, ((W - A.width) / 2, 560 - A.height / 2 + 30), min(1, tr / .3))
        sub = text_img(s["answer_sub"], 48, (240, 225, 200), FR, LAT, 2); paste(ov, sub, ((W - sub.width) / 2, 720), ease((tr - .6) / .6))
        if s.get("thermo"): thermometer(ov, d, t, ctx, tr)

def thermometer(ov, d, t, ctx, tr):
    x, y0, y1 = 300, 740, 300
    cold = ctx.prog(5, 1.5)
    level = 20 + 30 * ease(tr / 1.8); level = level * (1 - cold) + (-5) * cold
    col = tuple(int(a * (1 - cold) + b * cold) for a, b in zip((220, 50, 30), (90, 170, 255)))
    d.rounded_rectangle([x - 26, y1, x + 26, y0], radius=26, fill=(255, 255, 255, 60), outline=(255, 255, 255, 200), width=4)
    d.ellipse([x - 52, y0 - 30, x + 52, y0 + 74], fill=col + (255,), outline=(255, 255, 255, 200), width=4)
    yy = y0 - 40 - (level + 10) / 60 * (y0 - y1 - 80)
    d.rounded_rectangle([x - 14, yy, x + 14, y0], radius=12, fill=col + (255,))
    for v in range(-10, 51, 10):
        ty = y0 - 40 - (v + 10) / 60 * (y0 - y1 - 80)
        d.line([(x + 34, ty), (x + 56, ty)], fill=(255, 255, 255, 180), width=3)
        d.text((x + 66, ty), (("−" if v < 0 else "") + str(abs(v))).translate(DEV_DIG) + "°", font=F(FB, 30), fill=(255, 255, 255, 200), anchor="lm")
    if ctx.prog(3, .6) > 0:
        im = text_img("= १२२°F", 54, CREAM, FB, LATB, 3); paste(ov, im, (1450, 600), ctx.prog(3, .6))
    if cold > 0:
        im = text_img("हिवाळा: हाडं गोठवणारी थंडी", 48, (190, 225, 255), FB, LATB, 3); paste(ov, im, (W / 2 - im.width / 2, 800), cold)

# --- stats counters
def counter(ov, d, cx, cy, val, label, a, color=GOLD, size=110):
    if a <= 0: return
    n, plus = parse_dev(val)
    txt = val if n is None else dev_num(n * ease(a * 1.0), plus if a >= 1 else "")
    im = text_img(txt, size, color, FB, LATB, 5); paste(ov, im, (cx - im.width / 2, cy - im.height / 2), min(1, a * 3))
    lb = text_img(label, 44, CREAM, FR, LAT, 2, maxw=520); paste(ov, lb, (cx - lb.width / 2, cy + 90), min(1, a * 2))

def R_stats(fr, ov, d, t, ctx, s, st):
    n = len(s["stats"]); xs = [W * (i + 1) / (n + 1) for i in range(n)]
    for (val, label, kk), x in zip(s["stats"], xs):
        same = [j for j, sv in enumerate(s["stats"]) if sv[2] == kk]
        a = ease((t - ctx.ev(kk) - .8 * same.index(s["stats"].index((val, label, kk)))) / 1.6)
        counter(ov, d, x, 520, val, label, a)

# --- conditions
FLIES = [(random.Random(i).uniform(100, 1100), random.Random(i * 7).uniform(300, 880), random.Random(i * 3).uniform(0, 6.28)) for i in range(90)]
def R_conditions(fr, ov, d, t, ctx, s, st):
    for i, (x, y, ph) in enumerate(FLIES):
        if t < ctx.ev(0) + i * .05: continue
        xx = x + 60 * math.sin(t * (2 + i % 5) + ph) + 30 * math.sin(t * 7.3 + i)
        yy = y + 40 * math.cos(t * (1.7 + i % 3) + ph) + 20 * math.sin(t * 9.1 + i)
        d.ellipse([xx - 4, yy - 3, xx + 4, yy + 3], fill=(20, 15, 10, 230))
        wing = 3 + 2 * math.sin(t * 60 + i)
        d.ellipse([xx - 3, yy - 3 - wing, xx + 3, yy - 2], fill=(230, 230, 230, 120))
    tags = [("माश्या", 0, (250, 330)), ("डास", 0, (700, 420)), ("कॉलरा", 2, (380, 640)), ("आमांश", 2, (820, 760))]
    for tx, kk, (x, y) in tags:
        a = ctx.prog(kk, .6, delay=.5 * (tx in ("डास", "आमांश")))
        if a > 0:
            im = text_img(tx, 56, CREAM, FB, LATB, 4); paste(ov, im, (x, y), a)
    (v1, l1, k1), (v2, l2, k2) = s["stats"]
    d.rounded_rectangle([1230, 300, 1800, 900], radius=30, fill=(0, 0, 0, int(140 * ctx.prog(k1, .6))))
    counter(ov, d, 1515, 440, v1, l1, ease((t - ctx.ev(k1)) / 1.6), CREAM, 100)
    counter(ov, d, 1515, 700, v2, l2, ease((t - ctx.ev(k2)) / 1.6), (235, 80, 60), 100)

# --- dots
def R_dots(fr, ov, d, t, ctx, s, st):
    q = text_img(s["question"], 60, CREAM, FSER, LATB, 3, maxw=1500)
    paste(ov, q, ((W - q.width) / 2, 270), ctx.prog(0, .8))
    cols, n = 40, s["total"]; rows = math.ceil(n / cols); gap = 27
    x0, y0 = W / 2 - cols * gap / 2 - 80, 420
    order = list(range(n)); random.Random(5).shuffle(order); hitset_rank = {j: r for r, j in enumerate(order)}
    revealed = after_pause(t, ctx); tr = t - (ctx.pauses[0][0] + ctx.pauses[0][1]) if ctx.pauses else 0
    nhit = int(s["hit"] * ease(tr / 2.5)) if revealed else 0
    a = ctx.prog(0, 1.0)
    for i in range(n):
        r, c = divmod(i, cols); x, y = x0 + c * gap, y0 + r * gap
        hit = hitset_rank[i] < nhit
        col = (225, 70, 50, int(255 * a)) if hit else (240, 225, 200, int(200 * a))
        d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=col)
    if countdown(ov, d, t, ctx, W - 230, 270, 70): pass
    if revealed:
        im = text_img(dev_num(nhit), 120, (235, 80, 60), FB, LATB, 5); paste(ov, im, (1700 - im.width / 2, 560 - im.height / 2), min(1, tr / .4))
        if ctx.prog(3, .6) > 0:
            im2 = text_img("जवळजवळ प्रत्येक तिसरा माणूस", 52, CREAM, FB, LATB, 3); paste(ov, im2, (W / 2 - im2.width / 2, 940 - 120), 0)

# --- checklist
def R_checklist(fr, ov, d, t, ctx, s, st):
    for i, (txt, kk) in enumerate(s["items"]):
        same = [j for j, it in enumerate(s["items"]) if it[1] == kk]
        a = ease((t - ctx.ev(kk) - .9 * same.index(i)) / .6)
        if a <= 0: continue
        y = 330 + i * 125; x = 260
        d.rounded_rectangle([x - 70, y - 30, x - 10, y + 30], radius=10, outline=CREAM + (int(255 * a),), width=5)
        done = ease((t - ctx.ev(kk) - .9 * same.index(i) - .5) / .4)
        if done > 0: d.line([(x - 60, y), (x - 44, y + 18), (x - 16, y - 22)], fill=GOLD + (int(255 * done),), width=8)
        im = text_img(txt, 52, CREAM, FB, LATB, 3, align="l"); paste(ov, im, (x + 20, y - im.height / 2), a)
    for p0, pd in ctx.pauses:
        if p0 <= t < p0 + pd:
            pa = min(1, (t - p0) / .4, (p0 + pd - t) / .4); pulse = .75 + .25 * math.sin((t - p0) * 5)
            d.rounded_rectangle([W / 2 - 520, 380, W / 2 + 520, 760], radius=40, fill=(10, 8, 6, int(225 * pa)))
            cx, cy = W / 2, 520; r = 80 * pulse
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=RED + (int(255 * pa),))
            d.rectangle([cx - 28, cy - 38, cx - 8, cy + 38], fill=(255, 255, 255, int(255 * pa)))
            d.rectangle([cx + 8, cy - 38, cx + 28, cy + 38], fill=(255, 255, 255, int(255 * pa)))
            im = text_img("व्हिडिओ थांबवा आणि आठवण सांगा", 56, CREAM, FB, LATB, 3); paste(ov, im, (W / 2 - im.width / 2, 650), pa)
            bw = 900 * (1 - (t - p0) / pd); d.rectangle([W / 2 - 450, 735, W / 2 - 450 + bw, 745], fill=GOLD + (int(255 * pa),))

# --- sources
def R_sources(fr, ov, d, t, ctx, s, st):
    a = ease((t - .3) / 1.0)
    im = text_img("संदर्भ", 70, CREAM, FSER, LATB, 3); paste(ov, im, ((W - im.width) / 2, 50), a)
    d.rectangle([W / 2 - 80, 150, W / 2 + 80, 156], fill=RED + (int(255 * a),))
    for i, ln in enumerate(SOURCES):
        draw_mixed(d, (100, 215 + i * 66), ln, 31, FR, LAT, fill=(240, 228, 208, int(255 * ease((t - .6 - i * .12) / .6))))

# --- quote cards (episode 3)
def R_quote(fr, ov, d, t, ctx, s, st):
    n = len(s["quotes"])
    for i, (q, who, kk) in enumerate(s["quotes"]):
        a = ctx.prog(kk, .9)
        if a <= 0: continue
        y = 300 + i * 175
        d.rectangle([180, y - 10, 192, y + 150], fill=GOLD + (int(255 * a),))
        im = text_img(q, 46, CREAM, FSER, "/usr/share/fonts/truetype/noto/NotoSerif-Bold.ttf", 2, maxw=1650, align="l")
        paste(ov, im, (230 + 40 * (1 - a), y), a)
        w = text_img("— " + who, 40, (240, 225, 200), FR, LAT, 2, align="l")
        paste(ov, w, (260, y + im.height + 14), ease((t - ctx.ev(kk) - .5) / .8))

RENDER = dict(title=R_title, photo=R_photo, compare=R_compare, quiz=R_quiz, stats=R_stats, conditions=R_conditions,
              dots=R_dots, checklist=R_checklist, sources=R_sources, quote=R_quote, map=MP.render_map, battle=MP.render_battle)

# ---------------------------------------------------------------- build
def build_scene(s):
    global VIG
    if VIG is None: VIG = vignette()
    wav, T, sents, pauses = scene_audio(s)
    ctx = Ctx(s, T, sents, pauses); frame = make_renderer(s, ctx)
    clip = D + f"clips/{s['id']}.mp4"
    p = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-i", wav, "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
                          "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", "-shortest", clip], stdin=subprocess.PIPE)
    n = int(round(T * FPS))
    for i in range(n): p.stdin.write(frame(i / FPS).tobytes())
    p.stdin.close(); p.wait()
    print(f"scene {s['id']} {s['kind']}: {T:.1f}s", flush=True)
    return s["id"], T, pauses

def ticks_and_music(meta, total, out):
    t = np.arange(int(total * SR)) / SR; sig = np.zeros_like(t)
    for f, a in ((73.4, .5), (146.8, .35), (220.0, .22), (293.7, .12), (110.0, .15)):
        sig += a * np.sin(2 * np.pi * f * t + 2 * np.sin(2 * np.pi * 0.07 * t * (f / 73.4)))
    sig *= 0.6 + 0.4 * np.sin(2 * np.pi * t / 11.0) ** 2
    sig = sig / np.abs(sig).max() * np.minimum(1, np.minimum(t / 4, (total - t) / 6)).clip(0, 1) * 0.055
    off = 0
    for sid, T, pauses in meta:
        for p0, pd in pauses:
            for k in range(int(pd)):
                st = int((off + p0 + k) * SR); n = int(.06 * SR); tt = np.arange(n) / SR
                sig[st:st + n] += 0.25 * np.sin(2 * np.pi * 1400 * tt) * np.exp(-tt * 60)
            st = int((off + p0 + pd) * SR); n = int(1.2 * SR); tt = np.arange(n) / SR
            sig[st:st + n] += 0.18 * (np.sin(2 * np.pi * 880 * tt) + .5 * np.sin(2 * np.pi * 1320 * tt)) * np.exp(-tt * 3)
        off += T
    sf.write(out, np.stack([sig, sig], 1).astype(np.float32), SR)

async def prep():
    for s in SCENES: await tts(s)

def stills(spec):
    """spec like 12:0.3,0.5,0.8 -> contact sheet of frames at fractions of the scene."""
    global VIG
    VIG = vignette()
    sid, fr = spec.split(":"); s = next(x for x in SCENES if x["id"] == sid)
    wav, T, sents, pauses = scene_audio(s); ctx = Ctx(s, T, sents, pauses); frame = make_renderer(s, ctx)
    ims = [frame(float(f) * T).resize((640, 360)) for f in fr.split(",")]
    sheet = Image.new("RGB", (640 * min(3, len(ims)), 360 * math.ceil(len(ims) / 3)))
    for i, im in enumerate(ims): sheet.paste(im, ((i % 3) * 640, (i // 3) * 360))
    sheet.save(D + f"frames/still_{sid}.jpg", quality=85); print(sid, f"{T:.1f}s", [round(x[0], 1) for x in sents], pauses)

if __name__ == "__main__":
    only = sys.argv[1:]
    asyncio.run(prep())
    if only and ":" in only[0]:
        for sp in only: stills(sp)
        sys.exit(0)
    todo = [s for s in SCENES if not only or s["id"] in only]
    with Pool(int(os.environ.get("JOBS", 3))) as pool:
        meta = dict((m[0], m) for m in pool.map(build_scene, todo, chunksize=1))
    if only: sys.exit(0)
    order = [meta[s["id"]] for s in SCENES]
    open(D + "clips/list.txt", "w").write("".join(f"file '{D}clips/{s['id']}.mp4'\n" for s in SCENES))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", D + "clips/list.txt", "-c", "copy", D + "clips/joined.mp4"], check=True)
    total = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", D + "clips/joined.mp4"]))
    ticks_and_music(order, total + 1, D + "audio/fx.wav")
    out = "/home/user/voice-assistant/manaji_rao_shinde/manaji_rao_shinde_part3_marathi.mp4"
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", D + "clips/joined.mp4", "-i", D + "audio/fx.wav", "-filter_complex",
                    "[0:a][1:a]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]", "-map", "0:v", "-map", "[a]",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], check=True)
    print("DONE", out, f"{total:.1f}s")
