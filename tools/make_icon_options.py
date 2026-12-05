"""Three game-icon options for PvPCraft 2, all drawn in code (no Mojang files).

A  Duel block: a 3D grass block with a diamond sword and a netherite axe crossed in front of it.
B  Tier crest: a 32x32 pixel-art crest (gold rim, blue field) with two crossed diamond swords.
C  Block 2: a big '2' built from 3D blue blocks with a diamond sword behind it.

Run: python tools/make_icon_options.py <out_dir>. Writes icon-A/B/C.png at 512 and a comparison sheet (512, 128, 48, 32, 16 on dark and light).
"""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

TOOLS = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, TOOLS)
from art import render as R, models as M, textures as T
from art.icons import all_sprites, grid_sprite

SP = all_sprites()
TEX = T.all_textures()
I3 = np.eye(3)
SUN = (-0.45, 0.8, 0.6)


def tile(size, inner):
    """App tile: a deep-blue rounded square with a soft top light; inner is pasted centred."""
    s = size
    bg = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    grad = np.zeros((s, s, 4), np.uint8)
    yy, xx = np.mgrid[0:s, 0:s] / s
    top, bot = np.array([0x1d, 0x3f, 0x8a]), np.array([0x08, 0x10, 0x26])
    t = np.clip(yy * 0.9 + (xx - 0.5) ** 2 * 0.4, 0, 1)[..., None]
    grad[..., :3] = (top * (1 - t) + bot * t).astype(np.uint8)
    glow = np.exp(-(((xx - 0.5) ** 2 + (yy - 0.42) ** 2) / 0.06))[..., None]
    grad[..., :3] = np.clip(grad[..., :3] + glow * np.array([40, 90, 190]) * 0.55, 0, 255).astype(np.uint8)
    grad[..., 3] = 255
    g = Image.fromarray(grad, 'RGBA')
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=255)
    bg.paste(g, (0, 0), mask)
    # thin inner light on the top edge
    edge = Image.new('L', (s, s), 0)
    ImageDraw.Draw(edge).rounded_rectangle([1, 1, s - 2, s - 2], radius=int(s * 0.22), outline=90, width=max(1, s // 128))
    hl = Image.new('RGBA', (s, s), (170, 205, 255, 0))
    hl.putalpha(edge)
    bg = Image.alpha_composite(bg, hl)
    sh = inner.split()[3].point(lambda a: int(a * 0.55)).filter(ImageFilter.GaussianBlur(s / 40))
    shadow = Image.new('RGBA', inner.size, (0, 4, 20, 0))
    shadow.putalpha(sh)
    ox, oy = (s - inner.width) // 2, (s - inner.height) // 2
    bg.alpha_composite(shadow, (ox, oy + s // 40))
    bg.alpha_composite(inner, (ox, oy))
    return bg


# ---------------------------------------------------------------- A: duel block
def option_a(size=512):
    top, side, bot = TEX['grass_top'], TEX['grass_side'], TEX['dirt']
    blk = [R.Box((0, 0, 0), I3, (0.5, 0.5, 0.5), [side, side, top, bot, side, side])]
    # crossed weapons in front of the block (toward the camera at yaw 45: +x +z)
    items = []
    for name, mx, dz in (('sword', 1.0, 0.0), ('axe-netherite', -1.0, -0.06)):
        Rm = M.rot('y', 45) @ np.diag([mx, -1.0, 1.0])
        pos = np.array([0.66 + dz, -0.22, 0.66 + dz])
        items += M.item_boxes(SP[name], pos, Rm, grip=(8, 8), scale=1.3 / 16)
    im = R.render_ortho(R.Models(blk + items), 45, 26, 100, sun=SUN, ss=3, size=int(size * 0.80), pad=0.02,
                        shadows=True)
    return tile(size, im)


# ---------------------------------------------------------------- B: pixel crest
def crest32():
    S = 32
    img = np.zeros((S, S, 4), np.uint8)
    def put(c, r, hexc):
        if 0 <= c < S and 0 <= r < S:
            img[r, c, :3] = [int(hexc[i:i + 2], 16) for i in (0, 2, 4)]
            img[r, c, 3] = 255
    # shield outline: flat top with notched corners, sides straight to row 18, then a point at the bottom
    def inside(c, r, inset=0):
        x = c + 0.5 - 16
        y = r + 0.5
        if y < 2 + inset or y > 30.5 - inset:
            return False
        if y < 19:
            w = 14 - inset
            if y < 4 + inset:                 # notched top corners
                w -= (4 + inset - y)
            return abs(x) <= w
        w = (14 - inset) * (1 - (y - 19) / (30.5 - inset - 19)) ** 0.85
        return abs(x) <= w
    GOLD = ['fff1a8', 'f7cf4a', 'd9a222', 'a8700f', '5a3a06']
    BLUE = ['6ea3ff', '4c8dff', '3a73d6', '2c5bb3', '1f418a', '14295a']
    for r in range(S):
        for c in range(S):
            if not inside(c, r):
                continue
            if not inside(c, r, 2.2):        # gold rim, lit from the top left
                k = 0 if (r < 6 and c < 16) else 1 if c < 16 else 2 if r < 20 else 3
                put(c, r, GOLD[k])
            else:                             # blue field with a soft diagonal light
                v = (c - 4) * 0.5 + (r - 4) * 0.75
                k = int(np.clip(v / 6.5, 0, 4))
                put(c, r, BLUE[k + (1 if (c + r) % 2 and k < 4 and v % 6.5 > 5.2 else 0)])
    # dark outline around the crest
    a = img[..., 3] > 0
    for r in range(S):
        for c in range(S):
            if a[r, c]:
                continue
            for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if 0 <= c + dc < S and 0 <= r + dr < S and a[r + dr, c + dc]:
                    put(c, r, '2a1c04')
                    break
    # two crossed diamond swords (16x16 sprites at native scale) on the field
    sw = SP['sword']
    for flip in (False, True):
        s = sw[:, ::-1] if flip else sw
        ox, oy = (8 if not flip else 8), 7
        for r in range(16):
            for c in range(16):
                if s[r, c, 3] > 0:
                    img[oy + r, ox + c] = s[r, c]
    return img


def option_b(size=512):
    im = Image.fromarray(crest32(), 'RGBA').resize((int(size * 0.78) // 32 * 32,) * 2, Image.NEAREST)
    return tile(size, im)


# ---------------------------------------------------------------- C: block-built 2
TWO = ['.###.',
       '#...#',
       '....#',
       '...#.',
       '..#..',
       '.#...',
       '#####']


def blue_block_tex():
    """A blue gem-stone block texture (original): bevelled edge, speckled face."""
    r = np.random.default_rng(7)
    t = np.zeros((16, 16, 4))
    pal = [np.array(T.hx(h)) for h in ('a9ccff', '6ea3ff', '4c8dff', '3a73d6', '2c5bb3', '1f418a')]
    for y in range(16):
        for x in range(16):
            if y == 0 or x == 0:
                k = 0
            elif y == 15 or x == 15:
                k = 5
            elif y == 1 or x == 1:
                k = 1
            elif y == 14 or x == 14:
                k = 4
            else:
                k = 2 + (r.random() < 0.35) - (r.random() < 0.12)
            t[y, x, :3] = pal[int(np.clip(k, 0, 5))]
            t[y, x, 3] = 255
    return t


def option_c(size=512):
    tx = blue_block_tex()
    boxes = []
    for r, line in enumerate(TWO):
        for c, ch in enumerate(line):
            if ch == '#':
                boxes.append(R.Box(np.array([c - 2.0, 3.0 - r, 0.0]), I3, (0.5, 0.5, 0.5), [tx] * 6))
    Rm = np.diag([1.0, -1.0, 1.0])
    boxes += M.item_boxes(SP['sword'], np.array([0.0, 0.0, -1.0]), Rm, grip=(8, 8), scale=7.5 / 16)
    im = R.render_ortho(R.Models(boxes), 16, 10, 60, sun=SUN, ss=3, size=int(size * 0.80), pad=0.05, shadows=True)
    return tile(size, im)


if __name__ == '__main__':
    OUT = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    icons = {'A': option_a(), 'B': option_b(), 'C': option_c()}
    for k, im in icons.items():
        im.save(f'{OUT}/icon-{k}.png')

    # comparison sheet
    names = {'A': 'A  Duel block', 'B': 'B  Tier crest', 'C': 'C  Block 2'}
    W, rowh = 1366, 300
    sheet = Image.new('RGBA', (W, 60 + rowh * 3), (10, 13, 20, 255))
    d = ImageDraw.Draw(sheet)
    try:
        ft = ImageFont.truetype('segoeuib.ttf', 24)
        f = ImageFont.truetype('segoeuib.ttf', 15)
    except OSError:
        ft = f = ImageFont.load_default()
    d.text((24, 16), 'Game icon: three options (big, launcher, taskbar, tab sizes; dark and light)', font=ft, fill=(233, 237, 245))
    for i, (k, im) in enumerate(icons.items()):
        y = 60 + i * rowh
        d.text((24, y + 6), names[k], font=ft, fill=(233, 237, 245))
        sheet.alpha_composite(im.resize((240, 240), Image.LANCZOS), (24, y + 44))
        x = 300
        for bgc in ((10, 13, 20), (236, 239, 244)):
            d.rectangle([x - 12, y + 44, x + 470, y + 284], fill=bgc)
            xx = x
            for s in (128, 48, 32, 16):
                small = im.resize((s, s), Image.LANCZOS)
                sheet.alpha_composite(small, (xx, y + 44 + (240 - s) // 2))
                d.text((xx, y + 250), f'{s}px', font=f, fill=(120, 130, 150))
                xx += s + 40
            x += 520
    sheet.save(f'{OUT}/icon-options.png')
    print('ok')
