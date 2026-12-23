"""
One sheet of in-game screenshots per map (spec section 18: "show me ... a screenshot of each"), from the shots that
tests/screens/map-tour.mjs writes to tests/screens/out/tour-<id>-<stop>.png. Writes docs/stage3/maps/<id>-tour.jpg.
Run: python tools/maps/tour_sheet.py <map> [<map> ...]
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHOTS = os.path.join(ROOT, 'tests', 'screens', 'out')
OUT = os.path.join(ROOT, 'docs', 'stage3', 'maps')

# The maps without places of their own.
PLAIN = [('menu', 'The whole arena'), ('spawn', 'From spawn A'), ('middle', 'In the middle'), ('above', 'From above')]
# Stop name -> caption, in the order the sheet shows them.
CAPTIONS = {
    'sky_dojo': [
        ('menu', 'Sky Dojo'), ('spawn', 'From spawn A'), ('court', 'The plank court'), ('gate', 'The red gate behind a spawn'),
    ],
    'clockface': [
        ('menu', 'Clockface'), ('spawn', 'From spawn A'), ('face', 'The whole clock face'), ('hand', 'A clock hand as cover'),
        ('under', 'The gears and the pendulum below'),
    ],
    'great_stump': [
        ('menu', 'Great Stump'), ('spawn', 'From spawn A'), ('axe', 'The giant axe'), ('mushrooms', 'The giant mushrooms'),
        ('top', 'The growth rings from above'),
    ],
    'colosseum': [
        ('menu', 'Colosseum'), ('spawn', 'From spawn A'), ('stage', 'The stage and the pillars'), ('stands', 'From the stands'),
    ],
    'sunken_oasis': [
        ('menu', 'Sunken Oasis'), ('spawn', 'From spawn A'), ('pool', 'The pool in the hollow'), ('dune', 'From a dune'),
    ],
    'crystal_cavern': [
        ('menu', 'Crystal Cavern'), ('spawn', 'From spawn A'), ('middle', 'The rise in the middle'), ('wall', 'Crystals along the wall'),
        ('pool', 'A cave pool'),
    ],
    'giants_table': [
        ('menu', "Giant's Table"), ('spawn', 'From spawn A'), ('cake', 'The cake in the middle'), ('plate', 'A plate with a loaf'),
        ('cheese', 'The cheese to climb'), ('room', 'The room round the table'),
    ],
    'grand_chess': [
        ('menu', 'Grand Chess'), ('spawn', 'From spawn A'), ('knight', 'A knight'), ('queen', 'A queen'), ('board', 'The board from above'),
    ],
    'broadside': [
        ('menu', 'Broadside'), ('spawn', 'From spawn A'), ('deck', 'On the deck'), ('planks', 'The boarding planks'),
        ('stern', 'The raised stern'), ('side', 'From the sea'),
    ],
    'stonewatch': [
        ('menu', 'Stonewatch'), ('spawn', 'From spawn A'), ('keep', 'The old keep in the middle'), ('walk', 'On the wall'),
        ('tower', 'A corner tower'),
    ],
    'dragons_rest': [
        ('menu', "Dragon's Rest"), ('spawn', 'From spawn A'), ('skull', 'A dragon skull'), ('front', 'A dragon from the front'),
        ('ribs', 'Inside the rib cage'), ('hoard', 'The hoard in the middle'), ('wing', 'A folded wing'),
    ],
}


def font(size):
    for name in ('segoeuib.ttf', 'arialbd.ttf', 'DejaVuSans-Bold.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def sheet(mid):
    stops = [(n, c) for n, c in CAPTIONS.get(mid, PLAIN) if os.path.exists(os.path.join(SHOTS, f'tour-{mid}-{n}.png'))]
    cols, tw, th, pad, cap = 2 if len(stops) == 4 else 3, 560, 315, 16, 34
    rows = (len(stops) + cols - 1) // cols
    W = cols * tw + (cols + 1) * pad
    H = 70 + rows * (th + cap + pad) + pad
    img = Image.new('RGB', (W, H), (20, 24, 32))
    d = ImageDraw.Draw(img)
    title = mid.replace('_', ' ').title().replace('Giants', "Giant's").replace('Dragons', "Dragon's").replace('Krakens', "Kraken's")
    d.text((pad, 20), f'{title}: in the game', font=font(30), fill=(240, 242, 248))
    f = font(18)
    for i, (n, c) in enumerate(stops):
        x = pad + (i % cols) * (tw + pad)
        y = 70 + (i // cols) * (th + cap + pad)
        shot = Image.open(os.path.join(SHOTS, f'tour-{mid}-{n}.png')).convert('RGB').resize((tw, th), Image.Resampling.LANCZOS)
        img.paste(shot, (x, y))
        d.text((x, y + th + 7), c, font=f, fill=(200, 206, 220))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{mid}-tour.jpg')
    img.save(path, quality=88, optimize=True)
    print(path)


if __name__ == '__main__':
    for m in sys.argv[1:] or list(CAPTIONS):
        sheet(m)
