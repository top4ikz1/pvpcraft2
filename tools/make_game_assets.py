"""Game art for the client, made from the same code as the approved stage 1 art. Nothing is copied from Mojang's files.

Writes into client/public/assets:
- atlas.png + atlas.json   every 16x16 block texture in one image (the order in atlas.json)
- skins/s1..s8.png         the eight premade looks as 64x64 skins in Minecraft's skin layout (slim arms), so
                           uploaded skins (stage 4) use the same mapping; skins.json lists them
- armor.png                armor for the bodies (tools/art/armor.py); its pieces go to items/
- items/*.png              16x16 item sprites (the game extrudes them to 3D), items3d/sword.png for the Play card
- ui/*.png                 the hand-drawn 16x16 UI icons and tier crests
- heads/h1..h8.png         each look's head, for avatars
- icon-192.png, icon-32.png, icon-512.png   game icon D (approved)
- (the arena card pictures come from tools/make_map_cards.py)

Run: python tools/make_game_assets.py
"""
import sys, os, json, shutil
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from art import armor as A, textures as T, models as M
from art.icons import all_sprites
from art.looks import LOOKS

ROOT = os.path.dirname(HERE)
MOCK = os.path.join(ROOT, 'docs', 'stage1', 'mockups', 'img')
OUT = os.path.join(ROOT, 'client', 'public', 'assets')
for d in ('skins', 'items', 'items3d', 'ui', 'heads'):
    os.makedirs(os.path.join(OUT, d), exist_ok=True)


def img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


# ---------------------------------------------------------------- block atlas
TEX = T.all_textures()
names = list(TEX.keys())
COLS = 8
rows = (len(names) + COLS - 1) // COLS
atlas = np.zeros((rows * 16, COLS * 16, 4))
for i, n in enumerate(names):
    r, c = divmod(i, COLS)
    atlas[r * 16:(r + 1) * 16, c * 16:(c + 1) * 16] = TEX[n]
img(atlas).save(os.path.join(OUT, 'atlas.png'), optimize=True)
json.dump({'cols': COLS, 'rows': rows, 'tiles': names}, open(os.path.join(OUT, 'atlas.json'), 'w'), indent=1)
print('atlas', len(names), 'tiles')


# ---------------------------------------------------------------- armor: one picture for the bodies, 24 pieces for the slots
img(A.textures()).save(os.path.join(OUT, 'armor.png'), optimize=True)
for n, a in A.icons().items():
    img(a).save(os.path.join(OUT, 'items', f'{n}.png'), optimize=True)

# ---------------------------------------------------------------- skins in Minecraft's 64x64 layout
def resample(face, w):
    """Nearest sample a face to w columns, the way the stage 1 renderer stretched 4-wide arm faces to 3."""
    cols = face.shape[1]
    if cols == w:
        return face
    idx = [min(cols - 1, int((i + 0.5) / w * cols)) for i in range(w)]
    return face[:, idx]


def put_box(sk, fs, x, y, w, h, d):
    """One box (width w, height h, depth d) unfolded at (x, y): top, bottom; right, front, left, back.
    The parts' faces are all as seen from outside, like Minecraft's layout ('-x' is the model's right side)."""
    def place(face, px, py, fw, fh):
        f = resample(face, fw)
        sk[py:py + fh, px:px + fw] = f[:fh]
    place(fs['+y'], x + d, y, w, d)
    place(fs['-y'], x + d + w, y, w, d)
    place(fs['-x'], x, y + d, d, h)
    place(fs['+z'], x + d, y + d, w, h)
    place(fs['+x'], x + d + w, y + d, d, h)
    place(fs['-z'], x + d + w + d, y + d, w, h)


def skin(look, seed):
    p = M.skin_parts(look, seed)
    sk = np.zeros((64, 64, 4))
    put_box(sk, p['head'], 0, 0, 8, 8, 8)
    put_box(sk, p['hat'], 32, 0, 8, 8, 8)
    put_box(sk, p['body'], 16, 16, 8, 12, 4)
    put_box(sk, p['leg'], 0, 16, 4, 12, 4)                       # right leg
    put_box(sk, M.mirror(p['leg'], 0.93), 16, 48, 4, 12, 4)       # left leg
    put_box(sk, p['arm'], 40, 16, 3, 12, 4)                      # right arm (slim: 3 wide)
    put_box(sk, M.mirror(p['arm']), 32, 48, 3, 12, 4)             # left arm
    return sk


skins = []
for i, look in enumerate(LOOKS):
    img(skin(look, i + 1)).save(os.path.join(OUT, 'skins', f's{i + 1}.png'), optimize=True)
    skins.append({'id': f's{i + 1}', 'slim': look.get('arms') != 'classic'})
json.dump(skins, open(os.path.join(OUT, 'skins.json'), 'w'), indent=1)
print('skins', len(skins))

# ---------------------------------------------------------------- items, UI icons, heads, icon, map
for name, s in all_sprites().items():
    img(s).save(os.path.join(OUT, 'items', f'{name}.png'), optimize=True)
shutil.copy(os.path.join(MOCK, 'items3d', 'sword.png'), os.path.join(OUT, 'items3d', 'sword.png'))
for f in os.listdir(os.path.join(MOCK, 'ui')):
    if f.endswith('.png') and not f.startswith('_'):
        shutil.copy(os.path.join(MOCK, 'ui', f), os.path.join(OUT, 'ui', f))
for i in range(8):
    shutil.copy(os.path.join(MOCK, 'chars', f'h{i + 1}.png'), os.path.join(OUT, 'heads', f'h{i + 1}.png'))
icon = Image.open(os.path.join(MOCK, 'icon', 'icon-D.png')).convert('RGBA')
for s in (512, 192, 32):
    icon.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, f'icon-{s}.png'), optimize=True)
# The arena card pictures (map-<id>.jpg) come from in-game shots: tools/make_map_cards.py (all three arenas were
# rebuilt on 2026-12-05, so the stage 1 Cloudstep picture is no longer copied here).
print('done ->', OUT)
