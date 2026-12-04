"""Draws every 16x16 pixel item icon for PvPCraft 2 (all original, made here in code):
flat shading in 3-4 tones, light from the top left, and a dark 1-pixel outline.
Run: python tools/make_icons.py <out_dir>. Output: 64x64 PNGs (each pixel drawn 4x4)."""
import sys, math
from PIL import Image

OUT = sys.argv[1]
OUTLINE = (20, 14, 10, 255)

def blank():
    return [[None] * 16 for _ in range(16)]

def put(g, x, y, c):
    if 0 <= x < 16 and 0 <= y < 16:
        g[y][x] = c

def outline(g):
    o = [row[:] for row in g]
    for y in range(16):
        for x in range(16):
            if g[y][x] is None:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < 16 and 0 <= ny < 16 and g[ny][nx] is not None and g[ny][nx] != OUTLINE:
                        o[y][x] = OUTLINE
                        break
    return o

def save(g, name):
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    for y in range(16):
        for x in range(16):
            if g[y][x] is not None:
                im.putpixel((x, y), g[y][x])
    im.resize((64, 64), Image.NEAREST).save(f'{OUT}/{name}.png')

def hexc(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

def shade(x, y, cx, cy, r, light, mid, dark):
    # light from the top left
    d = ((x - cx) + (y - cy)) / max(r, 1)
    return light if d < -0.55 else dark if d > 0.6 else mid

# Golden apple
g = blank()
L, M, D = hexc('ffe27a'), hexc('f2b705'), hexc('b97800')
for y in range(16):
    for x in range(16):
        dx, dy = x - 7.5, (y - 9.0) * 1.08
        if dx * dx + dy * dy <= 5.6 ** 2 and not (y == 4 and abs(dx) < 1.2):
            put(g, x, y, shade(x, y, 7.5, 9, 5.6, L, M, D))
put(g, 5, 7, hexc('fff6c8')); put(g, 5, 8, hexc('fff6c8')); put(g, 6, 7, hexc('fff6c8'))
for y in (2, 3, 4):
    put(g, 8, y, hexc('6b4321'))
put(g, 9, 2, hexc('5fbf3a')); put(g, 10, 2, hexc('3e8f26')); put(g, 10, 1, hexc('5fbf3a'))
save(outline(g), 'golden-apple')

# Healing potion (round flask, red liquid)
g = blank()
GL, GD = hexc('c9d6e6'), hexc('8a9bb0')
RL, RM, RD = hexc('ff8fa3'), hexc('ef3b5d'), hexc('a8163a')
for y in range(16):
    for x in range(16):
        dx, dy = x - 7.5, y - 10.0
        if dx * dx + dy * dy <= 4.7 ** 2:
            c = shade(x, y, 7.5, 10, 4.7, RL, RM, RD) if y >= 8 else GL
            put(g, x, y, c)
for y in (4, 5):
    put(g, 7, y, GL); put(g, 8, y, GD)
put(g, 7, 3, hexc('a86b3c')); put(g, 8, 3, hexc('7a4a24'))
put(g, 5, 9, hexc('ffffff')); put(g, 5, 10, hexc('ffd1db'))
save(outline(g), 'healing-potion')

# Bow (limb curving to the top left, string to the bottom right)
g = blank()
WL, WM, WD = hexc('c08a4a'), hexc('8d5a2b'), hexc('5c3816')
pts = []
for i in range(41):
    t = i / 40
    # quadratic curve from (2,12) via (1,1) to (12,2)
    x = (1 - t) ** 2 * 2.5 + 2 * (1 - t) * t * 1.2 + t * t * 12.5
    y = (1 - t) ** 2 * 12.5 + 2 * (1 - t) * t * 1.2 + t * t * 2.5
    pts.append((round(x), round(y)))
for i, (x, y) in enumerate(pts):
    put(g, x, y, WM if 8 < i < 32 else WD)
    put(g, x + 1, y, WL if 8 < i < 32 else WM)
for i in range(11):
    put(g, 3 + i, 12 - i, hexc('ecebe6'))
put(g, 6, 6, hexc('e0c08a')); put(g, 7, 5, hexc('e0c08a'))
save(outline(g), 'bow')

# Arrow (shaft bottom-left to top-right)
g = blank()
for i in range(10):
    put(g, 3 + i, 12 - i, hexc('8d5a2b'))
for (x, y) in ((12, 2), (13, 2), (13, 3), (11, 2), (13, 1), (14, 2)):
    put(g, x, y, hexc('c9d1db'))
put(g, 12, 3, hexc('7d8896'))
for (x, y) in ((2, 12), (2, 11), (3, 13), (4, 13), (1, 12), (3, 11)):
    put(g, x, y, hexc('f2f2f2'))
save(outline(g), 'arrow')

# Water bucket
g = blank()
ML, MM, MD = hexc('d5dbe3'), hexc('a4adb9'), hexc('6d7684')
for y in range(6, 14):
    half = 5 - (y - 6) * 0.35
    for x in range(16):
        if abs(x - 7.5) <= half:
            put(g, x, y, ML if x < 6 else MD if x > 10 else MM)
for x in range(3, 13):
    put(g, x, 6, hexc('3d8fe0') if 4 <= x <= 11 else MM)
for x in range(5, 11):
    put(g, x, 6, hexc('7cc0ff') if x < 8 else hexc('3d8fe0'))
for (x, y) in ((3, 5), (3, 4), (4, 3), (5, 2), (6, 2), (7, 2), (8, 2), (9, 2), (10, 2), (11, 3), (12, 4), (12, 5)):
    put(g, x, y, MD)
save(outline(g), 'water-bucket')

# The placeable block is drawn as an inventory cube by tools/make_mock_art.py.

def line(g, a, b, c):
    (x0, y0), (x1, y1) = a, b
    n = max(abs(x1 - x0), abs(y1 - y0))
    for i in range(n + 1):
        put(g, round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), c)

