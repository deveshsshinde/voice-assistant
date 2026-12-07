# Builds the Manaji Rao Shinde tribute video from scenes.py (narration via edge-tts, visuals via PIL + ffmpeg).
import asyncio, os, subprocess, sys, json, textwrap, math
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
import edge_tts
sys.path.insert(0, os.path.dirname(__file__))
from scenes import SCENES, SOURCES

D = "/tmp/claude-0/s/679126140397/scratchpad/"
W, H, FPS = 1920, 1080, 30
VOICE, RATE = "mr-IN-ManoharNeural", "+0%"
FB = "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf"
FR = "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Medium.ttf"
FSER = "/usr/share/fonts/truetype/noto/NotoSerifDevanagari-Bold.ttf"
LEAD, TAIL = 0.5, 0.7
for d in ("audio", "frames", "clips"):
    os.makedirs(D + d, exist_ok=True)

# Crop boxes that remove the phone UI from the user's screenshots (923x2000 originals).
CROPS = {"dfa3a362": (38, 683, 885, 1316), "900349ef": (38, 683, 885, 1316),
         "fc3b6f04": (38, 437, 885, 1562), "03da0c08": (38, 437, 885, 1562)}
FALLBACK = {"lovett.png": "baghdad.jpg", "train.jpg": "map_route.png"}


LATIN_R = "/usr/share/fonts/truetype/noto/NotoSans-Medium.ttf"
def is_dev(ch):
    return "\u0900" <= ch <= "\u097f" or ch in "\u200c\u200d"
def draw_mixed(d, xy, text, devfont, size, **kw):
    """Draw text left-anchored, switching between Devanagari and Latin fonts per run."""
    fd = ImageFont.truetype(devfont, size); fl = ImageFont.truetype(LATIN_R, size)
    runs, cur, curdev = [], "", None
    for ch in text:
        dv = False if ch in "·→“”‘’" else (is_dev(ch) if not (ch.isspace() or ch in ".,:()–-|") else curdev)
        if curdev is None: curdev = dv
        if dv != curdev and cur:
            runs.append((cur, curdev)); cur = ""
        curdev = dv if dv is not None else curdev; cur += ch
    if cur: runs.append((cur, curdev))
    x, y = xy
    for t, dv in runs:
        f = fd if dv else fl
        d.text((x, y), t, font=f, **kw); x += d.textlength(t, font=f)

def load_img(path, crop=None):
    name = os.path.basename(path)
    try:
        im = Image.open(path); im.load()
    except Exception:
        alt = FALLBACK.get(name)
        print("  fallback for", name, "->", alt)
        return load_img(D + "img/" + alt)
    im = im.convert("RGB")
    if crop: return im.crop(crop)
    for k, box in CROPS.items():
        if k in name:
            im = im.crop(box)
    return im

