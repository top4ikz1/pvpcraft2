"""
Every sound in the game, from recordings of real things (owner, 2026-12-23: "rework ALL the sounds make them premium, clicky,
and very clean"). Run: FFMPEG=<ffmpeg> python tools/make_sounds.py <folder with the recordings> [names to redo]
Writes client/public/assets/sounds/game.ogg (all of them, one after the other), client/src/core/sound-map.ts (where each one
is) and tools/sound/sources.json (what each one is made of; CREDITS.md is written from it).
"""
import json
import os
import subprocess
import sys
import numpy as np
from sound import studio
from sound.studio import SR, layer as L, mix, note, loud

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'client', 'public', 'assets', 'sounds')
studio.SRC = sys.argv[1]
SOUNDS = {}


def sound(name, *takes):
    """One sound with one or more takes; the game picks a different one each time."""
    SOUNDS[name] = takes


# ------------------------------------------------------------------ hits: a click, a knock and a body, over in a tenth of a second
KEYS = ['006', '017', '004', '030', '013', '001']
key = lambda i, **o: L(f'keyb/keypress-{KEYS[i % len(KEYS)]}', **{'hp': 1600, 'cut': 26, **o})
hit = lambda n: f'hits/hits/hit{n:02d}'
clash = lambda n: f'apparel/sfx__sword-knife-clash-{n:02d}'
sound('hit',
      *[lambda i=i, b=b, w=w: mix(-15.5, L(hit(b), cut=130, lp=3200, hp=70, decay=62), L(w, gain=-1, cut=60, decay=50), key(i, gain=-1.5), drive=2.5)
        for i, (b, w) in enumerate([(14, 'woodmetal/wood_hit_05'), (15, 'sfx2/sfx100v2_hit_02'), (17, 'breaking/bfh1_wood_hit_01'), (12, 'woodmetal/wood_hit_07')])])
sound('hit-strong',
      *[lambda i=i, b=b, c=c: mix(-13, L(hit(b), cut=200, lp=4600, hp=45, decay=95), L('qimpact/qubodupImpact/qubodupImpactMeat02', gain=-3, cut=100, lp=6000, decay=60), L(clash(c), gain=-13, cut=130, hp=3200, decay=90), key(i, gain=-2, cut=30), drive=4)
        for i, (b, c) in enumerate([(10, 14), (12, 15), (17, 1)])])
sound('crit',
      *[lambda a=a, b=b, c=c: mix(-17, L(a, cut=90, hp=2400), L(b, gain=-3, cut=80, hp=1500), L(clash(c), gain=-6, cut=150, hp=3600), key(2, gain=-4, cut=18))
        for a, b, c in [('breaking/bfh1_metal_hit_01', 'rpg80/item_gem_02', 32), ('breaking/bfh1_hit_11', 'sfx1/glass_05', 33)]])
sound('swing',
      *[lambda n=n, k=k: mix(-25, L(f'swishes/swishes__swish-{n}', how='on', cut=110, semis=k), L('sfx2/sfx100v2_air_03', gain=-15, how='on', cut=120, lp=9000), hp=140)
        for n, k in [(4, 5), (6, 6), (9, 4), (1, 6)]])
sound('swing-heavy', *[lambda n=n: mix(-23, L(f'swishes/swishes__swish-{n}', how='on', cut=170, semis=-1), L('metal/metal_interactions/metal_swing1', gain=-9, how='on', cut=220)) for n in (3, 7)])
sound('hurt',
      *[lambda t=t, b=b: mix(-17, L(f'towel/wet_towel_on_floor/wet_towel_on_floor-{t}', cut=130, lp=2600, hp=90, decay=70), L(hit(b), gain=-2, cut=140, lp=1500, decay=75), key(4, gain=-11), drive=2.5)
        for t, b in [('07', 28), ('05', 27), ('08', 26)]])
sound('death', lambda: mix(-13, L(hit(10), cut=230, semis=-3, lp=4200, decay=150), L('vsco/BDrumNewhit_v6_rr1_Sum', gain=-3, cut=420, decay=300), L('breaking/bfh1_rock_falling_02', gain=-10, at=40, cut=260, lp=6000), drive=5),
      lambda: mix(-13, L(hit(12), cut=220, semis=-4, lp=4200, decay=150), L('vsco/BDrumNewhit_v6_rr2_Sum', gain=-3, cut=420, decay=300), L('rpg80/stones_04', gain=-12, at=40, cut=200, lp=6000), drive=5))

