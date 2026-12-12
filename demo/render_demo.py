"""Render the PaperMind demo video: screen recording + ElevenLabs narration +
spotlight boxes, arrows, callouts, captions, title and outro cards.

usage: python render_demo.py <ffmpeg.exe> <recording.mp4> <narration.wav> <logo_frame.png> <out.mp4>
"""
import subprocess, sys, wave, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FF, SRC, WAV, LOGO_FRAME, OUT = sys.argv[1:6]
FPS = 30
W, H = 1920, 1080
SRC_W, SRC_H = 1906, 858
S = 1840 / SRC_W                       # recording scale
VW, VH = 1840, round(SRC_H * S)        # 1840 x 828
VX, VY = 40, 74
ORANGE = (240, 106, 29)
BG = (14, 15, 19)

FONT = "C:/Windows/Fonts/"
def font(name, size): return ImageFont.truetype(FONT + name, size)
F_CAP = font("segoeui.ttf", 34)
F_LABEL = font("seguisb.ttf", 27)
F_HEAD = font("seguisb.ttf", 26)
F_HEAD_B = font("segoeuib.ttf", 28)
F_SMALL = font("segoeui.ttf", 22)

# ---------------------------------------------------------------- narration
TEXT = [
    "Meet PaperMind: chat with your documents, with every answer cited.",
    "It starts with a secure, JWT-based sign-in, and every user's data stays isolated.",
    "From the workspace, I upload two PDFs. Duplicates are rejected before a single embedding is paid for.",
    "Indexing runs in the background. Each file is parsed, chunked, and embedded into pgvector, with live status.",
    "I scope the chat to the lecture notes and ask for a summary. It streams in, labelled \"From your documents\", with five sources.",
    "On the second document, I ask: what is PeaceCore? Again, it answers only from that file, with citations and timing.",
    "The chunk inspector shows every indexed chunk, with its page number.",
    "PaperMind: grounded answers you can verify.",
]
LEAD, TAIL = 0.35, 0.45
MIN_SPEED, MAX_SPEED = 0.6, 8.0       # never slow the recording below 0.6x

