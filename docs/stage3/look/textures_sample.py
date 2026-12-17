"""Sample of redrawn block textures (spec section 23: a style sheet before producing the rest).
Crisp 1-2 pixel clusters in 4 to 6 tones, like Minecraft's own blocks, instead of soft noise. Writes:
  tex-compare.png  old and new side by side, each also tiled 3x3 to show the seams
  atlas-v2.png     the game's atlas with the sample tiles swapped in (for an in-game look)
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw

OUT = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(OUT, '..', '..', '..'))
sys.path.insert(0, ROOT + '/tools')
from art import textures as T  # noqa: E402
from art.textures import S, hx, ramp, tint_ramp, tnoise, white, quant, paint, rgba  # noqa: E402

GRASS = tint_ramp(T.GRASS_TINT, [0.47, 0.56, 0.65, 0.74, 0.84, 0.95])
FOL = tint_ramp(T.FOLIAGE_TINT, [0.42, 0.55, 0.68, 0.82, 0.97])
DIRT = ramp('4f3524', '5f4130', '6f4d36', '7d583e', '8c6547', '9a7254')
STONE = ramp('4f5258', '626469', '6f7074', '7a7b7d', '858584', '919089', 'a09e98')
SAND = ramp('c9b37e', 'd4bf8a', 'dcc894', 'e3d09d', 'eadaa9', 'b09a68')
SNOW = ramp('dfe8ef', 'e9f0f5', 'f2f6f9', 'fbfdfe', 'cfdbe5')
BARK = ramp('3f2f1d', '4e3a23', '5d462a', '6b5232', '7a5f3a')
PLANK = ramp('6e5233', '7f6038', '8f6e42', '9e7b4a', 'ad8a55', '5a4229')


def crisp(seed, a=0.62):
    """Mostly per-pixel noise with a little 2-pixel structure: crunchy, not smudgy."""
    return a * white(seed) + (1 - a) * tnoise(2, 2, seed + 1)


def grass_top(seed=1):
    idx = quant(crisp(seed), [5, 12, 22, 28, 21, 12])
    r = np.random.default_rng(seed + 3)
    for _ in range(22):                                  # blade tips: a light pixel over a dark one
        y, x = int(r.integers(S)), int(r.integers(S))
        idx[y, x] = 5
        idx[(y + 1) % S, x] = min(idx[(y + 1) % S, x], 1)
    return rgba(paint(idx, GRASS))


def dirt(seed=11):
    idx = quant(crisp(seed, 0.55), [6, 16, 32, 26, 14, 6])
    r = np.random.default_rng(seed + 4)
    for _ in range(6):                                   # dark clods
        y, x = int(r.integers(S)), int(r.integers(S))
        idx[y, x] = 0
        if r.random() < 0.6:
            idx[y, (x + 1) % S] = 0
    rgb = paint(idx, DIRT)
    for _ in range(5):                                   # small light pebbles with a shadow
        y, x = int(r.integers(S)), int(r.integers(S))
        rgb[y, x] = hx('a98a68')
        rgb[y, (x + 1) % S] = hx('987a5a')
        rgb[(y + 1) % S, x] = DIRT[0]
        rgb[(y + 1) % S, (x + 1) % S] = DIRT[1]
    return rgba(rgb)


def grass_side(seed=21):
    rgb = dirt(seed + 5)[..., :3].copy()
    r = np.random.default_rng(seed)
    lens = np.full(S, 3)
    for x in range(S):
        lens[x] += int(r.integers(0, 2))
    for x in r.choice(S, size=4, replace=False):         # a few drips
        lens[x] += int(r.integers(2, 4))
    g = quant(crisp(seed + 2), [10, 22, 30, 24, 14])
    for x in range(S):
        L = int(min(lens[x], 7))
        for y in range(L):
            rgb[y, x] = GRASS[min(g[y, x] + 1, 5)] if y < L - 1 else GRASS[0]
        rgb[L, x] = rgb[L, x] * 0.74                     # shade under the overhang
    return rgba(rgb)


def stone(seed=12):
    idx = quant(crisp(seed, 0.5), [12, 30, 34, 24]) + 2
    r = np.random.default_rng(seed + 9)
    for gy, y0 in enumerate((1, 6, 11)):                  # one crack or bump in each cell of a 2x3 grid
        for gx in range(2):
            x = gx * 8 + (4 if gy % 2 else 0) + int(r.integers(0, 3))
            y = y0 + int(r.integers(0, 3))
            if r.random() < 0.7:
                n = int(r.integers(3, 6))
                for i in range(n):
                    idx[y % S, (x + i) % S] = 0 if 0 < i < n - 1 else 1
                    if 0 < i < n - 1:
                        idx[(y + 1) % S, (x + i) % S] = 6 if r.random() < 0.75 else 5
                    if i == n // 2 and r.random() < 0.5:
                        y += 1
            else:
                for i in range(int(r.integers(2, 4))):
                    idx[y % S, (x + i) % S] = 6
                    idx[(y + 1) % S, (x + i) % S] = 1
    return rgba(paint(idx, STONE))


def sand(seed=101):
    idx = quant(crisp(seed, 0.75), [8, 20, 34, 26, 12])
    rgb = paint(idx, SAND)
    r = np.random.default_rng(seed + 2)
    for _ in range(7):                                   # darker grains
        y, x = int(r.integers(S)), int(r.integers(S))
        rgb[y, x] = SAND[5]
    return rgba(rgb)


def snow(seed=121):
    idx = quant(crisp(seed, 0.7), [10, 24, 40, 26])
    rgb = paint(idx, SNOW)
    r = np.random.default_rng(seed + 2)
    for _ in range(6):                                   # faint blue-grey hollows
        y, x = int(r.integers(S)), int(r.integers(S))
        rgb[y, x] = SNOW[4]
    return rgba(rgb)


def leaves(seed=91):
    """Leaf clusters: each a small lit blob with a shaded lower edge, with see-through gaps between them."""
    r = np.random.default_rng(seed)
    idx = np.full((S, S), -1)
    for _ in range(26):
        y, x = int(r.integers(S)), int(r.integers(S))
        w, h = int(r.integers(2, 4)), int(r.integers(2, 4))
        for dy in range(h):
            for dx in range(w):
                t = 3 if dy == 0 else 2
                if dx == 0 and dy == 0:
                    t = 4
                if dy == h - 1:
                    t = 1
                idx[(y + dy) % S, (x + dx) % S] = max(idx[(y + dy) % S, (x + dx) % S], t)
    holes = idx < 0
    n = r.random((S, S))
    idx[holes & (n < 0.45)] = 0                            # some dark leaf behind the gap
    alpha = (idx >= 0).astype(float)
    return rgba(paint(np.maximum(idx, 0), FOL), alpha)


def log_side(seed=61):
    """Bark: vertical ridges 2-3 pixels wide with dark grooves that wander a little."""
    r = np.random.default_rng(seed)
    idx = np.zeros((S, S), int)
    x = 0
    while x < S:
        w = int(r.integers(2, 4))
        for y in range(S):
            for dx in range(w):
                idx[y, (x + dx) % S] = 3 if dx == 0 else 2
        x += w + 1
    shift = np.round(np.sin(np.arange(S) / 16 * 2 * np.pi * 2 + seed) * 0.6).astype(int)
    out = np.zeros_like(idx)
    for y in range(S):
        out[y] = np.roll(idx[y], shift[y])
    n = white(seed + 3)
    out = np.where(out == 0, 0, out + (n > 0.78) - (n < 0.18))
    for _ in range(4):                                     # knots of light bark
        y, xx = int(r.integers(S)), int(r.integers(S))
        if out[y, xx] > 0:
            out[y, xx] = 4
    return rgba(paint(np.clip(out, 0, 4), BARK))


def planks(seed=81):
    """Four boards: a lit top row, grain streaks, a dark seam under each board and staggered board ends."""
    r = np.random.default_rng(seed)
    idx = quant(0.7 * tnoise(8, 1, seed) + 0.3 * white(seed + 1), [10, 30, 34, 20, 6]) + 0
    for b in range(4):
        y0 = b * 4
        idx[y0] = np.maximum(idx[y0], 3)                   # lit top edge
        idx[y0 + 3] = 5                                    # seam
        end = (b * 5 + 3 + int(r.integers(0, 3))) % S
        idx[y0:y0 + 3, end] = 5                            # board end
        idx[y0:y0 + 3, (end + 1) % S] = np.maximum(idx[y0:y0 + 3, (end + 1) % S], 3)
        for _ in range(2):                                 # grain streaks
            gy = y0 + 1 + int(r.integers(0, 2))
            gx = int(r.integers(S))
            for i in range(int(r.integers(3, 6))):
                if idx[gy, (gx + i) % S] != 5:
                    idx[gy, (gx + i) % S] = 0
    return rgba(paint(idx, PLANK))


NEW = {'grass_top': grass_top, 'grass_side': grass_side, 'dirt': dirt, 'stone': stone, 'sand': sand, 'snow': snow,
       'leaves': leaves, 'planks': planks}

atlas = Image.open(ROOT + '/client/public/assets/atlas.png').convert('RGBA')
meta = json.load(open(ROOT + '/client/public/assets/atlas.json'))
cols = meta['cols']


def old_tile(name):
    i = meta['tiles'].index(name)
    r, c = divmod(i, cols)
    return atlas.crop((c * 16, r * 16, c * 16 + 16, r * 16 + 16))


def img(t):
    return Image.fromarray(np.clip(t, 0, 255).astype(np.uint8), 'RGBA')


Z = 7
cell = 16 * Z
sheet = Image.new('RGBA', (2 * (cell * 2 + 30) + 40, len(NEW) * (cell + 34) + 40), (24, 26, 32, 255))
d = ImageDraw.Draw(sheet)
d.text((20, 10), 'today', fill=(200, 200, 200, 255))
d.text((20 + cell * 2 + 30 + 20, 10), 'new sample', fill=(255, 255, 255, 255))
v2 = atlas.copy()
for row, (name, f) in enumerate(NEW.items()):
    y = 30 + row * (cell + 34)
    new = img(f())
    for col, t in enumerate((old_tile(name), new)):
        x = 20 + col * (cell * 2 + 50)
        back = Image.new('RGBA', (16, 16), (24, 26, 32, 255))
        back.alpha_composite(t)
        sheet.paste(back.resize((cell, cell), Image.NEAREST), (x, y))
        tiled = Image.new('RGBA', (48, 48), (24, 26, 32, 255))
        for ty in range(3):
            for tx in range(3):
                tiled.alpha_composite(t, (tx * 16, ty * 16))
        sheet.paste(tiled.resize((cell, cell), Image.NEAREST), (x + cell + 6, y))
        d.text((x, y + cell + 4), f'{name}  (1 tile, then 3 x 3)', fill=(190, 190, 190, 255))
    i = meta['tiles'].index(name)
    r, c = divmod(i, cols)
    v2.paste(Image.new('RGBA', (16, 16), (0, 0, 0, 0)), (c * 16, r * 16))
    v2.paste(new, (c * 16, r * 16))
sheet.save(OUT + '/tex-compare.png')
v2.save(OUT + '/atlas-v2.png')
print('ok')
