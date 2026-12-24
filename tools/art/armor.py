"""Armor, drawn here in code (owner 2026-12-23: "add like armor ... like in minecraft"): six materials, four pieces each.

- textures(): one picture, 128 x 224. Every material has a row of two 64 x 32 sheets in Minecraft's armor layout: the
  left one for helmet, chestplate, sleeves and boots, the right one for the leggings (body and legs).
- icons(): the 16 x 16 pieces for the slots, "helmet-iron" and so on.
Bright metal, light from the top left, a dark edge, one trim color per material. Nothing is copied from Mojang's files.
"""
import numpy as np

from .icons import hx, letters

# light, base, shade, dark, edge, trim, trim shade
MATS = {
    'leather': ['e09a5e', 'c67a3f', 'a35f2d', '7d461f', '4a2710', 'f3d3a0', 'c99a5f'],
    'chain': ['eef1f6', 'c4cbd6', '98a1b0', '6d7687', '3c4352', 'f8fafd', 'b3bccb'],
    'gold': ['fff8b8', 'ffdf4a', 'f0b322', 'c07d10', '6e4205', 'fffde6', 'ffe98a'],
    'iron': ['ffffff', 'e6eaf0', 'c0c8d3', '929cab', '4d5665', 'ffffff', 'd4dbe5'],
    'diamond': ['dcfffb', '6ff3e6', '33d6cb', '17a5a6', '0b5a63', 'ffffff', 'a6fff4'],
    'netherite': ['8b7f8e', '655a68', '4a414d', '342d37', '18141b', 'ffc24a', 'c8842a'],
}
ORDER = list(MATS)


def paint(sheet, x, y, w, h, f):
    """f(col, row) -> color name index 0..6, or None for clear."""
    for r in range(h):
        for c in range(w):
            v = f(c, r)
            if v is not None:
                sheet[y + r, x + c, :3] = v
                sheet[y + r, x + c, 3] = 255


def box(sheet, u, v, w, h, d, faces, col):
    """Minecraft's unwrapped box: faces by name -> f(col, row, width, height)."""
    at = {'right': (u, v + d, d, h), 'front': (u + d, v + d, w, h), 'left': (u + d + w, v + d, d, h), 'back': (u + 2 * d + w, v + d, w, h), 'top': (u + d, v, w, d), 'bottom': (u + d + w, v, w, d)}
    for name, f in faces.items():
        x, y, ww, hh = at[name]
        paint(sheet, x, y, ww, hh, lambda c, r: (lambda k: None if k is None else col[k])(f(c, r, ww, hh)))


# Leather without its color: the browser dyes it for the teams in BedWars.
DYED = ['ffffff', 'ececec', 'd2d2d2', 'b0b0b0', '6e6e6e', 'ffffff', 'dedede']


