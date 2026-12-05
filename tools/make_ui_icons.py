"""Writes the menu pixel icons and tier crests (tools/art/ui_icons.py) for the mockups.

Run: python tools/make_ui_icons.py <img_dir>
Writes <img_dir>/ui/<name>.png (16x16, shown at 2x with pixelated scaling), <img_dir>/ui/crest-<tier><h|l>.png
(24x28), ui/crest-none.png, items/crystal.png (64 px, the Crystal Lite tool), and ui/_sheet.png for review.
"""
import sys, os
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art import ui_icons as U
from art.icons import all_sprites

OUT = sys.argv[1]
os.makedirs(f'{OUT}/ui', exist_ok=True)
icons = U.build(all_sprites()['sword'])
for name, im in icons.items():
    Image.fromarray(im, 'RGBA').save(f'{OUT}/ui/{name}.png')
Image.fromarray(icons['crystal'], 'RGBA').resize((64, 64), Image.NEAREST).save(f'{OUT}/items/crystal.png')
crests = {}
for t in range(1, 6):
    for hl in 'hl':
        crests[f'{t}{hl}'] = U.crest(t, hl == 'h')
        Image.fromarray(crests[f'{t}{hl}'], 'RGBA').save(f'{OUT}/ui/crest-{t}{hl}.png')
Image.fromarray(U.crest_empty(), 'RGBA').save(f'{OUT}/ui/crest-none.png')

# review sheet: every icon at 4x, crests at 4x
names = list(icons)
cols = 12
sheet = Image.new('RGBA', (cols * 76 + 16, (len(names) + cols - 1) // cols * 76 + 140 + 16), (12, 16, 26, 255))
for i, n in enumerate(names):
    im = Image.fromarray(icons[n], 'RGBA').resize((64, 64), Image.NEAREST)
    sheet.alpha_composite(im, (16 + (i % cols) * 76, 16 + (i // cols) * 76))
y = 16 + (len(names) + cols - 1) // cols * 76 + 8
for i, k in enumerate(crests):
    im = Image.fromarray(crests[k], 'RGBA').resize((96, 112), Image.NEAREST)
    sheet.alpha_composite(im, (16 + i * 88, y))
sheet.save(f'{OUT}/ui/_sheet.png')
print('ok', names)
