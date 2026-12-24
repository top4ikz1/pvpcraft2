"""16x16 block and plant textures in the style of modern Minecraft, all made here in code.

Each texture is drawn from a few hand-picked tone ramps. Since 2026-12-14 every block is "crisp" (owner: "and yes
redo them", after the sample in docs/stage3/look/): tones are laid out mostly per pixel with a little 2-pixel
structure, in 4 to 6 steps, so blocks read sharp like Minecraft's own instead of soft and smudgy. Then they get shape:
grass blades, pebbles, cracks, bark grooves, plank grain, brick bevels and leaf clusters with see-through gaps.
Nothing is copied from Mojang's files.
"""
import math
import numpy as np

S = 16


def hx(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def ramp(*hs):
    return np.stack([hx(h) for h in hs])


def tint_ramp(tint, levels):
    return np.stack([hx(tint) * k for k in levels])


def tnoise(cx, cy, seed, size=S):
    """Tileable value noise with cells cx wide and cy tall."""
    r = np.random.default_rng(seed)
    nx, ny = max(1, size // cx), max(1, size // cy)
    g = r.random((ny, nx))

    def axis(n, cell):
        c = (np.arange(size) + 0.5) / cell - 0.5
        i0 = np.floor(c).astype(int)
        f = c - i0
        f = f * f * (3 - 2 * f)
        return i0 % n, (i0 + 1) % n, f

    y0, y1, fy = axis(ny, cy)
    x0, x1, fx = axis(nx, cx)
    a, b = g[np.ix_(y0, x0)], g[np.ix_(y0, x1)]
    c, d = g[np.ix_(y1, x0)], g[np.ix_(y1, x1)]
    fy, fx = fy[:, None], fx[None, :]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def white(seed):
    return np.random.default_rng(seed).random((S, S))


def crisp(seed, a=0.62):
    """Mostly per-pixel noise with a little 2-pixel structure: crunchy, not smudgy (the 2026-12-14 look)."""
    return a * white(seed) + (1 - a) * tnoise(2, 2, seed + 1)


def quant(v, weights):
    """Rank-equalised tone index: the darkest share weights[0] of pixels gets tone 0, and so on."""
    order = np.argsort(v, axis=None, kind='stable')
    idx = np.empty(v.size, int)
    cuts = np.cumsum(weights) / np.sum(weights) * v.size
    t = 0
    for rank, p in enumerate(order):
        while t < len(cuts) - 1 and rank >= cuts[t]:
            t += 1
        idx[p] = t
    return idx.reshape(v.shape)


def paint(idx, pal):
    return pal[np.clip(idx, 0, len(pal) - 1)]


def rgba(rgb, alpha=None):
    a = np.ones(rgb.shape[:2]) if alpha is None else alpha.astype(float)
    return np.dstack([np.clip(rgb, 0, 255), a * 255])


GRASS_TINT = '91bd59'
FOLIAGE_TINT = '6fa52c'
BIRCH_TINT = '80a755'
GRASS = tint_ramp(GRASS_TINT, [0.47, 0.56, 0.65, 0.74, 0.84, 0.95])


def grass_top(seed=1):
    idx = quant(crisp(seed), [5, 12, 22, 28, 21, 12])
    r = np.random.default_rng(seed + 3)
    for _ in range(22):                                       # blade tips: a light pixel over a dark one
        y, x = int(r.integers(S)), int(r.integers(S))
        idx[y, x] = 5
        idx[(y + 1) % S, x] = min(idx[(y + 1) % S, x], 1)
    return rgba(paint(idx, GRASS))


DIRT = ramp('4f3524', '5f4130', '6f4d36', '7d583e', '8c6547', '9a7254')


def dirt(seed=11):
    idx = quant(crisp(seed, 0.55), [6, 16, 32, 26, 14, 6])
    r = np.random.default_rng(seed + 4)
    for _ in range(6):                                        # dark clods
        y, x = int(r.integers(S)), int(r.integers(S))
        idx[y, x] = 0
        if r.random() < 0.6:
            idx[y, (x + 1) % S] = 0
    rgb = paint(idx, DIRT)
    for _ in range(5):                                        # small light pebbles with a shadow under them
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
    for x in r.choice(S, size=4, replace=False):              # a few drips
        lens[x] += int(r.integers(2, 4))
    g = quant(crisp(seed + 2), [10, 22, 30, 24, 14])
    for x in range(S):
        L = int(min(lens[x], 7))
        for y in range(L):
            rgb[y, x] = GRASS[min(g[y, x] + 1, 5)] if y < L - 1 else GRASS[0]
        rgb[L, x] = rgb[L, x] * 0.74                          # shade of the overhang on the dirt
    return rgba(rgb)


# Stone: 0 crack, 1 shadow, 2..5 base, 6 light. Darks lean a little cool and lights a little warm.
STONE = ramp('4f5258', '626469', '6f7074', '7a7b7d', '858584', '919089', 'a09e98')


def stone(seed=12):
    """Stone: four close greys laid out per pixel, then one feature in each cell of a 2x3 grid (so they spread evenly
    and a wall of stone shows no stripes): a crack (a dark run with a lit edge under it) or a small bump.
    2026-12-08: replaced the soft 8-pixel blobs (owner: "it looks very weird"); 2026-12-14: crisp, like the rest."""
    idx = quant(crisp(seed, 0.5), [12, 30, 34, 24]) + 2
    r = np.random.default_rng(seed + 9)
    for gy, y0 in enumerate((1, 6, 11)):
        for gx in range(2):
            x = gx * 8 + (4 if gy % 2 else 0) + int(r.integers(0, 3))
            y = y0 + int(r.integers(0, 3))
            if r.random() < 0.7:                               # a crack
                n = int(r.integers(3, 6))
                for i in range(n):
                    idx[y % S, (x + i) % S] = 0 if 0 < i < n - 1 else 1
                    if 0 < i < n - 1:
                        idx[(y + 1) % S, (x + i) % S] = 6 if r.random() < 0.75 else 5
                    if i == n // 2 and r.random() < 0.5:
                        y += 1
            else:                                              # a bump
                for i in range(int(r.integers(2, 4))):
                    idx[y % S, (x + i) % S] = 6
                    idx[(y + 1) % S, (x + i) % S] = 1
    return rgba(paint(idx, STONE))


def stone_bricks(seed=41):
    idx = quant(crisp(seed, 0.55), [10, 25, 35, 20, 10]) + 1
    pal = ramp('4a4a4a', '6f6f6f', '7a7a7a', '848484', '8e8e8e', '989898', 'a5a5a5')
    out = paint(idx, pal)
    for y in range(S):
        row, yy = y // 8, y % 8
        joints = (7, 15) if row == 0 else (3, 11)
        for x in range(S):
            if yy == 7 or x in joints:
                out[y, x] = pal[0] * (0.93 + 0.12 * ((x * 7 + y * 3) % 5) / 5)
            elif yy == 0 or (x - 1) % S in joints:
                out[y, x] = pal[min(idx[y, x] + 2, 6)]
            elif yy == 6 or (x + 1) % S in joints:
                out[y, x] = pal[max(idx[y, x] - 2, 1)]
    return rgba(out)


def polished(seed=51):
    v = 0.3 * tnoise(8, 8, seed) + 0.7 * crisp(seed + 5, 0.7)
    idx = quant(v, [20, 40, 30, 10]) + 2
    pal = ramp('555a60', '6d7278', '868b91', '92979d', '9ca1a7', 'a6abb1', 'b4b9bf')
    out = paint(idx, pal)
    out[0, :] = pal[6]; out[:, 0] = pal[6]
    out[15, :] = pal[1]; out[:, 15] = pal[1]
    out[0, 15] = pal[3]; out[15, 0] = pal[3]
    out[1, 1:15] = pal[5]; out[1:15, 1] = pal[5]
    return rgba(out)


OAK = ramp('3f2f1d', '4e3a23', '5d462a', '6b5232', '7a5f3a', '8a6c44')


def log_side(pal=OAK, seed=61, birch=False):
    """Bark: straight dark grooves 3 or 4 pixels apart with a lit edge beside each, crisp tones on the ridges between,
    and a few knots. 2026-12-14: crisp; the grooves stay straight (a wavy version read as a zigzag)."""
    r = np.random.default_rng(seed + 2)
    if birch:
        out = paint(quant(crisp(seed, 0.6), [15, 45, 40]), ramp('c6c1b2', 'dcd8cc', 'e8e5db'))
        for _ in range(7):                                    # dark birch marks
            y, x, n = r.integers(S), r.integers(S), r.integers(2, 5)
            for i in range(n):
                out[y, (x + i) % S] = hx('2e2d2a') if i else hx('4a4843')
                if r.random() < 0.4:
                    out[(y + 1) % S, (x + i) % S] = hx('8c887d')
        return rgba(out)
    idx = quant(crisp(seed, 0.7), [20, 45, 35]) + 2           # ridges: tones 2 to 4
    x = int(r.integers(0, 3))
    while x < S - 1:
        for y in range(S):
            if r.random() < 0.88:
                idx[y, x] = 0 if r.random() < 0.8 else 1       # the groove
                idx[y, (x + 1) % S] = max(idx[y, (x + 1) % S], 4) if r.random() < 0.7 else idx[y, (x + 1) % S]
            idx[y, (x - 1) % S] = min(idx[y, (x - 1) % S], 2)  # its shaded side
        x += int(r.integers(3, 5))
    for _ in range(3):                                        # knots: a light pixel over a dark one
        y, xx = int(r.integers(S)), int(r.integers(S))
        if idx[y, xx] > 1:
            idx[y, xx] = 5
            idx[(y + 1) % S, xx] = 1
    return rgba(paint(idx, pal))


def log_top(seed=71, birch=False):
    out = np.zeros((S, S, 3))
    rings = ramp('c49d66', 'b08a56', '9c784a') if not birch else ramp('dcc59a', 'cdb385', 'bfa375')
    bark = OAK if not birch else ramp('9e998c', 'b8b3a6', 'd2cec2', 'e1ded4', 'c3bfb3', 'aaa598')
    r = np.random.default_rng(seed)
    for y in range(S):
        for x in range(S):
            cheb = max(abs(x - 7.5), abs(y - 7.5))
            eu = np.hypot(x - 7.5, y - 7.5)
            d = 0.65 * cheb + 0.35 * eu
            if cheb > 6.4:
                out[y, x] = bark[r.integers(1, 5)]
            else:
                out[y, x] = rings[int(d + 0.3 * r.random()) % 2] * (0.96 + 0.06 * r.random())
    out[7:9, 7:9] = rings[2] * 0.82
    out[1, 1:15] = out[1, 1:15] * 0.85
    return rgba(out)


PLANK = ramp('6e5233', '7f6038', '8f6e42', '9e7b4a', 'ad8a55', '5a4229')


def planks(seed=81):
    """Four boards: a lit top row, grain streaks, a dark seam under each board and staggered board ends."""
    r = np.random.default_rng(seed)
    idx = quant(0.7 * tnoise(8, 1, seed) + 0.3 * white(seed + 1), [10, 30, 34, 20, 6])
    for b in range(4):
        y0 = b * 4
        idx[y0] = np.maximum(idx[y0], 3)                      # lit top edge
        idx[y0 + 3] = 5                                       # seam
        end = (b * 5 + 3 + int(r.integers(0, 3))) % S
        idx[y0:y0 + 3, end] = 5                               # board end
        idx[y0:y0 + 3, (end + 1) % S] = np.maximum(idx[y0:y0 + 3, (end + 1) % S], 3)
        for _ in range(2):                                    # grain streaks
            gy = y0 + 1 + int(r.integers(0, 2))
            gx = int(r.integers(S))
            for i in range(int(r.integers(3, 6))):
                if idx[gy, (gx + i) % S] != 5:
                    idx[gy, (gx + i) % S] = 0
    return rgba(paint(idx, PLANK))


def leaves(tint=FOLIAGE_TINT, seed=91, holes=0.24, pal=None):
    """Leaf clusters: each a small lit blob with a shaded lower edge, with see-through gaps between them (some with
    darker leaves behind). More holes means fewer clusters."""
    pal = tint_ramp(tint, [0.42, 0.55, 0.68, 0.82, 0.97]) if pal is None else pal
    r = np.random.default_rng(seed)
    idx = np.full((S, S), -1)
    for _ in range(int(round(26 * (1 - holes) / 0.76))):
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
    gaps = idx < 0
    idx[gaps & (r.random((S, S)) < 0.45)] = 0                 # some dark leaf behind the gap
    alpha = (idx >= 0).astype(float)
    return rgba(paint(np.maximum(idx, 0), pal), alpha)


def sand(seed=101):
    idx = quant(crisp(seed, 0.75), [8, 20, 34, 26, 12])
    rgb = paint(idx, ramp('c9b37e', 'd4bf8a', 'dcc894', 'e3d09d', 'eadaa9'))
    r = np.random.default_rng(seed + 2)
    for _ in range(7):                                        # darker grains
        rgb[int(r.integers(S)), int(r.integers(S))] = hx('b09a68')
    return rgba(rgb)


def water(seed=111):
    v = 0.45 * tnoise(8, 2, seed) + 0.3 * tnoise(4, 1, seed + 1) + 0.25 * white(seed + 2)
    idx = quant(v, [15, 30, 35, 20])
    return rgba(paint(idx, tint_ramp('3f76e4', [0.72, 0.82, 0.92, 1.02])))


def snow(seed=121):
    idx = quant(crisp(seed, 0.7), [10, 24, 40, 26])
    rgb = paint(idx, ramp('dfe8ef', 'e9f0f5', 'f2f6f9', 'fbfdfe'))
    r = np.random.default_rng(seed + 2)
    for _ in range(6):                                        # faint blue-grey hollows
        rgb[int(r.integers(S)), int(r.integers(S))] = hx('cfdbe5')
    return rgba(rgb)


def tall_grass(seed=131):
    out = np.zeros((S, S, 3))
    alpha = np.zeros((S, S), bool)
    r = np.random.default_rng(seed)
    for bx in (1, 3, 4, 6, 8, 9, 11, 12, 14):
        h = int(r.integers(6, 15))
        lean = r.choice([-1, 0, 0, 1])
        x = bx
        for i in range(h):
            y = 15 - i
            if i and i % 4 == 0:
                x = int(np.clip(x + lean, 0, 15))
            alpha[y, x] = True
            k = 1 + int(4 * i / h)
            out[y, x] = GRASS[min(k, 5)]
    return rgba(out, alpha)


def flower(petal, centre, seed=141):
    out = np.zeros((S, S, 3))
    alpha = np.zeros((S, S), bool)
    stem = tint_ramp(GRASS_TINT, [0.55, 0.7])
    for y in range(8, 16):
        out[y, 7] = stem[0]; alpha[y, 7] = True
    for (y, x) in ((11, 8), (11, 9), (12, 6), (12, 5), (13, 8)):
        out[y, x] = stem[1]; alpha[y, x] = True
    p = ramp(*petal)
    cells = {(4, 7): 1, (4, 6): 0, (5, 5): 0, (5, 6): 1, (5, 8): 2, (6, 6): 1, (6, 8): 2, (7, 7): 1, (6, 7): 3,
             (5, 7): 3, (4, 8): 1, (7, 6): 0, (7, 8): 1, (6, 5): 0, (5, 9): 1, (6, 9): 0, (3, 7): 2}
    for (y, x), k in cells.items():
        out[y, x] = p[min(k, len(p) - 1)] if k < 3 else hx(centre)
        alpha[y, x] = True
    return rgba(out, alpha)


def all_textures():
    return {
        'grass_top': grass_top(), 'grass_side': grass_side(), 'dirt': dirt(), 'stone': stone(),
        'stone_bricks': stone_bricks(), 'polished': polished(), 'log_side': log_side(), 'log_top': log_top(),
        'planks': planks(), 'leaves': leaves(), 'birch_side': log_side(seed=65, birch=True),
        'birch_top': log_top(seed=75, birch=True), 'birch_leaves': leaves(BIRCH_TINT, seed=95, holes=0.22),
        'sand': sand(), 'water': water(), 'snow': snow(), 'tall_grass': tall_grass(),
        'flower_red': flower(('b81f1f', 'd92b2b', 'f04a3a'), '3b2a10'),
        'flower_yellow': flower(('d9a514', 'f2c724', 'ffe066'), 'a86d10'),
        **stage3_textures(), **arena_detail_textures(), **arena_extra_textures(), **map_v2_textures(), **city_textures(), **ship_textures(),
        **fun_textures(), **goal_textures(),
    }


# ---------------------------------------------------------------- stage 3: Frostforge, Vine Court, placed blocks

def lava(seed=151):
    """Molten rock: bright swirls over a dark crust, lit from inside."""
    v = 0.45 * tnoise(4, 4, seed) + 0.25 * tnoise(2, 2, seed + 1) + 0.3 * white(seed + 2)
    idx = quant(v, [10, 18, 26, 24, 14, 8])
    return rgba(paint(idx, ramp('b8360c', 'd04d10', 'e4691a', 'f08a22', 'f8ad35', 'fdd35a')))


def magma(seed=161):
    """Dark magma rock with glowing cracks."""
    idx = quant(crisp(seed, 0.5), [12, 30, 34, 24])
    out = paint(idx, ramp('3a1408', '4b1c0b', '5c240e', '6b2c12'))
    crack = tnoise(4, 4, seed + 3)
    edge = np.abs(crack - 0.5) < 0.06
    out[edge] = hx('e0661a')
    near = (np.abs(crack - 0.5) < 0.11) & ~edge
    out[near] = hx('9a3410')
    r = np.random.default_rng(seed + 4)
    for _ in range(5):
        out[r.integers(S), r.integers(S)] = hx('ffb347')
    return rgba(out)


def ice(seed=171):
    """Clear blue ice with long light streaks."""
    v = 0.3 * tnoise(8, 8, seed) + 0.7 * crisp(seed + 5, 0.6)
    idx = quant(v, [15, 35, 35, 15])
    out = paint(idx, ramp('7fa8e8', '8fb6f0', '9ec2f5', 'adcdfa'))
    r = np.random.default_rng(seed + 2)
    for _ in range(4):                                         # diagonal streaks
        y, x, n = r.integers(S), r.integers(S), r.integers(3, 7)
        for i in range(n):
            out[(y + i) % S, (x + i) % S] = hx('d6e6ff')
            out[(y + i) % S, (x + i + 1) % S] = hx('c2d8fc')
    return rgba(out)


def packed_ice(seed=181):
    """Packed ice: paler and denser than ice, a few fine cracks."""
    idx = quant(crisp(seed, 0.55), [12, 30, 34, 24])
    out = paint(idx, ramp('8eaee6', '9dbcee', 'adc8f2', 'bdd4f6'))
    r = np.random.default_rng(seed + 3)
    for _ in range(3):
        y, x = r.integers(S), r.integers(S)
        for i in range(r.integers(3, 6)):
            out[(y + (i // 2)) % S, (x + i) % S] = hx('7896d4')
    return rgba(out)


BASALT = ramp('2c2c31', '37373c', '424248', '4d4d54', '58585f', '65656c')


def basalt_side(seed=191):
    """Basalt columns: vertical ridges."""
    col = tnoise(2, 16, seed)[0]
    v = col[None, :] * 0.55 + 0.2 * tnoise(1, 4, seed + 1) + 0.25 * white(seed + 2)
    idx = quant(v, [10, 18, 24, 24, 16, 8])
    out = paint(idx, BASALT)
    for x in range(S):
        if col[x] < 0.3:
            out[:, x] = BASALT[0]
            out[:, (x + 1) % S] = BASALT[4]
    return rgba(out)


def basalt_top(seed=201):
    """Basalt top: a rough ring around a darker core."""
    out = np.zeros((S, S, 3))
    r = np.random.default_rng(seed)
    for y in range(S):
        for x in range(S):
            d = max(abs(x - 7.5), abs(y - 7.5))
            k = 4 if d > 6.4 else (2 if d > 4.5 else (3 if d > 2.5 else 1))
            out[y, x] = BASALT[max(0, min(5, k + int(r.integers(-1, 2))))]
    return rgba(out)


def obsidian(seed=211):
    """Obsidian: near-black with violet glints."""
    idx = quant(crisp(seed, 0.6), [20, 35, 30, 15])
    out = paint(idx, ramp('0f0a18', '160f22', '1e1530', '2a1d42'))
    r = np.random.default_rng(seed + 3)
    for _ in range(7):
        y, x = r.integers(S), r.integers(S)
        out[y, x] = hx('5b3d8c')
        out[y, (x + 1) % S] = hx('3d2a63')
    return rgba(out)


def mossy_bricks(seed=221):
    """Stone bricks with moss creeping along the joints."""
    out = stone_bricks(seed=223)[:, :, :3].copy()
    moss = ramp('3f5a22', '4d6b28', '5b7d30', '6a8f38')
    m = 0.6 * tnoise(4, 4, seed) + 0.4 * white(seed + 1)
    mask = m > np.quantile(m, 0.62)
    shade = quant(crisp(seed + 2, 0.7), [20, 30, 30, 20])
    out[mask] = paint(shade, moss)[mask]
    return rgba(out)


JUNGLE = ramp('3b2a14', '4a3519', '58401f', '674c25', '76582c', '856434')


def jungle_side(seed=231):
    """Jungle bark: brown with greener, looser ridges."""
    out = log_side(JUNGLE, seed=seed)[:, :, :3].copy()
    r = np.random.default_rng(seed + 5)
    for _ in range(10):
        y, x = r.integers(S), r.integers(S)
        out[y, x] = hx('4f5a22')
    return rgba(out)


def jungle_top(seed=241):
    out = log_top(seed=seed)[:, :, :3].copy()
    out[:, :] = out[:, :] * np.array([1.0, 0.93, 0.82])
    return rgba(out)


def vines(seed=251):
    """Hanging vines: thin strands with leaves, mostly see-through."""
    out = np.zeros((S, S, 3))
    alpha = np.zeros((S, S), bool)
    pal = tint_ramp(FOLIAGE_TINT, [0.42, 0.55, 0.68, 0.82])
    r = np.random.default_rng(seed)
    for x0 in (1, 4, 6, 9, 12, 14):
        x = x0
        top = int(r.integers(0, 3))
        for y in range(top, S - int(r.integers(0, 4))):
            if r.random() < 0.18:
                x = int(np.clip(x + r.choice([-1, 1]), 0, 15))
            alpha[y, x] = True
            out[y, x] = pal[int(r.integers(0, 2))]
            if r.random() < 0.3:                               # small leaves on the strand
                lx = int(np.clip(x + r.choice([-1, 1]), 0, 15))
                alpha[y, lx] = True
                out[y, lx] = pal[int(r.integers(2, 4))]
    return rgba(out, alpha)


def gold(seed=261):
    """Gold block: bright tiles with a bevel."""
    v = 0.3 * tnoise(8, 8, seed) + 0.7 * crisp(seed + 5, 0.7)
    idx = quant(v, [20, 40, 30, 10]) + 2
    pal = ramp('8a5f10', 'b07d14', 'd6a21c', 'e8b82a', 'f2cb3c', 'f9dc5c', 'fff09a')
    out = paint(idx, pal)
    out[0, :] = pal[6]; out[:, 0] = pal[6]
    out[15, :] = pal[1]; out[:, 15] = pal[1]
    out[1, 1:15] = pal[5]; out[1:15, 1] = pal[5]
    out[14, 1:15] = pal[2]; out[1:15, 14] = pal[2]
    return rgba(out)


def stage3_textures():
    return {
        'lava': lava(), 'magma': magma(), 'ice': ice(), 'packed_ice': packed_ice(), 'basalt_side': basalt_side(),
        'basalt_top': basalt_top(), 'obsidian': obsidian(), 'mossy_bricks': mossy_bricks(), 'jungle_side': jungle_side(),
        'jungle_top': jungle_top(), 'jungle_leaves': leaves('3f9a1f', seed=97, holes=0.2), 'vines': vines(), 'gold': gold(),
    }


# ---------------------------------------------------------------- arena detail (2026-12-05: richer, bigger arenas)

def cobblestone(seed=271, pal=None):
    """Rounded stones packed together: each stone lit on its top left, shaded on its bottom right, dark mortar."""
    pal = ramp('3c3c3c', '5a5a5a', '6a6a6a', '7a7a7a', '8a8a8a', '9c9c9c', 'aeaeae') if pal is None else pal
    r = np.random.default_rng(seed)
    pts = r.random((11, 2)) * S
    ys, xs = np.mgrid[0:S, 0:S] + 0.5
    best = np.full((S, S), 1e9); second = np.full((S, S), 1e9); owner = np.zeros((S, S), int)
    for i, (py, px) in enumerate(pts):
        for oy in (-S, 0, S):
            for ox in (-S, 0, S):
                d = np.hypot(ys - py - oy, xs - px - ox)
                nb = d < best
                second = np.where(nb, best, np.minimum(second, d))
                owner = np.where(nb, i, owner)
                best = np.where(nb, d, best)
    edge = second - best
    tone = r.integers(2, 5, size=len(pts))
    idx = tone[owner].copy()
    gy = np.roll(owner, 1, axis=0) != owner
    gx = np.roll(owner, 1, axis=1) != owner
    hy = np.roll(owner, -1, axis=0) != owner
    hx_ = np.roll(owner, -1, axis=1) != owner
    idx = np.where(gy | gx, np.minimum(idx + 2, 6), idx)
    idx = np.where(hy | hx_, np.maximum(idx - 2, 1), idx)
    idx = np.where(edge < 0.9, 0, idx)
    idx = np.clip(idx + (white(seed + 1) > 0.85).astype(int) - (white(seed + 2) > 0.88).astype(int), 0, 6)
    return rgba(paint(idx, pal))


def mossy_cobblestone(seed=281):
    out = cobblestone(seed=283)[:, :, :3].copy()
    moss = ramp('3a5520', '48662a', '577a30', '668c38')
    m = 0.55 * tnoise(4, 4, seed) + 0.45 * white(seed + 1)
    mask = m > np.quantile(m, 0.55)
    shade = quant(crisp(seed + 2, 0.7), [20, 30, 30, 20])
    out[mask] = paint(shade, moss)[mask]
    return rgba(out)


def cracked_bricks(seed=291):
    """Stone bricks with dark cracks running through two of them."""
    out = stone_bricks(seed=293)[:, :, :3].copy()
    dark = hx('3a3a3a'); lit = hx('9a9a9a')
    r = np.random.default_rng(seed)
    for sy, sx in ((2, 3), (10, 9)):
        y, x = sy, sx
        for _ in range(7):
            out[y % S, x % S] = dark
            out[(y - 1) % S, x % S] = lit * 0.95
            y += int(r.integers(0, 2)); x += int(r.choice([-1, 1, 1]))
    return rgba(out)


def chiseled_bricks(seed=301):
    """A carved stone block: a bevelled frame around a ring-and-cross carving."""
    idx = quant(crisp(seed, 0.6), [15, 35, 35, 15]) + 2
    pal = ramp('3e3e3e', '5c5c5c', '777777', '828282', '8d8d8d', '999999', 'ababab')
    out = paint(idx, pal)
    out[0, :] = pal[6]; out[:, 0] = pal[6]; out[15, :] = pal[1]; out[:, 15] = pal[1]
    out[2, 2:14] = pal[1]; out[2:14, 2] = pal[1]; out[13, 2:14] = pal[6]; out[2:14, 13] = pal[6]
    ys, xs = np.mgrid[0:S, 0:S] + 0.5
    d = np.hypot(ys - 8, xs - 8)
    ring = (d > 3.2) & (d < 4.4)
    out[ring] = pal[1]
    out[(d > 4.4) & (d < 5.0) & (ys > 8)] = pal[6]
    out[7:9, 4:12] = pal[0]; out[4:12, 7:9] = pal[0]
    out[7, 4:12] = pal[1]; out[4:12, 7] = pal[1]
    return rgba(out)


def gravel(seed=311):
    """Loose gravel: small pebbles of mixed greys and browns."""
    v = 0.3 * tnoise(2, 2, seed) + 0.7 * white(seed + 1)
    idx = quant(v, [12, 18, 22, 20, 16, 12])
    out = paint(idx, ramp('4f4b48', '625d59', '76706b', '8a837c', '9d958d', 'b3aaa1'))
    r = np.random.default_rng(seed + 2)
    for _ in range(9):
        y, x = r.integers(S), r.integers(S)
        out[y, x] = hx('c2b8ad'); out[(y + 1) % S, x] = hx('3f3b38')
        if r.random() < 0.5:
            out[y, (x + 1) % S] = hx('8a7a68')
    return rgba(out)


def blackstone(seed=321):
    """Blackstone: dark rock laid out like stone (crisp tones, a few hairline cracks with a lit edge).
    2026-12-07: the gold flecks are gone; they read as random specks. 2026-12-14: crisp, like the rest."""
    idx = quant(crisp(seed, 0.5), [8, 18, 30, 28, 16])
    r = np.random.default_rng(seed + 4)
    for _ in range(3):
        y, x = r.integers(S), r.integers(S)
        for i in range(r.integers(2, 4)):
            idx[(y + i // 2) % S, (x + i) % S] = 0
            idx[(y + i // 2 - 1) % S, (x + i) % S] = 4
    return rgba(paint(idx, ramp('1c191e', '26222a', '2f2b33', '38333c', '433d47')))


def moss(seed=331):
    """A moss block: clumpy green."""
    idx = quant(crisp(seed, 0.55), [10, 22, 30, 24, 14])
    return rgba(paint(idx, ramp('3b5a1e', '4a6e25', '59822c', '689634', '7aa93e')))


def fern(seed=341):
    """A fern: a few arching fronds with leaflets, see-through between them."""
    out = np.zeros((S, S, 3)); alpha = np.zeros((S, S), bool)
    pal = tint_ramp(FOLIAGE_TINT, [0.5, 0.62, 0.75, 0.9])
    r = np.random.default_rng(seed)
    for bx, lean, h in ((3, -1, 11), (7, 0, 14), (8, 1, 12), (12, 1, 10), (5, -1, 8)):
        x = float(bx)
        for i in range(h):
            y = 15 - i
            x += lean * 0.25
            xi = int(np.clip(round(x), 0, 15))
            alpha[y, xi] = True; out[y, xi] = pal[min(3, 1 + i * 3 // h)]
            if i > 2 and i % 2 == 0:
                for s in (-1, 1):
                    lx = int(np.clip(xi + s, 0, 15))
                    alpha[y, lx] = True; out[y, lx] = pal[int(r.integers(0, 3))]
    return rgba(out, alpha)


def arena_detail_textures():
    return {
        'cobblestone': cobblestone(), 'mossy_cobblestone': mossy_cobblestone(), 'cracked_bricks': cracked_bricks(),
        'chiseled_bricks': chiseled_bricks(), 'gravel': gravel(), 'blackstone': blackstone(), 'moss': moss(),
        'fern': fern(),
    }


def glowstone(seed=351):
    """Glowstone: warm, bright crystal clusters split by darker amber seams (lamps in the arenas)."""
    idx = quant(crisp(seed, 0.55), [8, 16, 26, 28, 22])
    out = paint(idx, ramp('8a5a22', 'b9822f', 'dcab45', 'f2cd6a', 'fff0b0'))
    r = np.random.default_rng(seed + 3)
    for _ in range(6):
        y, x = r.integers(S), r.integers(S)
        for i in range(r.integers(2, 5)):
            out[(y + i) % S, (x + (i // 2)) % S] = hx('7a4c1a')
    return rgba(out)


SPRUCE = ramp('2a1c10', '352414', '412d19', '4d361e', '5a4024', '674a2a')


def spruce_side(seed=361):
    return log_side(SPRUCE, seed=seed)


def spruce_top(seed=371):
    out = log_top(seed=seed)[:, :, :3].copy()
    out[:, :] = out[:, :] * np.array([0.78, 0.70, 0.62])
    return rgba(out)


def blue_ice(seed=381):
    """Blue ice: deep, saturated blue with faint frost lines."""
    idx = quant(crisp(seed, 0.55), [14, 30, 34, 22])
    out = paint(idx, ramp('3f6fd6', '4c7fe0', '5a8deb', '6c9cf2'))
    r = np.random.default_rng(seed + 3)
    for _ in range(4):
        y, x = r.integers(S), r.integers(S)
        for i in range(r.integers(3, 6)):
            out[(y + i) % S, (x + i // 2) % S] = hx('9cc0ff')
    return rgba(out)


def blackstone_bricks(seed=391):
    """Polished blackstone bricks: dark bricks with fine lit bevels (the forge walls)."""
    idx = quant(crisp(seed, 0.55), [10, 25, 35, 20, 10]) + 1
    pal = ramp('121014', '231f26', '2a262e', '312c35', '38333c', '403a44', '4d4652')
    out = paint(idx, pal)
    for y in range(S):
        row, yy = y // 4, y % 4
        joints = (7, 15) if row % 2 == 0 else (3, 11)
        for x in range(S):
            if yy == 3 or x in joints:
                out[y, x] = pal[0]
            elif yy == 0 or (x - 1) % S in joints:
                out[y, x] = pal[min(idx[y, x] + 2, 6)]
    return rgba(out)


def arena_extra_textures():
    return {
        'glowstone': glowstone(), 'spruce_side': spruce_side(), 'spruce_top': spruce_top(),
        'spruce_leaves': leaves('3f6a3c', seed=99, holes=0.2), 'blue_ice': blue_ice(),
        'blackstone_bricks': blackstone_bricks(),
    }


# ---------------------------------------------------------------- bigger maps (2026-12-09): cherry, spruce planks,
# dirt paths and mushrooms, for ruins, bridges, paths and caves.

CHERRY = ramp('2b1519', '361b1f', '432328', '502b30', '5d3439', '6b3d42')
SPRUCE_PLANK = ramp('3e2b18', '4a331d', '553b22', '614428', '6d4c2d', '795533')


def planks_of(pal, seed, joint, gap):
    """Planks in any wood: grain, a dark gap under each board and a staggered end joint."""
    v = 0.6 * tnoise(8, 1, seed) + 0.4 * white(seed + 2)
    idx = quant(v, [6, 16, 28, 28, 16, 6])
    out = paint(idx, pal)
    for y in range(S):
        jx = (12, 4, 9, 1)[y // 4]
        for x in range(S):
            if y % 4 == 3:
                out[y, x] = hx(gap)
            elif y % 4 == 0:
                out[y, x] = pal[min(idx[y, x] + 1, 5)]
            if x == jx and y % 4 != 3:
                out[y, x] = hx(joint)
                out[y, (x + 1) % S] = pal[5]
    return rgba(out)


def cherry_side(seed=401):
    return log_side(CHERRY, seed=seed)


def cherry_top(seed=411):
    out = log_top(seed=seed)[:, :, :3].copy()
    ring = out.sum(axis=2) > 330                              # the light rings: a pale pink-tan heartwood
    lum = out.sum(axis=2)
    pink = ramp('b97f7a', 'cc948c', 'dba79e', 'e7b9b0')
    k = np.clip(((lum - lum[ring].min()) / max(1, np.ptp(lum[ring])) * 3.99).astype(int), 0, 3)
    out[ring] = pink[k[ring]]
    out[~ring] = out[~ring] * np.array([0.62, 0.42, 0.46])
    return rgba(out)


def cherry_leaves(seed=421):
    """Pink blossom: the leaf clusters in pink, with a few pale petals."""
    t = leaves(seed=seed, holes=0.2, pal=ramp('a94e74', 'c8668f', 'e08aae', 'efa5c3', 'f9c2d8'))
    r = np.random.default_rng(seed + 5)
    for _ in range(9):
        y, x = int(r.integers(S)), int(r.integers(S))
        if t[y, x, 3] > 0:
            t[y, x, :3] = hx('fde3ef')
    return t


def path_top(seed=431):
    """A trodden dirt path: packed, lighter than dirt, with small flat stones."""
    idx = quant(crisp(seed, 0.55), [10, 22, 34, 24, 10])
    out = paint(idx, ramp('7d6040', '8a6b47', '96774f', 'a28358', 'ad8f62'))
    r = np.random.default_rng(seed + 3)
    for _ in range(4):
        y, x = r.integers(S), r.integers(S)
        out[y, x] = hx('9a9182'); out[y, (x + 1) % S] = hx('aaa192'); out[(y + 1) % S, x] = hx('6e5a40')
    return rgba(out)


def path_side(seed=441):
    out = dirt(seed + 3)[:, :, :3].copy()
    top = path_top(seed)[:, :, :3]
    out[0:3] = top[0:3]
    r = np.random.default_rng(seed)
    for x in range(S):
        if r.random() < 0.5:
            out[3, x] = top[3, x]
    return rgba(out)


def mushroom(red, seed=451):
    """A small mushroom on a short pale stem: red with white spots, or a flat brown cap (about half a block tall)."""
    out = np.zeros((S, S, 3))
    alpha = np.zeros((S, S), bool)
    stem = ramp('cfc6b0', 'e6dfcc', 'f2ecdc')
    for y in range(11, 16):
        out[y, 7] = stem[2]; out[y, 8] = stem[1]; alpha[y, 7] = alpha[y, 8] = True
    if red:
        cap = ramp('8e1a16', 'b02320', 'cf3029', 'e2453a')
        rows = {7: (6, 9), 8: (5, 10), 9: (4, 11), 10: (4, 11)}
        for y, (a, b) in rows.items():
            for x in range(a, b + 1):
                k = 3 if y == 7 else 2 if y == 8 else 1 if y == 9 else 0
                out[y, x] = cap[k]; alpha[y, x] = True
        for (y, x) in ((8, 6), (9, 9), (10, 5), (8, 10)):
            out[y, x] = hx('f4efe6')
    else:
        cap = ramp('5e4430', '74563c', '8a6a4a', '9e7d58')
        rows = {9: (5, 10), 10: (3, 12)}
        for y, (a, b) in rows.items():
            for x in range(a, b + 1):
                out[y, x] = cap[3 if y == 9 else 1]; alpha[y, x] = True
        out[10, 3] = out[10, 12] = cap[0]
    return rgba(out, alpha)


def map_v2_textures():
    return {
        'cherry_side': cherry_side(), 'cherry_top': cherry_top(), 'cherry_leaves': cherry_leaves(),
        'spruce_planks': planks_of(SPRUCE_PLANK, 461, '2f2011', '2a1d10'),
        'path_top': path_top(), 'path_side': path_side(),
        'mushroom_red': mushroom(True), 'mushroom_brown': mushroom(False, seed=471),
    }


# ---------------------------------------------------------------- buildings: concrete, glass and lit windows, steel,
# brick, lamps and white tiles (made for the night city, whose maps went on 2026-12-22 with its road and neon tiles).

def concrete(seed=521):
    """Cast concrete wall panels: smooth cool grey with faint pour marks, four tie holes and a seam."""
    v = 0.35 * tnoise(8, 4, seed) + 0.65 * crisp(seed + 5, 0.7)
    idx = quant(v, [15, 35, 35, 15]) + 1
    pal = ramp('4a4d52', '6a6e74', '74787e', '7d8187', '878b91')
    out = paint(idx, pal)
    out[15, :] = pal[0]
    out[:, 15] = pal[0] * 1.1
    for (y, x) in ((3, 3), (3, 12), (12, 3), (12, 12)):
        out[y, x] = pal[0] * 0.85
        out[y + 1, x] = pal[4]
    return rgba(out)


FRAME = ramp('353a42', '4b515a', '5f656e')


def framed(out):
    out[0, :] = FRAME[2]
    out[:, 0] = FRAME[2]
    out[15, :] = FRAME[0]
    out[:, 15] = FRAME[0]
    out[1:15, 7] = FRAME[1]
    out[1:15, 8] = FRAME[0]
    return out


def glass(seed=531):
    """Office glass at night: dark blue panes in a steel frame with a faint reflection of the sky across them."""
    v = 0.5 * tnoise(8, 8, seed) + 0.5 * white(seed + 1)
    out = paint(quant(v, [30, 40, 20, 10]), ramp('0e1625', '131e36', '182742', '1f3154'))
    for y in range(S):
        for x in range(S):
            if 9 <= (x + y) % 16 <= 11:
                out[y, x] = out[y, x] * 0.55 + hx('4f6f9f') * 0.45
    return rgba(framed(out))


def lit_window(seed=541):
    """A lit window: warm light behind the glass, a half-drawn blind at the top, the same steel frame as the glass."""
    v = 0.6 * tnoise(8, 4, seed) + 0.4 * white(seed + 1)
    out = paint(quant(v, [15, 35, 35, 15]), ramp('e09c45', 'ebb05a', 'f4c36f', 'fdd890'))
    for y in range(1, 6):
        out[y, 1:15] = hx('b97c38') if y % 2 else hx('cf9147')
    return rgba(framed(out))


def metal(seed=551):
    """Steel tread plate: blue-grey steel with raised studs in a staggered lattice."""
    v = 0.3 * tnoise(8, 8, seed) + 0.7 * crisp(seed + 5, 0.7)
    idx = quant(v, [20, 40, 30, 10]) + 1
    pal = ramp('262a30', '474c54', '50555d', '5a5f67', '656a72', '939aa3')
    out = paint(idx, pal)
    for j in range(0, S, 4):
        off = 2 if (j // 4) % 2 else 0
        for i in range(0, S, 4):
            x = (i + off) % S
            out[j + 1, x] = pal[5]
            out[j + 1, (x + 1) % S] = pal[4]
            out[j + 2, (x + 1) % S] = pal[0]
    return rgba(out)


def red_brick(seed=561):
    """City brick: small red-brown bricks, each its own shade, in pale grey mortar."""
    pal = ramp('5c2b22', '72352a', '813c2f', '904535', '9d4e3b', 'ab5a45')
    mortar = hx('8c847c')
    v = 0.7 * white(seed + 1) + 0.3 * tnoise(2, 2, seed + 2)
    r = np.random.default_rng(seed)
    shade = r.integers(0, 4, (4, 3))
    out = np.zeros((S, S, 3))
    for y in range(S):
        row, yy = y // 4, y % 4
        off = 0 if row % 2 == 0 else 4
        for x in range(S):
            if yy == 3 or (x + off) % 8 == 7:
                out[y, x] = mortar * (0.9 + 0.12 * v[y, x])
                continue
            k = shade[row, ((x + off) // 8) % 3] + (1 if v[y, x] > 0.72 else 0) + (1 if yy == 0 else 0)
            out[y, x] = pal[min(k, 5)]
    return rgba(out)


def lamp(seed=601):
    """A street lamp's light: a warm white diffuser behind a dark metal grid."""
    v = 0.5 * tnoise(8, 8, seed) + 0.5 * white(seed + 1)
    out = paint(quant(v, [25, 45, 30]), ramp('f0e2c0', 'f9efd6', 'fff8e8'))
    for i in range(S):
        out[i, 7] = out[i, 7] * 0.82
        out[7, i] = out[7, i] * 0.82
    for i in range(S):
        for j in (0, 15):
            out[i, j] = FRAME[0]
            out[j, i] = FRAME[0]
    return rgba(out)


def white_tile(seed=621):
    """Subway wall tiles: small glossy off-white tiles in grey grout, a few of them stained."""
    out = np.zeros((S, S, 3))
    r = np.random.default_rng(seed)
    stain = r.random((4, 4)) < 0.15
    v = white(seed + 1)
    for y in range(S):
        for x in range(S):
            if x % 4 == 3 or y % 4 == 3:
                out[y, x] = hx('7f8387')
                continue
            base = hx('d9d3c2') if stain[y // 4, x // 4] else hx('e3e5e6')
            k = 1.06 if (x % 4 == 0 and y % 4 == 0) else 0.95 if (x % 4 == 2 or y % 4 == 2) else 1.0
            out[y, x] = base * k * (0.97 + 0.03 * v[y, x])
    return rgba(out)


def city_textures():
    return {
        'concrete': concrete(), 'glass': glass(), 'lit_window': lit_window(), 'metal': metal(),
        'red_brick': red_brick(), 'lamp': lamp(), 'white_tile': white_tile(),
    }


# ---------------------------------------------------------------- ships, bones, crystals and a giant's dinner
# (2026-12-22): cloth, bone, crystal, cheese, cake, bread and red painted boards.

BONE = ramp('8f8468', 'b5aa8a', 'cfc5a5', 'dfd7ba', 'ebe5cd', 'f5f1e0')


def bone(seed=641):
    """Bone: warm ivory with long shallow grooves down it and a few dark pits."""
    idx = quant(0.55 * tnoise(2, 16, seed) + 0.45 * white(seed + 1), [6, 14, 28, 34, 18])
    out = paint(idx, BONE)
    r = np.random.default_rng(seed + 2)
    for _ in range(4):
        x, y = int(r.integers(S)), int(r.integers(S))
        for i in range(int(r.integers(4, 8))):
            out[(y + i) % S, x] = BONE[1]
            out[(y + i) % S, (x + 1) % S] = BONE[5]
    for _ in range(3):
        y, x = r.integers(S), r.integers(S)
        out[y, x] = BONE[0]
    return rgba(out)


def wool(pal, seed):
    """Cloth: a soft weave of short crossing threads."""
    v = 0.45 * white(seed) + 0.3 * tnoise(4, 4, seed + 1)
    for y in range(S):
        for x in range(S):
            v[y, x] += 0.22 if ((x + 2 * y) % 4 < 2) else 0.0
    return rgba(paint(quant(v, [12, 26, 34, 20, 8]), pal))


WOOL_WHITE = ramp('b9bdc2', 'cfd3d6', 'dfe2e4', 'ebedee', 'f7f8f8')
WOOL_RED = ramp('6f1518', '8a1c1f', '9e2426', 'b12e2e', 'c64040')
WOOL_BLUE = ramp('1c2f6b', '243c82', '2d4a97', '385aac', '4a6fc0')


def crystal(seed=691):
    """Crystal: violet-blue facets with bright edges, lit from inside."""
    out = np.zeros((S, S, 3))
    pal = ramp('3f3f9e', '5a5cc4', '7a80e0', '9fb0f4', 'c9dcff', 'f2fbff')
    v = white(seed)
    r = np.random.default_rng(seed + 1)
    pts = [(float(r.integers(S)), float(r.integers(S)), int(r.integers(1, 4))) for _ in range(9)]
    for y in range(S):
        for x in range(S):
            d = []
            for (py, px, t) in pts:
                dy, dx = abs(y - py), abs(x - px)
                dy, dx = min(dy, S - dy), min(dx, S - dx)
                d.append((dy * 0.7 + dx, t))
            d.sort()
            edge = d[1][0] - d[0][0]
            k = 5 if edge < 0.35 else 4 if edge < 1.1 else d[0][1] + (1 if v[y, x] > 0.86 else 0)
            out[y, x] = pal[min(k, 5)]
    return rgba(out)


def cheese(seed=701):
    """Cheese: warm yellow with round holes, dark on top and lit below."""
    pal = ramp('b9791c', 'd99a28', 'eab03a', 'f3c04c', 'f9cf64', 'ffe08a')
    out = paint(quant(crisp(seed, 0.6), [14, 34, 36, 16]) + 1, pal)
    for (cy, cx, rr) in ((4, 4, 2.3), (11, 10, 2.9), (3, 12, 1.5), (13, 3, 1.6)):
        for y in range(S):
            for x in range(S):
                d = np.hypot(y - cy, x - cx)
                if d <= rr:
                    out[y, x] = pal[0] if y <= cy else pal[1]
                elif d <= rr + 0.9 and y > cy:
                    out[y, x] = pal[5]
    return rgba(out)


def cake_side(seed=711):
    """Cake: brown sponge, a stripe of cream through it and icing running down from the top."""
    out = paint(quant(crisp(seed, 0.7), [12, 30, 38, 20]), ramp('6b3c1c', '7f4a24', '93592d', 'a86b39'))
    cream = ramp('d9cfc4', 'f0e8df', 'fffaf3')
    v = white(seed + 1)
    for y in (9, 10):
        for x in range(S):
            out[y, x] = cream[1 if v[y, x] > 0.3 else 0]
    drip = [3, 4, 4, 3, 2, 3, 5, 5, 4, 3, 3, 4, 6, 5, 3, 3]
    for x in range(S):
        for y in range(drip[x]):
            out[y, x] = cream[2 if v[y, x] > 0.4 else 1]
        out[drip[x], x] = out[drip[x], x] * 0.72
    return rgba(out)


def cake_top(seed=721):
    """Icing: soft white swirls."""
    return rgba(paint(quant(0.6 * tnoise(4, 4, seed) + 0.4 * white(seed + 1), [12, 34, 54]), ramp('e6ddd2', 'f3ece4', 'fffaf3')))


BREAD = ramp('6e3f16', '8d551f', 'a86a2a', 'bf8036', 'd39a4c', 'e4b66c')


def bread(seed, top):
    """Bread: a baked crust, darker at the edges; scored across on top."""
    idx = quant(crisp(seed, 0.6), [12, 30, 36, 22]) + 1
    out = paint(idx, BREAD)
    for y in range(S):
        for x in range(S):
            if top and (x + y) % 16 in (0, 1, 2):
                out[y, x] = BREAD[5] if (x + y) % 16 == 1 else BREAD[4]
            if not top and y > 12:
                out[y, x] = out[y, x] * 0.82
            if not top and y == 0:
                out[y, x] = BREAD[4]
    return rgba(out)


RED_PLANK = ramp('4d1413', '6b1c1a', '7f2421', '932d28', 'a63931', 'bb4a3f')


def ship_textures():
    return {
        'bone': bone(), 'wool_white': wool(WOOL_WHITE, 661), 'wool_red': wool(WOOL_RED, 671),
        'wool_blue': wool(WOOL_BLUE, 681), 'crystal': crystal(), 'cheese': cheese(), 'cake_side': cake_side(),
        'cake_top': cake_top(), 'bread_side': bread(731, False), 'bread_top': bread(741, True),
        'red_planks': planks_of(RED_PLANK, 751, '3a0e0d', '340c0b'),
    }


# ---------------------------------------------------------------- candy, toys, a farm, the moon and a book
# (2026-12-23, owner: "make some that are like open and yk detailed fun and make others ... special like the cake the
# chess"): more colours of cloth, toy bricks with studs, sweets, hay, pumpkins, wheat, moon dust, mown turf and paper.

WOOLS = {
    'yellow': ('a87a12', 'c39219', 'dbab22', 'ecc034', 'f8d75a'), 'green': ('1f5a24', '2a7230', '35893b', '459f4a', '5fb762'),
    'pink': ('b0557f', 'cc6f98', 'e287ae', 'f0a0c1', 'fbbcd6'), 'orange': ('a14a10', 'bd5a14', 'd66d1c', 'e8812c', 'f59c4a'),
    'purple': ('45206b', '58298a', '6b35a3', '7f45bb', '975fd0'), 'black': ('101218', '191c24', '22262f', '2c313c', '3a404d'),
    'sky': ('2f7ea8', '3d95c2', '50abd6', '6bc0e6', '8fd6f3'),
}


def brick_toy(cols, seed, top):
    """A building brick: glossy plastic with a bevelled rim, and one round stud on top."""
    pal = ramp(*cols)
    out = paint(quant(0.8 * tnoise(8, 8, seed) + 0.2 * white(seed + 1), [20, 50, 30]) + 1, pal)
    out[0, :] = out[:, 0] = pal[4]
    out[15, :] = out[:, 15] = pal[0]
    out[14, 1:15] = pal[1]
    if top:
        for y in range(S):
            for x in range(S):
                d = np.hypot(x - 7.5, y - 7.5)
                if d < 4.9:
                    out[y, x] = pal[3]
                if 3.9 <= d < 4.9:
                    out[y, x] = pal[4] if x + y < 14 else pal[1]
                if 4.9 <= d < 5.9 and x + y > 14:
                    out[y, x] = pal[0]
    return rgba(out)


def pumpkin(seed, top):
    pal = ramp('8a3d0c', 'a84c0f', 'c66115', 'db7520', 'ea8a32', 'f5a552')
    out = np.zeros((S, S, 3))
    v = white(seed)
    for y in range(S):
        for x in range(S):
            if top:
                a, d = np.arctan2(y - 7.5, x - 7.5), np.hypot(x - 7.5, y - 7.5)
                k = 3.2 + 1.3 * np.cos(a * 8) - (0.5 if d > 6.5 else 0) + (v[y, x] - 0.5) * 0.9
            else:
                k = 3.4 - 1.9 * (x % 4 == 0) + 0.7 * (x % 4 == 2) - 0.09 * y + (v[y, x] - 0.5) * 0.9
            out[y, x] = pal[int(np.clip(round(k), 0, 5))]
            if top and max(abs(x - 7.5), abs(y - 7.5)) < 2:
                out[y, x] = hx('5f7a2c') if v[y, x] > 0.4 else hx('4a6122')
    return rgba(out)


def hay(seed, top):
    pal = ramp('7d5f14', '9a7a1c', 'b89326', 'cfa933', 'e0be4a', 'efd36c')
    out = np.zeros((S, S, 3))
    v = white(seed)
    for y in range(S):
        for x in range(S):
            if top:
                d = max(abs(x - 7.5), abs(y - 7.5))
                k = 2.4 + (1.2 if int(d) % 2 else -0.4) + (v[y, x] - 0.5) * 2.2
            else:
                k = 2.8 + (1.0 if x % 3 == 0 else 0) - (0.9 if x % 3 == 1 else 0) + (v[y, x] - 0.5) * 2.4
            out[y, x] = pal[int(np.clip(round(k), 0, 5))]
            if not top and y in (3, 4, 11, 12):                # two red cords round the bale
                out[y, x] = hx('a8322a') if y in (3, 11) else hx('7e211d')
    return rgba(out)


def wheat(seed=861):
    """Ripe wheat: thin stalks with heavy ears, some green left at the foot."""
    out = np.zeros((S, S, 3))
    alpha = np.zeros((S, S), bool)
    r = np.random.default_rng(seed)
    stalk = ramp('8f8a2c', 'b39a33', 'd0b040')
    ear = ramp('a87a1c', 'cf9f2c', 'e8bf48', 'f6da7a')
    for x in range(1, S, 2):
        h = int(r.integers(1, 5))
        for y in range(h, S):
            out[y, x] = stalk[2 if y < 8 else 1 if y < 12 else 0]
            alpha[y, x] = True
        for y in range(h, h + 6):
            out[y, x] = ear[2 + (y + x) % 2]
            for dx in (-1, 1):
                if 0 <= x + dx < S and (y + dx) % 2 == 0:
                    out[y, x + dx] = ear[1 if dx < 0 else 0]
                    alpha[y, x + dx] = True
    return rgba(out, alpha)


def candy(seed=871):
    """Candy cane: broad red and white stripes, running round the corners."""
    out = np.zeros((S, S, 3))
    red, wht = ramp('9c1420', 'c81f2d', 'e2333f', 'f25a62'), ramp('cfd2d8', 'e6e8ec', 'f6f7f9', 'ffffff')
    v = white(seed)
    for y in range(S):
        for x in range(S):
            k = (x + y) % 8
            pal = red if k < 4 else wht
            out[y, x] = pal[int(np.clip([1, 2, 3, 2][k % 4] + (v[y, x] > 0.82) - (v[y, x] < 0.12), 0, 3))]
    return rgba(out)


def chocolate(seed=881):
    """A slab of chocolate: four raised squares with bright and dark edges."""
    pal = ramp('2e170c', '40210f', '532c15', '66391d', '7c4828', '94603a')
    out = paint(quant(crisp(seed, 0.4), [20, 55, 25]) + 2, pal)
    for y in range(S):
        for x in range(S):
            u, w = x % 8, y % 8
            if u == 0 or w == 0:
                out[y, x] = pal[0]
            elif u == 1 or w == 1:
                out[y, x] = pal[5]
            elif u == 7 or w == 7:
                out[y, x] = pal[1]
    return rgba(out)


def cookie(seed=891):
    """Cookie: baked dough with dark chips."""
    out = paint(quant(crisp(seed, 0.6), [10, 26, 36, 20, 8]), ramp('8f5a26', 'ab7032', 'c48741', 'd69b54', 'e6b372'))
    chip = ramp('2e170c', '4a2814', '6d4024')
    for cy, cx in ((3, 4), (2, 12), (8, 8), (11, 2), (12, 12), (7, 14)):
        for dy in range(2):
            for dx in range(2 + (cx % 3 == 0)):
                out[(cy + dy) % S, (cx + dx) % S] = chip[1 if dy == 0 else 0]
        out[cy, cx] = chip[2]
    return rgba(out)


SPRINKLES = ('e2333f', '3d95c2', 'f8d75a', '459f4a', 'ffffff', '7f45bb')


def icing_top(seed=901):
    """Pink icing with sprinkles."""
    out = paint(quant(0.6 * tnoise(4, 4, seed) + 0.4 * white(seed + 1), [14, 50, 36]), ramp('ea8fb6', 'f3a5c6', 'fabbd6'))
    r = np.random.default_rng(seed + 2)
    for i in range(13):
        y, x, side = int(r.integers(S)), int(r.integers(S)), r.random() < 0.5
        out[y, x] = out[(y + (not side)) % S, (x + side) % S] = hx(SPRINKLES[i % 6])
    return rgba(out)


def icing_side(seed=911):
    """Icing running down over cookie."""
    out, top = cookie(seed)[..., :3].copy(), icing_top()[..., :3]
    for x, d in enumerate([6, 7, 7, 5, 4, 5, 8, 9, 8, 6, 5, 6, 7, 10, 8, 6]):
        out[:d, x] = top[:d, x]
        out[d, x] = hx('c06a92')
        out[d + 1, x] = out[d + 1, x] * 0.75
    return rgba(out)


def paper(seed=921, blank=False):
    """A page: warm paper, with faint lines of writing unless it is blank."""
    out = paint(quant(crisp(seed, 0.4), [12, 50, 38]), ramp('e6dcc2', 'efe6cf', 'f6efdc'))
    r = np.random.default_rng(seed + 1)
    for y in () if blank else (2, 6, 10, 14):
        x = int(r.integers(0, 3))
        while x < S:
            n = int(r.integers(2, 5))
            out[y, x:min(S, x + n)] = hx('8d8371')
            x += n + 1
    return rgba(out)


def moon_dust(seed=931):
    """Moon dust: pale grey, with small pits lit from the upper left."""
    pal = ramp('6d6f76', '83858c', '979aa1', 'a9acb3', 'babdc4', 'cfd2d8')
    out = paint(quant(crisp(seed, 0.5), [10, 24, 36, 22, 8]) + 1, pal)
    for cy, cx, n in ((3, 3, 2), (10, 11, 3), (12, 4, 1), (4, 11, 1)):
        for dy in range(n):
            for dx in range(n):
                out[(cy + dy) % S, (cx + dx) % S] = pal[0]
        for k in range(n):
            out[(cy + n) % S, (cx + k) % S] = pal[5]
            out[(cy + k) % S, (cx + n) % S] = pal[5]
    return rgba(out)


def turf(tint, seed):
    """Mown grass: short even blades, two shades for the stripes of a pitch."""
    v = 0.7 * white(seed) + 0.3 * tnoise(1, 4, seed + 1)
    return rgba(paint(quant(v, [10, 26, 38, 26]), tint_ramp(tint, [0.62, 0.72, 0.8, 0.88])))


def see_through(kind):
    """Clear glass (a pale frame and two glints) or a net (a white grid), open everywhere else."""
    out = np.zeros((S, S, 3))
    alpha = np.zeros((S, S), bool)
    for y in range(S):
        for x in range(S):
            if kind == 'net':
                on = x % 4 == 0 or y % 4 == 0
                out[y, x] = hx('f4f6f8') if (x + y) % 3 else hx('d5dade')
            else:
                rim = x in (0, 15) or y in (0, 15)
                on = rim or (x + y in (9, 10) and 2 < x < 8) or (x + y == 21 and 8 < x < 13)
                out[y, x] = hx('dff1f7') if not rim else hx('b9d7e2') if (x + y) % 2 else hx('cfe6ee')
            alpha[y, x] = on
    return rgba(out, alpha)


LIGHT_PLANK = ramp('a8844e', 'bb975c', 'c9a66a', 'd6b579', 'e1c48b', 'ecd3a0')


def fun_textures():
    t = {f'wool_{k}': wool(ramp(*v), 801 + i * 7) for i, (k, v) in enumerate(WOOLS.items())}
    for i, (k, cols) in enumerate({'red': ('7d1217', 'a5191f', 'c4232a', 'd83a3f', 'f0686a'), 'yellow': ('a87a12', 'cf9a17', 'eab520', 'f6c93a', 'ffe37c'),
                                   'blue': ('143a86', '1c4ca6', '265fc4', '3a77dc', '6fa2f2'), 'green': ('15602a', '1d7a37', '289546', '3bab58', '6fcf85')}.items()):
        t[f'brick_{k}_top'], t[f'brick_{k}_side'] = brick_toy(cols, 851 + i, True), brick_toy(cols, 851 + i, False)
    return {
        **t, 'pumpkin_top': pumpkin(941, True), 'pumpkin_side': pumpkin(942, False), 'hay_top': hay(951, True), 'hay_side': hay(952, False),
        'wheat': wheat(), 'candy': candy(), 'chocolate': chocolate(), 'cookie': cookie(), 'icing_top': icing_top(), 'icing_side': icing_side(),
        'paper': paper(), 'moon_dust': moon_dust(), 'turf_light': turf('8fd15a', 961), 'turf_dark': turf('70b648', 971),
        'light_planks': planks_of(LIGHT_PLANK, 981, '8a6838', '94713f'),
        'autumn_leaves': leaves('d9782a', seed=991, holes=0.22), 'gold_leaves': leaves('d8a92c', seed=996, holes=0.24),
        'net': see_through('net'), 'clear_glass': see_through('glass'), 'page': paper(925, True),
    }


# ---------------------------------------------------------------- stage 7 (2026-12-23): what throws you

def pad(kind, top):
    """A jump pad (amber, an arrow pointing out from the middle on every side) or a wind spot (sky blue, a swirl) set in a
    dark steel frame. Bright and round, so it can never be taken for floor."""
    out = np.zeros((S, S, 3))
    frame = ramp('1d2230', '2c3447', '414c63', '5b6883')
    hot = ramp('8a4300', 'd97a08', 'ffae1f', 'ffd76a', 'fff3c0') if kind == 'jump' else ramp('1b5f8f', '2f95cf', '66c8f2', 'a9e6ff', 'eefaff')
    v = white(1201 if kind == 'jump' else 1211)
    for y in range(S):
        for x in range(S):
            if not top:
                k = 2 if y in (0, 1) else 1 if y < 8 else 0
                c = frame[min(3, k + (v[y, x] > 0.8))]
                if 3 <= y <= 5 and x % 8 not in (0, 7):
                    c = hot[2 if y == 3 else 1]
                out[y, x] = c
                continue
            dx, dy = x - 7.5, y - 7.5
            d = math.hypot(dx, dy)
            if max(abs(dx), abs(dy)) > 6.6:
                out[y, x] = frame[3 if (x == 0 or y == 0) else 1]
            elif d > 6.6:
                out[y, x] = frame[1 if v[y, x] > 0.3 else 0]
            elif kind == 'jump':
                a, b = max(abs(dx), abs(dy)), min(abs(dx), abs(dy))
                ring = (a + b) % 4.4                                 # chevrons on all four sides
                out[y, x] = hot[4 if d < 1.6 else 3 if ring < 1.6 else 1 if ring < 3 else 2]
            else:
                band = math.sin(2 * math.atan2(dy, dx) - d * 1.05)
                out[y, x] = hot[4 if d < 1.4 or band > 0.6 else 3 if band > 0.1 else 2 if band > -0.6 else 1]
    return rgba(out)


def rubber(seed=1221):
    """Shiny bath-toy rubber: bright even yellow with a soft sheen and a few glints."""
    v = 0.75 * tnoise(8, 8, seed) + 0.25 * white(seed + 1)
    out = paint(quant(v, [14, 34, 34, 18]), ramp('f2bf1d', 'fbcf2e', 'ffdb45', 'ffe76c'))
    for (x, y) in ((3, 3), (4, 3), (3, 4), (11, 9), (12, 9)):
        out[y, x] = hx('fff6bd')
    return rgba(out)


def foam(seed=1231):
    """Bath foam: white, full of small round bubbles with pale blue rims."""
    out = paint(quant(0.6 * tnoise(4, 4, seed) + 0.4 * white(seed + 1), [20, 45, 35]), ramp('e4f0f7', 'f1f8fc', 'ffffff'))
    r = np.random.default_rng(seed)
    for _ in range(9):
        cx, cy, rad = r.integers(0, 16), r.integers(0, 16), 1.2 + r.random() * 1.5
        for y in range(S):
            for x in range(S):
                dx, dy = (x - cx + 8) % 16 - 8, (y - cy + 8) % 16 - 8      # it repeats from block to block
                d = math.hypot(dx, dy)
                if abs(d - rad) < 0.55:
                    out[y, x] = hx('bfdcec' if dx + dy > 0 else 'd6eaf5')
                elif d < rad and dx + dy < -0.6:
                    out[y, x] = hx('ffffff')
    return rgba(out)


def goal_textures():
    from .icons import cobweb
    return {'cobweb': cobweb(), 'rubber': rubber(), 'foam': foam(), **{f'{k}_{f}': pad(k.split('_')[0], f == 'top') for k in ('jump_pad', 'wind_spot') for f in ('top', 'side')}}
