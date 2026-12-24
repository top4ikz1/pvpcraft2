"""Writes the Sounds and Music parts of CREDITS.md from sources.json: who recorded what every sound is made of.
Run after tools/make_sounds.py: python tools/sound/credits.py"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
OGA = 'https://opengameart.org/content/'
PACKS = {
    'keyb': ('Keyboard Soundpack #1', 'unicaegames', OGA + 'keyboard-soundpack-1-typing-and-single-keystrokes'),
    'hits': ('37 hits/punches', 'Independent.nu', OGA + '37-hitspunches'),
    'nox': ('Footsteps, Essentials series', 'Nox_Sound', 'https://nox-sound.itch.io/essentials-series-sfx-nox-sound'),
    'vsco': ('VSCO 2 Community Edition (orchestra instruments)', 'Versilian Studios', 'https://github.com/sgossner/VSCO-2-CE'),
    'apparel': ('Fantasy Weapons and Apparel SFX Library', 'Jan Schupke (Vehicle)', OGA + 'fantasy-weapons-and-apparel-sfx-library'),
    'tiny': ('Fantasy Sound Effects (Tinysized SFX)', 'Jan Schupke (Vehicle)', OGA + 'fantasy-sound-effects-tinysized-sfx'),
    'woodmetal': ('100 CC0 metal and wood SFX', 'rubberduck', OGA + '100-cc0-metal-and-wood-sfx'),
    'sfx1': ('100 CC0 SFX', 'rubberduck', OGA + '100-cc0-sfx'),
    'sfx2': ('100 CC0 SFX #2', 'rubberduck', OGA + '100-cc0-sfx-2'),
    'breaking': ('75 CC0 breaking / falling / hit sfx', 'rubberduck', OGA + '75-cc0-breaking-falling-hit-sfx'),
    'rpg80': ('80 CC0 RPG SFX', 'rubberduck', OGA + '80-cc0-rpg-sfx'),
    'water': ('40 CC0 water / splash / slime SFX', 'rubberduck', OGA + '40-cc0-water-splash-slime-sfx'),
    'swishes': ('Swishes Sound Pack', 'artisticdude', OGA + 'swishes-sound-pack'),
    'rpgpack': ('RPG Sound Pack', 'artisticdude', OGA + 'rpg-sound-pack'),
    'uiset': ('51 UI sound effects', 'Kenney', OGA + '51-ui-sound-effects-buttons-switches-and-clicks'),
    'clips': ('87 Clickety Clips', 'OwlishMedia', OGA + '87-clickety-clips'),
    'eat': ('7 Eating Crunches', 'StarNinjas', OGA + '7-eating-crunches'),
    'simpact': ('10 Impact/Shield Blocks', 'StarNinjas', OGA + '10-impactshield-blocks'),
    'qimpact': ('Impact', 'qubodup', OGA + 'impact'),
    'metal': ('Metal Interactions', 'qubodup', OGA + 'metal-interactions'),
    'towel': ('12 wet towel sounds', 'qubodup', OGA + '12-wet-towel-hittingfallingpunching-floor-sounds'),
}
SONGS = {
    'City Slacker': ['Sky Scrapers'], 'Lo-fi And Chill': ['Morning Coffee', 'Something In the Air', 'A Little Shade'], 'Kick It (laid back HipHop)': ['Unwind'],
    'Power Pop!': ['Mutant Club', '50 Over The Speed Limit', 'Retro Synths'], 'Gamer Beats!': ['Hard Mode', 'Legends', 'Final Level'],
}
SLUG = {'City Slacker': 'city-slacker', 'Lo-fi And Chill': 'lo-fi-and-chill', 'Kick It (laid back HipHop)': 'kick-it-laid-back-hiphop', 'Power Pop!': 'power-pop', 'Gamer Beats!': 'gamer-beats'}

made = json.load(open(os.path.join(HERE, 'sources.json')))
used = {}
for name, files in made.items():
    for f in files:
        used.setdefault(f.split('/')[0], set()).add(name)
missing = set(used) - set(PACKS)
if missing:
    raise SystemExit(f'no credits for {missing}')
out = ['## Sounds', '', 'Every sound is made of recordings by people, all public domain (CC0 1.0), cut, cleaned and layered by `tools/make_sounds.py`; no',
       'sound comes from a machine or from another game. `tools/sound/sources.json` names the recordings in each one.', '', '| Recordings | By | Heard in |', '|---|---|---|']
for k in sorted(used, key=lambda k: -len(used[k])):
    t, by, url = PACKS[k]
    out.append(f'| [{t}]({url}) | {by} | {", ".join(sorted(used[k]))} |')
out += ['', '## Music', '', 'By HoliznaCC0, a musician on the Free Music Archive who gives everything away as public domain (CC0 1.0). All of these came out in',
        '2022 or 2023 and are marked "AI generated? No" there. Shortened silences and one loudness for all; nothing else was changed.', '']
out += [f'- {", ".join(l)}: from [{a}](https://freemusicarchive.org/music/holiznacc0/{SLUG[a]})' for a, l in SONGS.items()] + ['']
p = os.path.join(HERE, '..', '..', 'CREDITS.md')
t = open(p, encoding='utf8').read()
t = re.sub(r'## Sounds\n.*?(?=## Fonts\n)', '\n'.join(out) + '\n', t, flags=re.S)
open(p, 'w', encoding='utf8', newline='\n').write(t)
print(len(used), 'packs')
