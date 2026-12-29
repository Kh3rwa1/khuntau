#!/usr/bin/env python3
"""Paint for the people and animals: Nano Banana 3 paintings (design/chars/<kind>-<view>.png) -> public/art/chars.webp.

    python3 -I tools/charart.py

The characters have no UVs: the game projects this picture onto each body from four sides in its rest pose (side,
front, back, top), the same way the guide pictures design/chars/guide-<kind>-<view>.png were rendered (index.html,
`skinArt`). Nano Banana 3 painted over those guides, keeping the outline.

What is stored is not colour but how much lighter or darker each spot is than the body around it (hair strokes,
folds, muscle, the grey of a zebu's hump), so one picture serves every coat and every shirt colour the game gives.
128 = no change. One kind per colour channel: R the bull (and the cow), G the man, B the women. Each channel is a
2x2 grid of 512 px: side, front / back, top (people: their face, from the face painting).
"""
import json, os
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT, CELL = 'design/chars', 'public/art/chars.webp', 512
CHANNEL = {'bull': 0, 'man': 1, 'woman': 2}
# grid position of each view: (column, row from the top)
# fine detail: blur radius it is measured against (px at 1024), clip, exponent
TUNE = {'bull': (8, 0.76, 1.3, 0.95), 'people': (16, 0.7, 1.35, 1.0), 'face': (16, 0.6, 1.45, 1.4)}
GRID = {'side': (0, 0), 'front': (1, 0), 'back': (0, 1), 'top': (1, 1), 'face': (1, 1)}


def magenta(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return ((r + b) / 2 - g) > 60


def box(x, r, axis):
    """Box filter of half-width r along one axis, edges clamped."""
    n = x.shape[axis]; pad = [(0, 0)] * x.ndim; pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(x, pad, mode='edge'), axis=axis, dtype=np.float64)
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis); lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)


def blur(x, r):
    """About a Gaussian of radius r: three box passes each way."""
    if r <= 0: return x
    b = max(1, int(round(r * 0.58)))
    x = x.astype(np.float32)
    for _ in range(3): x = box(box(x, b, 0), b, 1)
    return x


def fill(val, known, steps=60):
    """Spread known values outward into unknown pixels (repeated blur that keeps what is known)."""
    v = np.where(known, val, 0).astype(np.float32); k = known.astype(np.float32)
    for _ in range(steps):
        if k.min() > 0: break
        bv, bk = blur(v, 1.5), blur(k, 1.5)
        m = (k == 0) & (bk > 1e-3)
        v[m] = bv[m] / bk[m]; k[m] = 1
    return v, k > 0


def bbox(m):
    ys, xs = np.nonzero(m)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def eyes(g, gm):
    """0..1, where a person's eyes and brows are. Their eyes and brows are geometry, left unpainted; Nano Banana paints
    big round eyes of its own, which on the skin round the model's slits read as a second pair. Found from the guide's
    eye whites (the only white on a face), sized by the distance between the eyes."""
    S = g.shape[0]
    mn, mx = g.min(-1), g.max(-1)
    white = gm & (mn > 165) & (mx - mn < 45)
    white[int(S * 0.75):] = False
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    c = []
    for half in (xx < S / 2, xx >= S / 2):
        m = white & half
        if m.sum() < 12: return np.zeros((S, S), np.float32)
        c.append((xx[m].mean(), yy[m].mean()))
    dist = abs(c[1][0] - c[0][0])
    out = np.zeros((S, S), np.float32)
    for cx, cy in c:
        e = ((xx - cx) / (0.36 * dist)) ** 2 + ((yy - cy + 0.04 * dist) / (0.34 * dist)) ** 2
        out = np.maximum(out, np.clip((1.25 - e) / 0.5, 0, 1))
    return blur(out, max(1, dist * 0.03))


