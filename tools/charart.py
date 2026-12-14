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


def build():
    out = np.full((CELL * 2, CELL * 2, 3), 128, np.uint8)
    have = []
    for kind, ch in CHANNEL.items():
        for view in ['side', 'front', 'back', 'top', 'face']:
            if kind == 'bull' and view == 'face': continue
            if kind != 'bull' and view == 'top': continue
            im = detail(kind, view)
            if im is None: continue
            c, r = GRID[view]
            out[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL, ch] = np.asarray(im)
            have.append(f'{kind}-{view}')
    Image.fromarray(out).save(OUT, 'WEBP', quality=88, method=6)
    print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB from', ', '.join(have))


if __name__ == '__main__':
    build()
