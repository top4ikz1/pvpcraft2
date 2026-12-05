"""Game-icon options, round 2 (the owner asked for more and better ones). All drawn in code, no Mojang files.

D  3D crest: option B's crest built as a solid 3D badge (raised gold rim, blue field, swords standing out).
E  Crossed weapons: a big 3D diamond sword and netherite axe crossed, with a warm light behind.
F  Gold 2: a chunky pixel-art gold '2' with a diamond sword behind it.
G  Sword and mace crest: option B's crest with a diamond sword crossed with the mace.

Run: python tools/make_icon_options2.py <out_dir>. Writes icon-D..G.png at 512 and icon-options-2.png
(B from round 1 is shown again for comparison, so icon-B.png must be in <out_dir>).
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art import render as R, models as M
from art.icons import all_sprites
import make_icon_options as R1          # tile() and crest32() from round 1

OUT = sys.argv[1]
SP = all_sprites()
SUN = (-0.45, 0.8, 0.6)


def pix_boxes(img, origin, Rm, scale, depth, z=0.0, only=None):
    """Extrude an RGBA pixel image of any size: one box per opaque run in each row, colours kept per pixel."""
    H, W = img.shape[:2]
    f = img.astype(float)
    boxes = []
    for r in range(H):
        c = 0
        while c < W:
            ok = img[r, c, 3] > 127 and (only is None or only[r, c])
            if not ok:
                c += 1
                continue
            c0 = c
            while c < W and img[r, c, 3] > 127 and (only is None or only[r, c]):
                c += 1
            c1 = c - 1
            n = c1 - c0 + 1
            strip = f[r:r + 1, c0:c1 + 1].copy()
            edge = strip * [0.78, 0.78, 0.78, 1]
            el, er = f[r:r + 1, c0:c0 + 1] * [0.7, 0.7, 0.7, 1], f[r:r + 1, c1:c1 + 1] * [0.7, 0.7, 0.7, 1]
            centre = origin + Rm @ (np.array([(c0 + c1 + 1) / 2 - W / 2, H / 2 - (r + 0.5), z]) * scale)
            boxes.append(R.Box(centre, Rm, np.array([n / 2, 0.5, depth / 2]) * scale, [er, el, edge, edge, strip, strip]))
    return boxes


def option_d(size=512):
    img = R1.crest32()
    a = img[..., 3] > 0
    gold = (img[..., 0] > 150) & (img[..., 2] < 130) & a          # rim pixels (warm, not blue)
    dark = (img[..., :3].sum(-1) < 120) & a                      # outline
    sword = np.zeros_like(a)
    sw = SP['sword']
    for flip in (False, True):
        s = sw[:, ::-1] if flip else sw
        sword[7:23, 8:24] |= s[..., 3] > 0
    field = a & ~gold & ~dark & ~sword
    Rm = M.rot('y', -16) @ M.rot('x', 6)
    sc = 1 / 32
    bx = pix_boxes(img, np.zeros(3), Rm, sc, 2.0, z=0.0, only=field)
    bx += pix_boxes(img, np.zeros(3), Rm, sc, 3.4, z=0.7, only=gold | dark)
    bx += pix_boxes(img, np.zeros(3), Rm, sc, 1.6, z=2.4, only=sword)
    im = R.render_ortho(R.Models(bx), 0, 0, 100, sun=(-0.5, 0.7, 0.75), ss=3, size=int(size * 0.80), pad=0.03)
    return R1.tile(size, im)


def option_e(size=512):
    bx = []
    for name, mx, dz in (('axe-netherite', -1.0, -0.05), ('sword', 1.0, 0.05)):
        Rm = M.rot('y', -14) @ np.diag([mx, -1.0, 1.0])
        bx += M.item_boxes(SP[name], np.array([0.0, 0.0, dz]), Rm, grip=(8, 8), scale=1 / 16)
    im = R.render_ortho(R.Models(bx), 0, 4, 100, sun=(-0.4, 0.7, 0.8), ss=3, size=int(size * 0.74), pad=0.04)
    t = R1.tile(size, Image.new('RGBA', (2, 2), (0, 0, 0, 0)))
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([size * 0.22, size * 0.22, size * 0.78, size * 0.78], fill=(255, 196, 90, 110))
    glow = glow.filter(ImageFilter.GaussianBlur(size / 12))
    mask = t.split()[3]
    glow.putalpha(Image.fromarray(np.minimum(np.array(glow.split()[3]), np.array(mask))))
    t = Image.alpha_composite(t, glow)
    sh = im.split()[3].point(lambda v: int(v * 0.55)).filter(ImageFilter.GaussianBlur(size / 40))
    shadow = Image.new('RGBA', im.size, (0, 4, 20, 0))
    shadow.putalpha(sh)
    ox, oy = (size - im.width) // 2, (size - im.height) // 2
    t.alpha_composite(shadow, (ox, oy + size // 40))
    t.alpha_composite(im, (ox, oy))
    return t


TWO = [
    '..######..',
    '.########.',
    '###....###',
    '.......###',
    '......###.',
    '.....###..',
    '....###...',
    '...###....',
    '..###.....',
    '##########',
    '##########',
]


def option_f(size=512):
    S = 32
    img = np.zeros((S, S, 4), np.uint8)
    sw = SP['sword']
    # sword behind, scaled x2 (32 px) on the diagonal
    big = np.kron(sw, np.ones((2, 2, 1), np.uint8))
    img[:, :] = big
    gold = [R1_hex(h) for h in ('fff4b8', 'f7cf4a', 'd9a222', 'a8700f', '4f3305')]
    ox, oy = 6, 5
    two = np.zeros((S, S), bool)
    for r, ln in enumerate(TWO):
        for c, ch in enumerate(ln):
            if ch == '#':
                for dy in range(2):
                    for dx in range(2):
                        two[oy + r * 2 + dy, ox + c * 2 + dx] = True
    # outline ring around the 2 so it separates from the sword
    ring = np.zeros_like(two)
    for dr in (-1, 0, 1):
        for dc in (-1, 0, 1):
            ring |= np.roll(np.roll(two, dr, 0), dc, 1)
    ring &= ~two
    rows, cols = np.nonzero(two)
    img[rows.min() - 1:rows.max() + 2, cols.min() - 1:cols.max() + 2] = 0      # sword shows only outside the 2
    img[ring] = [*gold[4], 255]
    for r in range(S):
        for c in range(S):
            if two[r, c]:
                up = r == 0 or not two[r - 1, c]
                lf = c == 0 or not two[r, c - 1]
                dn = r == S - 1 or not two[r + 1, c]
                rt = c == S - 1 or not two[r, c + 1]
                k = 0 if (up or lf) else 3 if (dn or rt) else 1 if r < oy + 10 else 2
                img[r, c] = [*gold[k], 255]
    im = Image.fromarray(img, 'RGBA').resize((int(size * 0.74) // 32 * 32,) * 2, Image.NEAREST)
    return R1.tile(size, im)


def R1_hex(h):
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def option_g(size=512):
    out = R1_crest_field()
    for name, flip in (('mace', True), ('sword', False)):
        spr = SP[name][:, ::-1] if flip else SP[name]
        m = spr[..., 3] > 0
        out[7:23, 8:24][m] = spr[m]
    im = Image.fromarray(out, 'RGBA').resize((int(size * 0.78) // 32 * 32,) * 2, Image.NEAREST)
    return R1.tile(size, im)


def R1_crest_field():
    """Round 1's crest without its swords: draw it once with no swords by masking them back to field colours."""
    full = R1.crest32()
    # rebuild the field colour pattern exactly as crest32 does
    BLUE = ['6ea3ff', '4c8dff', '3a73d6', '2c5bb3', '1f418a', '14295a']
    sw = SP['sword']
    m = np.zeros((32, 32), bool)
    for flip in (False, True):
        s = sw[:, ::-1] if flip else sw
        m[7:23, 8:24] |= s[..., 3] > 0
    for r, c in zip(*np.nonzero(m)):
        v = (c - 4) * 0.5 + (r - 4) * 0.75
        k = int(np.clip(v / 6.5, 0, 4))
        k = k + (1 if (c + r) % 2 and k < 4 and v % 6.5 > 5.2 else 0)
        full[r, c] = [*R1_hex(BLUE[k]), 255]
    return full


