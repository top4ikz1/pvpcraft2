"""Stage 1 mockup art in Minecraft's style, all made here in code. Nothing is copied from Mojang's files.

- blocks/*.png   16x16 block textures (grass, dirt, stone, stone bricks, oak log, leaves, sand, water, planks, snow), shown 4x
- items/block.png the placeable block as an inventory cube (oak planks)
- chars/c1..c8   blocky characters (head 8, body 12, arms and legs 12 pixels tall) rendered in 3D at a three-quarter angle
- chars/h1..h8   the same characters' heads, for avatars
- scene-menu.png  a 3D render of a block landscape (menu background)
- scene-arena.png first-person view in a stone-brick duel arena (HUD background)

The scenes are ray-traced voxel worlds with Minecraft-style face shading (top 1.0, north/south 0.8, east/west 0.6),
smooth-lighting corners, distance fog, a square sun and flat clouds.
Run: python tools/make_mock_art.py <out_dir>"""
import sys, os, math, time
import numpy as np
from PIL import Image

OUT = sys.argv[1]
for d in ('chars', 'blocks', 'items'):
    os.makedirs(f'{OUT}/{d}', exist_ok=True)
rng = np.random.default_rng(7)


def hx(h):
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def pal(*hs):
    return np.stack([hx(h) for h in hs])


def noisy(p, w, size=(16, 16)):
    return p[rng.choice(len(p), size=size, p=w)]


# ---------------------------------------------------------------- block textures (16x16)
TEX = {}
G = pal('59902f', '64a034', '6fac3b', '7bb944', '88c54d'); GW = [0.12, 0.25, 0.3, 0.22, 0.11]
TEX['grass_top'] = noisy(G, GW)
D = pal('5b3d27', '69472e', '785236', '875d3e', '946746')
TEX['dirt'] = noisy(D, [0.1, 0.25, 0.3, 0.25, 0.1])
for _ in range(6):
    TEX['dirt'][rng.integers(16), rng.integers(16)] = hx('a9876a')


def topped(base, top_p, top_w, k=1.0):
    t = base.copy()
    for x in range(16):
        d = 3 + (rng.random() < 0.55) + (rng.random() < 0.25)
        t[:d, x] = top_p[rng.choice(len(top_p), size=d, p=top_w)] * k
    return t


TEX['grass_side'] = topped(TEX['dirt'], G, GW, 0.94)
S = pal('6a6a6a', '747474', '7d7d7d', '878787', '919191')
TEX['stone'] = noisy(S, [0.1, 0.22, 0.36, 0.22, 0.1])
for _ in range(8):
    y, x, n = rng.integers(16), rng.integers(16), rng.integers(2, 5)
    for i in range(n):
        TEX['stone'][y, (x + i) % 16] = S[0] * 0.93

sb = noisy(pal('7b7b7b', '838383', '8c8c8c', '959595'), [0.2, 0.3, 0.3, 0.2])
for y in range(16):
    row, yy = y // 8, y % 8
    mort = (7, 15) if row == 0 else (3, 11)
    for x in range(16):
        if yy == 7 or x in mort:
            sb[y, x] = hx('4f4f4f') * (0.95 + 0.1 * rng.random())
        elif yy == 0 or (x - 1) % 16 in mort:
            sb[y, x] *= 1.12
        elif yy == 6 or (x + 1) % 16 in mort:
            sb[y, x] *= 0.84
TEX['stone_bricks'] = np.clip(sb, 0, 255)

L = pal('4d3820', '5a4226', '674b2c', '735433')
cols = rng.choice(4, size=16, p=[0.2, 0.3, 0.3, 0.2])
side = np.zeros((16, 16, 3))
for x in range(16):
    for y in range(16):
        side[y, x] = L[int(np.clip(cols[x] + rng.choice([-1, 0, 0, 0, 1]), 0, 3))]
for _ in range(5):
    x, y0, n = rng.integers(16), rng.integers(16), rng.integers(3, 7)
    for i in range(n):
        side[(y0 + i) % 16, x] = L[0] * 0.88