# ------------------------------------------------------------------ shields, bows, throwing
sound('block', *[lambda n=n, w=w: mix(-14.5, L(f'simpact/impact.{n}', cut=130, decay=75), L(w, gain=-3, cut=110, lp=2400, decay=80), key(3, gain=-6), drive=2.5)
                 for n, w in [(1, 'woodmetal/wood_hit_08'), (6, 'woodmetal/wood_hit_09'), (8, 'breaking/bfh1_wood_hit_03')]])
sound('shield-up', lambda: mix(-25, L('apparel/sfx__seax-unsheathe-02', cut=90), L('apparel/sfx__sheath-unbuckle-03', gain=-10, at=30, cut=60)))
sound('shield-break', lambda: mix(-12.5, L('simpact/impact.3', cut=210), L('woodmetal/wood_breaking_01', gain=-3, cut=320), L('woodmetal/metal_slam_01', gain=-6, cut=260), L('woodmetal/wood_cracking_02', gain=-8, at=60, cut=90), drive=5))
sound('bow-draw', lambda: mix(-29, L('apparel/sfx__quiver-leather-squeeze-02', how='on', cut=620, hp=220, out=160), L('apparel/sfx__quiver-leather-squeeze-04', gain=-7, how='on', at=120, cut=460, hp=300, out=160)))
sound('bow-shoot', *[lambda p=p, n=n: mix(-17, note(p, 52, 52 + n, cut=90, decay=70, lp=2600), L('swishes/swishes__swish-12', gain=-3, how='on', cut=80, semis=2), L('apparel/sfx__arrow-feathers-03', gain=-12, at=6, cut=60), key(0, gain=-9, cut=16))
                     for p, n in [('vsco/KSHarp_E3_mf', 0), ('vsco/KSHarp_E3_mf', -2)]])
sound('arrow-land', *[lambda a=a, b=b: mix(-17, L(a, cut=80), L(b, gain=-3, cut=110), L('rpg80/wood_02', gain=-4, cut=60))
                      for a, b in [('woodmetal/wood_hit_01', 'woodmetal/wood_hit_08'), ('woodmetal/wood_hit_06', 'breaking/bfh1_wood_hit_01')]])
sound('throw', *[lambda n=n, k=k: mix(-23, L(f'swishes/swishes__swish-{n}', how='on', cut=100, semis=k), L('rpgpack/inventory__cloth', gain=-8, cut=120, hp=300)) for n, k in [(8, 5), (2, 6)]])
sound('trident-throw', lambda: mix(-16, L('swishes/swishes__swish-9', how='on', cut=170, semis=2), L('metal/metal_interactions/metal_swing1', gain=-4, how='on', cut=260, semis=3), L('rpgpack/battle__sword-unsheathe3', gain=-13, cut=230, hp=2600)))
sound('trident-hit', lambda: mix(-14, L('simpact/impact.7', cut=120, decay=70), L('woodmetal/metal_hit_04', gain=-5, cut=140, decay=100), L(hit(14), gain=-3, cut=150, lp=3000, decay=80), key(1, gain=-6), drive=2.5))
sound('trident-back', lambda: mix(-19, L('woodmetal/metal_hit_01', cut=80), L('apparel/sfx__sheath-unbuckle-02', gain=-3, cut=120), key(1, gain=-3)))
sound('riptide', lambda: mix(-16, L('water/splash_08', cut=430, out=220), L('sfx2/sfx100v2_air_02', gain=-9, how='on', at=20, cut=420, lp=7000, out=240), L('swishes/swishes__swish-3', gain=-2, how='on', cut=150)))

