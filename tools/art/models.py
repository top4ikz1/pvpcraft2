"""Blocky player models (Minecraft proportions: head 8, body 12, arms and legs 12 pixels, a hair layer 0.5 px
outside the head), detailed skins drawn here in code, 3D held items made from the 16x16 sprites, and a shield.
Nothing is copied from Mojang's files."""
import math
import numpy as np
from .render import Box
from .textures import hx

FACES = ('+x', '-x', '+y', '-y', '+z', '-z')


def rot(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    if axis == 'x':
        return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if axis == 'y':
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def euler(rx=0, ry=0, rz=0):
    return rot('z', rz) @ rot('y', ry) @ rot('x', rx)


class Rng:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed)


def cloth(rows, cols, color, r, var=0.05, grad=0.10, edge=0.0):
    c = hx(color)
    k = 1 + r.choice([-var, 0, 0, 0, var * 0.7], size=(rows, cols))
    g = np.linspace(1 + grad / 2, 1 - grad / 2, rows)[:, None]
    e = np.ones((1, cols))
    if edge and cols > 2:
        e[0, 0] = 1 - edge; e[0, -1] = 1 - edge
    out = c[None, None, :] * (k * g * e)[..., None]
    return np.dstack([np.clip(out, 0, 255), np.full((rows, cols), 255.0)])


def clear(rows, cols):
    return np.zeros((rows, cols, 4))


def put(t, row, col, color, k=1.0):
    if 0 <= row < t.shape[0] and 0 <= col < t.shape[1]:
        c = hx(color) if isinstance(color, str) else np.asarray(color, float)
        t[row, col, :3] = np.clip(c * k, 0, 255)
        t[row, col, 3] = 255


def hair_tex(rows, cols, color, r):
    t = cloth(rows, cols, color, r, var=0.07, grad=0.06)
    for x in range(cols):                                   # strands: alternating lighter and darker columns
        k = (1.10, 1.0, 0.88, 1.0)[(x + r.integers(0, 2)) % 4]
        t[:, x, :3] = np.clip(t[:, x, :3] * k, 0, 255)
    return t


