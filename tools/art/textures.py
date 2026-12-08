"""16x16 block and plant textures in the style of modern Minecraft, all made here in code.

Each texture is drawn from a few hand-picked tone ramps. Tones are laid out with tileable cluster noise (not random
speckle), then given shape: grass blades, pebbles, cracks, bark ridges, plank grain, brick bevels and leaf clusters
with see-through gaps. Nothing is copied from Mojang's files.
"""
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
GRASS = tint_ramp(GRASS_TINT, [0.50, 0.58, 0.66, 0.74, 0.83, 0.93])


def grass_top(seed=1):
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [6, 14, 25, 27, 18, 10])
    r = np.random.default_rng(seed + 3)
    for _ in range(14):                                       # short upright blades
        y, x = r.integers(S), r.integers(S)
        idx[y, x] = 5
        idx[(y + 1) % S, x] = max(idx[(y + 1) % S, x], 4)
        idx[(y + 2) % S, x] = min(idx[(y + 2) % S, x], 1)
    return rgba(paint(idx, GRASS))


DIRT = ramp('5a3d29', '684731', '765138', '835c40', '916848', 'a07655')


def dirt(seed=11):
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [8, 18, 26, 24, 16, 8])
    rgb = paint(idx, DIRT)
    r = np.random.default_rng(seed + 3)
    for _ in range(5):                                        # small pebbles with a shadow under them
        y, x = r.integers(S), r.integers(S)
        rgb[y, x] = hx('b08c68')
        rgb[y, (x + 1) % S] = hx('9c7a58')
        rgb[(y + 1) % S, x] = DIRT[0]
    return rgba(rgb)


def grass_side(seed=21):
    t = dirt(seed + 5)
    rgb = t[..., :3].copy()
    r = np.random.default_rng(seed)
    base = 3 + np.round(1.4 * (tnoise(4, 16, seed)[0] - 0.5) * 2).astype(int)
    drips = r.choice(S, size=4, replace=False)
    lens = base.copy()
    for x in drips:
        lens[x] += r.integers(2, 4)
        lens[(x + 1) % S] = max(lens[(x + 1) % S], lens[x] - 2)
    gv = 0.6 * tnoise(2, 2, seed + 2) + 0.4 * white(seed + 3)
    gidx = quant(gv, [10, 20, 30, 25, 15])
    for x in range(S):
        L = int(np.clip(lens[x], 2, 7))
        for y in range(L):
            k = gidx[y, x] + 1 if y < L - 1 else 0
            rgb[y, x] = GRASS[min(k, 5)] * 0.97
        rgb[L, x] = rgb[L, x] * 0.78                         # shade of the overhang on the dirt
    return rgba(rgb)


STONE = ramp('5e5e5e', '696969', '737373', '7d7d7d', '878787', '939393')


