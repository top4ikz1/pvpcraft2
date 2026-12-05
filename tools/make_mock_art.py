"""Stage 1 mockup art in Minecraft's style, all made here in code. Nothing is copied from Mojang's files.

Uses the tools/art package (textures, item sprites, ray tracer, worlds, player models) and writes:

- blocks/*.png        16x16 block textures, shown at 64 px
- blocks3d/*.png      the blocks as lit 3D cubes
- items/*.png         16x16 item sprites at 64 px, plus items/block.png (a planks cube)
- items3d/*.png       the weapons as 3D extruded models (kit cards, home)
- chars/hero.png      your character on a stone plinth (home); chars/h-boss.png the weekly boss bot's head
- chars/c1..c8.png    posed 3D characters holding their kit; chars/h1..h8.png their heads; chars/turn0..3.png a turntable
- scene-menu.png      menu background: a modern-lit block landscape with water, 3D clouds, shadows and plants
- scene-arena.png     the duel arena seen from a player
- scene-hud.png       first person in a duel: opponent in the world, own arm, sword and shield, crit particles
                      (hud.json gives the opponent's head position for the name plate)
- map-*.png           map previews: Cloudstep, Frostforge, Vine Court
- fx-*.png            three effects for the style sheet: crit burst, shield break, mace shockwave

Run: python tools/make_mock_art.py <img_dir> [part ...]   parts: blocks items chars menu arena hud maps fx (default all)
"""
import sys, os, json, math, time
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art import render as R, worlds as Wd, models as M, textures as T
from art.icons import all_sprites

OUT = sys.argv[1]
PARTS = set(sys.argv[2:]) or {'blocks', 'items', 'chars', 'busts', 'hero', 'menu', 'arena', 'hud', 'maps', 'fx'}
for d in ('chars', 'blocks', 'blocks3d', 'items', 'items3d'):
    os.makedirs(f'{OUT}/{d}', exist_ok=True)
SP = all_sprites()
TEX = T.all_textures()
KEY = (-0.1, 0.75, 0.85)          # key light for the model renders: from above, in front, a little to the left
I3 = np.eye(3)


def save(im, name):
    im.save(f'{OUT}/{name}')
    print('  wrote', name, im.size)


def tex8(name):
    return (TEX[name] * 1.0)


# ------------------------------------------------------------------ looks (all original)
LOOKS = [
    dict(skin='e0ac7e', hair='3a2414', hair_style='fringe', eyes='4a6fa8', top='2f5fbf', top_style='jacket',
         inner='e9e5da', pants='2a2f3d', shoes='2b2b31', sole='d9d4ca'),
    dict(skin='a8714a', hair='1b1410', hair_style='short', eyes='4a2e1a', top='d9822b', top_style='hoodie',
         accent='f3f3f3', pants='2d3b52', shoes='1c1c22', sole='e0e0e0'),
    dict(skin='f1c7a0', hair='b0562a', hair_style='long', eyes='3d6b3a', top='3f8f5a', top_style='hoodie',
         accent='e7f0e2', pants='3b3330', shoes='4a3322', sole='2a2220'),
    dict(skin='c98d62', hair='0f0d0c', hair_style='buzz', eyes='3a2616', top='aeb4bd', top_style='armor',
         metal='c9ced6', under='343a46', pants='3a4152', shoes='5a6270', sole='2a2a2e'),
    dict(skin='e8b48c', hair='e3b347', hair_style='long', eyes='2f7d4f', top='8a3fb8', top_style='jacket',
         inner='1f1a26', pants='22222a', shoes='2b2b31', sole='e6e1d8'),
    dict(skin='8a5a3c', hair='241812', hair_style='fringe', eyes='2a1a10', top='c23b3b', top_style='tee',
         pants='2c3442', shoes='e9e9e9', sole='bdbdbd'),
    dict(skin='f0c29a', hair='6b4a2b', hair_style='short', eyes='5a7fa8', top='2b9aa0', top_style='jacket',
         inner='f2efe6', pants='414a58', shoes='2b2b31', sole='d9d4ca'),
    dict(skin='d9a073', hair='d8d0c4', hair_style='buzz', eyes='6a5a8a', top='2e2f38', top_style='hoodie',
         accent='f5c542', pants='1f2028', shoes='f2f2f2', sole='c9c9c9'),
]
# weapon material follows the kit's mode (MCTiers-style): diamond, netherite for SMP Simple
KITS = [('sword', None), ('mace', None), ('axe', 'shield'), ('sword', None), ('spear', None),
        ('axe-netherite', 'shield'), ('sword', 'shield'), ('sword-netherite', None)]