def skin_parts(look, seed=1):
    r = np.random.default_rng(seed)
    S, Hc = look['skin'], look['hair']
    skin = hx(S)
    style, top = look.get('top_style', 'tee'), look['top']
    # ---- head (8x8 faces) and hair layer
    head = {f: cloth(8, 8, S, r, var=0.03, grad=0.05) for f in FACES}
    f = head['+z']
    for row in range(8):
        f[row, 0, :3] *= 0.93; f[row, 7, :3] *= 0.93
    brow = hx(Hc) * 0.8 if hx(Hc).mean() < 150 else skin * 0.72
    for col in (1, 2, 5, 6):
        put(f, 3, col, brow)
    put(f, 4, 1, 'f5f5f5'); put(f, 4, 2, look['eyes']); put(f, 4, 5, look['eyes']); put(f, 4, 6, 'f5f5f5')
    put(f, 5, 3, skin, 0.9); put(f, 5, 4, skin, 0.86)
    lip = skin * 0.72 + np.array([30, 0, 0])
    put(f, 6, 3, lip); put(f, 6, 4, lip, 0.95)
    for col in range(8):
        put(f, 7, col, skin, 0.94)
    for key, earcol in (('+x', 4), ('-x', 3)):
        put(head[key], 4, earcol, skin, 0.82); put(head[key], 5, earcol, skin, 0.88)
    head['-y'] = cloth(8, 8, S, r, var=0.02, grad=0) * [0.85, 0.85, 0.85, 1]
    hs = look.get('hair_style', 'short')
    hat = {k: clear(8, 8) for k in FACES}
    hat['+y'] = hair_tex(8, 8, Hc, r)
    ht = hair_tex(8, 8, Hc, r)
    front_rows = {'short': 2, 'fringe': 2, 'long': 2, 'buzz': 1}[hs]
    hat['+z'][:front_rows] = ht[:front_rows]
    if hs == 'fringe':
        for col in (0, 1, 2, 3, 6, 7):
            hat['+z'][2, col] = ht[2, col]
        hat['+z'][3, 0] = ht[3, 0]; hat['+z'][3, 7] = ht[3, 7]
    elif hs == 'long':
        for row in range(2, 7):
            hat['+z'][row, 0] = ht[row, 0]; hat['+z'][row, 7] = ht[row, 7]
        hat['+z'][2, 1] = ht[2, 1]; hat['+z'][2, 6] = ht[2, 6]
    elif hs == 'short':
        hat['+z'][2, 0] = ht[2, 0]; hat['+z'][2, 7] = ht[2, 7]; hat['+z'][2, 6] = ht[2, 6]
    side_rows = {'short': 3, 'fringe': 3, 'long': 4, 'buzz': 2}[hs]
    back_rows = {'short': 7, 'fringe': 7, 'long': 8, 'buzz': 5}[hs]
    for key in ('+x', '-x'):
        hs_t = hair_tex(8, 8, Hc, r)
        hat[key][:side_rows] = hs_t[:side_rows]
        back = slice(4, 8) if key == '+x' else slice(0, 4)
        lim = 8 if hs == 'long' else 6
        hat[key][side_rows:lim, back] = hs_t[side_rows:lim, back]
    hb = hair_tex(8, 8, Hc, r)
    hat['-z'][:back_rows] = hb[:back_rows]
    for key in ('+z', '+x', '-x', '-z'):
        base_rows = 2 if hs != 'buzz' else 1
        head[key][:base_rows] = hair_tex(base_rows, 8, Hc, r)
    head['+y'] = hair_tex(8, 8, Hc, r)
    head['-z'] = hair_tex(8, 8, Hc, r)
    # ---- body (front/back 12x8, sides 12x4, top/bottom 4x8)
    pants, shoes = look['pants'], look['shoes']
    acc = look.get('accent', 'e8e8e8')
    body = {'+z': cloth(12, 8, top, r, edge=0.08), '-z': cloth(12, 8, top, r, edge=0.08),
            '+x': cloth(12, 4, top, r, grad=0.1), '-x': cloth(12, 4, top, r, grad=0.1),
            '+y': cloth(4, 8, top, r, grad=0), '-y': cloth(4, 8, pants, r, grad=0)}
    fr = body['+z']
    if style == 'tee':
        put(fr, 0, 3, skin, 0.95); put(fr, 0, 4, skin, 0.9)
        for col in (2, 5):
            put(fr, 0, col, hx(top) * 0.8)
        put(fr, 5, 2, hx(top) * 0.9); put(fr, 6, 5, hx(top) * 0.9)
    elif style == 'hoodie':
        for col in range(1, 7):
            put(fr, 0, col, hx(top) * 0.78)
        put(fr, 1, 3, acc); put(fr, 2, 3, acc); put(fr, 3, 3, acc, 0.9)
        put(fr, 1, 4, acc); put(fr, 2, 4, acc, 0.9)
        for col in range(2, 6):
            put(fr, 7, col, hx(top) * 0.85); put(fr, 9, col, hx(top) * 0.82)
        put(fr, 8, 2, hx(top) * 0.85); put(fr, 8, 5, hx(top) * 0.85)
        for col in range(8):
            put(fr, 11, col, hx(top) * 0.8)
        for key in ('-z', '+x', '-x'):
            body[key][11, :, :3] *= 0.8
    elif style == 'jacket':
        inner = look.get('inner', 'e8e4da')
        for row in range(0, 11):
            put(fr, row, 3, inner, 1.0 - row * 0.01); put(fr, row, 4, inner, 0.94 - row * 0.01)
        for row in range(0, 4):
            put(fr, row, 2, hx(top) * 1.15); put(fr, row, 5, hx(top) * 1.1)
        put(fr, 6, 1, hx(top) * 0.8); put(fr, 6, 6, hx(top) * 0.8)
    elif style == 'armor':
        metal = look.get('metal', '8fa6bf')
        m = hx(metal)
        for row in range(0, 11):
            for col in range(8):
                k = 1.12 if row in (0, 5) else 0.82 if row in (4, 10) else 1.0
                k *= 0.9 if col in (0, 7) else 1.0
                put(fr, row, col, m * k * (0.97 + 0.06 * r.random()))
        for row in (1, 2, 3, 6, 7, 8, 9):
            put(fr, row, 3, m * 0.86); put(fr, row, 4, m * 1.1)
        for key in ('-z', '+x', '-x'):
            for row in range(0, 11):
                body[key][row, :, :3] = m * (0.9 + 0.08 * r.random())
    if style != 'hoodie':
        belt = hx(look.get('belt', '3b2a1c'))
        for key in ('+z', '-z', '+x', '-x'):
            body[key][11, :, :3] = belt
        put(fr, 11, 3, 'd9b44a'); put(fr, 11, 4, 'a8862c')

    # ---- arms and legs (faces 12x4, top/bottom 4x4)
    def limb(top_c, top_rows, low_c, cuff=True):
        fs = {}
        for key in ('+x', '-x', '+z', '-z'):
            a = cloth(12, 4, low_c, r, var=0.04, grad=0.06)
            a[:top_rows] = cloth(top_rows, 4, top_c, r)[:top_rows]
            if cuff and top_rows < 12:
                a[top_rows - 1, :, :3] *= 0.82
            fs[key] = a
        fs['+y'] = cloth(4, 4, top_c, r, grad=0)
        fs['-y'] = cloth(4, 4, low_c, r, grad=0) * [0.85, 0.85, 0.85, 1]
        return fs

    long_sleeve = style in ('hoodie', 'jacket', 'armor')
    sleeve = look.get('metal', top) if style == 'armor' else top
    arm = limb(sleeve, 10 if long_sleeve else 4, S)
    for key in ('+x', '-x', '+z', '-z'):
        arm[key][11, :, :3] *= 0.9
        if style == 'armor':
            arm[key][4:10, :, :3] = hx(look.get('under', '3a3f4a')) * (0.95 + 0.05 * r.random())
            arm[key][0:4, :, :3] = hx(look['metal']) * 1.05
            arm[key][3, :, :3] = hx(look['metal']) * 0.8
    leg = limb(pants, 9, shoes, cuff=False)
    for key in ('+x', '-x', '+z', '-z'):
        lt = leg[key]
        lt[5, :, :3] *= 1.06
        lt[9, :, :3] = np.clip(lt[9, :, :3] * 1.25, 0, 255)
        lt[11, :, :3] = hx(look.get('sole', '2a2a2e'))
    leg['+z'][9, 1, :3] = hx('d8d8d8'); leg['+z'][9, 2, :3] = hx('bdbdbd')
    leg['-y'] = cloth(4, 4, look.get('sole', '2a2a2e'), r, grad=0)
    for key in ('+z', '-z', '+x', '-x'):
        for row in range(9):
            leg[key][row, -1, :3] *= 0.9
    return dict(head=head, hat=hat, body=body, arm=arm, leg=leg)