def stone(seed=31):
    v = 0.4 * tnoise(8, 8, seed) + 0.35 * tnoise(4, 4, seed + 1) + 0.15 * tnoise(2, 2, seed + 2) \
        + 0.1 * white(seed + 3)
    idx = quant(v, [7, 16, 27, 27, 16, 7])
    r = np.random.default_rng(seed + 4)
    for _ in range(3):                                        # hairline cracks with a lit edge
        y, x = r.integers(S), r.integers(S)
        for i in range(r.integers(2, 4)):
            idx[(y + i // 2) % S, (x + i) % S] = 0
            idx[(y + i // 2 - 1) % S, (x + i) % S] = 5
    return rgba(paint(idx, STONE))


def stone_bricks(seed=41):
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [10, 25, 35, 20, 10]) + 1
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
    v = 0.6 * tnoise(8, 8, seed) + 0.4 * white(seed + 1)
    idx = quant(v, [20, 40, 30, 10]) + 2
    pal = ramp('555a60', '6d7278', '868b91', '92979d', '9ca1a7', 'a6abb1', 'b4b9bf')
    out = paint(idx, pal)
    out[0, :] = pal[6]; out[:, 0] = pal[6]
    out[15, :] = pal[1]; out[:, 15] = pal[1]
    out[0, 15] = pal[3]; out[15, 0] = pal[3]
    out[1, 1:15] = pal[5]; out[1:15, 1] = pal[5]
    return rgba(out)


OAK = ramp('3a2a17', '47351e', '554026', '634b2d', '725734', '82643c')


def log_side(pal=OAK, seed=61, birch=False):
    col = tnoise(2, 16, seed)[0]
    v = col[None, :] * 0.6 + 0.4 * tnoise(1, 4, seed + 1)
    idx = quant(v, [8, 16, 26, 26, 16, 8])
    out = paint(idx, pal)
    r = np.random.default_rng(seed + 2)
    if birch:
        out[:] = paint(quant(0.5 * tnoise(4, 2, seed) + 0.5 * white(seed + 3), [15, 45, 40]),
                       ramp('c6c1b2', 'dcd8cc', 'e8e5db'))
        for _ in range(7):                                    # dark birch marks
            y, x, n = r.integers(S), r.integers(S), r.integers(2, 5)
            for i in range(n):
                out[y, (x + i) % S] = hx('2e2d2a') if i else hx('4a4843')
                if r.random() < 0.4:
                    out[(y + 1) % S, (x + i) % S] = hx('8c887d')
        return rgba(out)
    for x in range(S):                                        # bark ridges: a lit line beside a dark groove
        if col[x] < 0.35:
            for y in range(S):
                if r.random() < 0.85:
                    out[y, x] = pal[0]
                    out[y, (x + 1) % S] = pal[min(idx[y, (x + 1) % S] + 2, 5)]
    return rgba(out)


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


PLANK = ramp('765834', '86663d', '967447', 'a58251', 'b38f5a', 'bf9b63')


def planks(seed=81):
    v = 0.6 * tnoise(8, 1, seed) + 0.25 * tnoise(2, 1, seed + 1) + 0.15 * white(seed + 2)
    idx = quant(v, [6, 16, 28, 28, 16, 6])
    out = paint(idx, PLANK)
    for y in range(S):
        band = y // 4
        jx = (12, 4, 9, 1)[band]
        for x in range(S):
            if y % 4 == 3:
                out[y, x] = hx('5b4227')
            elif y % 4 == 0:
                out[y, x] = PLANK[min(idx[y, x] + 1, 5)]
            if x == jx and y % 4 != 3:
                out[y, x] = hx('614729')
                out[y, (x + 1) % S] = PLANK[5]
    return rgba(out)


def leaves(tint=FOLIAGE_TINT, seed=91, holes=0.24):
    pal = tint_ramp(tint, [0.36, 0.47, 0.58, 0.70, 0.84])
    m = 0.65 * tnoise(2, 2, seed) + 0.35 * white(seed + 1)
    alpha = m > np.quantile(m, holes)
    v = 0.5 * tnoise(2, 2, seed + 2) + 0.5 * white(seed + 3)
    idx = quant(v, [12, 24, 30, 22, 12])
    up = np.roll(alpha, 1, axis=0)
    left = np.roll(alpha, 1, axis=1)
    down = np.roll(alpha, -1, axis=0)
    right = np.roll(alpha, -1, axis=1)
    idx = np.where(~up | ~left, np.minimum(idx + 1, 4), idx)      # lit where the cluster edge faces the sky
    idx = np.where(~down | ~right, np.maximum(idx - 1, 0), idx)
    return rgba(paint(idx, pal), alpha)


def sand(seed=101):
    v = 0.45 * tnoise(4, 4, seed) + 0.35 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [10, 22, 34, 24, 10])
    out = paint(idx, ramp('cbbb82', 'd4c48c', 'dbcc96', 'e2d4a0', 'e9dcac'))
    r = np.random.default_rng(seed + 3)
    for _ in range(6):
        out[r.integers(S), r.integers(S)] = hx('b6a26e')
    return rgba(out)


def water(seed=111):
    v = 0.6 * tnoise(8, 2, seed) + 0.4 * tnoise(4, 1, seed + 1)
    idx = quant(v, [15, 30, 35, 20])
    return rgba(paint(idx, tint_ramp('3f76e4', [0.72, 0.82, 0.92, 1.02])))


def snow(seed=121):
    v = 0.6 * tnoise(4, 4, seed) + 0.4 * white(seed + 1)
    return rgba(paint(quant(v, [15, 35, 35, 15]), ramp('e2e9f0', 'edf2f7', 'f5f8fb', 'fdfeff')))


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
        **stage3_textures(), **arena_detail_textures(), **arena_extra_textures(),
    }


# ---------------------------------------------------------------- stage 3: Frostforge, Vine Court, placed blocks

def lava(seed=151):
    """Molten rock: bright swirls over a dark crust, lit from inside."""
    v = 0.55 * tnoise(4, 4, seed) + 0.3 * tnoise(8, 8, seed + 1) + 0.15 * white(seed + 2)
    idx = quant(v, [10, 18, 26, 24, 14, 8])
    return rgba(paint(idx, ramp('b8360c', 'd04d10', 'e4691a', 'f08a22', 'f8ad35', 'fdd35a')))


def magma(seed=161):
    """Dark magma rock with glowing cracks."""
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [12, 30, 34, 24])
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
    v = 0.6 * tnoise(8, 8, seed) + 0.4 * white(seed + 1)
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
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(8, 8, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [12, 30, 34, 24])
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
    v = col[None, :] * 0.65 + 0.35 * tnoise(1, 4, seed + 1)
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
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [20, 35, 30, 15])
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
    shade = quant(0.5 * tnoise(2, 2, seed + 2) + 0.5 * white(seed + 3), [20, 30, 30, 20])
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
    v = 0.6 * tnoise(8, 8, seed) + 0.4 * white(seed + 1)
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
    shade = quant(0.5 * tnoise(2, 2, seed + 2) + 0.5 * white(seed + 3), [20, 30, 30, 20])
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
    v = 0.5 * tnoise(4, 4, seed) + 0.5 * white(seed + 1)
    idx = quant(v, [15, 35, 35, 15]) + 2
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
    """Blackstone: dark rock laid out like stone (broad soft patches, a few hairline cracks with a lit edge).
    2026-12-07: the gold flecks are gone; they read as random specks."""
    v = 0.45 * tnoise(8, 8, seed) + 0.35 * tnoise(4, 4, seed + 1) + 0.2 * tnoise(2, 2, seed + 2)
    idx = quant(v, [8, 18, 30, 28, 16])
    r = np.random.default_rng(seed + 4)
    for _ in range(3):
        y, x = r.integers(S), r.integers(S)
        for i in range(r.integers(2, 4)):
            idx[(y + i // 2) % S, (x + i) % S] = 0
            idx[(y + i // 2 - 1) % S, (x + i) % S] = 4
    return rgba(paint(idx, ramp('1c191e', '26222a', '2f2b33', '38333c', '433d47')))


def moss(seed=331):
    """A moss block: soft, clumpy green."""
    v = 0.55 * tnoise(4, 4, seed) + 0.25 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [10, 22, 30, 24, 14])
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
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [8, 16, 26, 28, 22])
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
    v = 0.55 * tnoise(4, 4, seed) + 0.25 * tnoise(8, 8, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [14, 30, 34, 22])
    out = paint(idx, ramp('3f6fd6', '4c7fe0', '5a8deb', '6c9cf2'))
    r = np.random.default_rng(seed + 3)
    for _ in range(4):
        y, x = r.integers(S), r.integers(S)
        for i in range(r.integers(3, 6)):
            out[(y + i) % S, (x + i // 2) % S] = hx('9cc0ff')
    return rgba(out)


def blackstone_bricks(seed=391):
    """Polished blackstone bricks: dark bricks with fine lit bevels (the forge walls)."""
    v = 0.5 * tnoise(4, 4, seed) + 0.3 * tnoise(2, 2, seed + 1) + 0.2 * white(seed + 2)
    idx = quant(v, [10, 25, 35, 20, 10]) + 1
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