# ------------------------------------------------------------------ things you use
sound('eat', *[lambda n=n, a=a: mix(-20, L(f'eat/crunch.{n}', cut=95, lp=9000), L(f'tiny/sfx-cc0__apple-cut-0{a}', gain=-4, cut=80)) for n, a in [(4, 2), (3, 3), (6, 2)]])
sound('drink', *[lambda n=n, k=k: mix(-20, L(f'rpgpack/inventory__bubble{n}', how='on', cut=170, semis=k, lp=5000)) for n, k in [('', 2), ('2', 3), ('', 4)]])
sound('potion', *[lambda g=g: mix(-17, L(g, cut=240, hp=900), L('water/splash_03', gain=-4, at=10, cut=190), L('breaking/bfh1_glass_falling_01', gain=-11, at=40, cut=230)) for g in ('breaking/bfh1_glass_breaking_01', 'breaking/bfh1_glass_hit_02')])
sound('heal', lambda: mix(-23, note('vsco/KSHarp_G5_mf', 79, 79, cut=420, decay=330), note('vsco/KSHarp_D6_mf', 86, 84, gain=-2, at=70, cut=460, decay=360), note('vsco/glock_medium_G5', 91, 91, gain=-12, at=140, cut=420, decay=300)))
sound('bucket', lambda: mix(-19, L('water/splash_10', cut=190), L('metal/metal_interactions/metal_button_press1', gain=-10, cut=90)), lambda: mix(-19, L('water/splash_12', cut=260), L('metal/metal_interactions/metal_button_press1', gain=-10, cut=90)))
sound('crystal-place', lambda: mix(-18, L('sfx2/sfx100v2_glass_04', cut=110), note('vsco/glock_medium_C6', 96, 96, gain=-7, cut=260, decay=170), key(0, gain=-6)), lambda: mix(-18, L('sfx1/glass_05', cut=130), note('vsco/glock_medium_C6', 96, 98, gain=-7, cut=260, decay=170), key(1, gain=-6)))
sound('fireball', lambda: mix(-17, L('rpg80/spell_fire_07', how='on', cut=380, out=200), L('swishes/swishes__swish-7', gain=-3, how='on', cut=170), hp=60))
sound('cart', lambda: mix(-17, L('metal/metal_interactions/metal_button_press2', cut=150), L('woodmetal/wood_hit_07', gain=-3, cut=110), key(5, gain=-9)))
sound('snowball', lambda: mix(-22, L('nox/Footsteps_Snow_Run_04', cut=130, how='on'), L('towel/wet_towel_on_floor/wet_towel_on_floor-05', gain=-6, cut=90, lp=2200)))
sound('totem', lambda: mix(-14, note('vsco/KSHarp_C5_mf', 72, 72, cut=900, decay=700), note('vsco/KSHarp_E5_mf', 76, 76, at=60, gain=-1, cut=900, decay=700), note('vsco/KSHarp_G5_mf', 79, 79, at=120, gain=-1, cut=900, decay=700), note('vsco/KSHarp_B5_mf', 83, 84, at=180, gain=-1, cut=1000, decay=800),
                           L('vsco/glock_fx_up_pentatonic_med_01', gain=-9, how='on', dirty=True, cut=900, out=400), L('vsco/BDrumNewhit_v6_rr1_Sum', gain=-2, cut=500, decay=350)))
sound('pickup', lambda: mix(-20, L('sfx1/plop_02', cut=60), L('rpg80/item_gem_02', gain=-8, cut=70), key(0, gain=-9, cut=14)), lambda: mix(-20, L('sfx1/plop_02', cut=60, semis=2), L('rpg80/item_gem_02', gain=-8, cut=70, semis=1), key(1, gain=-9, cut=14)))
sound('gem', lambda: mix(-20, note('vsco/glock_medium_G5', 91, 88, cut=320, decay=220), note('vsco/glock_medium_C6', 96, 96, gain=-1, at=70, cut=380, decay=260)))
sound('stagger', lambda: mix(-18, L('apparel/sfx__boots-leather-jump-03', cut=140), L('towel/wet_towel_on_floor/wet_towel_on_floor-10', gain=-4, cut=160, lp=2600)))
sound('equip', *[lambda n=n: mix(-22, L(f'rpgpack/inventory__chainmail{n}', how='on', cut=270, out=120), L('apparel/sfx__belt-buckle-04', gain=-12, at=60, cut=140)) for n in (1, 2)])

# ------------------------------------------------------------------ blasts
sound('explosion', lambda: mix(-9.5, L('vsco/BDrumNewhit_v7_rr1_Sum', cut=800, decay=520), L('sfx1/slam_01', gain=-1, cut=330, lp=5000), L('breaking/bfh1_rock_falling_01', gain=-9, at=60, cut=560, lp=6500, out=300), L('rpg80/spell_fire_06', gain=-8, how='on', at=20, cut=760, lp=4200, out=420), drive=7),
      lambda: mix(-9.5, L('vsco/BDrumNewhit_v7_rr2_Sum', cut=800, decay=520), L('sfx1/slam_07', gain=-1, cut=330, lp=5000), L('breaking/bfh1_rock_falling_09', gain=-9, at=60, cut=420, lp=6500, out=260), L('rpg80/spell_fire_06', gain=-8, how='on', at=20, cut=760, lp=4200, semis=-2, out=420), drive=7))