def silences(min_d):
    out = subprocess.run([FF, "-hide_banner", "-i", WAV, "-af", f"silencedetect=noise=-38dB:d={min_d}",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    import re
    st = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", out)]
    en = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", out)]
    return list(zip(st, en))

with wave.open(WAV) as _wf: WAV_LEN = _wf.getnframes() / _wf.getframerate()
_long = [g for g in silences(1.0) if g[0] > 0.3 and g[1] < WAV_LEN - 0.05]
_bounds = [0.0] + [x for g in _long for x in g] + [WAV_LEN]
AUDIO = [(_bounds[k], _bounds[k + 1]) for k in range(0, len(_bounds), 2)]
assert len(AUDIO) == len(TEXT), f"found {len(AUDIO)} spoken sections, expected {len(TEXT)}: {AUDIO}"
PAUSES = [g for g in silences(0.15) if g[1] - g[0] < 1.0]
print("sections", [(round(x, 2), round(y, 2)) for x, y in AUDIO])

def word_times(i):
    """[(word, start_s_within_segment)] - pauses snapped to punctuation, words interpolated by length."""
    a, b = AUDIO[i]
    words = TEXT[i].split()
    pos, c = [], 0
    for w in words:
        pos.append((c, c + len(w))); c += len(w) + 1
    total = c - 1
    est = lambda ch: (b - a) * ch / total
    punct = [k for k, w in enumerate(words[:-1]) if w.rstrip('"')[-1] in ',.:?;']
    anchors, used = [(0, 0.0)], -1
    for ps, pe in PAUSES:
        if not (a < ps < b): continue
        cand = [k for k in punct if k > used]
        if not cand: break
        k = min(cand, key=lambda k: abs(est(pos[k][1]) - (ps - a)))
        if abs(est(pos[k][1]) - (ps - a)) > 1.6: continue
        used = k
        anchors += [(pos[k][1], ps - a), (pos[k + 1][0], pe - a)]
    anchors.append((total, b - a))
    xs, ys = zip(*anchors)
    return [(w, float(np.interp(p0, xs, ys))) for w, (p0, _) in zip(words, pos)]

WT = [word_times(i) for i in range(len(TEXT))]

def cue(i, word):
    for w, t in WT[i]:
        if w.strip(',.:?;"').lower().startswith(word.lower()):
            return LEAD + t
    raise KeyError((i, word))

# ---------------------------------------------------------------- scenes
# overlays: (cue word, element visible from, visible until (src s), rect in recording px, label, label anchor)
SCENES = [
    dict(kind="title"),
    dict(kind="rec", title="Secure sign-in", win=(2.0, 10.3), ov=[
        ("secure", 0.0, 10.0, (677, 318, 1235, 736), "JWT auth · per-user isolation", (250, 330)),
    ]),
    dict(kind="rec", title="Uploading documents", win=(10.3, 20.2), ov=[
        ("workspace", 10.35, 11.9, (1600, 8, 1734, 62), "Upload", (1330, 150)),
        ("pdfs", 18.8, 19.6, (658, 509, 1249, 671), "2 PDFs selected", (300, 420)),
        ("duplicates", 19.3, 20.2, (658, 509, 1249, 671), "Duplicate check before embedding", (330, 420)),
    ]),
    dict(kind="rec", title="Background indexing", win=(20.2, 34.2), ov=[
        ("background", 20.6, 28.9, (8, 360, 314, 540), "Queued instantly, indexing in background", (560, 300)),
        ("embedded", 29.4, 34.2, (1492, 156, 1858, 392), "Chunks counted as they're embedded", (930, 470)),
        ("live", 29.6, 33.0, (12, 456, 310, 534), "Live status: Indexed", (420, 640)),
    ]),
    dict(kind="rec", title="Ask one document", win=(34.2, 53.0), ov=[
        ("scope", 34.9, 53.0, (8, 494, 314, 582), "Scope to the lecture notes", (440, 650)),
        ("summary", 38.6, 41.0, (384, 713, 1422, 790), '"Summarize these notes?"', (900, 620)),
        ("streams", 46.5, 51.5, (440, 332, 1242, 662), "Streams token by token", (1290, 700)),
        ("labelled", 52.4, 53.0, (434, 576, 804, 644), "From your documents · 5 sources", (960, 690)),
    ]),
    dict(kind="rec", title="Second document", win=(53.0, 73.4), ov=[
        ("second", 53.5, 73.4, (8, 404, 314, 492), "PeaceCore-Overview.pdf", (520, 300)),
        ("what", 57.2, 58.9, (384, 713, 1422, 790), '"What is PeaceCore?"', (900, 620)),
        ("only", 60.0, 73.4, (368, 282, 742, 316), "Answers from this file only", (830, 400)),
        ("citations", 72.0, 73.4, (434, 576, 804, 644), "5 sources · 7.7 s response", (940, 690)),
    ]),
    dict(kind="rec", title="Chunk inspector", win=(73.4, 79.5), ov=[
        ("inspector", 74.6, 79.0, (626, 196, 734, 248), "Chunks tab", (860, 120)),
        ("every", 75.0, 79.0, (384, 286, 684, 328), "8 / 8 vector chunks", (880, 305)),
        ("page", 76.8, 78.8, (386, 498, 1412, 692), "Page number on every chunk", (1000, 760)),
    ]),
    dict(kind="outro"),
]
REC_IDX = [i for i, s in enumerate(SCENES) if s["kind"] == "rec"]
assert len(SCENES) == len(TEXT)

durs = [(b - a) + LEAD + TAIL for a, b in AUDIO]
durs[0] += 0.3; durs[-1] += 2.0
starts = list(np.cumsum([0] + durs[:-1]))
TOTAL = sum(durs)
NFRAMES = int(math.ceil(TOTAL * FPS))
print(f"total {TOTAL:.1f}s, {NFRAMES} frames")

# cue -> shown interval; warp keyframes (local_t, src_t) with speed kept within [MIN_SPEED, MAX_SPEED]
for i, sc in enumerate(SCENES):
    if sc["kind"] != "rec": continue
    a, b = sc["win"]; dur = durs[i]
    ons = [cue(i, o[0]) - 0.1 for o in sc["ov"]]
    sc["shown"] = [(on, ons[k + 1] if k + 1 < len(ons) else dur, o[3], o[4], o[5], o[2])
                   for k, (on, o) in enumerate(zip(ons, sc["ov"]))]
    kf = [(0.0, a)]
    for on, o in zip(ons, sc["ov"]):
        t = on + 0.1; tp, sp = kf[-1]; dt = t - tp
        if dt <= 0.05: continue
        lo, hi = max(o[1], sp + MIN_SPEED * dt), min(o[2], sp + MAX_SPEED * dt)
        v = min(max(o[1], sp + dt), hi) if lo <= hi else lo
        if lo > hi: print(f"  ! {sc['title']}: cue '{o[0]}' can't fully fit (lo {lo:.2f} > hi {hi:.2f})")
        kf.append((t, max(v, lo)))
    tp, sp = kf[-1]; dt = dur - tp
    kf.append((dur, min(max(b, sp + MIN_SPEED * dt), sp + MAX_SPEED * dt, 88.2)))
    sc["kf"] = kf
    print(sc["title"], " | ".join(f"{o[0]}@{on:.2f}" for o, on in zip(sc["ov"], ons)),
          "| speeds", [round((kf[j + 1][1] - kf[j][1]) / (kf[j + 1][0] - kf[j][0]), 2) for j in range(len(kf) - 1)])

# ---------------------------------------------------------------- audio
with wave.open(WAV) as wf:
    sr = wf.getframerate()
    pcm = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32)
out_audio = np.zeros(int((TOTAL + 1) * sr), dtype=np.float32)
for (a, b), st in zip(AUDIO, starts):
    a2, b2 = max(0, a - 0.06), min(len(pcm) / sr, b + 0.12)
    clip = pcm[int(a2 * sr):int(b2 * sr)].copy()
    f = int(0.03 * sr); clip[:f] *= np.linspace(0, 1, f); clip[-f:] *= np.linspace(1, 0, f)
    o = int((st + LEAD - (a - a2)) * sr)
    out_audio[o:o + len(clip)] += clip
AUDIO_OUT = OUT.replace(".mp4", "_voice.wav")
with wave.open(AUDIO_OUT, "wb") as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
    wf.writeframes(np.clip(out_audio, -32768, 32767).astype(np.int16).tobytes())

# ---------------------------------------------------------------- static art
def radial_bg(cx, cy, r, color=(240, 106, 29), strength=0.32):
    y, x = np.mgrid[0:H, 0:W]
    d = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / r
    g = np.clip(1 - d, 0, 1) ** 2 * strength
    base = np.array(BG, np.float32)
    img = base + (np.array(color, np.float32) - base) * g[..., None]
    return Image.fromarray(img.astype(np.uint8))

BG_MAIN = radial_bg(W * 0.5, -200, 1400, strength=0.16)
BG_CARD = radial_bg(W * 0.5, H * 0.42, 900, strength=0.38)

logo = Image.open(LOGO_FRAME).convert("RGB").crop((808, 120, 874, 186))
mask = Image.new("L", logo.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, 65, 65), 16, fill=255)
def logo_at(size):
    return logo.resize((size, size), Image.LANCZOS), mask.resize((size, size), Image.LANCZOS)

