"""Block worlds for the mockup scenes: terrain, trees, plants, the duel arena and the three map previews."""
import numpy as np
from .render import B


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
    w[ys <= h] = B['stone']
    w[(ys < h) & (ys > h - 4)] = B['dirt']
    pad = np.pad(hmap, 1, mode='edge')
    slope = np.max(np.abs(np.stack([pad[2:, 1:-1], pad[:-2, 1:-1], pad[1:-1, 2:], pad[1:-1, :-2]]) - hmap), axis=0)
    xs, zs = np.meshgrid(np.arange(X), np.arange(Z), indexing='ij')
    topb = np.full((X, Z), B['grass'], np.uint8)
    topb[hmap <= water + 1] = B['sand']
    topb[slope >= 3] = B['stone']
    topb[hmap >= snow] = B['snow']
    w[xs, hmap, zs] = topb
    sm = (topb == B['sand'])
    for k in range(1, 4):
        w[xs[sm], hmap[sm] - k, zs[sm]] = B['sand']
    w[(ys > h) & (ys <= water)] = B['water']
    return w, topb


def tree(w, x, y, z, hgt, r, log='oak_log', leaves='oak_leaves'):
    X, Y, Z = w.shape
    for i in range(1, hgt + 1):
        w[x, y + i, z] = B[log]
    tp = y + hgt
    for dy, rad in ((-2, 2), (-1, 2), (0, 1), (1, 1)):
        for dx in range(-rad, rad + 1):
            for dz in range(-rad, rad + 1):
                corner = abs(dx) == rad and abs(dz) == rad
                if corner and (dy == 1 or r.random() < 0.55):
                    continue
                xx, yy, zz = x + dx, tp + dy, z + dz
                if 0 <= xx < X and 0 <= yy < Y and 0 <= zz < Z and w[xx, yy, zz] == 0:
                    w[xx, yy, zz] = B[leaves]


def decorate(w, hmap, topb, seed, trees=1 / 40, grass=0.22, flowers=0.025, keep=lambda x, z: True, birch=0.3,
             hmax=99, keep_plants=None):
    r = np.random.default_rng(seed)
    X, Y, Z = w.shape
    for x in range(3, X - 3):
        for z in range(3, Z - 3):
            if topb[x, z] != B['grass'] or hmap[x, z] >= hmax or hmap[x, z] + 9 >= Y:
                continue
            y = hmap[x, z]
            if keep(x, z) and r.random() < trees and (w[x - 1:x + 2, y + 1, z - 1:z + 2] == 0).all():
                if r.random() < birch:
                    tree(w, x, y, z, int(r.integers(5, 8)), r, 'birch_log', 'birch_leaves')
                else:
                    tree(w, x, y, z, int(r.integers(4, 7)), r)
            elif (keep_plants or keep)(x, z) and w[x, y + 1, z] == 0:
                q = r.random()
                if q < flowers:
                    w[x, y + 1, z] = B['flower_red'] if r.random() < 0.5 else B['flower_yellow']
                elif q < flowers + grass:
                    w[x, y + 1, z] = B['tall_grass']


def menu_world():
    X, Y, Z = 256, 84, 224
    xs, zs = np.meshgrid(np.arange(X), np.arange(Z), indexing='ij')
    h = 31 + (vnoise(X, Z, 48, 1) - 0.5) * 16 + (vnoise(X, Z, 20, 2) - 0.5) * 8 + (vnoise(X, Z, 8, 3) - 0.5) * 3
    far = np.clip((zs - 95) / 70, 0, 1)
    h += far * vnoise(X, Z, 34, 4) ** 1.4 * 46
    h -= 11 * np.exp(-((xs - 152) ** 2 + (zs - 66) ** 2) / (2 * 15 ** 2))
    hmap = np.clip(np.round(h), 4, Y - 12).astype(int)
    w, topb = terrain(hmap, Y, 28, snow=60)
    cx0, cz0 = 128, 14
    decorate(w, hmap, topb, 5, trees=1 / 34, keep=lambda x, z: abs(x - cx0) + abs(z - cz0) > 9, hmax=54)
    return w, hmap


ARENA = (118, 138, 112, 144)


def arena_world(seed=21):
    X, Y, Z = 256, 60, 256
    xs, zs = np.meshgrid(np.arange(X), np.arange(Z), indexing='ij')
    AX0, AX1, AZ0, AZ1 = ARENA
    dist = np.maximum(np.maximum(AX0 - xs, xs - AX1), np.maximum(AZ0 - zs, zs - AZ1))
    hills = np.clip((dist - 6) / 40, 0, 1) * ((vnoise(X, Z, 40, 11) - 0.3) * 22 + (vnoise(X, Z, 12, 12) - 0.5) * 4)
    hmap = np.clip(np.round(20 + hills), 6, Y - 12).astype(int)
    hmap[dist <= 4] = 20
    w, topb = terrain(hmap, Y, 14)
    w[AX0:AX1 + 1, 20, AZ0:AZ1 + 1] = B['polished']
    for x in range(AX0, AX1 + 1):
        for z in range(AZ0, AZ1 + 1):
            if x in (AX0, AX1) or z in (AZ0, AZ1):
                w[x, 20, z] = B['stone_bricks']
    w[AX0:AX1 + 1, 20, 128] = B['planks']
    for x in range(AX0 - 1, AX1 + 2):
        for z in range(AZ0 - 1, AZ1 + 2):
            if x in (AX0 - 1, AX1 + 1) or z in (AZ0 - 1, AZ1 + 1):
                w[x, 20, z] = B['stone_bricks']
                w[x, 21:23, z] = B['stone_bricks']
                if ((x in (AX0 - 1, AX1 + 1) and (z - AZ0 + 1) % 6 == 0)
                        or (z in (AZ0 - 1, AZ1 + 1) and (x - AX0 + 1) % 6 == 0)):
                    w[x, 21:25, z] = B['oak_log']
                    w[x, 25, z] = B['oak_leaves']
    keep = lambda x, z: x < AX0 - 4 or x > AX1 + 4 or z < AZ0 - 4 or z > AZ1 + 4
    decorate(w, hmap, topb, seed, trees=1 / 26, keep=keep, keep_plants=lambda x, z: keep(x, z) or (
        dist[x, z] in (2, 3)))
    return w, hmap


