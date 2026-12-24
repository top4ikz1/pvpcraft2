"""Writes the icons of tools/art/more_icons.py. Run: python tools/make_more_icons.py [sheet.png]"""
import os
import sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from art.more_icons import build

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'client', 'public', 'assets', 'ui')
icons = build()
for n, im in icons.items():
    Image.fromarray(im, 'RGBA').save(f'{OUT}/{n}.png')
if len(sys.argv) > 1:
    sheet = Image.new('RGBA', (13 * 76 + 8, (len(icons) + 12) // 13 * 76 + 8), (30, 34, 50, 255))
    for i, im in enumerate(icons.values()):
        sheet.alpha_composite(Image.fromarray(im, 'RGBA').resize((64, 64), Image.NEAREST), (8 + i % 13 * 76, 8 + i // 13 * 76))
    sheet.save(sys.argv[1])
print(len(icons), ' '.join(icons))