def detail(kind, view, src=None):
    """The painting, moved onto its guide's outline, as lighter/darker than its surroundings. None if not painted yet."""
    p = os.path.join(SRC, f'{src or kind}-{view}.png')
    if not os.path.exists(p): return None
    gp = os.path.join(SRC, f'guide-{kind}-{view}.png')
    g = np.asarray(Image.open(gp).convert('RGB')).astype(np.float32)
    S = g.shape[0]
    nb = Image.open(p).convert('RGB').resize((S, S), Image.LANCZOS)
    gm = ~magenta(g); nm = ~magenta(np.asarray(nb).astype(np.float32))
    # the painting's outline is close to the guide's but not exact: scale and move its box onto the guide's box
    gx0, gy0, gx1, gy1 = bbox(gm); nx0, ny0, nx1, ny1 = bbox(nm)
    sx, sy = (nx1 - nx0) / (gx1 - gx0), (ny1 - ny0) / (gy1 - gy0)
    al = nb.transform((S, S), Image.AFFINE, (sx, 0, nx0 - gx0 * sx, 0, sy, ny0 - gy0 * sy), Image.BICUBIC)
    a = np.asarray(al).astype(np.float32)
    inside = ~magenta(a)
    core = np.asarray(Image.fromarray(inside.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5))) > 0  # off the pink edge
    L = (0.3 * a[..., 0] + 0.55 * a[..., 1] + 0.15 * a[..., 2]) + 4
    mean = L[core].mean()
    L, known = fill(L, core)
    L[~known] = mean
    # fine detail: against a blur of itself (hair strokes, folds, skin creases)
    k = S / 1024
    # people: a wider band, so a nose, lips and shirt folds come through as shapes, not outlines
    r, c0, c1, ex = TUNE['bull' if kind == 'bull' else 'face' if view == 'face' else 'people']
    hp = L / blur(L, r * k)
    # broad shading (a zebu's grey hump and neck, darker knees): against the whole body's brightness, only a little of
    # it: at full strength the painting's folds and patches read as dirt on the hide (Dulor, 14 Dec: 'wtf is on the skin')
    lo = np.clip(blur(L, 28 * k) / mean, 0.8, 1.1) ** 0.35
    d = np.clip(hp, c0, c1) ** ex * lo
    # where the body is not (and a margin round it, for slightly different outlines and mipmaps): no change
    near = np.asarray(Image.fromarray(gm.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9))) > 0
    d = np.where(near, d, 1.0)
    edge = blur(near.astype(np.float32), 3)
    d = 1 + (d - 1) * edge
    if kind != 'bull': d = 1 + (d - 1) * (1 - eyes(g, gm))
    return Image.fromarray(np.clip(d * 128, 0, 255).astype(np.uint8), 'L').resize((CELL, CELL), Image.LANCZOS)


# The body was modelled anew on 29 Dec (public/cattle.js): these are the folds and muscles it needs, drawn by hand in the rest pose's own
# units (z forward, y up), as lines of relief: a dark crease with the light catching the skin below it. (width px at 2x, depth, points)
BOX = (0.105, -0.006, 1.0623)  # cattle.js + skinAttrs(): middle y, middle z, half size
RELIEF = [
    # loose skin of the neck, falling from the crest into the dewlap
    *[(5, 0.30, [(0.66 - k * 0.055, 0.30 - k * 0.012), (0.63 - k * 0.055, 0.17), (0.60 - k * 0.05, 0.03 - k * 0.022), (0.60 - k * 0.045, -0.07 - k * 0.03)]) for k in range(6)],
    *[(4, 0.22, [(0.50 - k * 0.05, 0.02 - k * 0.02), (0.47 - k * 0.045, -0.09 - k * 0.012), (0.47 - k * 0.04, -0.19)]) for k in range(4)],
    # shoulder blade and the muscle over the point of the shoulder
    (9, 0.34, [(0.05, 0.40), (0.035, 0.24), (0.055, 0.08), (0.10, -0.06), (0.13, -0.13)]),
    (8, 0.26, [(0.30, 0.36), (0.33, 0.22), (0.325, 0.08), (0.28, -0.05)]),
    (7, 0.22, [(0.06, 0.12), (0.14, 0.055), (0.22, 0.03), (0.30, 0.05)]),
    (6, 0.18, [(0.17, 0.35), (0.175, 0.24), (0.19, 0.13)]),
    (7, 0.22, [(0.21, -0.02), (0.20, -0.11), (0.215, -0.20)]),
    # hump: where it sits on the shoulders
    (8, 0.24, [(0.33, 0.46), (0.23, 0.42), (0.12, 0.415), (0.0, 0.435)]),
    # ribs
    *[(8, 0.06, [(-0.06 - k * 0.075, 0.30), (-0.095 - k * 0.075, 0.17), (-0.10 - k * 0.072, 0.03)]) for k in range(5)],
    # flank, hip and the split of the thigh
    (9, 0.32, [(-0.50, 0.34), (-0.545, 0.22), (-0.53, 0.10), (-0.485, 0.0)]),
    (8, 0.24, [(-0.60, 0.36), (-0.66, 0.24), (-0.68, 0.10), (-0.66, -0.03)]),
    (7, 0.22, [(-0.80, 0.26), (-0.79, 0.12), (-0.75, -0.02), (-0.76, -0.12)]),
    (6, 0.18, [(-0.42, 0.02), (-0.30, -0.035), (-0.15, -0.055), (0.0, -0.05)]),
    # tendons of the hocks and forelegs
    (4, 0.24, [(0.225, -0.28), (0.215, -0.36), (0.215, -0.44)]),
    (4, 0.24, [(-0.86, -0.25), (-0.875, -0.34), (-0.865, -0.43)]),
]