# shadowed, rounded frame for the recording
rec_mask = Image.new("L", (VW, VH), 0)
ImageDraw.Draw(rec_mask).rounded_rectangle((0, 0, VW - 1, VH - 1), 18, fill=255)
shadow = Image.new("L", (W, H), 0)
ImageDraw.Draw(shadow).rounded_rectangle((VX, VY + 10, VX + VW, VY + VH + 10), 22, fill=170)
shadow = shadow.filter(ImageFilter.GaussianBlur(22))
BG_REC = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), BG_MAIN, shadow)

def text_w(d, t, f): return d.textlength(t, font=f)

def wrap(d, text, f, maxw):
    words, lines, cur = text.split(), [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if text_w(d, t, f) <= maxw: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def sentences(text):
    out, cur = [], ""
    for ch in text:
        cur += ch
        if ch in ".?!" and len(cur.strip()) > 12: out.append(cur.strip()); cur = ""
    if cur.strip(): out.append(cur.strip())
    return out

def caption_for(i, t_local):
    """Sentence currently being spoken in scene i (from aligned word times)."""
    a, b = AUDIO[i]
    sp = t_local - LEAD
    if sp < -0.2 or sp > (b - a) + 0.4: return None
    sents, k, cur = [], 0, None
    for snt in sentences(TEXT[i]):
        sents.append((WT[i][k][1], snt)); k += len(snt.split())
    for st, snt in sents:
        if sp >= st - 0.15: cur = snt
    return cur or sents[0][1]

def ease(x): x = max(0, min(1, x)); return x * x * (3 - 2 * x)

# ---------------------------------------------------------------- drawing
def draw_arrow(d, p0, p1, color, w=5, head=18):
    d.line([p0, p1], fill=color, width=w)
    ang = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    pts = [p1, (p1[0] - head * math.cos(ang - 0.45), p1[1] - head * math.sin(ang - 0.45)),
           (p1[0] - head * math.cos(ang + 0.45), p1[1] - head * math.sin(ang + 0.45))]
    d.polygon(pts, fill=color)

def nearest_on_rect(r, p, pad=8):
    x0, y0, x1, y1 = r[0] - pad, r[1] - pad, r[2] + pad, r[3] + pad
    return (min(max(p[0], x0), x1), min(max(p[1], y0), y1))

def overlay_layer(active):
    """active: list of (alpha 0..1, rect_px, label, anchor_px) in recording-frame coords."""
    layer = Image.new("RGBA", (VW, VH), (0, 0, 0, 0))
    if not active: return layer
    dim_a = max(a for a, *_ in active)
    dim = Image.new("L", (VW, VH), int(125 * dim_a))
    dd = ImageDraw.Draw(dim)
    for a, r, *_ in active:
        dd.rounded_rectangle(r, 12, fill=int(125 * dim_a * (1 - a)))
    layer.putalpha(dim)
    d = ImageDraw.Draw(layer)
    for a, r, label, anc in active:
        col = ORANGE + (int(255 * a),)
        d.rounded_rectangle((r[0] - 5, r[1] - 5, r[2] + 5, r[3] + 5), 14, outline=col, width=5)
        if label:
            tw = text_w(d, label, F_LABEL)
            bx0, by0 = anc[0] - tw / 2 - 20, anc[1] - 24
            bx1, by1 = anc[0] + tw / 2 + 20, anc[1] + 24
            bx0, bx1 = (bx0 - min(0, bx0 - 10), bx1 - min(0, bx0 - 10))
            if bx1 > VW - 10: bx0, bx1 = bx0 - (bx1 - VW + 10), VW - 10
            cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
            tgt = nearest_on_rect(r, (cx, cy))
            src = nearest_on_rect((bx0, by0, bx1, by1), tgt, pad=2)
            if math.dist(src, tgt) > 30:
                draw_arrow(d, src, tgt, col)
            d.rounded_rectangle((bx0, by0, bx1, by1), 24, fill=col)
            d.text((cx, cy - 1), label, font=F_LABEL, fill=(255, 255, 255, int(255 * a)), anchor="mm")
    return layer

def draw_header(img, i, t_global):
    d = ImageDraw.Draw(img)
    lg, lm = logo_at(40); img.paste(lg, (VX, 17), lm)
    d.text((VX + 54, 37), "PaperMind", font=F_HEAD_B, fill=(245, 245, 245), anchor="lm")
    n = REC_IDX.index(i) + 1
    tag = f"{n:02d} / {len(REC_IDX):02d}"
    title = SCENES[i]["title"]
    tw = text_w(d, title, F_HEAD); gw = text_w(d, tag, F_SMALL)
    x1 = VX + VW
    d.text((x1, 37), title, font=F_HEAD, fill=(245, 245, 245), anchor="rm")
    d.rounded_rectangle((x1 - tw - gw - 46, 20, x1 - tw - 16, 54), 17, fill=ORANGE)
    d.text((x1 - tw - 31 - gw / 2, 37), tag, font=F_SMALL, fill=(255, 255, 255), anchor="mm")
    # overall progress
    d.rectangle((0, 0, W, 4), fill=(40, 42, 50))
    d.rectangle((0, 0, int(W * t_global / TOTAL), 4), fill=ORANGE)

def draw_caption(img, text):
    if not text: return
    d = ImageDraw.Draw(img)
    lines = wrap(d, text, F_CAP, 1500)[:2]
    y = VY + VH + 26 + (0 if len(lines) == 2 else 22)
    for ln in lines:
        d.text((W / 2, y), ln, font=F_CAP, fill=(236, 236, 240), anchor="mt")
        y += 46

def chip_row(d, y, items, f=F_SMALL):
    widths = [text_w(d, t, f) + 36 for t in items]
    x = W / 2 - (sum(widths) + 14 * (len(items) - 1)) / 2
    for t, w in zip(items, widths):
        d.rounded_rectangle((x, y, x + w, y + 42), 21, outline=(240, 106, 29), width=2, fill=(30, 24, 22))
        d.text((x + w / 2, y + 21), t, font=f, fill=(250, 220, 200), anchor="mm")
        x += w + 14

F_BIG = font("segoeuib.ttf", 120)
F_TAG = font("segoeui.ttf", 40)

def card(kind, t, dur):
    img = BG_CARD.copy()
    d = ImageDraw.Draw(img)
    a = ease(t / 0.8)
    yoff = int((1 - a) * 30)
    lg, lm = logo_at(150)
    if kind == "title":
        img.paste(lg, (W // 2 - 75, 230 + yoff), lm)
        d.text((W / 2, 470 + yoff), "PaperMind", font=F_BIG, fill=(255, 255, 255), anchor="mm")
        d.text((W / 2, 575 + yoff), "Chat with your documents. Every answer cited.", font=F_TAG,
               fill=(205, 205, 212), anchor="mm")
        if t > 1.0:
            chip_row(d, 660, ["RAG", "Semantic search", "Streaming answers", "Per-user isolation"])
    else:
        img.paste(lg, (W // 2 - 75, 200 + yoff), lm)
        d.text((W / 2, 440 + yoff), "PaperMind", font=F_BIG, fill=(255, 255, 255), anchor="mm")
        d.text((W / 2, 545 + yoff), "Grounded answers you can verify.", font=F_TAG,
               fill=(205, 205, 212), anchor="mm")
        if t > 0.8:
            chip_row(d, 630, ["Spring Boot 4", "Spring AI", "PostgreSQL + pgvector", "OpenAI", "React 19"])
    cap = caption_for(0 if kind == "title" else len(SCENES) - 1, t)
    draw_caption(img, cap)
    # fades
    fade = min(ease(t / 0.6), ease((dur - t) / 0.5) if kind == "outro" else 1.0)
    if kind == "title": fade = min(fade, ease((dur - t) / 0.35))
    if fade < 1: img = Image.blend(Image.new("RGB", (W, H), (0, 0, 0)), img, fade)
    return img

# ---------------------------------------------------------------- source reader
class Reader:
    def __init__(self):
        self.p = subprocess.Popen([FF, "-v", "error", "-i", SRC, "-vf", f"fps={FPS},scale={VW}:{VH}:flags=lanczos",
                                   "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        self.idx, self.frame = -1, None
    def get(self, t):
        want = int(round(t * FPS))
        while self.idx < want:
            buf = self.p.stdout.read(VW * VH * 3)
            if len(buf) < VW * VH * 3: break
            self.frame = Image.frombuffer("RGB", (VW, VH), buf); self.idx += 1
        return self.frame

reader = Reader()
enc = subprocess.Popen([FF, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                        "-r", str(FPS), "-i", "-", "-i", AUDIO_OUT, "-c:v", "libx264", "-preset", "medium",
                        "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest",
                        "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)

first_on = {}
for fi in range(NFRAMES):
    t = fi / FPS
    i = max(k for k in range(len(starts)) if starts[k] <= t + 1e-9)
    tl, dur = t - starts[i], durs[i]
    sc = SCENES[i]
    if sc["kind"] in ("title", "outro"):
        img = card(sc["kind"], tl, dur)
    else:
        a, b = sc["win"]
        xs, ys = zip(*sc["kf"])
        src_t = float(np.interp(tl, xs, ys))
        frame = reader.get(src_t).copy()
        active = []
        for k, (on, off, r, label, anc, vis_to) in enumerate(sc["shown"]):
            if on <= tl < off and src_t <= vis_to + 0.25:
                first_on.setdefault((i, k), t)
                al = ease((t - first_on[(i, k)]) / 0.3)
                active.append((al, tuple(v * S for v in r), label, (anc[0] * S, anc[1] * S)))
        if active:
            frame = Image.alpha_composite(frame.convert("RGBA"), overlay_layer(active)).convert("RGB")
        img = BG_REC.copy()
        img.paste(frame, (VX, VY), rec_mask)
        draw_header(img, i, t)
        draw_caption(img, caption_for(i, tl))
        # fast-forward badge while the recording runs well above real time
        j = max(k for k in range(len(xs) - 1) if xs[k] <= tl + 1e-9) if tl < xs[-1] else len(xs) - 2
        spd = (ys[j + 1] - ys[j]) / max(1e-6, xs[j + 1] - xs[j])
        if spd > 2.5:
            d = ImageDraw.Draw(img)
            txt = f"FAST-FORWARD  {round(spd)}x"
            tw = text_w(d, txt, F_SMALL)
            x1, y0 = VX + VW - 20, VY + VH - 64
            d.rounded_rectangle((x1 - tw - 36, y0, x1, y0 + 42), 21, fill=(20, 20, 24))
            d.text((x1 - tw / 2 - 18, y0 + 21), txt, font=F_SMALL, fill=(255, 255, 255), anchor="mm")
        # quick dip in from the title card / out to the outro
        if i == REC_IDX[0] and tl < 0.4: img = Image.blend(Image.new("RGB", (W, H)), img, ease(tl / 0.4))
        if i == REC_IDX[-1] and dur - tl < 0.4: img = Image.blend(Image.new("RGB", (W, H)), img, ease((dur - tl) / 0.4))
    enc.stdin.write(img.tobytes())
    if fi % 300 == 0: print(f"frame {fi}/{NFRAMES}", flush=True)

enc.stdin.close(); enc.wait(); reader.p.kill()
print("done", OUT)