# each character shows a different moment from the game, posed with Minecraft's own arm and body numbers (mc_pose)
POSES = [
    M.mc_pose('item', head=(0, -8), age=10),                          # 1 sword: standing hold
    M.mc_pose('item', attack=0.18, head=(-6, 6)),                     # 2 mace: mid-swing, head raised
    M.mc_pose('item', 'block', head=(4, 0)),                          # 3 axe + shield: shield raised
    M.mc_pose('item', walk=(1.3, 0.55), head=(0, 10), age=30),        # 4 sword in armor: walking
    M.mc_pose('item', walk=(0.4, 0.25), head=(-4, -6), age=50),       # 5 spear: holding it ready
    M.mc_pose('item', 'item', attack=0.3, head=(2, 4)),               # 6 netherite axe + lowered shield: swinging
    M.mc_pose('item', 'block', crouch=True, head=(6, 0)),             # 7 sword + shield: crouch-blocking
    M.mc_pose('item', walk=(2.0, 0.9), head=(2, 0), age=70),          # 8 netherite sword: sprinting
]


def char_models(i, yaw=0, pose=None, origin=(0, 0, 0)):
    item, off = KITS[i]
    return M.character(LOOKS[i], origin, yaw=yaw, pose=pose or POSES[i], item=item, offhand=off, seed=i + 1,
                       sprites=SP)


# ------------------------------------------------------------------ blocks and items
def part_blocks():
    for name, t in TEX.items():
        save(Image.fromarray(t.astype(np.uint8), 'RGBA').resize((64, 64), Image.NEAREST), f'blocks/{name}.png')
    cubes = {
        'grass': ('grass_top', 'grass_side', 'dirt'), 'dirt': ('dirt',) * 3, 'stone': ('stone',) * 3,
        'stone_bricks': ('stone_bricks',) * 3, 'polished': ('polished',) * 3, 'planks': ('planks',) * 3,
        'oak_log': ('log_top', 'log_side', 'log_top'), 'birch_log': ('birch_top', 'birch_side', 'birch_top'),
        'leaves': ('leaves',) * 3, 'sand': ('sand',) * 3, 'snow': ('snow',) * 3,
    }
    for name, (top, side, bot) in cubes.items():
        f = [TEX[side], TEX[side], TEX[top], TEX[bot], TEX[side], TEX[side]]
        im = R.render_ortho(R.Models([R.Box((0, 0, 0), I3, (0.5, 0.5, 0.5), f)]), 45, 30, 96, sun=(-0.45, 0.8, 0.6),
                            ss=3, size=112, pad=0.02, shadows=False)
        save(im, f'blocks3d/{name}.png')


def part_items():
    for name, s in SP.items():
        save(Image.fromarray(s, 'RGBA').resize((64, 64), Image.NEAREST), f'items/{name}.png')
    f = [TEX['planks']] * 6
    im = R.render_ortho(R.Models([R.Box((0, 0, 0), I3, (0.5, 0.5, 0.5), f)]), 45, 30, 48, sun=(-0.45, 0.8, 0.6),
                        ss=4, size=64, pad=0.02, shadows=False)
    save(im, 'items/block.png')
    # 3D extruded items, seen from the front-left, slightly from above
    for name in ('sword', 'sword-netherite', 'axe', 'axe-netherite', 'spear', 'mace', 'bow', 'wind-charge',
                 'golden-apple', 'healing-potion'):
        Rm = M.rot('y', 28) @ M.rot('x', -8) @ np.diag([1.0, -1.0, 1.0])     # sprite rows run downward
        bx = M.item_boxes(SP[name], np.zeros(3), Rm, grip=(8, 8), scale=1 / 16)
        im = R.render_ortho(R.Models(bx), 0, 6, 160, sun=(-0.35, 0.6, 0.85), ss=3, size=192, pad=0.03)
        save(im, f'items3d/{name}.png')
    sb = M.shield_faces()
    bx = [R.Box((0, 0, 0), M.rot('y', -24), np.array([6, 11, 0.5]) / 16, sb)]
    save(R.render_ortho(R.Models(bx), 0, 6, 160, sun=(-0.35, 0.6, 0.85), ss=3, size=192, pad=0.05),
         'items3d/shield.png')


