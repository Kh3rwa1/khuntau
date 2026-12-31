#!/usr/bin/env python3
"""Turn the Nano Banana images (design/nb/*.jpg) into the game's textures (public/art/nb/*.webp).

    python3 -I tools/nbart.py            # all
    python3 -I tools/nbart.py sky grass   # some

Tiling textures are made seamless (the image is blended with a copy shifted by half its size, so the edges meet);
cut-out images (paddy, leaves) were made on flat magenta: that becomes transparent, the pink fringe is removed and the
transparent pixels take the colour of their nearest leaf, so mipmaps do not bleed pink or black round the edges.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = 'design/nb', 'public/art/nb'


def load(name):
    return Image.open(os.path.join(SRC, name)).convert('RGB')


def seamless(im, size):
    """Square tile with no visible seam: blend the image with itself shifted by half, weighted so each edge comes from
    the shifted copy (whose middle is the original's edge, already continuous across the wrap)."""
    w, h = im.size; s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((size, size), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    b = np.roll(np.roll(a, size // 2, 0), size // 2, 1)
    t = np.abs(np.linspace(-1, 1, size))  # 0 in the middle, 1 at the edges
    wx = np.clip((t - 0.55) / 0.4, 0, 1); wy = wx[:, None]; wx = wx[None, :]
    k = np.maximum(wx, wy)[..., None]
    k = k * k * (3 - 2 * k)
    return Image.fromarray(np.clip(a * (1 - k) + b * k, 0, 255).astype(np.uint8))


def cutout(im, size):
    """Flat magenta background -> alpha. Returns RGBA. Edge pixels mixed with the magenta get the colour of the plant
    next to them (no pink fringe), and stray specks of the plant colour out in the background are dropped."""
    im = im.resize(size, Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mag = np.clip(((r + b) / 2 - g - 30) / 100, 0, 1)  # 0 = plant, 1 = background
    keep = mag < 0.55
    core = mag < 0.12
    dens = lambda m, k: np.asarray(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.BoxBlur(k))).astype(np.float32) / 255
    keep &= dens(keep, 4) > 0.14  # specks: little plant round them
    core &= keep
    # colour: from the core outwards (repeated blur, keeping known pixels)
    a[..., 2] = np.minimum(b, g * 0.92); a[..., 0] = np.minimum(r, np.maximum(g * 1.35, b))  # magenta light reflected on the plant: no pink
    known = core.copy(); col = a * known[..., None]
    for _ in range(40):
        if known.all(): break
        cb = np.asarray(Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).filter(ImageFilter.BoxBlur(1))).astype(np.float32)
        wb = dens(known, 1)
        fill = (~known) & (wb > 0.01)
        col[fill] = cb[fill] / wb[fill][:, None]; known |= fill
    al = keep.astype(np.uint8) * 255
    return Image.fromarray(np.dstack([np.clip(col, 0, 255).astype(np.uint8), al]), 'RGBA')


def tone(im, mean, contrast=1.0):
    """Keep the painting's detail but give it the average colour the game was tuned for (the drawn texture's), so the
    village keeps its greens and golds; contrast scales the detail round that average."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    m = a.reshape(-1, 3).mean(0)
    out = (a - m) * contrast + m
    out = out * (np.array(mean, np.float32) / np.maximum(m, 1))
    res = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    return res if im.mode == 'RGB' else Image.merge('RGBA', (*res.split(), im.getchannel('A')))


def save(im, name, q=82):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, name)
    im.save(p, 'WEBP', quality=q, method=6, exact=True)
    print(f'{p}: {im.size[0]}x{im.size[1]}, {os.path.getsize(p) // 1024} KB')


def sky():
    # the painted sky: warm side on the left. The game mirrors it round the horizon (sun, anti-sun) so it needs no seam.
    im = load('sky.jpg')
    w, h = im.size
    im = im.resize((1024, round(1024 * h / w)), Image.LANCZOS)
    save(im, 'sky.webp', 80)


def grass(): save(tone(seamless(load('grass.jpg'), 512), (112, 130, 64), 0.85), 'grass.webp')  # the drawn grass's green
def thatch(): save(tone(seamless(load('thatch.jpg'), 256), (156, 134, 88), 1.1), 'thatch.webp')  # golden straw, not grey
def hills(): save(tone(seamless(load('hills.jpg'), 512), (86, 110, 64)), 'hills.webp', 70)  # 512 since 31 Dec: you can walk up to them, and at 256 the middle distance was soft


def earth(): save(tone(seamless(load('earth.jpg'), 512), (150, 128, 98), 1.1), 'earth.webp')  # ring, akhra, roads, yards: redrawn under the game's own marks
def tiles(): save(tone(seamless(load('tiles.jpg'), 256), (132, 66, 42), 1.0), 'tiles.webp')  # the drawn clay tiles' red-brown
def floor(): save(tone(seamless(load('floor.jpg'), 512), (118, 96, 68), 1.15), 'floor.webp')  # inside the house: browner than the painting


def plaster():
    # not a colour: how much lighter or darker the hand-smoothed plaster is than its surroundings, grey round 128, laid
    # over the walls' own design (Dulor's photos) with a soft-light blend, so the band, scallops and murals stay as they are
    from PIL import ImageFilter
    L = np.asarray(seamless(load('plaster.jpg'), 512).convert('L')).astype(np.float32)
    big = np.asarray(Image.fromarray(L.astype(np.uint8)).filter(ImageFilter.GaussianBlur(24))).astype(np.float32)
    L = np.asarray(Image.fromarray(L.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)  # the broad hand strokes, not grit
    d = np.clip(128 + (L - big) * 2.2, 40, 216)
    save(Image.fromarray(d.astype(np.uint8)).convert('RGB'), 'plaster.webp', 80)


def fields():
    # ripe paddy on the left half, cut stubble on the right (the plots' UVs pick a half)
    a, b = tone(seamless(load('fieldripe.jpg'), 256), (206, 158, 56)), tone(seamless(load('fieldcut.jpg'), 256), (180, 156, 106))
    im = Image.new('RGB', (512, 256)); im.paste(a, (0, 0)); im.paste(b, (256, 0))
    save(im, 'fields.webp')


def grid(im, i, n=2):
    w, h = im.size; cw, ch = w // n, h // n
    return im.crop(((i % n) * cw, (i // n) * ch, (i % n + 1) * cw, (i // n + 1) * ch))


def stand(cell, size):
    """A plant cut out at full size, thin stems thickened a little so they survive being made small, cropped so its
    foot is the bottom edge and it is centred, then scaled to size x size."""
    c = cutout(cell, cell.size)
    x0, y0, x1, y1 = c.getchannel("A").getbbox(); w, h = c.size; cx = (x0 + x1) // 2; half = max(cx - x0, x1 - cx, (y1 - y0) // 2 + 1)
    box = (cx - half, y1 - 2 * half, cx + half, y1)
    sq = Image.new('RGBA', (2 * half, 2 * half)); sq.paste(c.crop((max(box[0], 0), max(box[1], 0), min(box[2], w), y1)), (max(0, -box[0]), max(0, -box[1])))
    return sq.resize((size, size), Image.LANCZOS)


def paddy():
    # two clumps side by side: the two crossed cards of a tuft each show one (cells chosen in PADDY_CELLS)
    im = load('paddy.jpg'); cells = [int(c) for c in os.environ.get('PADDY_CELLS', '0,1').split(',')]
    out = Image.new('RGBA', (512, 256))
    for k, c in enumerate(cells): out.paste(stand(grid(im, c), 256), (k * 256, 0))
    save(out, 'paddy.webp', 85)


def leaves():
    # the four sprays cut out, then laid overlapping and turned this way and that until the card is full of leaves
    # (a card mostly empty showed the dark canopy ball through it)
    im = load('leaves.jpg'); sprays = []
    for i in range(4):
        c = cutout(grid(im, i), (384, 384)); sprays.append(c.crop(c.getchannel('A').getbbox()))
    out = Image.new('RGBA', (512, 512)); import random; rnd = random.Random(7)
    spots = [(x, y) for y in range(70, 512, 120) for x in range(70 + (y // 120 % 2) * 60, 512, 130)]
    spots = [(x, y) for x, y in spots if (x - 256) ** 2 + (y - 256) ** 2 < 175 ** 2]  # a round cluster: a square card showed its edges
    rnd.shuffle(spots)
    for k, (x, y) in enumerate(spots):
        sp = sprays[k % 4].rotate(rnd.uniform(0, 360), Image.BICUBIC, expand=True)
        f = rnd.uniform(0.55, 0.8); sp = sp.resize((int(sp.width * f), int(sp.height * f)), Image.LANCZOS)
        x0, y0 = x - sp.width // 2, y - sp.height // 2
        # keep inside the card: a leaf cut by the edge shows a straight line
        x0 = min(max(x0, 0), 512 - sp.width); y0 = min(max(y0, 0), 512 - sp.height)
        out.alpha_composite(sp, (x0, y0))
    a = out.getchannel('A').point(lambda v: 255 if v > 110 else 0)
    out.putalpha(a)
    save(out.resize((256, 256), Image.LANCZOS), 'leaves.webp', 85)


def treeline():
    # the far horizon (sal forest, palmyra palms, low hills) painted on magenta: only its band is kept, cut out, for the
    # sky shader to lay along the horizon
    im = load('treeline.jpg'); w, h = im.size
    c = cutout(im, im.size); a = np.asarray(c.getchannel('A'))
    rows = np.where(a.mean(1) > 8)[0]; top = int(rows.min()) - 2
    # the bottom of the band: where the field strip starts (rows that are bright and yellow); keep the trees only
    rgb = np.asarray(im).astype(np.float32); bright = rgb.mean(2).mean(1)
    bot = h - 1
    while bot > top + 20 and bright[bot] > bright[top + (bot - top) // 2] + 25: bot -= 1
    band = c.crop((0, top, w, bot))
    band = band.resize((1024, round(1024 * band.height / w)), Image.LANCZOS)
    save(band, 'treeline.webp', 85)


JOBS = dict(earth=earth, tiles=tiles, floor=floor, plaster=plaster, treeline=treeline, sky=sky, grass=grass, thatch=thatch, hills=hills, fields=fields, paddy=paddy, leaves=leaves)
if __name__ == '__main__':
    for n in sys.argv[1:] or JOBS:
        if all(os.path.exists(os.path.join(SRC, f)) for f in ({'fields': ['fieldripe.jpg', 'fieldcut.jpg']}.get(n) or [n + '.jpg'])):
            JOBS[n]()
        else:
            print('missing source for', n)
