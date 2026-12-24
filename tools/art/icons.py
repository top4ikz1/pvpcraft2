"""16x16 item sprites in the style of modern Minecraft items, all drawn here in code.

Style rules: light from the top left; 3 to 5 tones per material; a 1-pixel outline in the darkest shade of the
material it touches (never plain black); small highlights on edges. Long items lie on the diagonal, handle at the
bottom left. Diagonal shapes are drawn in (s, p) coordinates: s = col + row runs across the item, p = col - row runs
along it. Nothing is copied from Mojang's files.
"""
import math
import numpy as np
from PIL import Image, ImageDraw


def hx(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


class Sprite:
    def __init__(self):
        self.c = np.zeros((16, 16, 3))
        self.a = np.zeros((16, 16), bool)
        self.o = np.zeros((16, 16, 3))       # outline colour each pixel lends to its empty neighbours

    def px(self, col, row, color, outline):
        if 0 <= col < 16 and 0 <= row < 16:
            self.c[row, col] = hx(color) if isinstance(color, str) else color
            self.o[row, col] = hx(outline) if isinstance(outline, str) else outline
            self.a[row, col] = True

    def diag(self, p_lo, p_hi, lines, outline):
        """lines: {s: colour}. Fills every pixel whose s is a key and whose p is in [p_lo, p_hi]."""
        for row in range(16):
            for col in range(16):
                s, p = col + row, col - row
                if p_lo <= p <= p_hi and s in lines:
                    self.px(col, row, lines[s], outline)

    def outline(self, skip=()):
        a = self.a.copy()
        for row in range(16):
            for col in range(16):
                if a[row, col]:
                    continue
                for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    c2, r2 = col + dc, row + dr
                    if 0 <= c2 < 16 and 0 <= r2 < 16 and a[r2, c2] and (r2, c2) not in skip:
                        self.c[row, col] = self.o[r2, c2]
                        self.a[row, col] = True
                        break
        return self

    def rgba(self):
        return np.dstack([np.clip(self.c, 0, 255), self.a * 255.0]).astype(np.uint8)


GOLD = ['fff1a8', 'f7cf4a', 'd9a222', 'a8700f', '4f3305']
OAKW = ['c08f58', '9c6f41', '7a532f', '583a1f', '2c1b0c']
LEATHER = ['8f5a35', '6e4224', '4f2d17', '2a170a']










def bow():
    g = Sprite()
    for row in range(16):
        for col in range(16):
            s, p = col + row, col - row
            if -11 <= p <= 11:
                sl = 16 - round(5.2 * (1 - (p / 11.5) ** 2))
                if s in (sl, sl + 1):
                    tone = OAKW[0] if s == sl else OAKW[2]
                    if abs(p) <= 1:
                        tone = LEATHER[0] if s == sl else LEATHER[1]
                    g.px(col, row, tone, OAKW[4])
            if -10 <= p <= 10 and s in (17, 18) and not g.a[row, col]:
                g.px(col, row, 'e6e6e6' if s == 17 else 'b9b9b9', '4a4a4a')
    return g.outline()




# ------------------------------------------------------------------ weapons: hand-drawn pixel grids
# One letter per pixel ('.' is clear). Every weapon is centred on the item's diagonal: the grip is the same 3-pixel
# band (mid-dark, light, darkest) on all of them, and blades and heads are symmetric about that line.
# W L M D E and o (outline) take the colours of the weapon's material, so the same
# drawing makes a diamond or a netherite weapon; the other letters are fixed (wood, steel, wrap, feathers).
# Which material a kit uses follows its MCTiers-style mode (see docs/stage1/DESIGN.md).
MATERIALS = {
    'diamond': dict(o='0d3d38', W='a8fff0', L='4fe6cf', M='2bc4ad', D='1a9a87', E='106f62'),
    'netherite': dict(o='1d1622', W='d6c8d8', L='a08fa6', M='77687f', D='574a60', E='3c3145'),
    'iron': dict(o='2c3037', W='ffffff', L='d8dde3', M='a7afba', D='747d8a', E='596270'),
    'stone': dict(o='26282b', W='c3c5c8', L='a2a5a9', M='82858a', D='63666b', E='4d5055'),
    'gold': dict(o='6e4205', W='fffbd0', L='ffe45a', M='f7be27', D='d08c12', E='a86a0a'),
    'wood': dict(o='2e1c0c', W='dcb377', L='c0905a', M='a07442', D='7c5630', E='5f4023'),
}
FIXED = {
    'h': 'a87a45',
    'H': '6e4a24',
    'k': '2e1c0c',
    'a': 'e4e7ec',
    'b': 'b8bdc5',
    'c': '8c929c',
    'd': '646a74',
    'e': '454a52',
    'q': '1c1e22',
    'v': '9a9ce0',
    'V': '6a6cb4',
    'u': '2c2d5c',
    'r': 'cf463e',
    'R': '962e27',
    'x': '4a120e',
    'f': 'f4f4f4',
    'F': 'c8c8c8',
    'y': '7a7a7a',
}
GRIDS = {
    'sword': [
        '.............oo.',
        '............oLLo',
        '...........oWMDo',
        '..........oLMDo.',
        '.........oWMDo..',
        '.....o..oLMDo...',
        '....oMooWMDo....',
        '....oMMLMDo.....',
        '.....oMDDo......',
        '.....HhEEo......',
        '....HhkoEEo.....',
        '..oHhk..oo......',
        '.oLMk...........',
        '..oDo...........',
        '...o............',
        '................',
    ],
    'axe': [
        '.......oWo......',
        '......oWLo......',
        '.....oWLMMo.....',
        '....oWLMMDoH....',
        '...oWLMMDDHhk...',
        '....ooMDDHhk....',
        '......ooHhkDo...',
        '.......HhkDEo...',
        '......Hhk.oo....',
        '.....Hhk........',
        '....Hhk.........',
        '...Hhk..........',
        '..Hhk...........',
        '.Hhk............',
        '.hk.............',
        '................',
    ],
    'spear': [
        '.oo.............',
        'oLWoo...........',
        'oMLWWoo.........',
        '.oMLWWWo........',
        '.oMMLWo.........',
        '..oDDhH.........',
        '..oDokhH........',
        '...o..khH.......',
        '.......khH......',
        '........khR.....',
        '.........xrR....',
        '..........xrH...',
        '...........khH..',
        '............khH.',
        '.............kh.',
        '................',
    ],
    'mace': [                  # option A, picked by the owner 2026-12-04 (docs/stage1/review/mace-options.png)
        '..........q.....',
        '.........qbq.q..',
        '........qabbqcq.',
        '.......qabbccq..',
        '......qabbcccdq.',
        '.....qbbbcccdddq',
        '......qbcccddeq.',
        '.....qbqccddeq..',
        '.....qbcqddeq...',
        '.....Vvddqdq....',
        '....Vvuqq.q.....',
        '...Vvu..........',
        '..Vvu...........',
        'qVvu............',
        'bcu.............',
        'qdq.............',
    ],
    'arrow': [
        '.............qq.',
        '..........qqqabq',
        '.........qaaabdq',
        '..........qabdq.',
        '..........Hhddq.',
        '.........Hhkqdq.',
        '........Hhk..q..',
        '.......Hhk......',
        '......Hhk.......',
        '.....Hhk........',
        '..f.Hhk.........',
        '.ffHhk..........',
        'ffHhk...........',
        '.HhkFF..........',
        '.kkFF...........',
        '...F............',
    ],
}


def grid_sprite(name, material='diamond'):
    pal = dict(FIXED)
    pal.update(MATERIALS[material])
    out = np.zeros((16, 16, 4), np.uint8)
    for row, line in enumerate(GRIDS[name]):
        for col, ch in enumerate(line):
            if ch != '.':
                out[row, col, :3] = hx(pal[ch])
                out[row, col, 3] = 255
    return out


def ball(g, cx, cy, r, pal, outline, light=(-0.62, -0.78)):
    for row in range(16):
        for col in range(16):
            dx, dy = (col + 0.5 - cx) / r, (row + 0.5 - cy) / r
            if dx * dx + dy * dy <= 1.0:
                nz = math.sqrt(max(0.0, 1 - dx * dx - dy * dy))
                l = (dx * light[0] + dy * light[1]) * 0.75 + nz * 0.45
                k = int(np.clip((1 - l) * (len(pal) - 1) * 0.85, 0, len(pal) - 1))
                g.px(col, row, pal[k], outline)


def golden_apple():
    g = Sprite()
    ball(g, 8, 9.2, 6.2, ['fff6b8', 'ffe45a', 'f7c824', 'e0a514', 'b97c0b'], '5c3a04')
    for (col, row) in ((7, 3), (8, 3), (8, 2)):
        if g.a[row, col]:
            g.a[row, col] = False
    g.px(8, 1, '6b4423', '2e1b0c'); g.px(8, 2, '5a381c', '2e1b0c'); g.px(7, 3, '5a381c', '2e1b0c')
    for (col, row, c) in ((9, 2, '7dc24a'), (10, 2, '5ea832'), (10, 1, '9fdc6a'), (11, 2, '4a8a26'), (9, 1, '5ea832')):
        g.px(col, row, c, '1f4510')
    g.px(5, 6, 'ffffff', '5c3a04'); g.px(4, 7, 'fffbe0', '5c3a04')
    return g.outline()


def healing_potion():
    g = Sprite()
    glass_o = '2b3240'
    ball(g, 8, 10.4, 5.0, ['ffb3c1', 'f7708f', 'e03a63', 'b31d47', '7d0f2f'], glass_o)
    for row in range(16):
        for col in range(16):
            if g.a[row, col] and row < 8:
                g.c[row, col] = hx('cfe6f2') if col < 8 else hx('a9c8da')
    for row in range(3, 7):
        for col in range(6, 10):
            g.px(col, row, 'dcedf6' if col < 8 else 'b3cfdf', glass_o)
    for col in range(6, 10):
        g.px(col, 1, 'b58a5a', '3d2a14'); g.px(col, 2, '8f6a42', '3d2a14')
    g.px(6, 1, 'cfa574', '3d2a14')
    for (col, row) in ((5, 9), (5, 10), (6, 8), (7, 4), (6, 4)):
        g.px(col, row, 'ffffff', glass_o)
    return g.outline()


def water_bucket():
    g = Sprite()
    iron = ['eef1f4', 'c9cfd6', 'a3abb5', '7c8591', '343b45']
    for row in range(6, 15):
        inset = (row - 6) // 4
        for col in range(3 + inset, 13 - inset):
            k = 0 if col == 3 + inset else 3 if col >= 11 - inset else 1 if col < 6 else 2
            if row == 14:
                k = 3
            g.px(col, row, iron[k], iron[4])
    for col in range(3, 13):
        g.px(col, 5, iron[0] if col < 8 else iron[1], iron[4])
    for col in range(4, 12):
        g.px(col, 6, '2f63c9' if col > 4 else '3f76e4', '1c2f66')
        g.px(col, 7, '4b86f0' if col % 3 else '6ea0ff', '1c2f66')
    for (col, row) in ((3, 4), (3, 3), (4, 2), (5, 1), (6, 1), (7, 1), (8, 1), (9, 1), (10, 1), (11, 2), (12, 3),
                       (12, 4)):
        g.px(col, row, iron[2], iron[4])
    g.px(4, 8, 'ffffff', iron[4]); g.px(4, 9, iron[0], iron[4])
    return g.outline()


def shield_front():
    g = Sprite()
    rim = ['dfe4ea', 'aab3be', '7a8492', '343b45']
    face = ['4d8df0', '3a73d6', '2c5bb3', '1f418a']
    for row in range(1, 15):
        for col in range(3, 13):
            if row >= 11 and (col - 7.5) ** 2 / 25 + (row - 10.5) ** 2 / 16 > 1.0:
                continue
            border = col in (3, 12) or row == 1 or (row >= 11 and (col - 7.5) ** 2 / 16 + (row - 10.5) ** 2 / 9.5 > 1.0)
            if border:
                g.px(col, row, rim[0] if (col == 3 or row == 1) else rim[2], rim[3])
            else:
                k = 0 if col <= 5 else 1 if col <= 8 else 2
                if row >= 10:
                    k = min(k + 1, 3)
                g.px(col, row, face[k], rim[3])
    for i in range(4):                                         # a white chevron
        for (col, row) in ((4 + i, 5 + i), (4 + i, 6 + i), (11 - i, 5 + i), (11 - i, 6 + i)):
            g.px(col, row, 'f3f6fa' if col < 8 else 'cdd5df', rim[3])
    return g.outline()


def wind_charge():
    g = Sprite()
    ball(g, 8, 8, 6.0, ['ffffff', 'dff4fb', 'b5e3f2', '84c7e3', '5aa4c9'], '2a5f7c')
    pal = [hx(c) for c in ['ffffff', 'dff4fb', 'b5e3f2', '84c7e3', '5aa4c9']]
    for row in range(16):                                      # swirling bands of wind inside the ball
        for col in range(16):
            if not g.a[row, col]:
                continue
            dx, dy = col + 0.5 - 8, row + 0.5 - 8
            band = math.sin(2 * math.atan2(dy, dx) - math.hypot(dx, dy) * 1.15)
            k = min(range(5), key=lambda i: np.abs(pal[i] - g.c[row, col]).sum())
            k = k - 1 if band > 0.55 else k + 1 if band < -0.75 else k
            g.c[row, col] = pal[int(np.clip(k, 0, 4))]
    return g.outline()


SPRITES = {
    'sword': lambda: grid_sprite('sword'), 'sword-netherite': lambda: grid_sprite('sword', 'netherite'),
    'axe': lambda: grid_sprite('axe'), 'axe-netherite': lambda: grid_sprite('axe', 'netherite'),
    'spear': lambda: grid_sprite('spear'), 'mace': lambda: grid_sprite('mace', 'iron'),
    'arrow': lambda: grid_sprite('arrow', 'iron'), 'bow': bow,
    'golden-apple': golden_apple, 'healing-potion': healing_potion, 'water-bucket': water_bucket,
    'shield': shield_front, 'wind-charge': wind_charge,
}


# ------------------------------------------------------------------ stage 3: bucket, planks, crystal
def bucket():
    """The empty bucket: the water bucket's iron without the water."""
    g = Sprite()
    iron = ['eef1f4', 'c9cfd6', 'a3abb5', '7c8591', '343b45']
    for row in range(6, 15):
        inset = (row - 6) // 4
        for col in range(3 + inset, 13 - inset):
            k = 0 if col == 3 + inset else 3 if col >= 11 - inset else 1 if col < 6 else 2
            if row == 14:
                k = 3
            g.px(col, row, iron[k], iron[4])
    for col in range(3, 13):
        g.px(col, 5, iron[0] if col < 8 else iron[1], iron[4])
    for col in range(4, 12):                                    # the dark inside of the empty bucket
        g.px(col, 6, '4a525c', iron[4])
        g.px(col, 7, '5c6570' if col % 3 else '66707c', iron[4])
    for (col, row) in ((3, 4), (3, 3), (4, 2), (5, 1), (6, 1), (7, 1), (8, 1), (9, 1), (10, 1), (11, 2), (12, 3),
                       (12, 4)):
        g.px(col, row, iron[2], iron[4])
    g.px(4, 8, 'ffffff', iron[4]); g.px(4, 9, iron[0], iron[4])
    return g.outline()


def iso_block(tex_top, tex_side):
    """A block item as Minecraft shows it in the hotbar: a small cube seen from above with three shaded faces.
    At 16 px the texture is drawn as flat face tones plus the plank seams, so the cube reads at a glance."""
    g = Sprite()
    light, mid, dark, seam = hx('c8a46a'), hx('a07c47'), hx('7a5a31'), hx('5b4227')
    for row in range(16):
        for col in range(16):
            x, y = col + 0.5, row + 0.5
            u, v = (x - 8) / 7.0, (y - 4.5) / 4.0
            if abs(u) + abs(v) <= 1.0:                                   # top face
                b = (v - u + 1) / 2
                c = seam * 1.3 if int(b * 9) in (3, 6) else light
                g.px(col, row, c, '24180b')
                continue
            if not (1 <= x <= 15):
                continue
            left = x < 8
            t = (x - 1) / 7.0 if left else (x - 8) / 7.0
            y0 = 4.5 + 4.0 * t if left else 8.5 - 4.0 * t
            if y0 <= y <= y0 + 7.0:
                sv = (y - y0) / 7.0
                base = mid if left else dark
                c = seam * (0.95 if left else 0.75) if int(y - y0) in (2, 5) else base
                if (left and col == 7) or (not left and col == 8):
                    c = c * 0.85                                         # the front edge
                g.px(col, row, c, '24180b')
    return g.outline()


def crystal():
    """Crystal Lite's crystal: a violet gem in a dark frame, lit from inside (an original design)."""
    g = Sprite()
    frame = ['5a5470', '3c3850', '26233a']
    gem = ['ffe1ff', 'f39cf2', 'd45fd8', 'a23cb0', '6b2380']
    cx, cy = 8, 8
    for row in range(16):
        for col in range(16):
            dx, dy = col + 0.5 - cx, row + 0.5 - cy
            d = abs(dx) + abs(dy)
            if 6.2 <= max(abs(dx), abs(dy)) <= 7.2 and d <= 11.5:      # square frame with clipped corners
                k = 0 if (dx < 0 and dy < 0) else 1 if dx < 0 or dy < 0 else 2
                g.px(col, row, frame[k], '15131f')
            elif d <= 5.6:                                             # the gem: four lit facets
                k = 0 if d < 1.6 else 1 if (dx < 0 and dy < 0) else 2 if dx < 0 or dy < 0 else 3
                if d > 4.6:
                    k = min(k + 1, 4)
                g.px(col, row, gem[k], '3a0f4a')
    for (col, row) in ((4, 4), (11, 4), (4, 11), (11, 11)):            # frame rivets
        g.px(col, row, '8e88a8', '15131f')
    return g.outline()


def _planks_icon():
    from art import textures as T
    p = T.planks()
    return iso_block(p, p)


# ------------------------------------------------------------------ stage 7: what BedWars sells
def cube(tones, seam, outline, mark=None):
    """A block for the hotbar: a small cube seen from above with a lit top, a middle and a dark side. `mark(face, u, v)`
    may give a pixel its own color (face 0 top, 1 left, 2 right; u and v 0..1 across it)."""
    g = Sprite()
    for row in range(16):
        for col in range(16):
            x, y = col + 0.5, row + 0.5
            u, v = (x - 8) / 7.0, (y - 4.5) / 4.0
            if abs(u) + abs(v) <= 1.0:
                c = mark(0, (u + v + 1) / 2, (v - u + 1) / 2) if mark else None
                g.px(col, row, c or (tones[0] if (col + row) % 3 else tones[1]), outline)
                continue
            if not (1 <= x <= 15):
                continue
            left = x < 8
            t = (x - 1) / 7.0 if left else (x - 8) / 7.0
            y0 = 4.5 + 4.0 * t if left else 8.5 - 4.0 * t
            if y0 <= y <= y0 + 7.0:
                c = mark(1 if left else 2, t, (y - y0) / 7.0) if mark else None
                k = 2 if left else 3
                g.px(col, row, c or (tones[k] if (col + 2 * row) % 4 else (tones[k - 1] if left else seam)), outline)
    return g.outline()


WOOLS = {'blue': ['7ea2f2', '6a90e6', '4168c8', '2b4a9c', '14214a'], 'red': ['f28a86', 'e4706c', 'c43c3c', '8f2426', '3a0d0f'],
         'green': ['93d67c', '7cc566', '4f9c3e', '35742a', '132e0e'], 'yellow': ['ffe58a', 'f9d565', 'dcae2c', 'a87d18', '3f2d06']}


def wool_icon(color):
    p = WOOLS[color]
    return cube(p[:4], p[3], p[4])


def tough():
    """Stone bricks: grey, with the joints drawn in."""
    def mark(face, u, v):
        if face == 0:
            return '6d7075' if abs(v - 0.5) < 0.08 or (abs(u - 0.5) < 0.08 and v > 0.5) else None
        return ('5a5d62' if face == 1 else '45484c') if abs(v - 0.5) < 0.1 or abs(u - (0.3 if v < 0.5 else 0.72)) < 0.09 else None
    return cube(['c0c3c7', 'aeb1b5', '8d9095', '686b70'], '5c5f64', '24262a', mark)


def tnt():
    """TNT: red sticks tied with a pale band, a short fuse with a spark on top."""
    def mark(face, u, v):
        if face == 0:
            return '5b5f66' if abs(u - 0.5) < 0.12 and abs(v - 0.5) < 0.12 else None
        if 0.4 < v < 0.7:
            return 'fbf3dc' if face == 1 else 'd2c7a8'
        return ('8f1d17' if face == 1 else '6d1410') if int(u * 7) % 2 else None
    g = cube(['f0725a', 'e35a44', 'd23a2a', 'a02a1e'], '8a2118', '38100b', mark)
    for (col, row, c) in ((8, 3, '3a3f47'), (8, 2, '3a3f47'), (9, 1, 'ffb23d'), (9, 0, 'fff1a0'), (10, 1, 'ff7a2a')):
        g.px(col, row, c, '2a1408')
    return g


def pearl():
    """An ender pearl of our own: a deep green ball with a bright ring of light turning round it."""
    g = Sprite()
    ball(g, 8, 8, 6.0, ['b8fff0', '3fcfb2', '17907c', '0c5f55', '073c38'], '03211f')
    for row in range(16):
        for col in range(16):
            if not g.a[row, col]:
                continue
            dx, dy = col + 0.5 - 8, row + 0.5 - 8
            if abs(math.hypot(dx * 1.0, dy * 2.1) - 4.6) < 0.75:
                g.c[row, col] = hx('d9fff5' if dy > 0 else '1a7a6c')
    g.px(5, 5, 'ffffff', '03211f'); g.px(6, 4, 'e6fffa', '03211f')
    return g.outline()


# ------------------------------------------------------------------ the kits of 2026-12-23: tridents, totem, fireball, cart, stick
def letters(rows, pal):
    out = np.zeros((16, 16, 4), np.uint8)
    for row, line in enumerate(rows):
        for col, ch in enumerate(line):
            if ch != '.':
                out[row, col, :3] = hx(pal[ch])
                out[row, col, 3] = 255
    return out


TRIDENT = [
    '.........oo.....',
    '........otHo.oo.',
    '.......otHo.otHo',
    '.......oHho.oHho',
    '......oHhooototo',
    '......oHyoHhoo..',
    '.......oBHho.oo.',
    '......oSybHooto.',
    '.....oSs.obHtHo.',
    '....oSs...oHho..',
    '...oBy.....oo...',
    '..oSs...........',
    '.oSs............',
    'oBy.............',
    'oyo.............',
    '.o..............',
]


def trident(water=False):
    """A long thin shaft and three slim points (owner 2026-12-23: "they are long and thin"), sea green and gold, or (the
    one that throws you) water blue and silver."""
    sea = dict(o='0b4a45', t='ffffff', H='8dffe2', h='22d3ab', S='7deede', s='1fa6a0', B='ffe05a', y='e79a1c', b='22d3ab')
    blue = dict(o='123a8a', t='ffffff', H='a6e2ff', h='2f9bff', S='9fd0ff', s='2f7bff', B='ffffff', y='a9c6ff', b='2f9bff')
    return letters(TRIDENT, blue if water else sea)


TOTEM = [
    '................',
    '...o......o.....',
    '..oWo....oLo....',
    '..oLLoooooMo....',
    '.oLWLLLLLMMMo...',
    '.oLwwwLLwwwMo...',
    '.oLwkwLMwkwMo...',
    '.oLwwwYYwwwDo...',
    '..oLLLYyLMDo....',
    '.ooMLGGGGDDoo...',
    'oLoMGgtTGGDoDo..',
    'oMoMGtttTGDoDo..',
    'oMDoLGtTGDoDEo..',
    '.oDEoMGGDoEEo...',
    '..oooMDDEoooo...',
    '....oooooo......',
]
CART = [
    '........f.y.....',
    '.......f.yy.....',
    '...qqqqfqqqq....',
    '...qrRrRrRrq....',
    '...qrRrRrRrq....',
    '...qwwwwwwwq....',
    '.ooqrRrRrRrqoo..',
    'oABBBBBBBBBBBCo.',
    'oACCCCCCCCCCCDo.',
    '.oACccCCCccCDo..',
    '.oACCcCCCCcCDo..',
    '..oACCCCCCCDo...',
    '..oDDDDDDDDEo...',
    '...ooooooooo....',
    '..oABo...oABo...',
    '...oo.....oo....',
]
FIREBALL = [
    '................',
    '.......o........',
    '..o...oyo...o...',
    '.oro.oyYo..oro..',
    '.oryooYYyooryo..',
    '.orRrYYYYyrRro..',
    '..oryYwwYYyro...',
    '.oryYwwwwYYyro..',
    '.oryYwwwwwYyRo..',
    '.oryYwwwwYYyRo..',
    '.orryYwwYYyrRo..',
    '..orryYYYyrRo...',
    '..ooRryyyrRoo...',
    '....ooRRRoo.....',
    '......ooo.......',
    '................',
]
STICK = [
    '................',
    '...........oo...',
    '..........oaAo..',
    '.........oaAbo..',
    '........xrRBo...',
    '.......xrRXo....',
    '......xrRXx.....',
    '......oRXx......',
    '.....oaAbo......',
    '....oaAbo.......',
    '...oaAbo........',
    '..oaAbo.........',
    '.oaAbo..........',
    '.oAbo...........',
    '..oo............',
    '................',
]


WRESTLER = [
    '......okko......',
    '.....okKkko.....',
    '......okko......',
    '....ookkkkoo....',
    '...okkKkkkkko...',
    '..okkkLLLMkkko..',
    '..okLLLLLLMMko..',
    '.osLkkLLLLkkMso.',
    '.osLLkkLMkkMMDo.',
    '.osLwqLLMqwMMDo.',
    '..oLrrLLMMrrDo..',
    '..oLLLDDDDMMDo..',
    '..osLLqqqqMMDo..',
    '...osLLLMMMDo...',
    '....osMMMDDo....',
    '.....oooooo.....',
]
BOOT = [
    '................',
    '..oooooo........',
    '.oWLMMMDo.......',
    '.oGYYYYyo.oo....',
    '..oLMMDooowwo...',
    '..oLMMDowwwwwo..',
    '..oLMMowwwvwo...',
    '..oLMMowwvwwo...',
    '..oLMMDovvwo....',
    '..oLMMMDooooo...',
    '.oLLMMMMMMMMDo..',
    '.oLMMMMMMMMMMDo.',
    '.oGYYYYYYYYYYyo.',
    '..okkkoookkkko..',
    '...ooo...oooo...',
    '................',
]


def wrestler():
    """The Sumo kit's picture: a wrestler with a topknot, ready to push."""
    return letters(WRESTLER, dict(o='2a1510', k='221d29', K='4b4358', L='f4c79a', M='e0a673', D='b97a4c', s='ffdfb8', w='ffffff', q='3a1c18', r='f0766a'))


def boot():
    """The Speed kit's picture: a boot with a wing."""
    return letters(BOOT, dict(o='0f2140', W='c9f3ff', L='7fdcff', M='38aeea', D='1f78c0', G='fff1a8', Y='f7cf4a', y='c18a1c', w='ffffff', v='b9cfe8', k='7a4a22'))


def totem():
    """A golden owl with a green gem in its chest (our own idol): it holds you once."""
    return letters(TOTEM, dict(o='4a2f06', W='fff7c8', L='ffdf6a', M='efb52e', D='bd7d14', E='8a560c', w='fffbe8', k='1c2430', Y='ff9a2e', y='c96a12',
                               G='a8700f', g='c8fff0', t='45e0b4', T='1c9c80'))


def fireball():
    """A ball of fire, white hot in the middle, with flames licking off it."""
    return letters(FIREBALL, dict(o='5a1206', w='fffbe0', Y='ffd34d', y='ffa326', r='f0621a', R='b52a10'))


def cart():
    """An iron cart loaded with TNT."""
    return letters(CART, dict(o='23272f', q='38100b', r='f0725a', R='c42f22', f='8b929c', y='ffc53d', w='fbf3dc',
                              A='eef1f4', B='c9cfd6', C='9aa3ae', c='7c8591', D='6a7380', E='4b525e'))


def stick():
    """The Sumo stick: pale wood with a red cloth wound round it."""
    return letters(STICK, dict(o='3a2410', a='e6bf83', A='bd8a4e', b='8a5d2e', B='8a5d2e', x='4a120e', r='f07a6c', R='cf463e', X='962e27'))


def god_apple():
    """The enchanted one: the golden apple with a violet shimmer running over it."""
    g = golden_apple()
    for row in range(16):
        for col in range(16):
            if g.a[row, col] and row > 3 and (col + row) % 5 in (0, 1):
                g.c[row, col] = g.c[row, col] * 0.5 + hx('e27bff') * 0.5
    return g


BOTTLE = [
    '................',
    '......oooo......',
    '......okKo......',
    '......okKo......',
    '.....oogGoo.....',
    '......ogGo......',
    '.....ogwGGo.....',
    '....ogwGGGGo....',
    '...ogLLLLLLGo...',
    '...oLwLLLMMDo...',
    '...oLwLLMMMDo...',
    '...oLLLMMMDDo...',
    '...oMLMMMDDDo...',
    '....oMMMDDDo....',
    '.....oooooo.....',
    '................',
]


def bottle(light, mid, dark):
    """A potion to drink."""
    return letters(BOTTLE, dict(o='28304a', k='c79a62', K='8f6636', g='e9f6ff', G='b8d3e6', w='ffffff', L=light, M=mid, D=dark))


def snowball():
    g = Sprite()
    ball(g, 8, 8, 5.4, ['ffffff', 'f3fbff', 'd9edfb', 'b4d3ea', '8fb6d6'], '55789a')
    return g.outline()


def cobweb():
    """Threads from the middle to the edges, and sagging rings strung between them: the item and the block."""
    img = Image.new('RGBA', (16, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    ends = [(0, 0), (8, 0), (15, 0), (15, 7), (15, 15), (7, 15), (0, 15), (0, 8)]; mid = (7.5, 7.5)
    for k, c in ((0.94, 'b9c6d3ff'), (0.62, 'cdd8e3ff'), (0.32, 'e2eaf2ff')):
        pts = [(mid[0] + (x - mid[0]) * k, mid[1] + (y - mid[1]) * k) for x, y in ends]
        for i, p in enumerate(pts):
            q = pts[(i + 1) % 8]; sag = ((p[0] + q[0]) / 2 * 0.8 + mid[0] * 0.2, (p[1] + q[1]) / 2 * 0.8 + mid[1] * 0.2)
            d.line([p, sag, q], fill=f'#{c}')
    for i, e in enumerate(ends):
        d.line([mid, e], fill='#ffffffff' if i % 2 == 0 else '#edf2f7ff')
    return np.array(img)


SPRITES.update({
    'god-apple': god_apple, 'potion-speed': lambda: bottle('9ff3ff', '3ccdf7', '1a93c9'), 'potion-strength': lambda: bottle('ff9d8a', 'f0452f', 'ad1f14'),
    'snowball': snowball, 'cobweb': cobweb, 'sword-gold': lambda: grid_sprite('sword', 'gold'),
    'axe-wood': lambda: grid_sprite('axe', 'wood'), 'axe-stone': lambda: grid_sprite('axe', 'stone'), 'axe-iron': lambda: grid_sprite('axe', 'iron'), 'axe-gold': lambda: grid_sprite('axe', 'gold'),
    'trident': trident, 'riptide': lambda: trident(True), 'totem': totem, 'fireball': fireball, 'cart': cart, 'stick': stick, 'wrestler': wrestler, 'boot': boot,
    'bucket': bucket, 'planks': _planks_icon, 'crystal': crystal, 'tough': tough, 'tnt': tnt, 'pearl': pearl,
    'sword-wood': lambda: grid_sprite('sword', 'wood'), 'sword-stone': lambda: grid_sprite('sword', 'stone'), 'sword-iron': lambda: grid_sprite('sword', 'iron'),
    'wool': lambda: wool_icon('blue'), **{f'wool-{c}': (lambda c=c: wool_icon(c)) for c in WOOLS},
})


def all_sprites():
    out = {}
    for k, f in SPRITES.items():
        v = f()
        out[k] = v if isinstance(v, np.ndarray) else v.rgba()
    return out