def spline(pts, n=24):
    p = np.array([pts[0]] + list(pts) + [pts[-1]], np.float64); out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, n, endpoint=False)[:, None]; a, b, c, d = p[i - 1:i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return np.concatenate(out + [p[-2:-1]])


def relief():
    """1 = no change; the side view's cell at CELL px."""
    S = CELL * 2; yy, xx = np.mgrid[0:S, 0:S].astype(np.float32); d = np.zeros((S, S), np.float32); cy, cz, h = BOX
    for w, k, pts in RELIEF:
        c = spline(pts); u = (0.5 - (c[:, 0] - cz) / (2 * h)) * S; v = (0.5 - (c[:, 1] - cy) / (2 * h)) * S
        best = np.full((S, S), 1e9, np.float32); side = np.zeros((S, S), np.float32); along = np.zeros((S, S), np.float32)
        for i in range(len(u) - 1):
            ex, ey = u[i + 1] - u[i], v[i + 1] - v[i]; l = max(1e-6, ex * ex + ey * ey); t = np.clip(((xx - u[i]) * ex + (yy - v[i]) * ey) / l, 0, 1)
            dx, dy = xx - u[i] - t * ex, yy - v[i] - t * ey; q = dx * dx + dy * dy; m = q < best
            best[m] = q[m]; side[m] = ((dx * ey - dy * ex) / np.sqrt(l))[m]; along[m] = (i + t[m]) / (len(u) - 1)
        fade = np.clip(np.sin(np.pi * np.clip(along, 0, 1)), 0, 1) ** 0.6; r = np.sqrt(best); s = side
        # the crease, and the swell of the skin in front of it (toward the head) that catches the sun
        d += fade * k * (-np.exp(-(r / w) ** 2) + 0.55 * np.exp(-((s - 1.9 * w) / (1.5 * w)) ** 2 - ((r - np.abs(s)) / w) ** 2))
    # short hair lying along the body
    rng = np.random.default_rng(7); g = rng.normal(0, 1, (S, S)).astype(np.float32); g = box(box(g, 7, 1), 1, 0); d += 0.028 * g / g.std()
    im = Image.fromarray(np.clip((1 + np.clip(d, -0.5, 0.4)) * 128, 0, 255).astype(np.uint8), 'L').resize((CELL, CELL), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 128


def build():
    # one grey picture for the bull and the cow. (Until 29 Dec it also held the people's in two other colour channels, for bodies the game no
    # longer has, and the file format let a man's face and hands through onto the bull's hide.)
    out = np.full((CELL * 2, CELL * 2), 128, np.uint8)
    for view in ['side', 'front', 'back', 'top']:
        d = np.asarray(detail('bull', view)).astype(np.float32) / 128
        d = 1 + (d - 1) * 1.35
        if view == 'side': d = d * relief()
        c, r = GRID[view]; out[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = np.clip(d * 128, 0, 255).astype(np.uint8)
    Image.fromarray(out).convert('RGB').save(OUT, 'WEBP', quality=90, method=6)
    print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    build()