# ------------------------------------------------------------------ characters
def part_chars():
    for i in range(8):
        ppu = 210 if i == 0 else 160
        im = R.render_ortho(R.Models(char_models(i)), 30, 12, ppu, sun=KEY, ss=3)
        save(im, f'chars/c{i + 1}.png')
        hb = M.head_boxes(LOOKS[i], seed=i + 1)
        save(R.render_ortho(R.Models(hb), 32, 16, 120, sun=(-0.3, 0.7, 0.85), ss=3, size=96, pad=0.02,
                            shadows=False), f'chars/h{i + 1}.png')
    idle = M.mc_pose('item', age=10)
    for k, yaw in enumerate((0, 45, 90, 180)):
        bx = M.character(LOOKS[0], (0, 0, 0), yaw=yaw, pose=idle, item='sword', offhand=None, seed=1, sprites=SP)
        save(R.render_ortho(R.Models(bx), 0, 8, 120, sun=KEY, ss=3, size=300, pad=0.08), f'chars/turn{k}.png')


def part_busts():
    """Upper-body renders for the rankings rows and the player card (no items, looking a little to the side)."""
    for i in range(8):
        bx = M.character(LOOKS[i], (0, 0, 0), pose=M.mc_pose('empty', 'empty', head=(-4, -14), age=20), seed=i + 1)
        im = R.render_ortho(R.Models(bx), 24, 6, 150, sun=KEY, ss=3, pad=0.02).convert('RGBA')
        x0, y0, x1, y1 = im.getbbox()
        save(im.crop((x0, y0, x1, y0 + int((y1 - y0) * 0.56))), f'chars/b{i + 1}.png')


# ------------------------------------------------------------------ scenes
def part_menu():
    w, hmap = Wd.menu_world()
    eye = (128.5, hmap[128, 14] + 8.6, 14.5)
    im, _ = R.render(w, eye, -8, -9, 1366, 768, sun=(-0.42, 0.52, 0.74), clouds=R.Clouds(78), ss=2, label='menu')
    save(im, 'scene-menu.png')


ARENA_SUN = (0.42, 0.62, 0.66)
HUD_SIZE, HUD_SS = (1366, 768), 2
HUD_SUN = (0.38, 0.70, -0.60)      # behind the player, so the opponent and your own sword are lit


def part_arena():
    w, hmap = Wd.arena_world()
    eye = (128.5, 22.62, 113.6)
    im, _ = R.render(w, eye, 0, -9, 1366, 768, sun=ARENA_SUN, clouds=R.Clouds(70, seed=8), ss=2,
                     fog_range=(52, 125), label='arena')
    save(im, 'scene-arena.png')


def cam_frame(yaw, pitch):
    y, p = math.radians(yaw), math.radians(pitch)
    f = np.array([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)])
    rt = R.norm(np.cross(f, [0, 1, 0]))
    up = np.cross(rt, f)
    return np.stack([rt, up, f], 1)     # columns: screen right, screen up, forward


def ortho_from(a, b_hint):
    a = R.norm(np.asarray(a, float))
    b = np.asarray(b_hint, float) - a * (a @ b_hint)
    return a, R.norm(b)


FP_ITEM = dict(k=0.62, shift=(-0.4, 0.6, -1.2))     # first-person item: smaller than Minecraft's (owner: too big)
FP_SHIELD = dict(k=0.62, shift=(-1.0, -1.2, -1.0))  # first-person shield: smaller, lower in the corner


def view_model(eye, C, look, held, shield=True):
    """First-person held item (and shield in the off-hand), placed in camera space the way Minecraft does it:
    the hand anchor (+-0.56, -0.52, -0.72) blocks from the eye, then the item's first-person display transform.
    The owner found Minecraft's size too big and thick, so both are scaled down (FP_ITEM, FP_SHIELD) and items are
    thinner (ITEM_DEPTH). Like Minecraft, a hand that holds something shows only the item. No shadows."""
    E = np.diag([1.0, 1.0, -1.0])            # Minecraft camera space looks down -z; ours looks down +z
    boxes = []

    def to_world(m):
        return M._aff(C @ E / 16, eye) @ m

    def anchor(side, cfg):                   # hand anchor in pixels, nudged, then scaled about the hand
        sx, sy, sz = cfg['shift']
        return M._aff(None, ((0.56 * side + sx * side / 16) * 16, (-0.52 + sy / 16) * 16, (-0.72 + sz / 16) * 16))             @ np.diag([cfg['k']] * 3 + [1.0])

    kind = M.hold_kind(held)
    m = anchor(1, FP_ITEM) @ M.display_matrix(kind, 'fp_r', False)
    org, Rs, sc, dz = M.sprite_frame(to_world(m))
    for bx in M.item_boxes(SP[held], org, Rs, grip=(8, 8), scale=sc, depth=dz * M.ITEM_DEPTH):
        bx.cast = False
        boxes.append(bx)
    if shield:
        rr, tt, ss = M.HOLD['shield']['fp_l']
        disp = M._aff(M._rxyz(rr[0], -rr[1], -rr[2]), (-tt[0], tt[1], tt[2])) @ np.diag([*ss, 1.0])
        (pc, pR, ph), (hc, hR, hh) = M.shield_parts(to_world(anchor(-1, FP_SHIELD) @ disp))
        boxes.append(R.Box(pc, pR, ph * [1, 1, M.ITEM_DEPTH], M.shield_faces(), cast=False))
        boxes.append(R.Box(hc, hR, hh, [np.array([[[110, 82, 50, 255]]], float)] * 6, cast=False))
    return boxes