sound('smash', lambda: mix(-10.5, L('qimpact/qubodupImpact/qubodupImpactStone', cut=170), L('vsco/BDrumNewhit_v7_rr1_Sum', gain=-2, cut=460, decay=300), L('woodmetal/metal_slam_01', gain=-5, cut=240), L('breaking/bfh1_rock_falling_02', gain=-8, at=40, cut=260), key(4, gain=-8), drive=7))
sound('wind-burst', lambda: mix(-16, L('sfx2/sfx100v2_air_03', how='on', cut=260, lp=7500, out=160), L('swishes/swishes__swish-3', gain=1, how='on', cut=150, semis=-3), L('vsco/BDrumNewhit_v6_rr1_Sum', gain=-6, cut=240, decay=150)))

# ------------------------------------------------------------------ feet and blocks, by what the block is
STEP = {
    'grass': [f'Grass_Run_{n:02d}' for n in (9, 3, 10, 8)], 'stone': [f'Rock_Run_{n:02d}' for n in (3, 9, 5, 8)], 'wood': [f'Wood_Run_{n:02d}' for n in (1, 5, 6, 3)],
    'sand': [f'Sand_Run_{n:02d}' for n in (3, 5, 6, 8)], 'snow': [f'Snow_Run_{n:02d}' for n in (3, 4, 8, 6)], 'cloth': [f'Snow_Walk_{n:02d}' for n in (1, 2, 3, 4)],
    'metal': [f'MetalV1_Run_{n:02d}' for n in (1, 2, 3, 4)], 'glass': [f'Tile_Run_{n:02d}' for n in (1, 2, 5, 6)],
}
TONE = {'grass': dict(hp=140, lp=7500), 'stone': dict(hp=130, shelf=7, at=1500), 'wood': dict(hp=80, shelf=4, at=1500), 'sand': dict(hp=160), 'snow': dict(hp=130), 'cloth': dict(hp=90, lp=1500), 'metal': dict(hp=140), 'glass': dict(hp=150, shelf=8, at=1500)}
for s, files in STEP.items():
    t = {k: v for k, v in TONE[s].items() if k != 'at'}
    sound(f'step-{s}', *[lambda f=f, t=t: mix(-28, L(f'nox/Footsteps_{f}', cut=170, out=90, decay=105, **t)) for f in files])
PLACE = {
    'grass': [('nox/Footsteps_Grass_Jump_Land_01', None)], 'stone': [('breaking/bfh1_rock_hit_01', 'nox/Footsteps_Rock_Run_03'), ('rpg80/stones_04', 'nox/Footsteps_Rock_Run_09')],
    'wood': [('woodmetal/wood_hit_05', 'nox/Footsteps_Wood_Run_01'), ('woodmetal/wood_hit_07', 'nox/Footsteps_Wood_Run_06')], 'sand': [('nox/Footsteps_Sand_Run_05', None)],
    'snow': [('nox/Footsteps_Snow_Run_04', None)], 'cloth': [('towel/wet_towel_on_floor/wet_towel_on_floor-05', None), ('towel/wet_towel_on_floor/wet_towel_on_floor-10', None)],
    'metal': [('woodmetal/metal_hit_05', 'metal/metal_interactions/metal_button_press2')], 'glass': [('sfx2/sfx100v2_glass_01', 'sfx1/wooden_02')],
}
BREAK = {
    'grass': [('nox/Footsteps_Leaves_Run_02', 'nox/Footsteps_Grass_Run_03')], 'stone': [('breaking/bfh1_rock_breaking_03', 'qimpact/qubodupImpact/qubodupImpactStone')],
    'wood': [('woodmetal/wood_breaking_01', 'woodmetal/wood_hit_04'), ('breaking/bfh1_wood_breaking_04', 'woodmetal/wood_hit_08')], 'sand': [('nox/Footsteps_Gravel_Run_02', 'nox/Footsteps_Sand_Run_06')],
    'snow': [('nox/Footsteps_Snow_Hard_Run_02', 'nox/Footsteps_Snow_Run_08')], 'cloth': [('rpgpack/inventory__cloth-heavy', 'towel/wet_towel_on_floor/wet_towel_on_floor-03')],
    'metal': [('woodmetal/metal_hit_03', 'woodmetal/metal_hit_01')], 'glass': [('breaking/bfh1_glass_breaking_02', 'sfx2/sfx100v2_glass_04')],
}
for s, l in PLACE.items():
    sound(f'place-{s}', *[lambda a=a, b=b, i=i: mix(-20, L(a, cut=120), *([L(b, gain=-3, cut=130, hp=80)] if b else []), key(i, gain=-10, cut=16)) for i, (a, b) in enumerate(l)])