TEX['log_side'] = side
top = np.zeros((16, 16, 3))
RING = pal('b8925d', 'a5814e', '9a7646')
for y in range(16):
    for x in range(16):
        r = max(abs(x - 7.5), abs(y - 7.5))
        top[y, x] = L[rng.integers(4)] if r > 6 else RING[int(r) % 2] * (0.96 + 0.08 * rng.random())
top[7:9, 7:9] = RING[2] * 0.85
TEX['log_top'] = top

TEX['leaves'] = noisy(pal('2a5a16', '35701d', '418526', '4d952e'), [0.2, 0.3, 0.3, 0.2])
TEX['leaves'][rng.random((16, 16)) < 0.14] = hx('1c3f0e')
TEX['sand'] = noisy(pal('cbbd80', 'd3c58a', 'dacd92', 'e1d59c'), [0.15, 0.3, 0.35, 0.2])
w = noisy(pal('2c5ccc', '3264d4', '386cdb', '3f75e2'), [0.2, 0.3, 0.3, 0.2])
TEX['water'] = (w + np.roll(w, 1, axis=1) + np.roll(w, -1, axis=1)) / 3
P = pal('9a764a', 'a07d4e', 'ac8857', 'b79361')
pl = noisy(P, [0.15, 0.3, 0.35, 0.2])
for y in range(16):
    band = y // 4
    for x in range(16):
        if y % 4 == 3:
            pl[y, x] = hx('6b5031')
        elif x == (3, 11, 7, 15)[band]:
            pl[y, x] = hx('7a5c39')
for _ in range(10):
    y, x, n = rng.integers(16), rng.integers(16), rng.integers(2, 4)
    if y % 4 != 3:
        for i in range(n):
            pl[y, (x + i) % 16] *= 0.9
TEX['planks'] = pl
SN = pal('e4ebf2', 'eef3f7', 'f4f8fb', 'fbfdfe')
TEX['snow'] = noisy(SN, [0.15, 0.3, 0.35, 0.2])
TEX['snow_side'] = topped(TEX['dirt'], SN, [0.15, 0.3, 0.35, 0.2])

for name in ('grass_side', 'grass_top', 'dirt', 'stone', 'stone_bricks', 'log_side', 'log_top', 'leaves', 'sand',
             'water', 'planks', 'snow'):
    Image.fromarray(np.clip(TEX[name], 0, 255).astype(np.uint8)).resize((64, 64), Image.NEAREST).save(
        f'{OUT}/blocks/{name}.png')