def material(name):
    col = [hx(h) for h in (DYED if name == 'dyed' else MATS[name])]
    mail = name == 'chain'
    rng = np.random.default_rng((ORDER.index(name) if name in ORDER else 0) * 7 + 3)
    noise = rng.random((64, 64))

    def tone(c, r, w, h, base=1):
        """Rounded metal: light at the top left, shade right and below, the odd pixel of grain; mail has holes."""
        if mail and (c + r) % 2 == 1:
            return 3 if noise[r % 64, c % 64] < 0.55 else None
        k = base
        if c == 0 or r == 0:
            k -= 1
        if c == w - 1 or r == h - 1:
            k += 1
        n = noise[(r * 3 + w) % 64, (c * 5 + h) % 64]
        if n > 0.86:
            k += 1
        elif n < 0.12:
            k -= 1
        return max(0, min(3, k))

    one, two = np.zeros((32, 64, 4)), np.zeros((32, 64, 4))
    # ---- helmet: brow and cheeks, open in front, a trim along the brow, a ridge over the top
    def h_front(c, r, w, h):
        if r <= 2:
            return (5 if 2 <= c <= 5 else 6) if r == 2 and not mail else tone(c, r, w, h, 1)
        if c in (0, 7) and r <= 6:
            return 2 if r < 6 else 3
        if c in (1, 6) and r == 3:
            return 3
        return None

    def h_side(front_at):
        def f(c, r, w, h):
            near = abs(c - front_at)
            if r <= 4:
                return (6 if r == 4 and near > 1 else tone(c, r, w, h, 1))
            if r <= 6 and near <= 2:
                return 2 if r == 5 else 3
            return None
        return f

    def h_back(c, r, w, h):
        return None if r > 6 else 3 if r == 6 else tone(c, r, w, h, 2)

    def h_top(c, r, w, h):
        return (5 if r % 3 else 6) if c in (3, 4) and not mail else tone(c, r, w, h, 0)
    box(one, 0, 0, 8, 8, 8, {'front': h_front, 'right': h_side(7), 'left': h_side(0), 'back': h_back, 'top': h_top}, col)

    # ---- chestplate: a neck hole, two plates with a line of light between them, a trim at the waist
    def c_front(c, r, w, h):
        if r <= 1 and c in (3, 4) or r == 0 and c in (2, 5):
            return None
        if r >= 11 or r == 10 and c in (0, 7):
            return None
        if r == 2 and c in (3, 4) or r == 1 and c in (2, 5):
            return 5 if not mail else 2
        if r == 10:
            return 6 if not mail else 3
        if mail:
            return tone(c, r, w, h, 1)
        if r <= 5:
            if c in (3, 4):
                return 2 if c == 3 else 3
            left = c < 3
            cc = c if left else c - 5
            return 0 if (cc == 1 and r in (2, 3)) else 1 if r < 5 and cc < 2 else 2 if r < 5 else 3
        return 5 if (r == 7 and c in (3, 4)) else [1, 0, 1, 2, 2, 1, 2, 3][c] if r % 2 == 0 else [1, 1, 2, 2, 3, 2, 2, 3][c]

    def c_back(c, r, w, h):
        if r == 0 and 2 <= c <= 5 or r >= 11:
            return None
        return (6 if r == 10 else 3 if c in (3, 4) else tone(c, r, w, h, 1)) if not mail else tone(c, r, w, h, 1)

    def c_side(c, r, w, h):
        return None if r < 2 or r >= 11 else 6 if r == 10 and not mail else tone(c, r, w, h, 2)
    box(one, 16, 16, 8, 12, 4, {'front': c_front, 'back': c_back, 'right': c_side, 'left': c_side, 'top': lambda c, r, w, h: None if 2 <= c <= 5 else tone(c, r, w, h, 0)}, col)

    # ---- shoulders and sleeves
    def arm(c, r, w, h):
        if r >= 6:
            return None
        if r == 5:
            return 3 if mail else 6
        if r == 4 and not mail:
            return 3
        return (0 if r == 1 and c == 1 else 1 if r < 2 else 2 if c == w - 1 else 1) if not mail else tone(c, r, w, h, 1)
    box(one, 40, 16, 4, 12, 4, {'front': arm, 'back': arm, 'right': arm, 'left': arm, 'top': lambda c, r, w, h: 5 if (c in (1, 2) and r in (1, 2) and not mail) else 0}, col)

    # ---- boots: a trimmed top edge, a cap over the toes, a dark sole
    def boot(front):
        def f(c, r, w, h):
            if r < 7:
                return None
            if r == 7:
                return 3 if mail else 5 if c in (1, 2) else 6
            if r == 11:
                return 4
            return (0 if front and r == 9 and c == 1 else 1 if r < 10 and c < 2 else 2) if not mail else tone(c, r, w, h, 1)
        return f
    box(one, 0, 16, 4, 12, 4, {'front': boot(True), 'back': boot(False), 'right': boot(False), 'left': boot(False), 'bottom': lambda c, r, w, h: 4}, col)

    # ---- leggings: a belt with a buckle, thighs, a knee plate, open calves
    def belt(c, r, w, h):
        if r < 8:
            return None
        if r == 8:
            return 6
        if r in (9, 10) and c in (3, 4):
            return 5
        return tone(c, r, w, h, 2)
    box(two, 16, 16, 8, 12, 4, {'front': belt, 'back': belt, 'right': lambda c, r, w, h: None if r < 8 else 6 if r == 8 else 2, 'left': lambda c, r, w, h: None if r < 8 else 6 if r == 8 else 3}, col)

    def leg(front):
        def f(c, r, w, h):
            if r > 9:
                return None
            if front and r in (4, 5, 6) and not mail:
                return 5 if r == 5 and c in (1, 2) else 6 if r == 5 else 1
            if r == 9:
                return 3
            return (0 if c == 1 and r < 3 else 1 if c < 2 else 2) if not mail else tone(c, r, w, h, 1)
        return f
    box(two, 0, 16, 4, 12, 4, {'front': leg(True), 'back': leg(False), 'right': leg(False), 'left': leg(False)}, col)
    return one, two