def mirror(fs, k=0.96):
    return {key: v.copy() * [k, k, k, 1] for key, v in fs.items()}


def facelist(fs):
    return [fs[k] for k in FACES]


def sprite_runs(spr):
    """Contiguous opaque runs of each sprite row: (row, c0, c1)."""
    runs = []
    for row in range(16):
        col = 0
        while col < 16:
            if spr[row, col, 3] > 127:
                c0 = col
                while col < 16 and spr[row, col, 3] > 127:
                    col += 1
                runs.append((row, c0, col - 1))
            else:
                col += 1
    return runs


def item_boxes(spr, origin, R, grip=(4.5, 11.5), scale=1 / 16, depth=1.0):
    """An extruded item: one thin box per sprite run, laid in R's x (columns) and y (rows) axes."""
    boxes = []
    sprf = spr.astype(float)
    for row, c0, c1 in sprite_runs(spr):
        n = c1 - c0 + 1
        cx, cy = (c0 + c1 + 1) / 2, row + 0.5
        centre = origin + R @ np.array([cx - grip[0], cy - grip[1], 0]) * scale
        strip = sprf[row:row + 1, c0:c1 + 1].copy()
        edge = strip * [0.8, 0.8, 0.8, 1]
        end_l = sprf[row:row + 1, c0:c0 + 1] * [0.72, 0.72, 0.72, 1]
        end_r = sprf[row:row + 1, c1:c1 + 1] * [0.72, 0.72, 0.72, 1]
        faces = [end_r, end_l, edge, edge, strip, strip]
        boxes.append(Box(centre, R, np.array([n / 2, 0.5, 0.5 * depth]) * scale, faces))
    return boxes