for s, l in BREAK.items():
    sound(f'break-{s}', *[lambda a=a, b=b: mix(-18, L(a, cut=300, out=150), L(b, gain=-3, cut=170)) for a, b in l])

# ------------------------------------------------------------------ the match: real instruments
C5, D5, E5, G5, A5, C6, D6, E6, G6 = 72, 74, 76, 79, 81, 84, 86, 88, 91
marimba = lambda want, **o: note(*min((('vsco/Marimba_hit_Outrigger_C4_loud_01', 72), ('vsco/Marimba_hit_Outrigger_F3_loud_01', 65), ('vsco/Marimba_hit_Outrigger_G4_loud_01', 79), ('vsco/Marimba_hit_Outrigger_B4_loud_01', 83), ('vsco/Marimba_hit_Outrigger_G2_loud_01', 55), ('vsco/Marimba_hit_Outrigger_B2_loud_01', 59)), key=lambda t: abs(t[1] - want)), want, **o)
glock = lambda want, **o: note(*min((('vsco/glock_medium_C5', 84), ('vsco/glock_medium_G5', 91), ('vsco/glock_medium_C6', 96)), key=lambda t: abs(t[1] - want)), want, **o)
harp = lambda want, **o: note(*min((('vsco/KSHarp_C5_mf', 72), ('vsco/KSHarp_E5_mf', 76), ('vsco/KSHarp_G5_mf', 79), ('vsco/KSHarp_B5_mf', 83), ('vsco/KSHarp_D6_mf', 86), ('vsco/KSHarp_F6_mf', 89), ('vsco/KSHarp_A4_mf', 69), ('vsco/KSHarp_F4_mf', 65), ('vsco/KSHarp_G3_mf', 55), ('vsco/KSHarp_E3_mf', 52)), key=lambda t: abs(t[1] - want)), want, **o)
trumpet = lambda want, **o: note(*min((('vsco/Sum_SHTrumpet_susvib_C3_v2_rr1', 60), ('vsco/Sum_SHTrumpet_susvib_F3_v2_rr1', 65), ('vsco/Sum_SHTrumpet_susvib_A#3_v2_rr1', 70), ('vsco/Sum_SHTrumpet_susvib_D4_v2_rr1', 74)), key=lambda t: abs(t[1] - want)), want, how='on', **o)
horn = lambda want, **o: note(*min((('vsco/MOHorn_sus_A#1_v2_1', 46), ('vsco/MOHorn_sus_F2_v2_1', 53), ('vsco/MOHorn_sus_A2_v2_1', 57), ('vsco/MOHorn_sus_C3_v2_1', 60)), key=lambda t: abs(t[1] - want)), want, how='on', **o)
drum = lambda **o: L('vsco/BDrumNewhit_v7_rr1_Sum', **{'cut': 700, 'decay': 420, **o})
sound('count', lambda: mix(-19, marimba(C5, cut=300, decay=200), L('vsco/Claves1_Hit_v3_rr1_Sum', gain=-10, dirty=True, cut=90)))
sound('fight', lambda: mix(-14, marimba(C6, cut=420, decay=300), marimba(G5, gain=-2, cut=420, decay=300), drum(gain=-1), L('vsco/crash_hit_ff_verytight', gain=-8, dirty=True, cut=420, out=260)))
sound('match-found', lambda: mix(-16, *[harp(n, at=i * 75, gain=-i * 0.4, cut=1100, decay=760) for i, n in enumerate((67, C5, E5, G5, C6))], glock(G6, at=380, gain=-9, cut=800, decay=520), drum(gain=-7, cut=420)))
sound('round-win', lambda: mix(-17, *[marimba(n, at=i * 85, cut=420, decay=300) for i, n in enumerate((G5, C6, E6))], glock(E6, at=170, gain=-9, cut=620, decay=420), drum(gain=-9, at=170, cut=300, decay=200)))
sound('round-lose', lambda: mix(-19, *[marimba(n, at=i * 130, gain=-i, cut=520, decay=320, lp=3000) for i, n in enumerate((64, 60, 55))]))
sound('victory', lambda: mix(-13.5,
      *[trumpet(n, at=t, gain=g, cut=c, out=o) for n, t, g, c, o in [(67, 0, -3, 130, 60), (67, 150, -3, 130, 60), (67, 300, -3, 130, 60), (72, 450, 0, 1250, 700), (76, 455, -3, 1250, 700)]],
      *[horn(n, at=t, gain=g, cut=c, out=o) for n, t, g, c, o in [(55, 0, -5, 420, 160), (60, 450, -3, 1300, 750), (55, 450, -4, 1300, 750)]],
      drum(gain=-3, cut=420), drum(at=450, gain=0), L('vsco/crash_hit_ff_tight', at=450, gain=-9, dirty=True, cut=1300, out=1000), *[glock(n, at=600 + i * 90, gain=-11, cut=800, decay=560) for i, n in enumerate((C6, E6, G6, 96))]))