def textures():
    names = [*ORDER, 'dyed']
    out = np.zeros((32 * len(names), 128, 4))
    for i, n in enumerate(names):
        a, b = material(n)
        out[i * 32:i * 32 + 32, :64] = a
        out[i * 32:i * 32 + 32, 64:] = b
    return out


# l light, b base, s shade, d dark, o edge, t trim, u trim shade
ICONS = {
    'helmet': [
        '................', '................', '................',
        '....oooooooo....', '...olllttbbso...', '..ollbbttbbsso..', '..olbbbttbbsdo..', '..olbbbuubbsdo..',
        '..olbttttttsdo..', '..olbsoooosbdo..', '..olso....osdo..', '..obso....osdo..', '..oooo....oooo..',
        '................', '................', '................',
    ],
    'chestplate': [
        '................', '..oooo....oooo..', '.ollbso..olbbso.', 'ollbbbtoobbbbsdo', 'olbbbbttttbbbsdo', 'olbbbbbttbbbbsdo', 'oobsllbbsllbsdoo',
        '.ooolbbbslbsooo.', '...olbbbsbbso...', '...olbbttbbso...', '...olbbttbbso...', '...olbbbsbbso...', '...outtttttuo...', '...osbbbsbbdo...', '....oooooooo....', '................',
    ],
    'leggings': [
        '................', '...oooooooooo...', '...outtttttuo...', '...olbbttbbso...', '...olbbttbbdo...', '...olbbssbbdo...', '...olbsoosbdo...',
        '...olbso.lbdo...', '...olbso.lbdo...', '...otuso.tudo...', '...olbso.lbdo...', '...olbso.lbdo...', '...olbso.lbdo...', '...osddo.sddo...', '...ooooo.oooo...', '................',
    ],
    'boots': [
        '................', '................', '................', '..ooooo..ooooo..', '..otuuo..otuuo..', '..olbso..olbso..', '..olbso..olbso..', '..olbso..olbso..',
        '..olbso..olbso..', '.oolbso.oolbso..', 'olbbbso.olbbso..', 'olbbsdo.obbsdo..', 'oddddoo.odddoo..', '.oooo....ooo....', '................', '................',
    ],
}


def icons():
    out = {}
    for m, p in MATS.items():
        pal = dict(l=p[0], b=p[1], s=p[2], d=p[3], o=p[4], t=p[5], u=p[6])
        for piece, rows in ICONS.items():
            if m == 'chain':  # links instead of plates
                rows = [''.join('d' if ch in 'bst' and (c + r) % 2 else ch for c, ch in enumerate(line)) for r, line in enumerate(rows)]
            out[f'{piece}-{m}'] = letters(rows, pal)
    return out