def shield_faces(seed=3):
    r = np.random.default_rng(seed)
    front = np.zeros((22, 12, 4))
    rim, face = ['dfe4ea', 'aab3be', '7a8492'], ['4d8df0', '3a73d6', '2c5bb3', '1f418a']
    for row in range(22):
        for col in range(12):
            border = row in (0, 21) or col in (0, 11)
            if border:
                put(front, row, col, rim[0] if (row == 0 or col == 0) else rim[2])
            else:
                k = 0 if col < 4 else 1 if col < 8 else 2
                k = min(k + (row > 15), 3)
                put(front, row, col, face[k], 0.97 + 0.06 * r.random())
    for i in range(5):
        for (row, col) in ((7 + i, 1 + i), (8 + i, 1 + i), (7 + i, 10 - i), (8 + i, 10 - i)):
            put(front, row, col, 'f3f6fa' if col < 6 else 'd3dbe5')
    put(front, 4, 5, rim[1]); put(front, 4, 6, rim[2]); put(front, 5, 5, rim[2]); put(front, 5, 6, rim[2])
    # the back: the same steel rim, vertical oak boards with dark seams, and two iron straps behind the handle
    back = cloth(22, 12, '9a7448', r, var=0.07, grad=0.06)
    for row in range(22):
        for col in range(12):
            if row in (0, 21) or col in (0, 11):
                put(back, row, col, rim[1] if (row == 0 or col == 0) else rim[2])
            elif col in (4, 8):
                back[row, col, :3] *= 0.66                          # seams between the boards
            elif row in (6, 15):
                put(back, row, col, '4a4f58' if row == 6 else '3e434b')   # iron straps
            elif row in (5, 14):
                back[row, col, :3] *= 0.82                          # strap shadow
    edge = cloth(22, 1, '7a8492', r, grad=0)
    tb = cloth(1, 12, '7a8492', r, grad=0)
    return [edge, edge, tb, tb, front, back]


# ------------------------------------------------------------------ Minecraft's own hold and pose numbers
# Researched in docs/stage1/RESEARCH.md. Only numbers are used (display transforms and arm angles), no Mojang files.
# Held-item display transforms (Java item models): rotation in degrees, translation in pixels, scale, per hand.
HOLD = {
    'handheld': {'r': ((0, -90, 55), (0, 4.0, 0.5), (0.85, 0.85, 0.85)),            # swords, axes
                 'l': ((0, 90, -55), (0, 4.0, 0.5), (0.85, 0.85, 0.85)),
                 'fp_r': ((0, -90, 25), (1.13, 3.2, 1.13), (0.68, 0.68, 0.68))},
    'mace': {'r': ((0, -90, 55), (0, 4.0, 1.0), (1, 1, 1)),                        # held a little bigger
             'l': ((0, 90, -55), (0, 4.0, 1.0), (1, 1, 1)),
             'fp_r': ((0, -90, 25), (0, 3, 0.8), (0.9, 0.9, 0.9))},
    # Minecraft's spear angle and position. Minecraft scales a separate thin in-hand picture 1.7x; we hold the
    # inventory picture itself, so the owner asked for it smaller: 1.0x (first person scaled down to match).
    'spear': {'r': ((5, 270, -40), (0, 2, 2), (1.0, 1.0, 0.5)),
              'l': ((5, -270, 40), (0, 2, 2), (1.0, 1.0, 0.5)),
              'fp_r': ((-20, 90, -35), (3.13, 2.0, 0.13), (0.8, 0.8, 0.4))},
    'bow': {'r': ((-80, 260, -40), (-1, -2, 2.5), (0.9, 0.9, 0.9)),
            'l': ((-80, -280, 40), (-1, -2, 2.5), (0.9, 0.9, 0.9)),
            'fp_r': ((0, -90, 25), (1.13, 3.2, 1.13), (0.68, 0.68, 0.68))},
    'generated': {'r': ((0, 0, 0), (0, 3, 1), (0.55, 0.55, 0.55)),                  # apples, potions, buckets
                  'l': ((0, 0, 0), (0, 3, 1), (0.55, 0.55, 0.55)),
                  'fp_r': ((0, -90, 25), (1.13, 3.2, 1.13), (0.68, 0.68, 0.68))},
    'shield': {'r': ((0, 90, 0), (10, 6, -4), (1, 1, 1)),
               'l': ((0, 90, 0), (10, 6, 12), (1, 1, 1)),
               'fp_r': ((0, 180, 5), (-10, 2, -10), (1.25, 1.25, 1.25)),
               'fp_l': ((0, 180, 5), (10, 0, -10), (1.25, 1.25, 1.25))},
}


