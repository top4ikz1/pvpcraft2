"""
Pictures of the arenas (section 18), from the in-game shots that tests/screens/maps.mjs takes:
- client/public/assets/map-<id>.jpg      960 x 540, on cards (Home, the vote, lobbies)
- client/public/assets/map-<id>-big.avif 2560 x 1440, the loading screen (owner 2026-12-23: "the picture is insanly low
  quality fix that": it was the 640 x 360 card, stretched over the whole screen)
- client/onefile/map-<id>-big.avif       1920 x 1080, the same for the one-file game (tools/singlefile.mjs), to keep it small
Run: python tools/make_map_cards.py [map ...]
"""
import os
import sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'client', 'public', 'assets')
ONE = os.path.join(ROOT, 'client', 'onefile')
os.makedirs(ONE, exist_ok=True)
for m in sys.argv[1:]:
    im = Image.open(os.path.join(ROOT, 'tests', 'screens', 'out', f'map-{m}.png')).convert('RGB')
    im.resize((960, 540), Image.Resampling.LANCZOS).save(os.path.join(A, f'map-{m}.jpg'), quality=82)
    im.resize((2560, 1440), Image.Resampling.LANCZOS).save(os.path.join(A, f'map-{m}-big.avif'), quality=56, speed=5)
    im.resize((1920, 1080), Image.Resampling.LANCZOS).save(os.path.join(ONE, f'map-{m}-big.avif'), quality=50, speed=5)
    print('wrote', m)
