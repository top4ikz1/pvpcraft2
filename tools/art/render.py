"""A small ray tracer for Minecraft-style block worlds and blocky models, written for the stage 1 mockups.

World: a 3D array of block ids. Rays step through it cell by cell (DDA). Leaves are cut out per texel, tall grass and
flowers are two crossed planes, water is a surface with reflection, refraction and a sun glint. Lighting follows
modern Minecraft with directional sun: sun light with traced shadows, sky light with smooth-lighting corner
occlusion, distance fog tinted toward the sun, a square sun and 3D clouds.
Models: oriented boxes with per-face textures (alpha allowed), lit the same way and casting shadows.
"""
import math
import time
import numpy as np
from .textures import all_textures, hx

# ------------------------------------------------------------------ blocks
TEX = all_textures()
NAMES = list(TEX)
TI = {n: i for i, n in enumerate(NAMES)}
TA = np.stack([TEX[n] for n in NAMES]).astype(float)
ALPHA = TA[..., 3] > 127
RGB = TA[..., :3].copy()
for _i in range(len(NAMES)):
    if (~ALPHA[_i]).any() and ALPHA[_i].any():
        RGB[_i][~ALPHA[_i]] = RGB[_i][ALPHA[_i]].mean(0)
MIPS = [RGB]
for _l in range(1, 5):
    _s = 16 >> _l
    MIPS.append(RGB.reshape(len(NAMES), _s, 16 // _s, _s, 16 // _s, 3).mean(axis=(2, 4)))

AIR, SOLID, CUTOUT, PLANT, WATERK = 0, 1, 2, 3, 4
BLOCKS = [
    ('air', AIR, None),
    ('grass', SOLID, ('grass_top', 'grass_side', 'dirt')),
    ('dirt', SOLID, ('dirt',) * 3),
    ('stone', SOLID, ('stone',) * 3),
    ('oak_log', SOLID, ('log_top', 'log_side', 'log_top')),
    ('oak_leaves', CUTOUT, ('leaves',) * 3),
    ('sand', SOLID, ('sand',) * 3),
    ('water', WATERK, ('water',) * 3),
    ('stone_bricks', SOLID, ('stone_bricks',) * 3),
    ('planks', SOLID, ('planks',) * 3),
    ('snow', SOLID, ('snow',) * 3),
    ('birch_log', SOLID, ('birch_top', 'birch_side', 'birch_top')),
    ('birch_leaves', CUTOUT, ('birch_leaves',) * 3),
    ('tall_grass', PLANT, ('tall_grass',) * 3),
    ('flower_red', PLANT, ('flower_red',) * 3),
    ('flower_yellow', PLANT, ('flower_yellow',) * 3),
    ('polished', SOLID, ('polished',) * 3),
]
B = {name: i for i, (name, _, _) in enumerate(BLOCKS)}
KIND = np.array([k for _, k, _ in BLOCKS])
FACE = np.zeros((len(BLOCKS), 3), int)
for _i, (_, _, faces) in enumerate(BLOCKS):
    if faces:
        FACE[_i] = [TI[f] for f in faces]
OCC = (KIND == SOLID) | (KIND == CUTOUT)

# ------------------------------------------------------------------ light and sky
ZEN, HOR = hx('6f9fff'), hx('bcd5ff')
SUNC = np.array([1.0, 0.93, 0.80])
AMBC = np.array([0.50, 0.57, 0.70])
SUN_GLOW = hx('ffe2b0')
DEEP = hx('1c4a7a')


def norm(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


class Res:
    pass


def trace(world, O, D, maxd, water_solid=True, plants=True, check_start=False):
    N = len(D)
    O = np.ascontiguousarray(np.broadcast_to(O, (N, 3)), dtype=float)
    D = np.ascontiguousarray(np.broadcast_to(D, (N, 3)), dtype=float)
    X, Y, Z = world.shape
    cell = np.floor(O).astype(np.int64)
    step = np.where(D > 0, 1, -1)
    with np.errstate(divide='ignore', invalid='ignore'):
        inv = 1.0 / D
        tmax = (cell + (step > 0) - O) * inv
    tdel = np.abs(inv)
    tdel[~np.isfinite(tdel)] = 1e30
    tmax[~np.isfinite(tmax)] = 1e30
    kt = KIND.copy()
    if not water_solid:
        kt[KIND == WATERK] = AIR
    if not plants:
        kt[KIND == PLANT] = AIR
    r = Res()
    r.t = np.full(N, np.inf); r.ax = np.ones(N, np.int8); r.id = np.zeros(N, np.int16)
    r.cell = np.zeros((N, 3), np.int64); r.pu = np.zeros(N); r.pv = np.zeros(N)
    act = np.arange(N)

    def lookup(c):
        out = (c[:, 0] < 0) | (c[:, 0] >= X) | (c[:, 1] < 0) | (c[:, 1] >= Y) | (c[:, 2] < 0) | (c[:, 2] >= Z)
        b = np.zeros(len(c), np.int16)
        b[~out] = world[c[~out, 0], c[~out, 1], c[~out, 2]]
        return out, b

    if check_start:
        out, b = lookup(cell)
        h = (~out) & (kt[b] == SOLID)
        r.t[h] = 0; r.id[h] = b[h]; r.cell[h] = cell[h]; r.ax[h] = 1
        act = act[~h]
    while act.size:
        tm = tmax[act]
        ax = np.argmin(tm, axis=1)
        tc = tm[np.arange(act.size), ax]
        cell[act, ax] += step[act, ax]
        tmax[act, ax] += tdel[act, ax]
        c = cell[act]
        out, b = lookup(c)
        out |= tc > maxd
        k = kt[b]
        hit = (k == SOLID) | (k == WATERK)
        tt = tc.copy()
        axr = ax.astype(np.int8)
        m = np.nonzero((k == CUTOUT) & ~out)[0]
        if m.size:
            P = O[act[m]] + D[act[m]] * tc[m, None]
            u, v, _, ns = face_uv(P, c[m], ax[m], D[act[m]])
            tex = FACE[b[m], facetype(ax[m], ns)]
            hit[m] = ALPHA[tex, (v * 16).astype(int), (u * 16).astype(int)]
        m = np.nonzero((k == PLANT) & ~out)[0]
        if m.size:
            t1 = tmax[act[m]].min(1)
            ok, tp, u, v, pn = plant_hit(O[act[m]], D[act[m]], c[m], tc[m], t1, b[m])
            hit[m] = ok
            mm = m[ok]
            tt[mm] = tp[ok]
            axr[mm] = 3 + pn[ok]
            r.pu[act[mm]] = u[ok]; r.pv[act[mm]] = v[ok]
        h = np.nonzero(hit)[0]
        r.t[act[h]] = tt[h]; r.ax[act[h]] = axr[h]; r.id[act[h]] = b[h]; r.cell[act[h]] = c[h]
        act = act[~out & ~hit]
    return r


def face_uv(P, c, ax, D):
    n = len(P)
    rr = np.arange(n)
    frac = np.clip(P - c, 0, 0.9999)
    ns = -np.sign(D[rr, ax])
    u = np.where(ax == 1, frac[:, 0], np.where(ax == 0, frac[:, 2], frac[:, 0]))
    flip = ((ax == 0) & (ns < 0)) | ((ax == 2) & (ns > 0))
    u = np.where(flip, 0.9999 - u, u)
    v = np.where(ax == 1, frac[:, 2], 0.9999 - frac[:, 1])
    return u, v, frac, ns


def facetype(ax, ns):
    return np.where(ax == 1, np.where(ns > 0, 0, 2), 1)


def plant_hit(O, D, c, t0, t1, b):
    lo = O - c
    tex = FACE[b, 1]
    n = len(O)
    best = np.full(n, np.inf); bu = np.zeros(n); bv = np.zeros(n); bn = np.zeros(n, np.int8)
    with np.errstate(divide='ignore', invalid='ignore'):
        cands = (-(lo[:, 0] - lo[:, 2]) / (D[:, 0] - D[:, 2]), (1 - lo[:, 0] - lo[:, 2]) / (D[:, 0] + D[:, 2]))
    for k, t in enumerate(cands):
        ok = np.isfinite(t) & (t >= t0 - 1e-6) & (t <= t1 + 1e-6) & (t < best)
        l = lo + D * np.where(ok, t, 0)[:, None]
        ok &= (l[:, 1] >= 0) & (l[:, 1] < 1) & (l[:, 0] > -1e-4) & (l[:, 0] < 1 + 1e-4)
        u = np.clip(l[:, 0], 0, 0.9999)
        v = np.clip(1 - l[:, 1], 0, 0.9999)
        ok &= ALPHA[tex, (v * 16).astype(int), (u * 16).astype(int)]
        best = np.where(ok, t, best); bu = np.where(ok, u, bu); bv = np.where(ok, v, bv); bn = np.where(ok, k, bn)
    return np.isfinite(best), best, bu, bv, bn


AOL = np.array([0.45, 0.64, 0.82, 1.0])
TANG = np.array([[1, 2], [0, 2], [0, 1]])


def smooth_light(world, cell, n, ax, frac):
    N = len(cell)
    X, Y, Z = world.shape
    base = cell + n
    A = TANG[ax]
    rr = np.arange(N)
    cache = {}

    def s(oa, ob):
        if (oa, ob) not in cache:
            c = base.copy()
            c[rr, A[:, 0]] += oa
            c[rr, A[:, 1]] += ob
            ib = (c[:, 0] >= 0) & (c[:, 0] < X) & (c[:, 1] >= 0) & (c[:, 1] < Y) & (c[:, 2] >= 0) & (c[:, 2] < Z)
            v = np.zeros(N)
            v[ib] = OCC[world[c[ib, 0], c[ib, 1], c[ib, 2]]]
            cache[(oa, ob)] = v
        return cache[(oa, ob)]

    fa, fb = frac[rr, A[:, 0]], frac[rr, A[:, 1]]
    out = np.zeros(N)
    for sa in (-1, 1):
        for sb in (-1, 1):
            s1, s2, cr = s(sa, 0), s(0, sb), s(sa, sb)
            ao = np.where(s1 + s2 == 2, 0, 3 - (s1 + s2 + cr)).astype(int)
            out += AOL[ao] * (fa if sa == 1 else 1 - fa) * (fb if sb == 1 else 1 - fb)
    return out


# ------------------------------------------------------------------ models (oriented boxes)
class Box:
    """An oriented box. R's columns are its local x, y, z axes in the world; h is the half size.
    faces: list of 6 RGBA float arrays in the order +x -x +y -y +z -z (None = invisible face)."""

    def __init__(self, c, R, h, faces, cast=True):
        self.c, self.R, self.h, self.faces = np.asarray(c, float), np.asarray(R, float), np.asarray(h, float), faces
        self.cast = cast          # False for first-person view models, which cast no shadow


class Models:
    def __init__(self, boxes):
        self.boxes = boxes
        if boxes:
            pts = np.array([b.c for b in boxes])
            self.center = pts.mean(0)
            self.radius = max(np.linalg.norm(b.c - self.center) + np.linalg.norm(b.h) for b in boxes)

    def intersect(self, O, D, want_color=True):
        N = len(D)
        O = np.broadcast_to(O, (N, 3))
        D = np.broadcast_to(D, (N, 3))
        best = np.full(N, np.inf)
        col = np.zeros((N, 3)) if want_color else None
        nrm = np.zeros((N, 3)) if want_color else None
        if not self.boxes:
            return best, col, nrm
        oc = self.center - O
        tca = (oc * D).sum(1)
        d2 = (oc * oc).sum(1) - tca ** 2
        idx = np.nonzero((d2 < self.radius ** 2) & (tca > -self.radius))[0]
        if not idx.size:
            return best, col, nrm
        Oi, Di = O[idx], D[idx]
        for b in self.boxes:
            Ol = (Oi - b.c) @ b.R
            Dl = Di @ b.R
            with np.errstate(divide='ignore', invalid='ignore'):
                t1 = (-b.h - Ol) / Dl
                t2 = (b.h - Ol) / Dl
            t1 = np.nan_to_num(t1, nan=-np.inf); t2 = np.nan_to_num(t2, nan=np.inf)
            tn, tf = np.minimum(t1, t2), np.maximum(t1, t2)
            tnear, tfar = tn.max(1), tf.min(1)
            ok = (tnear <= tfar) & (tnear > 1e-5) & (tnear < best[idx])
            k = np.nonzero(ok)[0]
            if not k.size:
                continue
            a = tn[k].argmax(1)
            pl = Ol[k] + Dl[k] * tnear[k, None]
            sg = -np.sign(Dl[k, a])
            h = b.h
            ux = (pl[:, 0] + h[0]) / (2 * h[0]); uz = (pl[:, 2] + h[2]) / (2 * h[2]); vy = (h[1] - pl[:, 1]) / (2 * h[1])
            u = np.where(a == 2, np.where(sg > 0, ux, 1 - ux), np.where(a == 0, np.where(sg > 0, 1 - uz, uz), ux))
            v = np.where(a == 1, np.where(sg > 0, uz, 1 - uz), vy)
            fi = a * 2 + (sg < 0)
            alpha = np.zeros(len(k))
            cc = np.zeros((len(k), 3))
            for f in np.unique(fi):
                tex = b.faces[f]
                if tex is None:
                    continue
                m = fi == f
                rows, cols = tex.shape[:2]
                t = tex[np.clip((v[m] * rows).astype(int), 0, rows - 1), np.clip((u[m] * cols).astype(int), 0, cols - 1)]
                cc[m] = t[:, :3]
                alpha[m] = t[:, 3]
            op = alpha > 127
            kk = idx[k[op]]
            best[kk] = tnear[k[op]]
            if want_color:
                col[kk] = cc[op]
                nrm[kk] = (b.R[:, a[op]] * sg[op]).T
        return best, col, nrm

    def occludes(self, P, L):
        if not hasattr(self, '_casters'):
            cb = [b for b in self.boxes if b.cast]
            self._casters = self if len(cb) == len(self.boxes) else Models(cb)
        if not self._casters.boxes:
            return np.zeros(len(P), bool)
        t, _, _ = self._casters.intersect(P, L, want_color=False)
        return np.isfinite(t)


# ------------------------------------------------------------------ clouds
class Clouds:
    def __init__(self, y, seed=5, cover=0.62, n=112):
        from .worlds import vnoise
        v = 0.7 * vnoise(n, n, 6, seed) + 0.3 * vnoise(n, n, 2, seed + 1)
        self.grid = (v > np.quantile(v, cover)).astype(np.uint8)[:, None, :] * B['stone']
        self.y, self.n = y, n
        self.cs = np.array([12.0, 4.0, 12.0])

    def apply(self, O, D, col, anchor):
        up = D[:, 1] > 0.015
        below = O[:, 1] < self.y
        m = np.nonzero(up & below)[0]
        if not m.size:
            return col
        t0 = (self.y - O[m, 1]) / D[m, 1]
        P0 = O[m] + D[m] * t0[:, None]
        ox, oz = anchor[0] - self.n * 6, anchor[2] - self.n * 6
        Oc = np.stack([(P0[:, 0] - ox) / 12, np.full(len(m), 1e-4), (P0[:, 2] - oz) / 12], 1)
        Dc = D[m] / self.cs
        r = trace(self.grid, Oc, Dc, 700, check_start=True)
        h = np.isfinite(r.t)
        tt = t0 + np.where(h, r.t, 0)
        shade = np.where(r.ax == 1, 0.80, np.where(r.ax == 0, 0.88, 0.94))
        white = np.array([248, 250, 255.0])
        al = np.where(h, 0.92 * (1 - np.clip((tt - 140) / 520, 0, 1)), 0)
        cc = white * shade[:, None]
        col[m] = col[m] * (1 - al[:, None]) + cc * al[:, None]
        return col


def sky(D, sun, O=None, clouds=None, anchor=None):
    y = D[:, 1]
    k = np.clip(y / 0.6, 0, 1) ** 0.65
    c = HOR * (1 - k[:, None]) + ZEN * k[:, None]
    c[y < 0] = HOR * 0.96
    sd = np.clip(D @ sun, 0, 1)
    glow = sd ** 48 * 0.55 + sd ** 5 * 0.14
    c = c * (1 - glow[:, None] * 0.6) + SUN_GLOW * glow[:, None]
    a = norm(np.cross(sun, [0, 1, 0])); bb = np.cross(a, sun)
    dots = D @ sun
    with np.errstate(divide='ignore', invalid='ignore'):
        x, yy = (D @ a) / dots, (D @ bb) / dots
    mm = np.where(dots > 0, np.maximum(np.abs(x), np.abs(yy)), 9)
    c[mm < 0.075] = c[mm < 0.075] * 0.35 + hx('fff3c8') * 0.65
    c[mm < 0.05] = hx('fffcee')
    if clouds is not None and O is not None:
        c = clouds.apply(np.broadcast_to(O, D.shape), D, c, anchor)
    return c


def fog(col, t, D, sun, f0, f1):
    f = np.clip((t - f0) / (f1 - f0), 0, 1) ** 1.25
    sd = np.clip(D @ sun, 0, 1) ** 6
    fc = HOR * (1 - sd[:, None] * 0.35) + SUN_GLOW * sd[:, None] * 0.35
    return col * (1 - f[:, None]) + fc * f[:, None]


# ------------------------------------------------------------------ shading
def shade_terrain(world, O, D, r, idx, sun, models, shadows=True, cam_pix=0.0):
    t, ax, c, b = r.t[idx], r.ax[idx].astype(int), r.cell[idx], r.id[idx].astype(int)
    d = D[idx]
    o = O[idx] if O.ndim == 2 else O
    P = o + d * t[:, None]
    n_ = len(idx)
    alb = np.zeros((n_, 3)); nrm = np.zeros((n_, 3)); ao = np.ones(n_); skyf = np.ones(n_)
    blk = np.nonzero(ax < 3)[0]
    if blk.size:
        a = ax[blk]
        u, v, frac, ns = face_uv(P[blk], c[blk], a, d[blk])
        tex = FACE[b[blk], facetype(a, ns)]
        dn = np.abs(d[blk, :][np.arange(blk.size), a])
        foot = t[blk] * cam_pix * 16 / np.sqrt(np.maximum(dn, 0.06))
        lvl = np.clip(np.floor(np.log2(np.maximum(foot, 1))), 0, 4).astype(int)
        for l in range(5):
            m = lvl == l
            if m.any():
                s = 16 >> l
                alb[blk[m]] = MIPS[l][tex[m], (v[m] * s).astype(int), (u[m] * s).astype(int)]
        nn = np.zeros((blk.size, 3))
        nn[np.arange(blk.size), a] = ns
        nrm[blk] = nn
        ao[blk] = smooth_light(world, c[blk], nn.astype(np.int64), a, frac)
        skyf[blk] = np.where(a == 1, np.where(ns > 0, 1.0, 0.5), 0.78)
    pl = np.nonzero(ax >= 3)[0]
    if pl.size:
        tex = FACE[b[pl], 1]
        alb[pl] = RGB[tex, (r.pv[idx][pl] * 16).astype(int), (r.pu[idx][pl] * 16).astype(int)]
        nrm[pl] = [0, 1, 0]
        ao[pl] = 1 - 0.45 * r.pv[idx][pl]
        skyf[pl] = 0.92
    ndl = np.where(ax < 3, np.clip(nrm @ sun, 0, 1), 0.62)
    lit = np.ones(n_)
    if shadows:
        Ps = P + np.where((ax < 3)[:, None], nrm * 2e-3, sun * 0.03)
        lit = light_test(world, Ps, sun, models)
    L = AMBC[None, :] * (skyf * ao)[:, None] + SUNC[None, :] * (ndl * lit * (0.55 + 0.45 * ao))[:, None]
    return alb * L * 1.08, P, nrm, lit


def light_test(world, P, sun, models):
    r = trace(world, P, np.broadcast_to(sun, P.shape), 140, water_solid=False)
    lit = ~np.isfinite(r.t)
    if models is not None and models.boxes:
        lit &= ~models.occludes(P, np.broadcast_to(sun, P.shape))
    return lit.astype(float)


def shade_models(world, O, D, t, alb, nrm, idx, sun, models):
    o = O[idx] if O.ndim == 2 else O
    P = o + D[idx] * t[idx][:, None]
    n = nrm[idx]
    lit = light_test(world, P + n * 2e-3, sun, models)
    ndl = np.clip(n @ sun, 0, 1)
    up = np.clip(n[:, 1], -1, 1)
    skyf = 0.72 + 0.28 * up
    L = AMBC[None, :] * skyf[:, None] + SUNC[None, :] * (ndl * lit)[:, None]
    return alb[idx] * L * 1.06


def render(world, eye, yaw, pitch, W, H, sun, vfov=70, fog_range=(48, 120), maxd=150, clouds=None, models=None,
           ss=1, particles=None, label=''):
    t0 = time.time()
    sun = norm(sun)
    eye = np.array(eye, float)
    Wr, Hr = W * ss, H * ss
    D, cam = camera(eye, yaw, pitch, Wr, Hr, vfov)
    N = len(D)
    col = np.zeros((N, 3))
    depth = np.full(N, np.inf)
    r = trace(world, eye, D, maxd)
    mt, malb, mnrm = (models.intersect(eye, D) if models is not None and models.boxes
                      else (np.full(N, np.inf), None, None))
    use_m = mt < r.t
    hit = np.isfinite(r.t) & ~use_m
    idx = np.nonzero(hit & (r.id != B['water']))[0]
    pix = 2 * cam['th'] / Hr
    if idx.size:
        c, P, nrm, lit = shade_terrain(world, eye, D, r, idx, sun, models, cam_pix=pix)
        col[idx] = c
        depth[idx] = r.t[idx]
    wi = np.nonzero(hit & (r.id == B['water']))[0]
    if wi.size:
        col[wi] = shade_water(world, eye, D, r, wi, sun, models, clouds, pix)
        depth[wi] = r.t[wi]
    mi = np.nonzero(use_m)[0]
    if mi.size:
        col[mi] = shade_models(world, eye, D, mt, malb, mnrm, mi, sun, models)
        depth[mi] = mt[mi]
    si = np.nonzero(~np.isfinite(depth))[0]
    col[si] = sky(D[si], sun, eye, clouds, eye)
    fi = np.nonzero(np.isfinite(depth))[0]
    col[fi] = fog(col[fi], depth[fi], D[fi], sun, *fog_range)
    img = tonemap(col).reshape(Hr, Wr, 3)
    dep = depth.reshape(Hr, Wr)
    if particles:
        draw_particles(img, dep, particles, cam, Wr, Hr)
    from PIL import Image
    im = Image.fromarray(img)
    if ss > 1:
        im = im.reduce(ss)
    print(f'  {label} {W}x{H} (x{ss}) in {time.time() - t0:.1f} s')
    return im, cam


def shade_water(world, eye, D, r, wi, sun, models, clouds, pix):
    d = D[wi]
    P = eye + d * r.t[wi][:, None]
    ax = r.ax[wi].astype(int)
    n = np.zeros((len(wi), 3))
    n[np.arange(len(wi)), ax] = -np.sign(d[np.arange(len(wi)), ax])
    cosi = np.abs((d * n).sum(1))
    refl = d - 2 * (d * n).sum(1)[:, None] * n
    rr = trace(world, P + n * 1e-3, refl, 120, water_solid=False)
    rc = np.zeros((len(wi), 3))
    h = np.nonzero(np.isfinite(rr.t))[0]
    if h.size:
        c, _, _, _ = shade_terrain(world, P + n * 1e-3, refl, rr, h, sun, None, shadows=False, cam_pix=pix)
        rc[h] = fog(c, rr.t[h] + r.t[wi][h], refl[h], sun, 48, 120)
    m = np.nonzero(~np.isfinite(rr.t))[0]
    rc[m] = sky(refl[m], sun, P[m], clouds, eye)
    tr = trace(world, P - n * 1e-3, d, 40, water_solid=False)
    tc = np.zeros((len(wi), 3)) + DEEP
    h = np.nonzero(np.isfinite(tr.t))[0]
    if h.size:
        c, _, _, _ = shade_terrain(world, P - n * 1e-3, d, tr, h, sun, None, shadows=False, cam_pix=pix)
        ab = np.exp(-tr.t[h] * 0.42)[:, None]
        tc[h] = c * ab * np.array([0.55, 0.78, 0.95]) + DEEP * (1 - ab)
    F = 0.04 + 0.96 * (1 - cosi) ** 5
    F = np.clip(F * 1.4 + 0.05, 0, 1)
    lit = light_test(world, P + n * 1e-3, sun, models)
    rs = np.clip(refl @ sun, 0, 1)
    spec = (rs ** 600 * 6 + rs ** 60 * 0.35) * lit
    u = np.clip(P[:, 0] - np.floor(P[:, 0]), 0, 0.999); v = np.clip(P[:, 2] - np.floor(P[:, 2]), 0, 0.999)
    wt = RGB[TI['water'], (v * 16).astype(int), (u * 16).astype(int)]
    base = tc * (1 - F[:, None]) + rc * F[:, None]
    base = base * 0.86 + wt * 0.14
    return base + 255 * SUNC * spec[:, None]


def tonemap(col):
    x = np.clip(col / 255.0, 0, None)
    x = x / (1 + 0.18 * np.maximum(x - 0.8, 0))
    lum = (x * [0.2126, 0.7152, 0.0722]).sum(1, keepdims=True)
    x = lum + (x - lum) * 1.08
    return (np.clip(x, 0, 1) * 255).astype(np.uint8)


def camera(eye, yaw, pitch, W, H, vfov):
    yaw, pitch = math.radians(yaw), math.radians(pitch)
    f = np.array([math.sin(yaw) * math.cos(pitch), math.sin(pitch), math.cos(yaw) * math.cos(pitch)])
    rt = norm(np.cross(f, [0, 1, 0]))
    up = np.cross(rt, f)
    th = math.tan(math.radians(vfov) / 2)
    jj, ii = np.meshgrid(np.arange(W), np.arange(H))
    u = ((jj + 0.5) / W * 2 - 1) * th * W / H
    v = (1 - (ii + 0.5) / H * 2) * th
    d = f + u[..., None] * rt + v[..., None] * up
    d = (d / np.linalg.norm(d, axis=2, keepdims=True)).reshape(-1, 3)
    return d, dict(eye=np.array(eye, float), f=f, rt=rt, up=up, th=th, W=W, H=H)


def project(cam, p):
    v = np.asarray(p, float) - cam['eye']
    z = v @ cam['f']
    x = (v @ cam['rt']) / (z * cam['th'] * cam['W'] / cam['H'])
    y = (v @ cam['up']) / (z * cam['th'])
    return (x + 1) / 2 * cam['W'], (1 - y) / 2 * cam['H'], z


def draw_particles(img, dep, parts, cam, W, H):
    """parts: list of (world position, size in blocks, RGBA sprite uint8, glow 0..1)."""
    order = sorted(parts, key=lambda p: -project(cam, p[0])[2])
    for pos, size, spr, glow in order:
        x, y, z = project(cam, pos)
        if z <= 0.05:
            continue
        px = size / (z * cam['th']) * H / 2
        n = max(1, int(round(px)))
        sh, sw = spr.shape[:2]
        x0, y0 = int(round(x - n / 2)), int(round(y - n / 2))
        ys = np.arange(n); xs = np.arange(n)
        sy = np.clip(ys * sh // n, 0, sh - 1); sx = np.clip(xs * sw // n, 0, sw - 1)
        tile = spr[np.ix_(sy, sx)].astype(float)
        yy0, xx0 = max(0, y0), max(0, x0)
        yy1, xx1 = min(H, y0 + n), min(W, x0 + n)
        if yy1 <= yy0 or xx1 <= xx0:
            continue
        t = tile[yy0 - y0:yy1 - y0, xx0 - x0:xx1 - x0]
        dist = np.linalg.norm(np.asarray(pos) - cam['eye'])
        vis = dep[yy0:yy1, xx0:xx1] > dist - 0.05
        a = (t[..., 3] / 255.0) * vis
        reg = img[yy0:yy1, xx0:xx1].astype(float)
        add = t[..., :3] * glow
        reg = reg * (1 - a[..., None] * (1 - glow * 0.5)) + (t[..., :3] * (1 - glow * 0.5) + add * 0.5) * a[..., None]
        img[yy0:yy1, xx0:xx1] = np.clip(reg, 0, 255).astype(np.uint8)


def render_ortho(models, yaw, pitch, ppu, sun, ss=3, size=None, pad=0.06, shadows=True):
    """Orthographic render of models alone on a clear background (characters, heads, items, block icons)."""
    sun = norm(sun)
    y, p = math.radians(yaw), math.radians(pitch)
    c = np.array([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)])
    rt = norm(np.cross([0, 1, 0], c))
    up = np.cross(c, rt)
    pts = []
    for b in models.boxes:
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    pts.append(b.c + b.R @ (b.h * [sx, sy, sz]))
    pts = np.array(pts)
    px, py = pts @ rt, pts @ up
    x0, x1, y0, y1 = px.min() - pad, px.max() + pad, py.min() - pad, py.max() + pad
    if size:
        span = max(x1 - x0, y1 - y0)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        x0, x1, y0, y1 = cx - span / 2, cx + span / 2, cy - span / 2, cy + span / 2
        Wp = Hp = size * ss
    else:
        Wp, Hp = int(math.ceil((x1 - x0) * ppu)) * ss, int(math.ceil((y1 - y0) * ppu)) * ss
    jj, ii = np.meshgrid(np.arange(Wp), np.arange(Hp))
    ux = x0 + (jj + 0.5) / Wp * (x1 - x0)
    uy = y1 - (ii + 0.5) / Hp * (y1 - y0)
    O = (ux[..., None] * rt + uy[..., None] * up + c * 50).reshape(-1, 3)
    D = np.broadcast_to(-c, O.shape)
    t, alb, nrm = models.intersect(O, D)
    hit = np.isfinite(t)
    idx = np.nonzero(hit)[0]
    col = np.zeros((len(O), 4))
    P = O[idx] + D[idx] * t[idx, None]
    n = nrm[idx]
    lit = np.ones(len(idx))
    if shadows:
        lit = (~models.occludes(P + n * 1e-3, np.broadcast_to(sun, P.shape))).astype(float)
    ndl = np.clip(n @ sun, 0, 1)
    skyf = 0.72 + 0.28 * np.clip(n[:, 1], -1, 1)
    amb = AMBC * 0.6 + np.array([0.60, 0.58, 0.55]) * 0.4          # a little warmer than outdoors, for skin
    L = amb[None, :] * skyf[:, None] * 1.05 + SUNC[None, :] * (ndl * lit)[:, None] * 0.95
    col[idx, :3] = tonemap(alb[idx] * L * 1.04)
    col[idx, 3] = 255
    from PIL import Image
    im = Image.fromarray(col.reshape(Hp, Wp, 4).astype(np.uint8), 'RGBA')
    return im.reduce(ss) if ss > 1 else im