def crit_sprite():
    s = np.zeros((7, 7, 4), np.uint8)
    core, mid, outer = (255, 250, 220, 255), (255, 214, 92, 255), (214, 140, 40, 255)
    for i in range(7):
        s[3, i] = outer; s[i, 3] = outer
    for i in range(1, 6):
        s[3, i] = mid; s[i, 3] = mid
    s[2, 2] = s[2, 4] = s[4, 2] = s[4, 4] = outer
    s[3, 3] = core; s[2, 3] = s[3, 2] = s[3, 4] = s[4, 3] = core
    return s


def chip_sprite(c, seed):
    r = np.random.default_rng(seed)
    s = np.zeros((4, 4, 4), np.uint8)
    base = np.array(T.hx(c))
    for y in range(4):
        for x in range(4):
            if r.random() < 0.85:
                s[y, x, :3] = np.clip(base * (0.8 + 0.35 * r.random()), 0, 255)
                s[y, x, 3] = 255
    return s


def burst(center, n, rad, seed, sprite_fn, size=(0.08, 0.16), glow=0.6, spread_y=1.0):
    r = np.random.default_rng(seed)
    out = []
    for i in range(n):
        d = R.norm(r.normal(size=3) * [1, spread_y, 1])
        p = np.asarray(center) + d * rad * (0.45 + 0.55 * r.random())
        out.append((p, size[0] + (size[1] - size[0]) * r.random(), sprite_fn(i), glow))
    return out


def part_hud():
    w, hmap = Wd.arena_world()
    yaw, pitch = 0, -7
    eye = np.array([128.5, 22.62, 120.0])
    C = cam_frame(yaw, pitch)
    opp_pose = M.mc_pose('item', 'item', attack=0.25, walk=(1.0, 0.45), head=(4, 0))   # swinging at you
    opp_o = np.array([128.5, 21.0, 123.5])        # about 3.5 blocks away
    opp = M.character(LOOKS[4], opp_o, yaw=172, pose=opp_pose, item='axe', offhand='shield', seed=5, sprites=SP)
    vm = view_model(eye, C, LOOKS[0], 'sword')
    cs = crit_sprite()
    parts = burst(opp_o + [0.0, 1.3, -0.3], 22, 0.6, 3, lambda i: cs, size=(0.06, 0.11), glow=0.85)
    im, cam = R.render(w, eye, yaw, pitch, *HUD_SIZE, sun=HUD_SUN, clouds=R.Clouds(70, seed=8),
                       models=R.Models(opp + vm), ss=HUD_SS, particles=parts, fog_range=(52, 125), label='hud')
    save(im, 'scene-hud.png')
    x, y, _ = R.project(cam, opp_o + [0, 2.25, 0])
    info = dict(head_x=round(x / cam['W'] * 100, 2), head_y=round(y / cam['H'] * 100, 2))
    json.dump(info, open(f'{OUT}/hud.json', 'w'))
    print('  hud plate', info)


def part_maps():
    sky = R.Clouds(74, seed=12, cover=0.66)
    w = Wd.cloudstep_world()
    im, _ = R.render(w, (80.5, 55, 22), 0, -24, 640, 360, sun=(-0.5, 0.55, 0.7), clouds=R.Clouds(66, seed=12),
                     ss=2, fog_range=(70, 160), maxd=200, label='cloudstep')
    save(im, 'map-cloudstep.png')
    w = Wd.frostforge_world()
    im, _ = R.render(w, (80.5, 44, 8), 0, -24, 640, 360, sun=(0.45, 0.5, 0.75), clouds=sky, ss=2,
                     fog_range=(60, 150), label='frostforge')
    save(im, 'map-frostforge.png')
    w = Wd.vinecourt_world()
    im, _ = R.render(w, (64.5, 40, 6), 0, -28, 640, 360, sun=(-0.4, 0.6, 0.7), clouds=sky, ss=2,
                     fog_range=(70, 150), label='vinecourt')
    save(im, 'map-vinecourt.png')