sound('defeat', lambda: mix(-17, horn(55, cut=430, gain=-1, out=180), horn(51, at=400, cut=1300, out=900), horn(48, at=405, gain=-3, cut=1300, out=900), drum(gain=-5, cut=420), drum(at=400, gain=-3), harp(63, at=400, gain=-7, cut=1200, decay=900), lp=4200))

# ------------------------------------------------------------------ menus: a good keyboard
sound('ui-hover', *[lambda k=k: mix(-33, L(f'keyb/keypress-{k}', cut=26, hp=900, lp=7000, semis=3)) for k in ('006', '019', '029')])
sound('ui-click', *[lambda k=k: mix(-23, L(f'keyb/keypress-{k}', cut=78, hp=110, shelf=2), L('sfx2/sfx100v2_hit_02', gain=-7, cut=34, lp=1400), drive=2) for k in ('006', '017', '004', '001')])
sound('ui-back', *[lambda k=k: mix(-24, L(f'keyb/keypress-{k}', cut=88, semis=-4, hp=90, lp=6500), L('sfx2/sfx100v2_hit_02', gain=-6, cut=36, lp=1100, semis=-3)) for k in ('013', '030')])
sound('ui-toggle', *[lambda a=a, b=b: mix(-24, L(f'keyb/keypress-{a}', cut=40, hp=300), L(f'uiset/switch{b}', gain=-3, at=48, cut=40)) for a, b in (('017', 2), ('006', 10))])
sound('ui-open', lambda: mix(-25, L('keyb/keypress-004', cut=70), L('rpgpack/inventory__cloth', gain=-5, how='on', cut=190, hp=350), L('uiset/switch10', gain=-6, at=110, cut=40)))
sound('ui-close', lambda: mix(-26, L('rpgpack/inventory__cloth', gain=-4, how='on', cut=170, hp=300, semis=-3), L('keyb/keypress-013', gain=0, at=70, cut=80, semis=-3)))
sound('ui-error', lambda: mix(-22, marimba(55, cut=160, decay=90, lp=2200), marimba(55, at=110, gain=-1, cut=200, decay=110, lp=2200), key(4, gain=-10)))
# The other menu sets: what each one replaces.
sound('ui-soft-hover', lambda: mix(-34, L('woodmetal/wood_hit_05', cut=40, lp=1800, semis=5)))
sound('ui-soft-click', *[lambda w=w: mix(-23, L(w, cut=70, lp=1700), L('keyb/keypress-013', gain=-12, cut=40)) for w in ('sfx2/sfx100v2_hit_02', 'woodmetal/wood_hit_05')])
sound('ui-soft-back', lambda: mix(-24, L('woodmetal/wood_hit_07', cut=80, lp=1300, semis=-3)))
sound('ui-crisp-hover', lambda: mix(-35, L('clips/click81', cut=18)))
sound('ui-crisp-click', *[lambda n=n: mix(-25, L(f'clips/click{n}', cut=40)) for n in (56, 60, 80)])
sound('ui-crisp-back', lambda: mix(-26, L('clips/click56', cut=44, semis=-5)))
sound('ui-glass-click', lambda: mix(-24, L('sfx2/sfx100v2_glass_01', cut=110, lp=9000), key(0, gain=-6, cut=18)))
sound('ui-glass-back', lambda: mix(-25, L('sfx2/sfx100v2_glass_01', cut=120, semis=-4, lp=8000), key(4, gain=-6, cut=18)))
sound('ui-glass-toggle', lambda: mix(-25, L('sfx2/sfx100v2_glass_04', cut=100, lp=9000)))
sound('ui-wood-click', *[lambda w=w: mix(-23, L(w, cut=90)) for w in ('sfx1/wooden_02', 'sfx1/wooden_03')])
sound('ui-wood-back', lambda: mix(-24, L('sfx1/wooden_01', cut=100)))
sound('ui-pluck-click', *[lambda n=n: mix(-24, harp(n, cut=260, decay=180)) for n in (G5, E5)])
sound('ui-pluck-back', lambda: mix(-25, harp(C5, cut=260, decay=170)))
sound('ui-pluck-toggle', lambda: mix(-25, harp(C6, cut=220, decay=140)))

