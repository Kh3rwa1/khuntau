#!/usr/bin/env python3
"""Real bark and leaves for the trees: design/real/ -> public/art/nb/bark.webp (512 px, repeats in both directions).

Only light and dark is kept, so each tree keeps its own colour: red = bark, green = a thick layer of scanned leaves
(what shows between the leaf sprays). 128 = no change for the bark. Run: python3 -I tools/realart.py
"""
import random
import numpy as np
from PIL import Image, ImageFilter

S = 512


def wrap_blur(a, r):
    t = Image.fromarray(np.tile(a, (3, 3)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
    n = a.shape[0]
    return np.asarray(t).astype(np.float32)[n:2 * n, n:2 * n]


def bark():
    a = np.asarray(Image.open('design/real/bark.jpg').convert('L').resize((S, S), Image.LANCZOS)).astype(np.float32)
    d = a / np.maximum(wrap_blur(a, 40), 20)  # moss and light patches out, the ridges stay
    return np.clip(128 * (1 + (d - 1) * 1.25), 0, 255)


def leaves():
    src = Image.open('design/real/leafset024.webp').convert('RGBA')
    n, c = 3, src.width // 3
    cut = []
    for j in range(n):
        for i in range(n):
            t = src.crop((i * c, j * c, i * c + c, j * c + c)); box = t.getchannel('A').point(lambda v: 255 * (v > 40)).getbbox()
            if box: cut.append(t.crop(box))
    rnd = random.Random(7)
    out = Image.new('RGBA', (S, S), (10, 10, 10, 255))
    N = 760
    for k in range(N):  # the deepest first and darkest, the top ones in full light
        t = rnd.choice(cut); h = rnd.randint(46, 70); t = t.resize((max(1, t.width * h // t.height), h), Image.LANCZOS)
        t = t.rotate(rnd.uniform(0, 360), expand=True, resample=Image.BICUBIC)
        r, g, b, al = t.split(); v = np.asarray(g).astype(np.float32); v = v / max(1, v[np.asarray(al) > 128].mean())
        lit = (0.10 + 0.52 * (k / N) ** 1.6) * rnd.uniform(0.7, 1.3)
        v = Image.fromarray(np.clip(v * lit * 255, 0, 255).astype(np.uint8)); t = Image.merge('RGBA', (v, v, v, al))
        x, y = rnd.randrange(S), rnd.randrange(S)
        sh = Image.new('L', (t.width + 16, t.height + 16)); sh.paste(al, (8, 8)); sh = sh.filter(ImageFilter.GaussianBlur(4)).point(lambda q: int(q * 0.75))
        dark = Image.new('RGBA', sh.size, (4, 4, 4, 255)); dark.putalpha(sh)  # its shadow on the leaves under it
        for dx in (-S, 0):
            for dy in (-S, 0):
                paste(out, dark, x + dx - 5, y + dy - 3); paste(out, t, x + dx, y + dy)
    return np.asarray(out.getchannel('R')).astype(np.float32)


def paste(out, t, x, y):
    l, u = max(0, -x), max(0, -y); r, d = min(t.width, S - x), min(t.height, S - y)
    if r > l and d > u: out.alpha_composite(t.crop((l, u, r, d)), (x + l, y + u))


if __name__ == '__main__':
    b, g = bark(), leaves()
    print('bark mean', b.mean().round(1), 'leaves mean', g.mean().round(1))
    Image.fromarray(np.dstack([b, g, (b + g) / 2]).astype(np.uint8)).save('public/art/nb/bark.webp', quality=82, method=6)
