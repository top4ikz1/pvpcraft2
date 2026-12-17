"""
One sheet of in-game screenshots per map (spec section 18: "show me ... a screenshot of each"), from the shots that
tests/screens/map-tour.mjs writes to tests/screens/out/tour-<id>-<stop>.png. Writes docs/stage3/maps/<id>-tour.png.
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
    'neon_crossing': [
        ('menu', 'The city at night'), ('spawn', 'From spawn A'), ('avenue', 'The avenue to the canal'), ('bridge', 'The main bridge and the canal'),
        ('quay', 'The quay under the bridge'), ('footbridge', 'An arched footbridge'), ('arcade', 'The arcade and the food truck'),
        ('arcadein', 'Inside the arcade'), ('upstairs', 'The arcade, upstairs'), ('roof', 'On the arcade roof'),
        ('yard', 'The container yard'), ('park', 'The park and the kiosk'), ('metro', 'The metro entrance'),
        ('passage', 'The metro passage'), ('station', 'The station under the canal'), ('side', 'From behind spawn A'),
    ],
    'jungle_gates': [
        ('menu', 'The jungle plateau'), ('spawn', 'From spawn A'), ('fort', 'Inside the gate fort'), ('gate', 'The main gate and towers'),
        ('wall', 'On the wall walk'), ('village', 'The stilt village and market'), ('hut', 'Inside a stilt hut'),
        ('walkway', 'The plank walkway'), ('cave', 'Into the cave hill'), ('chamber', 'The crystal chamber'),
        ('hilltop', 'The watchtower hill'), ('treehouse', 'A tree house'), ('shrine', 'The ruined shrine'),
        ('causeway', 'The causeway to the temple'), ('temple', 'From the temple shrine'), ('hall', 'The hall inside the temple'),
        ('crypt', 'The crypt'), ('tunnel', 'The tunnel to the crypt'), ('side', 'From behind spawn A'),
    ],
    'neon_districts': [
        ('menu', 'The city at night'), ('spawn', 'From spawn A'), ('square', 'Station Square and the hall'), ('station', 'Inside the station hall'),
        ('billboard', 'The billboard on the hall roof'), ('downtown', 'Downtown: the tower and the brick block'), ('lobby', 'The tower lobby and its stair'),
        ('skybridge', 'The sky bridge'), ('towerroof', 'On the tower roof'), ('hotelroof', 'The hotel roof pool'), ('market', 'The lantern lane'),
        ('shop', 'Inside a shophouse'), ('docks', 'The docks: crane and ship'), ('ship', "On the ship's deck"), ('park', 'The park'),
        ('nightmarket', 'The night market'), ('club', "The club's dance floor"), ('avenue', 'The avenue to the railway'),
        ('boulevard', 'The Boulevard under the railway'), ('railway', 'On the railway'), ('rstation', 'The railway station'),
        ('subway', 'The subway concourse'), ('tunnel', 'The tunnel from the square'), ('side', 'From behind spawn A'),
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
    'neon_rooftops': [
        ('menu', 'The rooftops at night'), ('spawn', 'From spawn A'), ('roof', 'The spawn roof'), ('billboard', 'The billboard behind spawn A'),
        ('catwalk', 'A catwalk down to the middle'), ('helipad', 'The helipad on the middle roof'), ('middle', 'On the middle roof'),
        ('sign', 'The neon sign on the tall block'), ('fireescape', 'The fire escape to the tall block'), ('tallroof', 'From the tall block'),
        ('tank', 'The water tank'), ('hut', 'The stair hut'), ('stair', 'The stair down to the penthouse'), ('penthouse', 'The penthouse'),
        ('side', 'From behind spawn A'),
    ],
    'meadow_isle': [
        ('menu', 'Meadow Isle'), ('spawn', 'From spawn A'), ('mound', 'On the mound in the middle'), ('pond', 'The pond'),
        ('falls', 'The stream pours off the edge'), ('knoll', 'From the knoll'), ('side', 'From behind spawn A'),
    ],
    'cinder_knoll': [
        ('menu', 'Cinder Knoll'), ('spawn', 'From spawn A'), ('knoll', 'On the basalt knoll'), ('lava', 'A lava pool on the ridge'),
        ('lavafall', 'The lava channel pours into the sea'), ('ice', 'The ice sheet (slippery)'), ('drift', 'From the snow drift'),
        ('side', 'From behind spawn A'),
    ],
    'moss_hollow': [
        ('menu', 'Moss Hollow'), ('spawn', 'From spawn A'), ('hollow', 'Down into the hollow'), ('mosaic', 'The sun mosaic'),
        ('pool', 'A jungle pool'), ('ridge', 'From a ridge'), ('cliff', 'The cliffs down to the jungle'),
        ('pyramid', 'A ruined pyramid far off'), ('side', 'From behind spawn A'),
    ],
    'neon_park': [
        ('menu', 'Neon Park'), ('spawn', 'From spawn A'), ('plaza', 'The plaza in the middle'), ('walk', 'The lit walk'),
        ('pool', 'A reflecting pool'), ('mound', 'From a mound'), ('edge', 'The park floats on a lit block'),
        ('skyline', 'The towers round the park'), ('side', 'From behind spawn A'),
    ],
    'highland_isle': [
        ('menu', 'Highland Isle'), ('spawn', 'From spawn A'), ('pond', 'A pond on the way to the ridge'),
        ('ridge', 'On the ridge in the middle'), ('hill', 'From the big hill'), ('falls', 'A stream pours off the edge'),
        ('rim', 'Trees grow only at the rim'), ('side', 'From behind spawn A'),
    ],
    'glacier_flats': [
        ('menu', 'Glacier Flats'), ('spawn', 'From spawn A'), ('dome', 'On the basalt dome'), ('fissure', 'A lava fissure'),
        ('lavafall', 'The fissure pours into the sea'), ('lake', 'The frozen lake (slippery)'), ('drift', 'From a snow drift'),
        ('side', 'From behind spawn A'),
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
    title = mid.replace('_', ' ').title()
    d.text((pad, 20), f'{title}: in the game', font=font(30), fill=(240, 242, 248))
    f = font(18)
    for i, (n, c) in enumerate(stops):
        x = pad + (i % cols) * (tw + pad)
        y = 70 + (i // cols) * (th + cap + pad)
        shot = Image.open(os.path.join(SHOTS, f'tour-{mid}-{n}.png')).convert('RGB').resize((tw, th), Image.Resampling.LANCZOS)
        img.paste(shot, (x, y))
        d.text((x, y + th + 7), c, font=f, fill=(200, 206, 220))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{mid}-tour.png')
    img.save(path, optimize=True)
    print(path)


if __name__ == '__main__':
    for m in sys.argv[1:] or list(CAPTIONS):
        sheet(m)