# ------------------------------------------------------------------ hit sound sets: a normal and a strong hit each
def pair(name, weak, strong):
    sound(f'hit-{name}', *weak)
    sound(f'hit-{name}-strong', *strong)


pair('punch', [lambda n=n: mix(-15, L(hit(n), cut=150, lp=4200, decay=85), key(4, gain=-9), drive=3) for n in (16, 14)], [lambda n=n: mix(-12.5, L(hit(n), cut=210, lp=5200, semis=-1, decay=120), L('sfx2/sfx100v2_hit_02', gain=-3, cut=60), key(3, gain=-8), drive=4) for n in (13, 10)])
pair('plate', [lambda n=n: mix(-16, L(f'woodmetal/metal_hit_{n}', cut=130), key(0, gain=-8)) for n in ('01', '05')], [lambda: mix(-13, L('woodmetal/metal_hit_03', cut=220), L('simpact/impact.10', gain=-3, cut=130), drive=3), lambda: mix(-13, L('breaking/bfh1_metal_hit_02', cut=180), L('simpact/impact.7', gain=-3, cut=120), drive=3)])
pair('wood', [lambda n=n: mix(-15.5, L(f'woodmetal/wood_hit_{n}', cut=130), key(1, gain=-10)) for n in ('07', '04')], [lambda n=n: mix(-13, L(f'woodmetal/wood_slam_{n}', cut=200), L('woodmetal/wood_hit_01', gain=-4, cut=90), drive=3) for n in ('01', '04')])
pair('glass', [lambda n=n: mix(-17, L(n, cut=140), key(0, gain=-8)) for n in ('sfx2/sfx100v2_glass_04', 'breaking/bfh1_glass_hit_01')], [lambda n=n: mix(-14.5, L(f'breaking/bfh1_glass_breaking_{n}', cut=260), L(hit(15), gain=-6, cut=110, lp=2600)) for n in ('01', '02')])
pair('soft', [lambda n=n: mix(-17, L(f'towel/wet_towel_on_floor/wet_towel_on_floor-{n}', cut=110, lp=1900, decay=70)) for n in ('05', '08')], [lambda n=n: mix(-14.5, L(f'towel/wet_towel_on_floor/wet_towel_on_floor-{n}', cut=170, lp=2600, decay=100), L(hit(27), gain=-4, cut=130, lp=1400, decay=90), drive=3) for n in ('07', '10')])
pair('bell', [lambda n=n: mix(-18, glock(n, cut=300, decay=190), key(0, gain=-7, cut=16)) for n in (91, 88)], [lambda: mix(-15, glock(96, cut=460, decay=300), glock(88, gain=-3, cut=460, decay=300), L(hit(15), gain=-7, cut=90, lp=2600))])
pair('stomp', [lambda n=n: mix(-15.5, L(f'nox/Footsteps_Wood_Run_{n}', cut=140), key(4, gain=-12)) for n in ('01', '03')], [lambda: mix(-12.5, L('qimpact/qubodupImpact/qubodupImpactStone', cut=160), L('nox/Footsteps_Wood_Jump_Land_01', gain=-3, cut=180), drive=5)])
pair('tin', [lambda n=n: mix(-17, L(n, cut=130)) for n in ('sfx2/sfx100v2_metal_06', 'rpgpack/inventory__metal-small1')], [lambda: mix(-14, L('tiny/sfx-cc0__metal-hammer-hit-01', cut=260, out=160), L(hit(14), gain=-6, cut=100, lp=2400))])
pair('click', [lambda k=k: mix(-18, L(f'keyb/keypress-{k}', cut=70, shelf=3), L('woodmetal/wood_hit_05', gain=-8, cut=40)) for k in ('006', '017', '001')], [lambda k=k: mix(-15, L(f'keyb/keypress-{k}', cut=90, semis=-2), L('sfx2/sfx100v2_hit_02', gain=-3, cut=50), L('uiset/switch2', gain=-5, cut=34), drive=4) for k in ('004', '030')])
pair('slice', [lambda n=n: mix(-17, L(clash(n), cut=130, hp=1800), L('rpg80/blade_01', gain=-5, cut=110), L(hit(14), gain=-6, cut=80, lp=2200)) for n in (2, 13)], [lambda n=n: mix(-14, L(clash(n), cut=210, hp=1500), L('rpg80/blade_03', gain=-4, cut=160), L(hit(10), gain=-2, cut=140, lp=2800), drive=3) for n in (28, 16)])
pair('arcade', [lambda n=n: mix(-17, note('vsco/Xylo_Medium_G5_ff_01_far', 91, n, cut=170, decay=100), key(0, gain=-8, cut=14)) for n in (88, 91)], [lambda: mix(-14.5, note('vsco/Xylo_Medium_C5_ff_01_far', 84, 84, cut=220, decay=130), note('vsco/Xylo_Medium_G5_ff_01_far', 91, 91, at=45, cut=240, decay=140), L(hit(15), gain=-6, cut=80, lp=2400))])
pair('pop', [lambda k=k: mix(-18, L('sfx1/plop_02', cut=60, semis=k), key(0, gain=-14, cut=12)) for k in (0, 2)], [lambda: mix(-15.5, L('sfx1/plop_02', cut=70, semis=-3), L('sfx1/plop_01', gain=-2, at=14, cut=40), L(hit(17), gain=-8, cut=80, lp=1800))])