def island(w, cx, cy, cz, rad, depth, r):
    X, Y, Z = w.shape
    for x in range(cx - rad - 1, cx + rad + 2):
        for z in range(cz - rad - 1, cz + rad + 2):
            d = np.hypot(x - cx, z - cz) / rad + r.random() * 0.12
            if d > 1 or not (0 <= x < X and 0 <= z < Z):
                continue
            bottom = int(cy - depth * (1 - d) ** 0.7 - 1)
            for y in range(bottom, cy + 1):
                w[x, y, z] = B['grass'] if y == cy else B['dirt'] if y > cy - 3 else B['stone']


def cloudstep_world(seed=31):
    r = np.random.default_rng(seed)
    X, Y, Z = 160, 80, 160
    w = np.zeros((X, Y, Z), np.uint8)
    spots = [(80, 40, 40, 9, 9), (58, 43, 66, 7, 7), (104, 37, 70, 7, 8), (80, 46, 95, 10, 10), (40, 38, 100, 6, 6),
             (122, 44, 108, 7, 7), (80, 41, 128, 8, 8)]
    for (cx, cy, cz, rad, dep) in spots:
        island(w, cx, cy, cz, rad, dep, r)
    for (a, b) in ((0, 1), (0, 2), (1, 3), (2, 3), (3, 6)):          # plank bridges
        (x0, y0, z0), (x1, y1, z1) = spots[a][:3], spots[b][:3]
        n = int(max(abs(x1 - x0), abs(z1 - z0)))
        for i in range(n + 1):
            t = i / n
            x, z, y = int(round(x0 + (x1 - x0) * t)), int(round(z0 + (z1 - z0) * t)), int(round(y0 + (y1 - y0) * t))
            if w[x, y, z] == 0:
                w[x, y, z] = B['planks']
    hmap = np.full((X, Z), -1)
    for x in range(X):
        for z in range(Z):
            col = np.nonzero(w[x, :, z] == B['grass'])[0]
            if col.size:
                hmap[x, z] = col.max()
    topb = np.where(hmap >= 0, B['grass'], 0)
    decorate(w, np.maximum(hmap, 0), topb, seed + 1, trees=1 / 30, grass=0.25, flowers=0.04)
    return w


def frostforge_world(seed=41):
    X, Y, Z = 160, 64, 160
    xs, zs = np.meshgrid(np.arange(X), np.arange(Z), indexing='ij')
    h = 22 + (vnoise(X, Z, 24, seed) - 0.5) * 10 + np.clip((zs - 60) / 60, 0, 1) * vnoise(X, Z, 30, seed + 1) * 26
    hmap = np.clip(np.round(h), 4, Y - 10).astype(int)
    hmap[60:100, 30:70] = 22
    w, topb = terrain(hmap, Y, 10, snow=0)
    for x in range(60, 100):
        for z in range(30, 70):
            if x in (60, 99) or z in (30, 69):
                w[x, 23:26, z] = B['stone_bricks']
            else:
                w[x, 22, z] = B['polished'] if (x + z) % 2 else B['stone_bricks']
    for (x, z) in ((70, 50), (90, 50)):
        w[x - 2:x + 3, 23:30, z - 2:z + 3] = B['stone_bricks']
        w[x - 1:x + 2, 23:30, z - 1:z + 2] = 0
        w[x - 1:x + 2, 28:30, z - 1:z + 2] = B['stone_bricks']
    r = np.random.default_rng(seed + 2)
    for _ in range(70):
        x, z = int(r.integers(4, X - 4)), int(r.integers(80, Z - 4))
        y = hmap[x, z]
        if y + 10 < Y:
            tree(w, x, y, z, int(r.integers(5, 8)), r, 'birch_log', 'birch_leaves')
    return w


def vinecourt_world(seed=51):
    X, Y, Z = 128, 48, 128
    hmap = np.full((X, Z), 16)
    w, topb = terrain(hmap, Y, 6)
    for x in range(30, 98):
        for z in range(30, 98):
            edge = x in (30, 97) or z in (30, 97)
            if edge:
                w[x, 17:21, z] = B['stone_bricks']
                if (x + z) % 3 == 0:
                    w[x, 21, z] = B['oak_leaves']
            elif x in range(60, 68) or z in range(60, 68):
                w[x, 16, z] = B['polished']
    for (x, z) in ((45, 45), (82, 45), (45, 82), (82, 82)):
        w[x - 3:x + 4, 17:19, z - 3:z + 4] = B['oak_leaves']
    r = np.random.default_rng(seed)
    decorate(w, hmap, w[:, 16, :].copy(), seed, trees=1 / 22, grass=0.3, flowers=0.08,
             keep=lambda x, z: not (28 <= x <= 99 and 28 <= z <= 99),
             keep_plants=lambda x, z: not (60 <= x < 68 or 60 <= z < 68))
    return w
