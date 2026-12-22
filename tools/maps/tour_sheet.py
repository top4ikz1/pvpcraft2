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

# Stop name -> caption, in the order the sheet shows them.
CAPTIONS = {
    'cloudstep': [
        ('menu', 'The whole island'), ('spawn', 'From spawn A'), ('shrine', 'The ruined shrine'), ('hill', 'The hill and its tower'),
        ('tower', 'On the tower deck'), ('stair', 'The stair inside the tower'), ('cave', 'The cave through the hill'),
        ('crypt', 'The crypt under the shrine'), ('grove', 'The cherry grove and chapel'), ('bridge', 'The bridge to a side island'),
        ('side', 'From behind spawn A'),
    ],
    'frostforge': [
        ('menu', 'The whole island'), ('spawn', 'From spawn A'), ('bridge', 'The main bridge'), ('rift', 'The rift and the side bridge'),
        ('glacier', 'The glacier shelf and spikes'), ('icecave', 'The ice cave'), ('crag', 'The crag and lava fall'),
        ('lavatube', 'The lava tube'), ('smelter', 'The old smelter'), ('hearth', 'Inside the smelter'),
        ('sidebridge', 'The half-ice side bridge'),
    ],
    'vine_court': [
        ('menu', 'The whole yard'), ('spawn', 'From spawn A'), ('pyramid', 'The pyramid'), ('top', 'From the shrine on top'),
        ('chamber', 'The chamber inside'), ('crypt', 'The crypt below'), ('court', 'The sunken court'),
        ('courtin', 'In the court'), ('tunnel', 'The tunnel to the crypt'), ('terrace', 'The terrace and hut'),
        ('hut', 'The hut door'), ('wall', 'The walls from outside'),
    ],
    'twin_spires': [
        ('menu', 'The five islands'), ('spawn', 'From spawn A'), ('spire', 'The spire by spawn A'), ('grove', 'The grove and shrine'),
        ('stair', 'The stair inside the spire'), ('deck', 'On the spire deck'), ('walkway', 'The high walkway'),
        ('temple', 'The ruined temple in the middle'), ('bowl', 'In the sunken bowl'), ('bridges', 'Plank bridges to a side island'),
        ('side', 'A side island'), ('cave', 'The cave through its hill'), ('falls', 'The waterfall off its edge'),
    ],
    'jungle_gates': [
        ('menu', 'The jungle plateau'), ('spawn', 'From spawn A'), ('fort', 'Inside the gate fort'), ('gate', 'The main gate and towers'),
        ('wall', 'On the wall walk'), ('village', 'The stilt village and market'), ('hut', 'Inside a stilt hut'),
        ('walkway', 'The plank walkway'), ('cave', 'Into the cave hill'), ('chamber', 'The crystal chamber'),
        ('hilltop', 'The watchtower hill'), ('treehouse', 'A tree house'), ('shrine', 'The ruined shrine'),
        ('causeway', 'The causeway to the temple'), ('temple', 'From the temple shrine'), ('hall', 'The hall inside the temple'),
        ('crypt', 'The crypt'), ('tunnel', 'The tunnel to the crypt'), ('side', 'From behind spawn A'),
    ],
    'blossom_shrine': [
        ('menu', 'The whole island'), ('spawn', 'From spawn A'), ('yard', 'The spawn yard and the gate'), ('pavilion', 'The pavilion'),
        ('inside', 'Under the pavilion roof'), ('pond', 'The pond and the bridge'), ('bridge', 'On the bridge'),
        ('falls', 'The stream falling off the edge'), ('terrace', 'The terrace and the tea house'), ('teahouse', 'Inside the tea house'),
        ('grotto', 'The grotto under the terrace'), ('garden', 'The gravel garden'), ('grove', 'The cherry grove and its shrine'),
        ('side', 'From behind spawn A'),
    ],
    'snowfall_yard': [
        ('menu', 'The whole plateau'), ('spawn', 'From spawn A'), ('yard', 'The spawn yard and the path to the square'),
        ('square', 'The square and the frozen fountain'), ('stalls', 'A market stall'), ('stair', 'The stair down to the cellar'),
        ('cellar', 'The frozen cellar under the square'), ('cabin', 'The log cabin'), ('cabinin', 'Inside the cabin: the fireplace'),
        ('loft', 'From the loft'), ('tower', 'The watchtower'), ('lookout', 'From the lookout'), ('smithy', 'The smithy and its forge'),
        ('side', 'From behind spawn A'),
    ],
    'meadow_isle': [
        ('menu', 'Meadow Isle'), ('spawn', 'From spawn A'), ('mound', 'On the mound in the middle'), ('pond', 'The pond'),
        ('falls', 'The stream pours off the edge'), ('knoll', 'From the knoll'), ('side', 'From behind spawn A'),
    ],
    'moss_hollow': [
        ('menu', 'Moss Hollow'), ('spawn', 'From spawn A'), ('hollow', 'Down into the hollow'), ('mosaic', 'The sun mosaic'),
        ('pool', 'A jungle pool'), ('ridge', 'From a ridge'), ('cliff', 'The cliffs down to the jungle'),
        ('pyramid', 'A ruined pyramid far off'), ('side', 'From behind spawn A'),
    ],
    'highland_isle': [
        ('menu', 'Highland Isle'), ('spawn', 'From spawn A'), ('pond', 'A pond on the way to the ridge'),
        ('ridge', 'On the ridge in the middle'), ('hill', 'From the big hill'), ('falls', 'A stream pours off the edge'),
        ('rim', 'Trees grow only at the rim'), ('side', 'From behind spawn A'),
    ],
    'glacier_flats': [
        ('menu', 'Glacier Flats'), ('spawn', 'From spawn A'), ('dome', 'On the stone dome'), ('fissure', 'A meltwater stream'),
        ('lavafall', 'The stream pours into the sea'), ('lake', 'The frozen lake (slippery)'), ('drift', 'From a snow drift'),
        ('side', 'From behind spawn A'),
    ],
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
    stops = [(n, c) for n, c in CAPTIONS[mid] if os.path.exists(os.path.join(SHOTS, f'tour-{mid}-{n}.png'))]
    cols, tw, th, pad, cap = 3, 560, 315, 16, 34
    rows = (len(stops) + cols - 1) // cols
    W = cols * tw + (cols + 1) * pad
    H = 70 + rows * (th + cap + pad) + pad
    img = Image.new('RGB', (W, H), (20, 24, 32))
    d = ImageDraw.Draw(img)
    title = mid.replace('_', ' ').title().replace('Giants', "Giant's").replace('Dragons', "Dragon's")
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
