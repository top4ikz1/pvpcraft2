"""Rebuild only the block atlas (client/public/assets/atlas.png and atlas.json) from tools/art/textures.py, the same
way tools/make_game_assets.py does, without touching skins, items, icons or heads. Also writes the single tiles the
Crafted menu look uses (client/public/assets/ui-tiles/).

Run: python tools/make_atlas.py
"""
import json
import os
import sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from art import textures as T  # noqa: E402

OUT = os.path.join(os.path.dirname(HERE), 'client', 'public', 'assets')
TEX = T.all_textures()
names = list(TEX.keys())
COLS = 8
rows = (len(names) + COLS - 1) // COLS
atlas = np.zeros((rows * 16, COLS * 16, 4))
for i, n in enumerate(names):
    r, c = divmod(i, COLS)
    atlas[r * 16:(r + 1) * 16, c * 16:(c + 1) * 16] = TEX[n]
Image.fromarray(np.clip(atlas, 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'atlas.png'), optimize=True)
json.dump({'cols': COLS, 'rows': rows, 'tiles': names}, open(os.path.join(OUT, 'atlas.json'), 'w'), indent=1)
print('atlas', len(names), 'tiles')

# Single tiles for the Crafted menu look (client/src/styles/looks.css).
UI = os.path.join(OUT, 'ui-tiles')
os.makedirs(UI, exist_ok=True)
for n in ('stone', 'stone_bricks', 'planks', 'polished'):
    Image.fromarray(np.clip(TEX[n], 0, 255).astype(np.uint8), 'RGBA').save(os.path.join(UI, n + '.png'), optimize=True)
print('ui tiles written')