NAMES = list(TEX)
TI = {n: i for i, n in enumerate(NAMES)}
T = np.stack([TEX[n] for n in NAMES])                       # (n, 16, 16, 3)
MIPS = [T]
for lvl in range(1, 5):
    s = 16 >> lvl
    MIPS.append(T.reshape(len(NAMES), s, 16 // s, s, 16 // s, 3).mean(axis=(2, 4)))

AIR, GRASS, DIRT, STONE, LOG, LEAVES, SAND, WATER, BRICKS, PLANKS, SNOW = range(11)
FACE = np.zeros((11, 3), int)                                # per block: top, side, bottom
for b, (t, s, bt) in {GRASS: ('grass_top', 'grass_side', 'dirt'), DIRT: ('dirt',) * 3, STONE: ('stone',) * 3,
                      LOG: ('log_top', 'log_side', 'log_top'), LEAVES: ('leaves',) * 3, SAND: ('sand',) * 3,
                      WATER: ('water',) * 3, BRICKS: ('stone_bricks',) * 3, PLANKS: ('planks',) * 3,
                      SNOW: ('snow', 'snow_side', 'dirt')}.items():
    FACE[b] = (TI[t], TI[s], TI[bt])
OCCLUDES = np.ones(11, bool); OCCLUDES[AIR] = False; OCCLUDES[WATER] = False


# ---------------------------------------------------------------- voxel ray tracer
def trace(world, eye, d, maxd):
    N = len(d)
    X, Y, Z = world.shape
    cell = np.tile(np.floor(eye).astype(np.int32), (N, 1))
    step = np.where(d > 0, 1, -1).astype(np.int32)
    with np.errstate(divide='ignore'):
        inv = 1.0 / d
    tdel = np.abs(inv); tdel[~np.isfinite(tdel)] = 1e30
    tmax = (cell + (step > 0) - eye) * inv
    tmax[d == 0] = 1e30
    ht = np.full(N, np.inf); hax = np.zeros(N, np.int8); hid = np.zeros(N, np.uint8); hc = np.zeros((N, 3), np.int32)
    act = np.arange(N)
    while act.size:
        tm = tmax[act]
        ax = np.argmin(tm, axis=1)
        tc = tm[np.arange(act.size), ax]
        cell[act, ax] += step[act, ax]
        tmax[act, ax] += tdel[act, ax]
        c = cell[act]
        out = ((c[:, 0] < 0) | (c[:, 0] >= X) | (c[:, 1] < 0) | (c[:, 1] >= Y) | (c[:, 2] < 0) | (c[:, 2] >= Z)
               | (tc > maxd))
        b = np.zeros(act.size, np.uint8)
        ib = ~out
        b[ib] = world[c[ib, 0], c[ib, 1], c[ib, 2]]
        h = b > 0
        ht[act[h]] = tc[h]; hax[act[h]] = ax[h]; hid[act[h]] = b[h]; hc[act[h]] = c[h]
        act = act[~out & ~h]
    return ht, hax, hid, hc


def solid_at(world, c):
    X, Y, Z = world.shape
    ib = (c[:, 0] >= 0) & (c[:, 0] < X) & (c[:, 1] >= 0) & (c[:, 1] < Y) & (c[:, 2] >= 0) & (c[:, 2] < Z)
    s = np.zeros(len(c), bool)
    s[ib] = OCCLUDES[world[c[ib, 0], c[ib, 1], c[ib, 2]]]
    return s.astype(float)


AOL = np.array([0.52, 0.68, 0.84, 1.0])
TANG = np.array([[1, 2], [0, 2], [0, 1]])


def smooth_light(world, cell, n, axis, frac):
    """Minecraft-style vertex ambient occlusion, interpolated across the face."""
    N = len(cell)
    base = cell + n
    A = TANG[axis]
    r = np.arange(N)
    cache = {}

    def s(oa, ob):
        if (oa, ob) not in cache:
            c = base.copy()
            c[r, A[:, 0]] += oa
            c[r, A[:, 1]] += ob
            cache[(oa, ob)] = solid_at(world, c)
        return cache[(oa, ob)]

    fa, fb = frac[r, A[:, 0]], frac[r, A[:, 1]]
    out = np.zeros(N)
    for sa in (-1, 1):
        for sbb in (-1, 1):
            s1, s2, cr = s(sa, 0), s(0, sbb), s(sa, sbb)
            ao = np.where(s1 + s2 == 2, 0, 3 - (s1 + s2 + cr)).astype(int)
            wa = fa if sa == 1 else 1 - fa
            wb = fb if sbb == 1 else 1 - fb
            out += AOL[ao] * wa * wb
    return out


ZEN, HOR = hx('79a6ff'), hx('c3d9ff')


def sky(d, sun, cloud_map, eye, cloud_y):
    k = np.clip(d[:, 1] / 0.5, 0, 1) ** 0.75
    c = HOR * (1 - k[:, None]) + ZEN * k[:, None]
    c[d[:, 1] < 0] = HOR * 0.97
    s = sun / np.linalg.norm(sun)
    a = np.cross(s, [0, 1, 0]); a /= np.linalg.norm(a)
    b = np.cross(a, s)
    dots = d @ s
    with np.errstate(divide='ignore', invalid='ignore'):
        x, y = (d @ a) / dots, (d @ b) / dots
    front = dots > 0
    m = np.maximum(np.abs(x), np.abs(y))
    glow = np.where(front, np.clip(1 - m / 0.45, 0, 1) ** 2 * 0.35, 0)
    c = c * (1 - glow[:, None]) + hx('fff4d0') * glow[:, None]
    c[front & (m < 0.075)] = c[front & (m < 0.075)] * 0.4 + hx('fff6cf') * 0.6
    c[front & (m < 0.05)] = hx('fffdf0')
    if cloud_map is not None:
        up = d[:, 1] > 0.02
        tcl = np.where(up, (cloud_y - eye[1]) / np.where(up, d[:, 1], 1), np.inf)
        px, pz = eye[0] + d[:, 0] * tcl, eye[2] + d[:, 2] * tcl
        ok = up & np.isfinite(px)
        ci = np.zeros(len(d), int); cj = np.zeros(len(d), int)
        ci[ok] = np.floor(px[ok] / 12).astype(int) % cloud_map.shape[0]
        cj[ok] = np.floor(pz[ok] / 12).astype(int) % cloud_map.shape[1]
        inside = ok & cloud_map[ci, cj]
        al = 0.85 * (1 - np.clip((tcl - 90) / 300, 0, 1))
        al = np.where(inside, al, 0)
        c = c * (1 - al[:, None]) + hx('f6f9ff') * al[:, None]
    return c


def render(world, eye, yaw, pitch, W, H, sun, cloud_y, vfov=70, fog=(40, 100), maxd=130, clouds=0.6):
    t0 = time.time()
    eye = np.array(eye, float)
    yaw, pitch = math.radians(yaw), math.radians(pitch)
    f = np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)])
    rt = np.cross(f, [0, 1, 0]); rt /= np.linalg.norm(rt)
    up = np.cross(rt, f)
    th = math.tan(math.radians(vfov) / 2)
    jj, ii = np.meshgrid(np.arange(W), np.arange(H))
    u = ((jj + 0.5) / W * 2 - 1) * th * W / H
    v = (1 - (ii + 0.5) / H * 2) * th
    d = f + u[..., None] * rt + v[..., None] * up
    d = (d / np.linalg.norm(d, axis=2, keepdims=True)).reshape(-1, 3)
    ht, hax, hid, hc = trace(world, eye, d, maxd)
    cm = vnoise(64, 64, 3, 99) > clouds
    col = sky(d, np.array(sun, float), cm, eye, cloud_y)
    hit = np.isfinite(ht)
    idx = np.nonzero(hit)[0]
    dd, t, ax, cell, bid = d[idx], ht[idx], hax[idx].astype(int), hc[idx], hid[idx].astype(int)
    r = np.arange(len(idx))
    p = eye + dd * t[:, None]
    n = np.zeros((len(idx), 3), np.int32)
    n[r, ax] = -np.sign(dd[r, ax]).astype(np.int32)
    frac = np.clip(p - cell, 0, 0.9999)
    ftype = np.where(ax == 1, np.where(n[:, 1] > 0, 0, 2), 1)
    uu = np.where(ax == 1, frac[:, 0], np.where(ax == 0, frac[:, 2], frac[:, 0]))
    flip = ((ax == 0) & (n[:, 0] < 0)) | ((ax == 2) & (n[:, 2] > 0))
    uu = np.where(flip, 0.9999 - uu, uu)
    vv = np.where(ax == 1, frac[:, 2], 0.9999 - frac[:, 1])
    tex = FACE[bid, ftype]
    dn = np.abs(dd[r, ax])
    foot = t * (2 * th / H) * 16 / np.sqrt(np.maximum(dn, 0.05))
    lvl = np.clip(np.floor(np.log2(np.maximum(foot, 1))), 0, 4).astype(int)
    tc = np.zeros((len(idx), 3))
    for l in range(5):
        m = lvl == l
        if m.any():
            s = 16 >> l
            tc[m] = MIPS[l][tex[m], (vv[m] * s).astype(int), (uu[m] * s).astype(int)]
    shade = np.where(ax == 1, np.where(n[:, 1] > 0, 1.0, 0.5), np.where(ax == 2, 0.8, 0.6))
    ao = smooth_light(world, cell, n, ax, frac)
    c = tc * (shade * ao)[:, None]
    wm = bid == WATER
    c[wm] = c[wm] * 0.7 + HOR * 0.3
    fg = np.clip((t - fog[0]) / (fog[1] - fog[0]), 0, 1)[:, None]
    col[idx] = c * (1 - fg) + HOR * fg
    print(f'  rendered {W}x{H} in {time.time() - t0:.1f} s')
    return Image.fromarray(np.clip(col, 0, 255).astype(np.uint8).reshape(H, W, 3))