def main():
    only = sys.argv[2:]
    used = {}
    real = studio.load
    now = [None]

    def spy(n):
        used.setdefault(now[0], [])
        if n not in used[now[0]]:
            used[now[0]].append(n)
        return real(n)
    studio.load = spy
    gap = np.zeros(int(SR * 0.05))
    parts, where, at = [gap], {}, len(gap)
    report = []
    for name, takes in SOUNDS.items():
        if only and name not in only:
            continue
        now[0] = name
        where[name] = []
        for t in takes:
            x = t()
            where[name].append([round(at / SR, 4), round(len(x) / SR, 4)])
            parts += [x, gap]
            at += len(x) + len(gap)
            report.append((name, len(x) / SR * 1000, loud(x), 20 * np.log10(np.abs(x).max()), int(np.argmax(np.abs(x) > np.abs(x).max() * 0.5)) / SR * 1000))
    every = np.concatenate(parts)
    if os.environ.get('REPORT'):
        for r in report:
            print('%-20s %5d ms  loud %6.1f  peak %5.1f  half at %5.1f ms' % r)
        np.save(os.environ['REPORT'], every)
        json.dump(where, open(os.environ['REPORT'] + '.json', 'w'))
    if only:
        return
    os.makedirs(OUT, exist_ok=True)
    subprocess.run([studio.FF, '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '5', '-map_metadata', '-1', os.path.join(OUT, 'game.ogg')], input=every.astype(np.float32).tobytes(), check=True)
    with open(os.path.join(HERE, '..', 'client', 'src', 'core', 'sound-map.ts'), 'w', newline='\n') as f:
        f.write('/** Where every sound is in /assets/sounds/game.ogg: [start, length] in seconds for each take. Written by tools/make_sounds.py. */\n')
        f.write('const S = (...takes: [number, number][]) => takes;\nexport const SOUNDS = {\n')
        for k, l in where.items():
            f.write(f"  '{k}': S({', '.join(f'[{a}, {b}]' for a, b in l)}),\n")
        f.write('};\n')
    json.dump(used, open(os.path.join(HERE, 'sound', 'sources.json'), 'w', newline='\n'), indent=1)
    print(len(where), 'sounds,', len(report), 'takes,', round(at / SR, 1), 's,', os.path.getsize(os.path.join(OUT, 'game.ogg')) // 1024, 'KB')


main()