def background(path, crop=None):
    """Image fitted on a blurred, darkened cover of itself, at 2x for Ken Burns."""
    im = load_img(path, crop); S = 2
    cw, ch = W * S, H * S
    cover = im.copy(); r = max(cw / im.width, ch / im.height)
    cover = cover.resize((int(im.width * r) + 2, int(im.height * r) + 2), Image.LANCZOS)
    cover = cover.crop(((cover.width - cw) // 2, (cover.height - ch) // 2, (cover.width - cw) // 2 + cw, (cover.height - ch) // 2 + ch))
    cover = ImageEnhance.Brightness(cover.filter(ImageFilter.GaussianBlur(40))).enhance(0.45)
    r = min(cw / im.width, ch * 0.86 / im.height)
    fit = im.resize((int(im.width * r), int(im.height * r)), Image.LANCZOS)
    cover.paste(fit, ((cw - fit.width) // 2, (ch - fit.height) // 2))
    return cover

def wrap(draw, text, font, maxw):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if draw.textlength(t, font=font) <= maxw: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def heading_png(s, out):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    # top gradient band
    for y in range(260):
        a = int(200 * (1 - y / 260) ** 1.4)
        d.line([(0, y), (W, y)], fill=(12, 8, 4, a))
    fh, fs = ImageFont.truetype(FSER, 72), ImageFont.truetype(FR, 40)
    d.text((90, 50), s["head"], font=fh, fill=(255, 236, 196), stroke_width=3, stroke_fill=(20, 12, 4))
    d.rectangle([90, 168, 90 + 120, 174], fill=(196, 58, 40))
    if s["sub"]:
        draw_mixed(d, (90, 188), s["sub"], FR, 40, fill=(240, 225, 200), stroke_width=2, stroke_fill=(20, 12, 4))
    im.save(out)

def caption_png(text, out):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FB, 46)
    lines = wrap(d, text, f, W - 360)[:3]
    lh = 72; top = H - 70 - lh * len(lines)
    d.rounded_rectangle([140, top - 22, W - 140, H - 50], radius=22, fill=(0, 0, 0, 150))
    for i, ln in enumerate(lines):
        d.text((W // 2, top + i * lh + lh // 2 - 4), ln, font=f, fill=(255, 255, 255), anchor="mm")
    im.save(out)

def sources_png(out):
    im = Image.new("RGB", (W, H), (22, 16, 10)); d = ImageDraw.Draw(im)
    for y in range(H):
        c = int(22 + 18 * (y / H)); d.line([(0, y), (W, y)], fill=(c, int(c * .75), int(c * .5)))
    d.text((W // 2, 90), "संदर्भ", font=ImageFont.truetype(FSER, 64), fill=(255, 236, 196), anchor="mm")
    d.rectangle([W // 2 - 80, 140, W // 2 + 80, 145], fill=(196, 58, 40))
    f = ImageFont.truetype("/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", 31)
    fd = ImageFont.truetype(FR, 31)
    y = 190
    for ln in SOURCES:
        draw_mixed(d, (110, y), ln, FR, 31, fill=(240, 228, 208)); y += 56
    im.save(out)

async def tts(s):
    mp3, js = D + f"audio/{s['id']}.mp3", D + f"audio/{s['id']}.json"
    if os.path.exists(mp3) and os.path.exists(js) and json.load(open(js)).get("text") == s["text"] + RATE:
        return
    c = edge_tts.Communicate(s["text"], VOICE, rate=RATE, proxy=os.environ.get("HTTPS_PROXY"), boundary="SentenceBoundary")
    sents, audio = [], bytearray()
    async for m in c.stream():
        if m["type"] == "audio": audio += m["data"]
        elif m["type"] == "SentenceBoundary":
            sents.append((m["offset"] / 1e7, (m["offset"] + m["duration"]) / 1e7, m["text"]))
    open(mp3, "wb").write(audio)
    json.dump({"text": s["text"] + RATE, "sents": sents}, open(js, "w"), ensure_ascii=False)

def dur(p):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p]))

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: print(r.stderr[-3000:]); sys.exit(1)

def build_scene(i, s):
    sid = s["id"]; clip = D + f"clips/{sid}.mp4"
    mp3 = D + f"audio/{sid}.mp3"; sents = json.load(open(D + f"audio/{sid}.json"))["sents"]
    T = LEAD + dur(mp3) + TAIL
    if s["img"] is None:
        T = max(T, 18.0); bgp = D + f"frames/{sid}_bg.png"; sources_png(bgp)
    else:
        bgp = D + f"frames/{sid}_bg.png"; background(s["img"], s.get("crop")).save(bgp)
    hp = D + f"frames/{sid}_head.png"; heading_png(s, hp) if s["img"] else Image.new("RGBA", (W, H)).save(hp)
    inputs = ["-loop", "1", "-framerate", str(FPS), "-t", f"{T:.2f}", "-i", bgp, "-loop", "1", "-t", f"{T:.2f}", "-i", hp]
    n = int(T * FPS)
    zoom_in = i % 2 == 0
    z = f"'min(1+0.07*on/{n},1.07)'" if zoom_in else f"'max(1.07-0.07*on/{n},1.0)'"
    if s["img"] is None:
        chain = f"[0:v]scale={W}:{H},setsar=1[bg];"
    else:
        chain = (f"[0:v]zoompan=z={z}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps={FPS},setsar=1[bg];")
    chain += f"[1:v]format=rgba,fade=in:st=0.3:d=0.8:alpha=1[hd];[bg][hd]overlay=0:0[v0];"
    last = "v0"
    if s["img"] is not None:
        for k, (a, b, txt) in enumerate(sents):
            cp = D + f"frames/{sid}_c{k}.png"; caption_png(txt, cp)
            inputs += ["-loop", "1", "-t", f"{T:.2f}", "-i", cp]
            nxt = sents[k + 1][0] if k + 1 < len(sents) else b + 0.6
            chain += f"[{last}][{k+2}:v]overlay=0:0:enable='between(t,{LEAD+a:.2f},{LEAD+min(nxt, b+0.6):.2f})'[v{k+1}];"
            last = f"v{k+1}"
    chain += f"[{last}]fade=in:st=0:d=0.6,fade=out:st={T-0.6:.2f}:d=0.6,format=yuv420p[vout]"
    inputs += ["-i", mp3]
    aidx = inputs.count("-i") - 1
    chain += f";[{aidx}:a]adelay={int(LEAD*1000)}|{int(LEAD*1000)},apad,atrim=0:{T:.2f},aresample=48000,aformat=channel_layouts=stereo[aout]"
    run(["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", chain, "-map", "[vout]", "-map", "[aout]",
         "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-r", str(FPS), "-c:a", "aac", "-b:a", "192k", "-t", f"{T:.2f}", clip])
    return clip, T

def drone(T, out):
    sr = 48000; t = np.arange(int(T * sr)) / sr
    sig = np.zeros_like(t)
    for f, a in ((73.4, .5), (146.8, .35), (220.0, .22), (293.7, .12), (110.0, .15)):
        sig += a * np.sin(2 * np.pi * f * t + 2 * np.sin(2 * np.pi * 0.07 * t * (f / 73.4)))
    sig *= 0.6 + 0.4 * np.sin(2 * np.pi * t / 11.0) ** 2
    env = np.minimum(1, np.minimum(t / 4, (T - t) / 6)).clip(0, 1)
    sig = sig / np.abs(sig).max() * env * 0.9
    sf.write(out, np.stack([sig, sig], 1).astype(np.float32), sr)

async def main():
    for s in SCENES:
        await tts(s)
    clips, total = [], 0
    for i, s in enumerate(SCENES):
        c, T = build_scene(i, s); clips.append(c); total += T
        print(f"scene {s['id']}: {T:.1f}s (total {total:.1f}s)", flush=True)
    lst = D + "clips/list.txt"
    open(lst, "w").write("".join(f"file '{c}'\n" for c in clips))
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", D + "clips/joined.mp4"])
    drone(total + 1, D + "audio/drone.wav")
    out = "/home/user/voice-assistant/manaji_rao_shinde_marathi.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-i", D + "clips/joined.mp4", "-i", D + "audio/drone.wav", "-filter_complex",
         "[1:a]volume=0.055[m];[0:a][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5[a]",
         "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out])
    print("DONE", out, f"{dur(out):.1f}s")

asyncio.run(main())