def hold_kind(item):
    base = item.split('-')[0]
    if base in ('sword', 'axe'):
        return 'handheld'
    return base if base in HOLD else 'generated'


ITEM_DEPTH = 0.6     # held items are 0.6 texel thick (Minecraft: 1); the owner found 1 too thick (2026-12-04)
D3 = np.diag([1.0, -1.0, -1.0])         # Minecraft model space (y down, face toward -z) <-> ours (y up, face +z)


def _aff(R=None, t=(0, 0, 0)):
    m = np.eye(4)
    if R is not None:
        m[:3, :3] = R
    m[:3, 3] = t
    return m


def _rxyz(rx, ry, rz):                  # Quaternionf.rotationXYZ: vectors turn about z, then y, then x
    return rot('x', rx) @ rot('y', ry) @ rot('z', rz)


def display_matrix(kind, ctx, left):
    rr, tt, ss = HOLD[kind][ctx]
    rx, ry, rz = rr
    tx, ty, tz = tt
    if left:                            # ItemTransform.apply(leftHand): mirror the y and z turns and the x shift
        ry, rz, tx = -ry, -rz, -tx
    return _aff(_rxyz(rx, ry, rz), (tx, ty, tz)) @ np.diag([ss[0], ss[1], ss[2], 1.0])


def held_matrix(kind, left, arm_R, arm_pivot, slim):
    """Item space (pixels, sprite centre at 0, y up) -> our model space (pixels), the way Minecraft's
    ItemInHandLayer places a held item: the hand, then turn x -90 and y 180, shift (+-1, 2, -10) px, then the item
    model's third-person display transform."""
    piv = D3 @ (np.asarray(arm_pivot, float) - [0, 24, 0])
    if slim:
        piv[0] += -0.5 if left else 0.5
    Rm = D3 @ arm_R @ D3
    m = _aff(None, piv) @ _aff(Rm) @ _aff(rot('x', -90)) @ _aff(rot('y', 180)) @ _aff(None, (-1 if left else 1, 2, -10))
    m = m @ display_matrix(kind, 'l' if left else 'r', left)
    return _aff(D3, (0, 24, 0)) @ m


def sprite_frame(m):
    """For item_boxes: (origin, R, scale, depth) from an item-space -> target affine map (sprite columns along +x,
    rows downward along -y)."""
    A = m[:3, :3]
    s = np.linalg.norm(A[:, 0])
    ec, er = A[:, 0] / s, -A[:, 1] / np.linalg.norm(A[:, 1])
    return m[:3, 3], np.stack([ec, er, np.cross(ec, er)], 1), s, np.linalg.norm(A[:, 2]) / s