STEEL_L, STEEL_M, STEEL_D = hexc('eef3f8'), hexc('b3bdcb'), hexc('6f7b8c')
GOLD_L, GOLD_D = hexc('ffd76a'), hexc('c48a12')
WOOD_L, WOOD_D = hexc('9a6a3a'), hexc('5f3b1b')

# Sword: straight blade to the top right, gold guard, wrapped grip
g = blank()
line(g, (6, 9), (13, 2), STEEL_M)
line(g, (7, 9), (13, 3), STEEL_D)
line(g, (6, 8), (12, 2), STEEL_L)
put(g, 13, 2, STEEL_L); put(g, 14, 1, STEEL_L)
line(g, (3, 8), (7, 12), GOLD_D); put(g, 4, 9, GOLD_L); put(g, 5, 10, GOLD_L)
line(g, (4, 11), (2, 13), WOOD_D); put(g, 3, 12, WOOD_L)
put(g, 1, 14, GOLD_L)
save(outline(g), 'sword')

# Axe: long haft, broad bearded head on the upper left of the haft
g = blank()
line(g, (2, 14), (12, 4), WOOD_D)
line(g, (3, 14), (12, 5), WOOD_L)
for y in range(1, 9):
    for x in range(4, 13):
        dx, dy = x - 8.0, y - 4.0
        if dx * dx * 0.8 + dy * dy <= 10 and x + y <= 15:
            far = (x + y) < 10
            put(g, x, y, STEEL_L if far and (x + y) < 8 else STEEL_M if (x + y) < 12 else STEEL_D)
put(g, 12, 4, STEEL_D); put(g, 13, 3, STEEL_D)
save(outline(g), 'axe')

# Shield: heater shape, steel rim, blue face with a light chevron
g = blank()
RIM, RIM_D = hexc('aeb7c4'), hexc('6c7684')
BL, BM, BD = hexc('5d8df0'), hexc('2f63d6'), hexc('1f449e')
for y in range(1, 15):
    hw = 6 if y < 9 else max(0, 6 - (y - 8))
    for x in range(8 - hw, 8 + hw):
        edge = x == 8 - hw or x == 8 + hw - 1 or y == 1 or (y >= 9 and (x == 8 - hw or x == 8 + hw - 1))
        put(g, x, y, (RIM if x < 8 else RIM_D) if edge else (BL if x < 6 and y < 6 else BD if x > 10 or y > 11 else BM))
for i in range(5):
    put(g, 3 + i, 5 + i, hexc('dbe8ff')); put(g, 12 - i, 5 + i, hexc('dbe8ff'))
save(outline(g), 'shield')

# Spear: long shaft, leaf-shaped steel point, red binding
g = blank()
line(g, (1, 15), (11, 5), WOOD_D)
line(g, (2, 15), (11, 6), WOOD_L)
put(g, 10, 6, hexc('d6343f')); put(g, 11, 6, hexc('a51f2a')); put(g, 10, 7, hexc('a51f2a'))
for (x, y, c) in ((12, 4, STEEL_M), (13, 3, STEEL_L), (14, 2, STEEL_L), (12, 3, STEEL_L), (13, 4, STEEL_D), (14, 1, STEEL_L), (11, 4, STEEL_L), (13, 2, STEEL_M), (12, 5, STEEL_D)):
    put(g, x, y, c)
save(outline(g), 'spear')

# Mace: short grip, round iron head with four flanges
g = blank()
line(g, (2, 14), (8, 8), WOOD_D)
line(g, (3, 14), (8, 9), WOOD_L)
put(g, 2, 14, GOLD_D)
IL, IM, ID = hexc('c9d0da'), hexc('7f8a99'), hexc('4a5361')
for y in range(16):
    for x in range(16):
        dx, dy = x - 10.5, y - 5.5
        if dx * dx + dy * dy <= 3.2 ** 2:
            put(g, x, y, shade(x, y, 10.5, 5.5, 3.2, IL, IM, ID))
for (x, y) in ((10, 1), (11, 1), (14, 5), (14, 6), (10, 10), (7, 5), (7, 4)):
    put(g, x, y, IL)
save(outline(g), 'mace')

# Wind charge: pale swirling orb
g = blank()
WL, WM, WD = hexc('e4f7ff'), hexc('9bdaf5'), hexc('4fa8d8')
for y in range(16):
    for x in range(16):
        dx, dy = x - 7.5, y - 7.5
        if dx * dx + dy * dy <= 5.6 ** 2:
            put(g, x, y, shade(x, y, 7.5, 7.5, 5.6, WL, WM, WD))
for a in range(0, 330, 18):
    r = 1.2 + a / 330 * 3.6
    t = math.radians(a)
    put(g, round(7.5 + r * math.cos(t)), round(7.5 + r * math.sin(t)), hexc('ffffff'))
save(outline(g), 'wind-charge')
print('ok')