# ---------------------------------------------------------------- world building
def vnoise(nx, nz, cell, seed):
    r = np.random.default_rng(seed)
    g = r.random((nx // cell + 2, nz // cell + 2))
    xs, zs = np.arange(nx) / cell, np.arange(nz) / cell
    x0, z0 = xs.astype(int), zs.astype(int)
    fx, fz = xs - x0, zs - z0
    fx, fz = (fx * fx * (3 - 2 * fx))[:, None], (fz * fz * (3 - 2 * fz))[None, :]
    a, b = g[np.ix_(x0, z0)], g[np.ix_(x0 + 1, z0)]
    c, e = g[np.ix_(x0, z0 + 1)], g[np.ix_(x0 + 1, z0 + 1)]
    return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + e * fx) * fz


def terrain(hmap, Y, water, snow=999):
    X, Z = hmap.shape
    w = np.zeros((X, Y, Z), np.uint8)
    ys = np.arange(Y)[None, :, None]
    h = hmap[:, None, :]
    w[ys <= h] = STONE
    w[(ys < h) & (ys > h - 4)] = DIRT
    pad = np.pad(hmap, 1, mode='edge')
    slope = np.max(np.abs(np.stack([pad[2:, 1:-1], pad[:-2, 1:-1], pad[1:-1, 2:], pad[1:-1, :-2]]) - hmap), axis=0)
    xs, zs = np.meshgrid(np.arange(X), np.arange(Z), indexing='ij')
    topb = np.full((X, Z), GRASS, np.uint8)
    topb[hmap <= water + 1] = SAND
    topb[slope >= 3] = STONE
    topb[hmap >= snow] = SNOW
    w[xs, hmap, zs] = topb
    sm = (topb == SAND) | (topb == STONE)
    for k in range(1, 4):
        w[xs[sm], hmap[sm] - k, zs[sm]] = np.where(topb[sm] == SAND, SAND, STONE)
    w[(ys > h) & (ys <= water)] = WATER
    return w, topb


def tree(w, x, y, z, hgt, r):
    for i in range(1, hgt + 1):
        w[x, y + i, z] = LOG
    tp = y + hgt
    for dy, rad in ((-2, 2), (-1, 2), (0, 1), (1, 1)):
        for dx in range(-rad, rad + 1):
            for dz in range(-rad, rad + 1):
                corner = abs(dx) == rad and abs(dz) == rad
                if corner and (dy == 1 or r.random() < 0.5):
                    continue
                if w[x + dx, tp + dy, z + dz] == AIR:
                    w[x + dx, tp + dy, z + dz] = LEAVES


def plant_trees(w, hmap, topb, chance, keep, seed, zmin=0, hmax=99):
    r = np.random.default_rng(seed)
    X, Z = hmap.shape
    for x in range(3, X - 3):
        for z in range(max(3, zmin), Z - 3):
            if topb[x, z] == GRASS and hmap[x, z] < hmax and keep(x, z) and r.random() < chance:
                if (w[x - 1:x + 2, hmap[x, z] + 1, z - 1:z + 2] == AIR).all():
                    tree(w, x, hmap[x, z], z, int(r.integers(4, 7)), r)


# ---------------------------------------------------------------- menu scene: hills, a lake, trees, far mountains
t0 = time.time()
X, Y, Z = 256, 84, 224
xs, zs = np.meshgrid(np.arange(X), np.arange(Z), indexing='ij')
h = 31 + (vnoise(X, Z, 48, 1) - 0.5) * 16 + (vnoise(X, Z, 20, 2) - 0.5) * 8 + (vnoise(X, Z, 8, 3) - 0.5) * 3
far = np.clip((zs - 95) / 70, 0, 1)
h += far * vnoise(X, Z, 34, 4) ** 1.4 * 46
h -= 11 * np.exp(-((xs - 152) ** 2 + (zs - 66) ** 2) / (2 * 15 ** 2))
hmap = np.clip(np.round(h), 4, Y - 10).astype(int)
WATER_Y = 28
world, topb = terrain(hmap, Y, WATER_Y, snow=58)
cx0, cz0 = 128, 14
plant_trees(world, hmap, topb, 1 / 38, lambda x, z: abs(x - cx0) + abs(z - cz0) > 10, 5, zmin=0, hmax=50)
eye = (cx0 + 0.5, hmap[cx0, cz0] + 8.6, cz0 + 0.5)
print('menu world built', f'{time.time() - t0:.1f} s', 'eye', eye)
render(world, eye, -8, -9, 1366, 768, sun=(-0.377, 0.259, 0.889), cloud_y=74, clouds=0.66).save(f'{OUT}/scene-menu.png')

# ---------------------------------------------------------------- arena scene: first person in a duel arena
X, Y, Z = 256, 60, 256
xs, zs = np.meshgrid(np.arange(X), np.arange(Z), indexing='ij')
AX0, AX1, AZ0, AZ1 = 118, 138, 112, 144                       # arena floor, inclusive
dist = np.maximum(np.maximum(AX0 - xs, xs - AX1), np.maximum(AZ0 - zs, zs - AZ1))
hills = np.clip((dist - 6) / 40, 0, 1) * ((vnoise(X, Z, 40, 11) - 0.3) * 22 + (vnoise(X, Z, 12, 12) - 0.5) * 4)
hmap = np.clip(np.round(20 + hills), 6, Y - 10).astype(int)
hmap[dist <= 4] = 20
world, topb = terrain(hmap, Y, 14)
world[AX0:AX1 + 1, 20, AZ0:AZ1 + 1] = BRICKS
world[AX0:AX1 + 1, 20, 128] = PLANKS                          # centre line
for x in range(AX0 - 1, AX1 + 2):
    for z in range(AZ0 - 1, AZ1 + 2):
        if x in (AX0 - 1, AX1 + 1) or z in (AZ0 - 1, AZ1 + 1):
            world[x, 20, z] = BRICKS
            world[x, 21:23, z] = BRICKS
            if (x - AX0 + 1) % 6 == 0 and (z - AZ0 + 1) % 6 == 0 or (x in (AX0 - 1, AX1 + 1) and (z - AZ0 + 1) % 6 == 0) \
                    or (z in (AZ0 - 1, AZ1 + 1) and (x - AX0 + 1) % 6 == 0):
                world[x, 21:25, z] = LOG
plant_trees(world, hmap, topb, 1 / 30, lambda x, z: (x < AX0 - 4 or x > AX1 + 4 or z < AZ0 - 4 or z > AZ1 + 4), 21)
eye = (128.5, 21 + 1.62, 121.5)
render(world, eye, 0, -11, 1366, 768, sun=(0.5, 0.55, 1.0), cloud_y=52, fog=(45, 110)).save(f'{OUT}/scene-arena.png')


# ---------------------------------------------------------------- characters and inventory cube (box renderer)
def render_boxes(boxes, yaw, pitch, ppu, ss=3, size=None):
    """Orthographic render of textured boxes. boxes: (x0, y0, z0, x1, y1, z1, faces) in texel units.
    faces maps '+x' '-x' '+y' '-y' '+z' '-z' to (rows, cols, 3) arrays."""
    yaw, pitch = math.radians(yaw), math.radians(pitch)
    c = np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)])
    rt = np.cross([0, 1, 0], c); rt /= np.linalg.norm(rt)
    up = np.cross(c, rt)
    corners = np.array([[b[i], b[j], b[k]] for b in boxes for i in (0, 3) for j in (1, 4) for k in (2, 5)], float)
    px, py = corners @ rt, corners @ up
    m = 0.6
    x0, x1, y0, y1 = px.min() - m, px.max() + m, py.min() - m, py.max() + m
    if size:
        span = max(x1 - x0, y1 - y0)
        cxm, cym = (x0 + x1) / 2, (y0 + y1) / 2
        x0, x1, y0, y1 = cxm - span / 2, cxm + span / 2, cym - span / 2, cym + span / 2
        Wp = Hp = size * ss
    else:
        Wp, Hp = int(math.ceil((x1 - x0) * ppu)) * ss, int(math.ceil((y1 - y0) * ppu)) * ss
    jj, ii = np.meshgrid(np.arange(Wp), np.arange(Hp))
    ux = x0 + (jj + 0.5) / Wp * (x1 - x0)
    uy = y1 - (ii + 0.5) / Hp * (y1 - y0)
    O = (ux[..., None] * rt + uy[..., None] * up + c * 200).reshape(-1, 3)
    dv = -c
    best = np.full(len(O), np.inf)
    col = np.zeros((len(O), 4))
    SH = {'+y': 1.0, '+z': 0.9, '+x': 0.74, '-x': 0.66, '-z': 0.55, '-y': 0.5}
    with np.errstate(divide='ignore', invalid='ignore'):
        inv = 1 / dv
    for b in boxes:
        lo, hi = np.array(b[0:3], float), np.array(b[3:6], float)
        t1, t2 = (lo - O) * inv, (hi - O) * inv
        tn, tf = np.minimum(t1, t2), np.maximum(t1, t2)
        tnear, tfar = tn.max(axis=1), tf.min(axis=1)
        ax = tn.argmax(axis=1)
        hit = (tnear <= tfar) & (tnear < best)
        if not hit.any():
            continue
        i = np.nonzero(hit)[0]
        p = O[i] + dv * tnear[i][:, None]
        a = ax[i]
        for axis in range(3):
            for sgn in (-1, 1):
                sel = (a == axis) & (np.sign(-dv[axis]) == sgn)
                if not sel.any():
                    continue
                key = ('+' if sgn > 0 else '-') + 'xyz'[axis]
                tex = b[6][key]
                q = p[sel]
                rows, cols = tex.shape[:2]
                if axis == 2:
                    uu = (q[:, 0] - lo[0]) if sgn > 0 else (hi[0] - q[:, 0])
                    vv = hi[1] - q[:, 1]
                elif axis == 0:
                    uu = (hi[2] - q[:, 2]) if sgn > 0 else (q[:, 2] - lo[2])
                    vv = hi[1] - q[:, 1]
                else:
                    uu = q[:, 0] - lo[0]
                    vv = (q[:, 2] - lo[2]) if sgn > 0 else (hi[2] - q[:, 2])
                rr = np.clip(vv.astype(int), 0, rows - 1)
                cc = np.clip(uu.astype(int), 0, cols - 1)
                k = i[sel]
                col[k, :3] = tex[rr, cc] * SH[key]
                col[k, 3] = 255
                best[k] = tnear[k]
    im = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8).reshape(Hp, Wp, 4), 'RGBA')
    return im.reduce(ss)


