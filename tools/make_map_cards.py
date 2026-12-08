"""
Card pictures for the Play screen and the map ban (section 18), from the in-game shots that
tests/screens/maps.mjs takes: 640 x 360 JPEG in client/public/assets/map-<id>.jpg.
All three arenas were rebuilt on 2026-12-05, so all three cards come from new shots.
Run: python tools/make_map_cards.py [map ...]
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
maps = sys.argv[1:] or ['cloudstep', 'frostforge', 'vine_court']
for m in maps:
    src = os.path.join(ROOT, 'tests', 'screens', 'out', f'map-{m}.png')
    out = os.path.join(ROOT, 'client', 'public', 'assets', f'map-{m}.jpg')
    Image.open(src).convert('RGB').resize((640, 360), Image.Resampling.LANCZOS).save(out, quality=82)
    print('wrote', out)
