"""The setting cards' pictures: cut and made small. Run: python tools/settings_pictures.py <folder with the big ones>"""
import glob
import os
import sys
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'client', 'public', 'assets')
# Which part of the 960 x 540 picture, as left, top, right, bottom.
CUT = {'fxPack': (300, 120, 660, 322), 'oppHealthAt': (280, 0, 680, 225), 'antiAlias': (540, 222, 652, 285), 'shadows': (290, 130, 690, 355), 'texSmooth': (330, 262, 474, 343)}
total = 0
for p in sorted(glob.glob(sys.argv[1] + '/*.png')):
    n = os.path.basename(p)[:-4]
    im = Image.open(p).convert('RGB')
    cut = CUT.get(n.split('-')[0], (0, 0, 960, 540))
    im = im.crop(cut).resize((288, 162), Image.NEAREST if n.split('-')[0] in ('antiAlias', 'texSmooth') else Image.LANCZOS)
    q = f'{OUT}/set-{n}.webp'
    im.save(q, quality=78, method=6)
    total += os.path.getsize(q)
print(total // 1024, 'KB')