LOOKS = [
    # skin, hair, shirt, pants, shoes, eyes
    ('e0ac7e', '22160e', '34405e', '262a36', '18181d', '6a4a2a'),
    ('a8714a', '1d1410', 'd9822b', '2d3b52', '1c1c22', '4a2e1a'),
    ('f1c7a0', 'e3b347', '3f7fd6', '2b2f40', '3b2a1c', '2f7d4f'),
    ('7a4b2f', '120d0b', 'b83a3a', '23252e', '15151a', '2b1a10'),
    ('d9a27a', 'a33f1f', '7448b8', '30323e', '24202a', '4a8a3a'),
    ('c48a62', '5a3a22', 'e8e4d8', '6a5a46', '3a2a1a', '3a5aa8'),
    ('efc3a0', '1f2a44', '3f8f4a', '2f3448', '1d2230', '1f2a44'),
    ('8f5a3c', 'd8d8d8', '444b5c', '1f222b', '101014', '5a3a22'),
]


def fill(rows, cols, color, var=0.07):
    k = 1 + rng.choice([-var, 0, 0, var], size=(rows, cols))
    return color[None, None, :] * k[..., None]


def skin_parts(look):
    skin, hair, shirt, pants, shoes, eyes = map(hx, look)
    head = {k: fill(8, 8, skin) for k in ('+x', '-x', '+y', '-y', '+z', '-z')}
    head['+y'] = fill(8, 8, hair)
    head['-z'] = fill(8, 8, hair); head['-z'][7] = skin * 0.9
    f = head['+z']
    f[0:2] = fill(2, 8, hair); f[2, 0] = f[2, 7] = hair; f[2, 1] = hair; f[3, 0] = f[3, 7] = hair
    f[4, 1], f[4, 2], f[4, 5], f[4, 6] = hx('f2f2f2'), eyes, eyes, hx('f2f2f2')
    f[5, 3:5] = skin * 0.82
    f[6, 3:5] = skin * 0.68
    for key in ('+x', '-x'):
        s = head[key]
        s[0:2] = fill(2, 8, hair)
        back = slice(0, 4) if key == '+x' else slice(4, 8)
        s[2:5, back] = fill(3, 4, hair)
        s[4, 3 if key == '+x' else 4] = skin * 0.78
    body = {k: fill(12, 8 if k in ('+z', '-z') else 4, shirt) for k in ('+x', '-x', '+z', '-z')}
    body['+y'] = fill(4, 8, shirt); body['-y'] = fill(4, 8, pants)
    body['+z'][0, 3:5] = skin * 0.95
    body['+z'][11] = pants * 1.1
    for k in ('+x', '-x', '-z'):
        body[k][11] = pants * 1.1

    def limb(top, low, split):
        fs = {}
        for k in ('+x', '-x', '+z', '-z'):
            a = fill(12, 4, low)
            a[:split] = fill(split, 4, top)
            fs[k] = a
        fs['+y'] = fill(4, 4, top)
        fs['-y'] = fill(4, 4, low)
        return fs

    arm = limb(shirt * 0.94, skin, 4)
    leg = limb(pants, pants, 12)
    for k in ('+x', '-x', '+z', '-z'):
        leg[k][9:] = fill(3, 4, shoes)
    leg['-y'] = fill(4, 4, shoes)
    return head, body, arm, leg