def part_fx():
    w, hmap = Wd.arena_world()
    sky = R.Clouds(70, seed=8)
    base = np.array([127.5, 21.0, 131.0])
    # 1 crit burst: an opponent mid-hit, gold stars
    eye = base + [1.5, 1.55, -2.3]
    aim = base + [0, 1.0, 0] - eye
    yaw = math.degrees(math.atan2(aim[0], aim[2]))
    pit = math.degrees(math.atan2(aim[1], math.hypot(aim[0], aim[2])))
    ch = M.character(LOOKS[3], base, yaw=200, pose=M.mc_pose('item', walk=(0.8, 0.4), head=(-10, 0)), item='sword',
                     seed=4, sprites=SP)
    cs = crit_sprite()
    parts = burst(base + [0, 1.25, -0.2], 30, 0.6, 7, lambda i: cs, size=(0.06, 0.11), glow=0.85)
    im, cam = R.render(w, eye, yaw, pit, 480, 300, sun=HUD_SUN, clouds=sky, models=R.Models(ch), ss=2,
                       particles=parts, label='fx crit')
    save(im, 'fx-crit.png')
    # 2 shield break: splinters of wood and steel from the shield
    ch = M.character(LOOKS[2], base, yaw=200, pose=M.mc_pose('item', 'block', head=(8, 0)), item='axe', offhand='shield',
                     seed=3, sprites=SP)
    cols = ['8a6a42', '6e5233', 'aab3be', '4d8df0']
    parts = burst(base + [-0.3, 1.15, -0.35], 40, 0.65, 11, lambda i: chip_sprite(cols[i % 4], i), size=(0.09, 0.15),
                  glow=0.0)
    im, _ = R.render(w, eye, yaw, pit, 480, 300, sun=HUD_SUN, clouds=sky, models=R.Models(ch), ss=2,
                     particles=parts, label='fx shield')
    save(im, 'fx-shield.png')
    # 3 mace shockwave: a ring of dust and stone bits around the landing point
    ch = M.character(LOOKS[1], base, yaw=200, pose=M.mc_pose('item', attack=0.4, crouch=True, head=(10, 0)), item='mace',
                     seed=2, sprites=SP)      # landing a smash: crouched, arm coming down
    parts = []
    r = np.random.default_rng(5)
    for i in range(46):
        a = i / 46 * 2 * math.pi + r.random() * 0.1
        rad = 1.05 + r.random() * 0.25
        p = base + [math.cos(a) * rad, 0.08 + r.random() * 0.25, math.sin(a) * rad]
        c = ['d9d4ca', 'b7b2a8', '8a8a8a', 'f2efe6'][i % 4]
        parts.append((p, 0.10 + 0.08 * r.random(), chip_sprite(c, 100 + i), 0.15))
    for i in range(16):
        a = r.random() * 2 * math.pi
        p = base + [math.cos(a) * 0.6, 0.3 + r.random() * 0.6, math.sin(a) * 0.6]
        parts.append((p, 0.06 + 0.05 * r.random(), chip_sprite('cfe3ff', 200 + i), 0.7))
    im, _ = R.render(w, eye, yaw, pit, 480, 300, sun=HUD_SUN, clouds=sky, models=R.Models(ch), ss=2,
                     particles=parts, label='fx mace')
    save(im, 'fx-shockwave.png')


def part_hero():
    """Home screen: your character standing on a stone block, like a statue on a plinth, plus the weekly boss bot."""
    I3 = np.eye(3)
    f = [TEX['polished']] * 6
    plinth = [R.Box((0, -0.5, 0), I3, (0.5, 0.5, 0.5), f)]
    im = R.render_ortho(R.Models(char_models(0) + plinth), 30, 14, 200, sun=KEY, ss=3)
    save(im, 'chars/hero.png')
    boss = dict(LOOKS[6])
    boss.update(top='8a929e', top2='5d6572', legs='4a515c', hair='5a5f68')
    hb = M.head_boxes(boss, seed=77)
    save(R.render_ortho(R.Models(hb), 32, 16, 120, sun=(-0.3, 0.7, 0.85), ss=3, size=96, pad=0.02, shadows=False),
         'chars/h-boss.png')


t0 = time.time()
for name in ('blocks', 'items', 'chars', 'busts', 'hero', 'menu', 'arena', 'hud', 'maps', 'fx'):
    if name in PARTS:
        print(name)
        globals()['part_' + name]()
print(f'done in {time.time() - t0:.0f} s')