def shield_parts(m):
    """The shield as Minecraft builds it (a 12x22x1 plate and a 2x6x6 handle behind it), placed by m."""
    A = m[:3, :3]
    up, nf = A[:, 1] / np.linalg.norm(A[:, 1]), A[:, 2] / np.linalg.norm(A[:, 2])
    Rb = np.stack([np.cross(up, nf), up, nf], 1)
    k = np.linalg.norm(A[:, 0])
    plate = (m @ [-8, -8, -6.5, 1])[:3], Rb, np.array([6, 11, 0.5]) * k
    handle = (m @ [-8, -8, -10, 1])[:3], Rb, np.array([1, 3, 3]) * k
    return plate, handle


def mc_pose(right='item', left='empty', attack=0.0, walk=(0.0, 0.0), head=(0.0, 0.0), crouch=False, age=0.0):
    """Minecraft's HumanoidModel.setupAnim for a player, in its own numbers, returned in our angles (degrees) and
    pivots. right/left: 'empty', 'item', 'block' (raised shield), 'bow'. attack: the swing's progress 0..1
    (main hand). walk: (limbSwing, limbSwingAmount). head: (pitch, yaw) in degrees, pitch > 0 looks down."""
    pi = math.pi
    hx_, hy_ = math.radians(head[0]), math.radians(head[1])
    ls, la = walk
    A = {k: [0.0, 0.0, 0.0] for k in ('head', 'body', 'rarm', 'larm', 'rleg', 'lleg')}
    P = {'head': [0, 0, 0], 'body': [0, 0, 0], 'rarm': [-5, 2, 0], 'larm': [5, 2, 0], 'rleg': [-1.9, 12, 0],
         'lleg': [1.9, 12, 0]}
    A['head'] = [hx_, hy_, 0]
    A['rarm'][0] = math.cos(ls * 0.6662 + pi) * 2 * la * 0.5
    A['larm'][0] = math.cos(ls * 0.6662) * 2 * la * 0.5
    A['rleg'][0] = math.cos(ls * 0.6662) * 1.4 * la
    A['lleg'][0] = math.cos(ls * 0.6662 + pi) * 1.4 * la
    for side, kind in (('rarm', right), ('larm', left)):
        a = A[side]
        if kind == 'item':
            a[0] = a[0] * 0.5 - pi / 10
            a[1] = 0.0
        elif kind == 'block':
            a[0] = a[0] * 0.5 - 0.9424779 + min(max(hx_, -1.3962634), 0.43633232)
            a[1] = (-pi / 6 if side == 'rarm' else pi / 6) + min(max(hy_, -0.5235988), 0.5235988)
    if right == 'bow':
        A['rarm'][:2] = [-pi / 2 + hx_, -0.1 + hy_]
        A['larm'][:2] = [-pi / 2 + hx_, 0.1 + hy_ + 0.4]
    if attack > 0:                       # setupAttackAnimation, right (main) arm
        f = attack
        by = math.sin(math.sqrt(f) * 2 * pi) * 0.2
        A['body'][1] = by
        P['rarm'][2], P['rarm'][0] = math.sin(by) * 5, -math.cos(by) * 5
        P['larm'][2], P['larm'][0] = -math.sin(by) * 5, math.cos(by) * 5
        A['rarm'][1] += by
        A['larm'][1] += by
        A['larm'][0] += by
        g = 1 - (1 - f) ** 4
        f1 = math.sin(g * pi)
        f2 = math.sin(f * pi) * -(A['head'][0] - 0.7) * 0.75
        A['rarm'][0] -= f1 * 1.2 + f2
        A['rarm'][1] += by * 2
        A['rarm'][2] += math.sin(f * pi) * -0.4
    if crouch:
        A['body'][0] = 0.5
        A['rarm'][0] += 0.4
        A['larm'][0] += 0.4
        P['rleg'][2] = P['lleg'][2] = 4.0
        P['rleg'][1] = P['lleg'][1] = 12.2
        P['head'][1], P['body'][1] = 4.2, 3.2
        P['rarm'][1] = P['larm'][1] = 5.2
    if right != 'bow':                   # AnimationUtils.bobArms (idle breathing sway)
        A['rarm'][2] += math.cos(age * 0.09) * 0.05 + 0.05
        A['larm'][2] -= math.cos(age * 0.09) * 0.05 + 0.05
        A['rarm'][0] += math.sin(age * 0.067) * 0.05
        A['larm'][0] -= math.sin(age * 0.067) * 0.05
    out = {'right': right, 'left': left}
    for k, (x, y, z) in A.items():       # Minecraft model angles -> ours: x stays, y and z flip
        out[k] = (math.degrees(x), -math.degrees(y), -math.degrees(z))
        px, py, pz = P[k]
        out[k + '_piv'] = (px, 24 - py, -pz)
    return out