def character_boxes(look):
    head, body, arm, leg = skin_parts(look)
    arm2 = {k: v.copy() * 0.97 for k, v in arm.items()}
    leg2 = {k: v.copy() * 0.93 for k, v in leg.items()}
    return [
        (-4, 0, -2, 0, 12, 2, leg), (0, 0, -2, 4, 12, 2, leg2),
        (-4, 12, -2, 4, 24, 2, body),
        (-8, 12, -2, -4, 24, 2, arm), (4, 12, -2, 8, 24, 2, arm2),
        (-4, 24, -4, 4, 32, 4, head),
    ], head


for i, look in enumerate(LOOKS, 1):
    boxes, head = character_boxes(look)
    render_boxes(boxes, 28, 10, 8).save(f'{OUT}/chars/c{i}.png')
    render_boxes([(-4, 0, -4, 4, 8, 4, head)], 32, 18, 8, size=64).save(f'{OUT}/chars/h{i}.png')

# inventory cube for the placeable block (oak planks), lit like a block in an inventory slot
pf = {k: TEX['planks'] for k in ('+x', '-x', '+y', '-y', '+z', '-z')}
render_boxes([(0, 0, 0, 16, 16, 16, pf)], 45, 30, 4, size=64).save(f'{OUT}/items/block.png')
print('ok')