icons = {'B': Image.open(f'{OUT}/icon-B.png').convert('RGBA')}
icons.update({'D': option_d(), 'E': option_e(), 'F': option_f(), 'G': option_g()})
for k in 'DEFG':
    icons[k].save(f'{OUT}/icon-{k}.png')

names = {'B': 'B  Tier crest (round 1)', 'D': 'D  3D crest', 'E': 'E  Crossed weapons', 'F': 'F  Gold 2',
         'G': 'G  Sword and mace crest'}
W, colw, rowh = 1366, 1366 // 5, 520
sheet = Image.new('RGBA', (W, 70 + rowh), (10, 13, 20, 255))
d = ImageDraw.Draw(sheet)
try:
    ft = ImageFont.truetype('segoeuib.ttf', 24)
    f = ImageFont.truetype('segoeuib.ttf', 15)
    fl = ImageFont.truetype('segoeuib.ttf', 18)
except OSError:
    ft = f = fl = ImageFont.load_default()
d.text((24, 18), 'Game icon, round 2: four new options next to B', font=ft, fill=(233, 237, 245))
for i, k in enumerate('BDEFG'):
    x = i * colw + 18
    y = 70
    d.text((x, y), names[k], font=fl, fill=(233, 237, 245))
    sheet.alpha_composite(icons[k].resize((228, 228), Image.LANCZOS), (x, y + 36))
    for j, bgc in enumerate(((10, 13, 20), (236, 239, 244))):
        yy = y + 290 + j * 104
        d.rectangle([x, yy, x + 236, yy + 92], fill=bgc)
        xx = x + 10
        for s in (64, 32, 16):
            sheet.alpha_composite(icons[k].resize((s, s), Image.LANCZOS), (xx, yy + (92 - s) // 2))
            xx += s + 26
sheet.save(f'{OUT}/icon-options-2.png')
print('ok')
