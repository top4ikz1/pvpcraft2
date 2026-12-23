"""Top-down layouts of the duel arenas (spec section 18): size, spawns, hazards, void edges, jump pads and wind spots.

Reads tools/maps/maps.json (from dump.ts) and the block atlas, writes docs/stage3/maps/<id>-layout.png (arenas for flags
and beds: docs/stage7/maps, with every team's starts, stand or bed, the gems and where each pad throws you).
Each column shows its top block in the block's own colour, darker the lower it is. Columns whose top is below the
line where a player is out (the jungle under Vine Court, the sea round Broadside) are drawn faded: they are out. Spawns
are marked A and B; lava and the void edge are outlined; a scale bar and the notes sit beside the map.
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
ASSETS = os.path.join(ROOT, 'client', 'public', 'assets')
OUT = os.path.join(ROOT, 'docs', 'stage3', 'maps')
os.makedirs(OUT, exist_ok=True)

data = json.load(open(os.path.join(HERE, 'maps.json')))
NAMES = data['blocks']
meta = json.load(open(os.path.join(ASSETS, 'atlas.json')))
atlas = np.asarray(Image.open(os.path.join(ASSETS, 'atlas.png')).convert('RGBA')).astype(float)

TOP_TILE = {
    'grass': 'grass_top', 'oak_log': 'log_top', 'oak_leaves': 'leaves', 'birch_log': 'birch_top',
    'birch_leaves': 'birch_leaves', 'basalt': 'basalt_top', 'jungle_log': 'jungle_top', 'spruce_log': 'spruce_top',
    'cherry_log': 'cherry_top', 'path': 'path_top', 'cake': 'cake_top', 'bread': 'bread_top',
    'brick_red': 'brick_red_top', 'brick_yellow': 'brick_yellow_top', 'brick_blue': 'brick_blue_top', 'brick_green': 'brick_green_top',
    'pumpkin': 'pumpkin_top', 'hay': 'hay_top', 'icing': 'icing_top', 'turf': 'turf_light',
}


def tile_colour(name):
    t = TOP_TILE.get(name, name)
    if t not in meta['tiles']:
        return np.array([255, 0, 255.0])
    k = meta['tiles'].index(t)
    r, c = divmod(k, meta['cols'])
    px = atlas[r * 16:(r + 1) * 16, c * 16:(c + 1) * 16]
    a = px[:, :, 3:] / 255.0
    if a.sum() < 1:
        return np.array([90, 140, 60.0])
    return (px[:, :, :3] * a).sum((0, 1)) / a.sum()


COL = {i: tile_colour(n) for i, n in enumerate(NAMES)}
FONT = os.path.join(ASSETS, 'fonts')


def font(size, bold=False):
    for f in (('ChakraPetch-SemiBold.ttf' if bold else 'Inter-Regular.ttf'), 'Inter-Regular.ttf'):
        p = os.path.join(FONT, f)
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    for f in ('segoeuib.ttf' if bold else 'segoeui.ttf', 'arial.ttf'):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            pass
    return ImageFont.load_default()


def wrap(d, text, f, width):
    words, lines, cur = text.split(), [], ''
    for wd in words:
        t = (cur + ' ' + wd).strip()
        if d.textlength(t, font=f) > width and cur:
            lines.append(cur)
            cur = wd
        else:
            cur = t
    if cur:
        lines.append(cur)
    return lines


for mid, m in data['maps'].items():
    sx, sz = m['size']
    top, height = np.array(m['top']), np.array(m['height'])
    floor = m['floor']
    S = 14                                                     # pixels per block
    img = np.zeros((sz * S, sx * S, 3))
    lava = NAMES.index('lava')
    vy = m['voidY']
    sea = np.array([150, 52, 14.0]) if m['below'] == 'lava' else np.array([14, 16, 24.0])
    out = (height < 0) | (height < vy)                         # nothing there, or below the out line
    for z in range(sz):
        for x in range(sx):
            b, h = top[z, x], height[z, x]
            if h < 0:
                c = sea                                        # the void or the lava sea
            elif h < vy:
                c = sea * 0.6 + np.clip(COL[b] * 0.45, 0, 255) * 0.4   # below the out line: faded, out
            else:
                shade = np.clip(1 + (h - floor) * 0.07, 0.45, 1.35)
                c = np.clip(COL[b] * shade, 0, 255)
            img[z * S:(z + 1) * S, x * S:(x + 1) * S] = c
    # Grid every 4 blocks.
    for i in range(0, sx, 4):
        img[:, i * S] = img[:, i * S] * 0.8
    for i in range(0, sz, 4):
        img[i * S, :] = img[i * S, :] * 0.8
    pic = Image.fromarray(img.astype(np.uint8), 'RGB')
    d = ImageDraw.Draw(pic)
    # Edges: void (white dashes) and lava pits/sea (orange), where a standable floor meets them.
    for z in range(sz):
        for x in range(sx):
            if out[z, x] or top[z, x] == lava:
                continue
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, nz = x + dx, z + dz
                if not (0 <= nx < sx and 0 <= nz < sz):
                    continue
                nv = out[nz, nx]
                nl = top[nz, nx] == lava
                if not (nv or nl):
                    continue
                col = (255, 150, 40) if nl or m['below'] == 'lava' else (255, 255, 255)
                x0, y0 = x * S, z * S
                if dx == 1: d.line([(x0 + S - 1, y0), (x0 + S - 1, y0 + S)], fill=col, width=2)
                if dx == -1: d.line([(x0, y0), (x0, y0 + S)], fill=col, width=2)
                if dz == 1: d.line([(x0, y0 + S - 1), (x0 + S, y0 + S - 1)], fill=col, width=2)
                if dz == -1: d.line([(x0, y0), (x0 + S, y0)], fill=col, width=2)
    bases = m.get('bases')
    if bases:
        TEAM = [(76, 134, 245), (240, 82, 77), (70, 185, 92), (238, 194, 54)]
        for p in m['pads']:
            px, _, pz = p['at']
            vx, _, vz = p['v']
            cx, cz = (px + 0.5) * S, (pz + 0.5) * S
            if vx == 0 and vz == 0:
                d.ellipse([cx - 9, cz - 9, cx + 9, cz + 9], fill=(120, 220, 255), outline=(10, 20, 40), width=2)
            else:
                k = 5.5 * S / max(0.01, (vx * vx + vz * vz) ** 0.5)
                d.line([(cx, cz), (cx + vx * k, cz + vz * k)], fill=(10, 20, 40), width=7)
                d.line([(cx, cz), (cx + vx * k, cz + vz * k)], fill=(255, 176, 60), width=4)
                d.rectangle([cx - 8, cz - 8, cx + 8, cz + 8], fill=(255, 176, 60), outline=(10, 20, 40), width=2)
        for g in m['gems']:
            cx, cz = g['x'] * S, g['z'] * S
            d.polygon([(cx, cz - 13), (cx + 11, cz), (cx, cz + 13), (cx - 11, cz)], fill=(63, 217, 192), outline=(10, 20, 40), width=2)
        for i, b in enumerate(bases):
            for s in b['spawns']:
                cx, cz = s['x'] * S, s['z'] * S
                d.ellipse([cx - 7, cz - 7, cx + 7, cz + 7], fill=TEAM[i], outline=(255, 255, 255), width=2)
            f = b.get('flag') or {'x': b['bed']['x'] + 0.5 + b['bed']['dx'] / 2, 'z': b['bed']['z'] + 0.5 + b['bed']['dz'] / 2}
            cx, cz = f['x'] * S, f['z'] * S
            d.rectangle([cx - 14, cz - 14, cx + 14, cz + 14], fill=TEAM[i], outline=(255, 255, 255), width=3)
            d.text((cx, cz), 'F' if b.get('flag') else 'B', fill=(255, 255, 255), font=font(20, True), anchor='mm')
    # Spawns.
    for i, s in enumerate([] if bases else m['spawns']):
        cx, cz = s['x'] * S, s['z'] * S
        d.ellipse([cx - 13, cz - 13, cx + 13, cz + 13], fill=(76, 141, 255) if i == 0 else (232, 72, 72), outline=(255, 255, 255), width=3)
        d.text((cx, cz), 'AB'[i], fill=(255, 255, 255), font=font(18, True), anchor='mm')
    # Sheet: map on the left, notes on the right.
    W, H = pic.width + 460, max(pic.height, 560) + 120
    sheet = Image.new('RGB', (W, H), (22, 25, 33))
    sheet.paste(pic, (30, 70))
    sd = ImageDraw.Draw(sheet)
    sd.text((30, 22), f"{m['name']}", fill=(240, 242, 246), font=font(30, True))
    sd.text((30 + sd.textlength(m['name'], font=font(30, True)) + 14, 32), m['theme'], fill=(150, 160, 178), font=font(18))
    x = pic.width + 60
    y = 76
    rows = [
        ('Size', m['notes']['size']),
        ('Teams', f"{len(bases)}, with {len(bases[0]['spawns'])} places to start each; the arena is the same for all of them") if bases else
        ('Spawns', f"A and B, {abs(m['spawns'][1]['z'] - m['spawns'][0]['z']):.0f} blocks apart, same height; the map is the same after a half turn"),
        ('Below', 'the void' if m['below'] == 'void' else 'a lava sea'),
        ('Hazards', m['notes']['hazards']),
        ('Features', m['notes']['features']),
        ('Jump pads and wind spots', m['notes'].get('pads') or 'none (section 9: ranked maps use them sparingly)'),
    ]
    for k, v in rows:
        sd.text((x, y), k, fill=(150, 160, 178), font=font(15, True))
        y += 22
        for line in wrap(sd, v, font(16), 380):
            sd.text((x, y), line, fill=(232, 236, 242), font=font(16))
            y += 22
        y += 12
    # Legend.
    y += 6
    for col, label in (((255, 255, 255), 'edge to the void'), ((255, 150, 40), 'edge to lava'), ((110, 110, 120), 'faded: below the arena, out')):
        sd.line([(x, y + 9), (x + 26, y + 9)], fill=col, width=3)
        sd.text((x + 36, y), label, fill=(232, 236, 242), font=font(15))
        y += 24
    if bases:
        for col, label in (((255, 255, 255), 'F the flag, B the bed, dots: where a team starts'), ((255, 176, 60), 'jump pad and the way it throws you'), ((120, 220, 255), 'wind spot, straight up')) + ((((63, 217, 192), 'gems'),) if m['gems'] else ()):
            sd.rectangle([x, y + 3, x + 26, y + 15], fill=col)
            sd.text((x + 36, y), label, fill=(232, 236, 242), font=font(15))
            y += 24
    sd.text((x, y), 'Brighter = higher. Grid lines every 4 blocks.', fill=(150, 160, 178), font=font(15))
    # Scale bar: 8 blocks.
    by = 70 + pic.height + 18
    sd.rectangle([30, by, 30 + 8 * S, by + 6], fill=(232, 236, 242))
    sd.text((30 + 8 * S + 10, by - 6), '8 blocks', fill=(232, 236, 242), font=font(15))
    OUT2 = os.path.join(ROOT, 'docs', 'stage7', 'maps') if bases else OUT
    os.makedirs(OUT2, exist_ok=True)
    out = os.path.join(OUT2, f'{mid}-layout.png')
    sheet.save(out, optimize=True)
    print(out)