def character(look, origin, yaw=0, pose=None, item=None, offhand=None, seed=1, scale=1 / 16, sprites=None):
    """A player. pose comes from mc_pose(); items are held with Minecraft's own hold numbers (HOLD)."""
    parts = skin_parts(look, seed)
    pose = pose or mc_pose('item' if item else 'empty', 'item' if offhand else 'empty')
    Y = rot('y', yaw)
    o = np.asarray(origin, float)
    boxes = []
    slim = look.get('arms') != 'classic'
    aw = 3 if slim else 4

    def place(c_model, Rm, h, faces):
        boxes.append(Box(o + Y @ np.asarray(c_model, float) * scale, Y @ Rm, np.asarray(h, float) * scale, faces))

    def add(name, lo, hi, faces, default_piv, inflate=0.0, drop=0.0):
        Rp = euler(*pose.get(name, (0, 0, 0)))
        pivot = np.array(pose.get(name + '_piv', default_piv), float) - [0, drop, 0]
        lo = np.array(lo, float) - inflate
        hi = np.array(hi, float) + inflate
        place(pivot + Rp @ ((lo + hi) / 2), Rp, (hi - lo) / 2, faces)
        return Rp, pivot

    add('head', (-4, 0, -4), (4, 8, 4), facelist(parts['head']), (0, 24, 0))
    add('head', (-4, 0, -4), (4, 8, 4), facelist(parts['hat']), (0, 24, 0), inflate=0.5)
    add('body', (-4, -12, -2), (4, 0, 2), facelist(parts['body']), (0, 24, 0))
    drop = 0.5 if slim else 0.0                # Minecraft's slim arms sit half a pixel lower
    Rra, pr = add('rarm', (1 - aw, -10, -2), (1, 2, 2), facelist(parts['arm']), (-5, 22, 0), drop=drop)
    Rla, pl = add('larm', (-1, -10, -2), (aw - 1, 2, 2), facelist(mirror(parts['arm'])), (5, 22, 0), drop=drop)
    add('rleg', (-2, -12, -2), (2, 0, 2), facelist(parts['leg']), (-1.9, 12, 0))
    add('lleg', (-2, -12, -2), (2, 0, 2), facelist(mirror(parts['leg'], 0.93)), (1.9, 12, 0))
    for held, left, Ra, pv in ((item, False, Rra, pr), (offhand, True, Rla, pl)):
        if held is None:
            continue
        kind = 'shield' if held == 'shield' else hold_kind(held)
        m = held_matrix(kind, left, Ra, pv, slim)
        if kind == 'shield':
            (pc, pR, ph), (hc, hR, hh) = shield_parts(m)
            place(pc, pR, ph, shield_faces())
            place(hc, hR, hh, [np.array([[[110, 82, 50, 255]]], float)] * 6)
            continue
        org, Rs, s, dz = sprite_frame(m)
        for b in item_boxes(sprites[held], org, Rs, grip=(8, 8), scale=s, depth=dz * ITEM_DEPTH):
            place(b.c, b.R, b.h, b.faces)
    return boxes


def head_boxes(look, seed=1, scale=1 / 16):
    parts = skin_parts(look, seed)
    I = np.eye(3)
    return [Box(np.array([0, 0, 0.0]), I, np.array([4, 4, 4]) * scale, facelist(parts['head'])),
            Box(np.array([0, 0, 0.0]), I, np.array([4.5, 4.5, 4.5]) * scale, facelist(parts['hat']))]
