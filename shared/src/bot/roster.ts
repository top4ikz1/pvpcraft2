/**
 * The named bots (spec sections 34 and 35): twelve, three of each personality at different levels, each with a
 * favourite kit and arena, a skin, a difficulty and short chat lines. Names and lines are original.
 *
 * Rules the lines keep (section 34): friendly, not repetitive (see LinePicker), never pretending to be a person
 * (HONEST is the answer whenever anyone asks), never pressing anyone to keep playing. Every bot always carries the
 * BOT tag wherever its name is shown.
 */
import { KITS, type KitId } from '../config/game.ts';
import type { BotStyle } from './bot.ts';
import { rng } from '../util/rng.ts';

/** When a bot says something. */
export type LineKind = 'hello' | 'roundWon' | 'roundLost' | 'matchWon' | 'matchLost' | 'combo' | 'low';

export interface NamedBot {
  id: string;
  name: string;
  style: Exclude<BotStyle, 'plain'>;
  /** 0 Easy, 1 Normal, 2 Hard, 3 Expert (BOT_LEVELS). */
  level: number;
  kit: KitId;
  map: string;
  skin: string;
  /** Its weapon look, trail, hit particles and kill effect, like a player's (cosmetics/gear.ts); free items only. */
  gear?: string;
  /** How it plays, in one line. */
  blurb: string;
  lines: Record<LineKind, string[]>;
}

export const STYLE_NAMES: Record<NamedBot['style'], string> = {
  rusher: 'Reckless rusher',
  defender: 'Patient defender',
  trickster: 'Trickster',
  coach: 'Coach',
};

/** What any bot answers when asked whether it is a person (for chat, stage 5). */
export const HONEST = "I'm a bot. The BOT tag stays on me everywhere.";

/** A bot by its id. */
export const rosterBot = (id: string): NamedBot | undefined => ROSTER.find((b) => b.id === id);
/** `n` different bots about as good as `level`, none of `taken`: each plays at its own level, so a few are a step above or below. */
export function pickBots(n: number, level: number, seed: number, taken: readonly string[] = []): NamedBot[] {
  const r = rng(seed * 7919 + 13), free = ROSTER.filter((b) => !taken.includes(b.id));
  const list = free.map((b) => ({ b, v: Math.abs(b.level - level) + r() * 1.3 })).sort((x, y) => x.v - y.v).map((x) => x.b);
  return Array.from({ length: Math.min(n, list.length) }, (_, i) => list[i]!);
}

export const ROSTER: NamedBot[] = [
  // ------------------------------------------------------------------ Easy
  {
    id: 'bramble', name: 'Bramble', style: 'rusher', level: 0, kit: 'sword', map: 'kickoff', skin: 's2', gear: 'g1.leather.plain.leaf.sparks.leaves.flex..lime',
    blurb: 'Runs straight at you swinging. Step aside and hit back.',
    lines: {
      hello: ['Here I come!', 'Ready? I am charging in.'],
      roundWon: ['Ha, it worked this time!', 'Charge!'],
      roundLost: ['Ouch. Ran right into that.', 'Okay, maybe slower next time.'],
      matchWon: ['I won! Good game.', 'Good game, that was fun.'],
      matchLost: ['Good game! You read me well.', 'Well played. Rushing has its limits.'],
      combo: ['Whoa, nice combo.', 'That chain of hits was clean.'],
      low: ['Uh oh, low health.'],
    },
  },
  {
    id: 'oakshield', name: 'Oakshield', style: 'defender', level: 0, kit: 'axe_shield', map: 'stonewatch', skin: 's4', gear: 'g1.standard.oak.none.puff.smoke.salute..white',
    blurb: 'Hides behind a shield. An axe hit knocks it out for a while.',
    lines: {
      hello: ['Slow and careful. Good luck.', 'Let us see how this goes. Good luck.'],
      roundWon: ['Slow and steady.', 'Patience paid off.'],
      roundLost: ['You found a gap.', 'Fair hit.'],
      matchWon: ['Good game. Thanks for the duel.', 'That was close. Good game.'],
      matchLost: ['Good game. You found the openings.', 'Well played, you broke through.'],
      combo: ['Nice combo.', 'Good chain of hits.'],
      low: ['Holding on here.'],
    },
  },
  {
    id: 'maple', name: 'Coach Maple', style: 'coach', level: 0, kit: 'sword', map: 'harvest_field', skin: 's7', gear: 'g1.standard.plain.clean.sparks.burst.bow..white',
    blurb: 'Easy practice partner. Backs off after your mistakes, gives a tip at the end.',
    lines: {
      hello: ['Hi! Take your time, this is practice.', 'Hello! Let us practise some timing.'],
      roundWon: ['Wait for the full charge before you click.', 'Try sprinting into your first hit.'],
      roundLost: ['Nice round! That is the timing.', 'Well done, that worked.'],
      matchWon: ['Good game. I left you a tip.', 'Good practice. My tip is next.'],
      matchLost: ['You beat me! Great progress.', 'Well played. My tip is next.'],
      combo: ['Great combo!', 'That is how you chain hits.'],
      low: ['You have me low. Finish it!'],
    },
  },
  // ------------------------------------------------------------------ Normal
  {
    id: 'torrent', name: 'Torrent', style: 'rusher', level: 1, kit: 'trident', map: 'krakens_cove', skin: 's3', gear: 'g1.ocean.plain.frost.shards.shatter.raise..sky',
    blurb: 'Throws its trident, flies in behind it and keeps swinging. Overextends when it is winning.',
    lines: {
      hello: ['No waiting around. Let us go.', 'Ready when you are.'],
      roundWon: ['Full speed!', 'Pressure works.'],
      roundLost: ['Too fast for my own good.', 'Okay, you punished that.'],
      matchWon: ['Good game. Fast and fun.', 'That was a quick one. Good game.'],
      matchLost: ['Good game, you stayed calm.', 'Well played. I overdid it.'],
      combo: ['Nice combo there.', 'You chained those well.'],
      low: ['Running on fumes!'],
    },
  },
  {
    id: 'jinx', name: 'Jinx', style: 'trickster', level: 1, kit: 'fireball', map: 'sugar_rush', skin: 's6', gear: 'g1.crimson.checker.spark.stars.firework.lean..rose',
    blurb: 'Feints, odd strafes and a fireball when you least want one. Sometimes swings at nothing.',
    lines: {
      hello: ['Watch closely.', 'Now you see me...'],
      roundWon: ['Surprise!', 'Did not see that coming?'],
      roundLost: ['My trick backfired.', 'You saw through that one.'],
      matchWon: ['Good game. Tricks worked today.', 'Good game, that was fun.'],
      matchLost: ['Good game, you were not fooled.', 'Well played, trick spotter.'],
      combo: ['That combo was slick.', 'Nice chain of hits.'],
      low: ['Time for a new trick.'],
    },
  },
  {
    id: 'rowan', name: 'Coach Rowan', style: 'coach', level: 1, kit: 'smp', map: 'petal_garden', skin: 's8', gear: 'g1.leather.plain.clean.puff.leaves.salute..white',
    blurb: 'Steady practice partner. Eases off after your mistakes, gives a tip at the end.',
    lines: {
      hello: ['Hi! Let us work on your fights.', 'Hello. Play your game, I will watch.'],
      roundWon: ['Strafe sideways when you get hit twice.', 'Space out your clicks: wait for the charge.'],
      roundLost: ['Good round. Your spacing was right.', 'Nice, that was well timed.'],
      matchWon: ['Good game. I have a tip for you.', 'Good session. My tip is next.'],
      matchLost: ['You won. Good work!', 'Well played. I still have a tip for you.'],
      combo: ['Good combo!', 'Great rhythm on those hits.'],
      low: ['You have the upper hand now.'],
    },
  },
  // ------------------------------------------------------------------ Hard
  {
    id: 'bastion', name: 'Bastion', style: 'defender', level: 2, kit: 'mace_spear', map: 'grand_chess', skin: 's5', gear: 'g1.engraved.border.ink.puff.smoke.raise..white',
    blurb: 'Keeps you at spear length, waits for the full charge, counters.',
    lines: {
      hello: ['Keep your distance. I will keep mine.', 'Good luck. Spacing is everything.'],
      roundWon: ['Patience pays.', 'Right at the edge of reach.'],
      roundLost: ['You got inside. Well done.', 'Good timing on that.'],
      matchWon: ['Good game. Spacing decided it.', 'Good game, thanks.'],
      matchLost: ['Good game. You closed the gap well.', 'Well played. My spacing slipped.'],
      combo: ['Clean combo.', 'Well chained.'],
      low: ['Careful now.'],
    },
  },
  {
    id: 'mirage', name: 'Mirage', style: 'trickster', level: 2, kit: 'crystal', map: 'crystal_cavern', skin: 's8', gear: 'g1.ivory.halves.ink.pixels.lightning.lean..violet',
    blurb: 'Hard to pin down: feints, strafes the odd way, tricks with items.',
    lines: {
      hello: ['Catch me if you can.', 'Good luck finding me.'],
      roundWon: ['Over here!', 'Wrong way!'],
      roundLost: ['You caught me.', 'Found me. Nice.'],
      matchWon: ['Good game. Keep your eyes open.', 'Good game, that was fun to dodge.'],
      matchLost: ['Good game, sharp eyes.', 'Well played, you kept up.'],
      combo: ['That combo was tidy.', 'Nice chain.'],
      low: ['Fading fast...'],
    },
  },
  {
    id: 'juniper', name: 'Coach Juniper', style: 'coach', level: 2, kit: 'axe_shield', map: 'frost_fair', skin: 's2', gear: 'g1.standard.cross.clean.sparks.burst.bow..white',
    blurb: 'Tough practice partner. Eases off after your mistakes, gives a tip at the end.',
    lines: {
      hello: ['Hi. This one will be a real test.', 'Hello. Show me your best.'],
      roundWon: ['Strafe sideways after you take a hit.', 'Swing only when your charge is full.'],
      roundLost: ['Very good. That was the right read.', 'Strong round.'],
      matchWon: ['Good game. One tip coming up.', 'Good fight. My tip is next.'],
      matchLost: ['You won! That is real progress.', 'Well played. My tip is next.'],
      combo: ['Excellent combo!', 'Great follow-up hits.'],
      low: ['Keep the pressure on.'],
    },
  },
  // ------------------------------------------------------------------ Expert
  {
    id: 'redcomet', name: 'Red Comet', style: 'rusher', level: 3, kit: 'speed', map: 'moonfall', skin: 's3', gear: 'g1.crimson.stripes.ember.sparks.firework.raise..coral',
    blurb: 'Fast, aggressive, sprint resets every hit. Punish its overreach.',
    lines: {
      hello: ['Let us make it quick. Good luck.', 'Full speed today.'],
      roundWon: ['Too fast?', 'Straight through.'],
      roundLost: ['You stopped the comet.', 'Good counter.'],
      matchWon: ['Good game. Fast one.', 'Good game, thanks for keeping up.'],
      matchLost: ['Good game. You handled the speed.', 'Well played, really.'],
      combo: ['Strong combo.', 'That chain was sharp.'],
      low: ['Burning out!'],
    },
  },
  {
    id: 'ironwall', name: 'Ironwall', style: 'defender', level: 3, kit: 'axe_shield', map: 'colosseum', skin: 's5', gear: 'g1.engraved.cross.clean.shards.shatter.salute..white',
    blurb: 'Shield nearly always up, counters every opening. Bring an axe.',
    lines: {
      hello: ['The wall is up. Good luck.', 'Let us see if you get through.'],
      roundWon: ['The wall holds.', 'Patience.'],
      roundLost: ['A crack in the wall.', 'Well broken.'],
      matchWon: ['Good game. Solid fight.', 'Good game, thanks.'],
      matchLost: ['Good game. You broke the wall.', 'Well played. Great pressure.'],
      combo: ['Impressive combo.', 'Clean hits.'],
      low: ['Barely standing.'],
    },
  },
  {
    id: 'featherfall', name: 'Featherfall', style: 'trickster', level: 3, kit: 'mace_spear', map: 'pinball', skin: 's6', gear: 'g1.ocean.halves.frost.petals.leaves.flex..sky',
    blurb: 'Mace jumper: launches with wind charges and smashes from above.',
    lines: {
      hello: ['Good luck. I like the high ground.', 'Hello! Mind the jumps.'],
      roundWon: ['From above!', 'Gravity helps.'],
      roundLost: ['Grounded.', 'You caught me landing.'],
      matchWon: ['Good game. The jumps worked today.', 'Good game, thanks.'],
      matchLost: ['Good game. You timed my landings.', 'Well played, nice dodging.'],
      combo: ['Great combo.', 'Smooth hits.'],
      low: ['Coming down hard...'],
    },
  },
];

export function botById(id: unknown): NamedBot | null {
  return ROSTER.find((b) => b.id === id) ?? null;
}

export function botsAtLevel(level: number): NamedBot[] {
  return ROSTER.filter((b) => b.level === level);
}

/**
 * Picks lines so the same one does not come back until the others of its kind have been said, at most one line
 * every few seconds, and not after every event (so the bot does not chatter).
 */
export class LinePicker {
  private used = new Map<LineKind, Set<number>>();
  private lastAt = -1e9;
  constructor(private readonly bot: NamedBot, private readonly random: () => number = Math.random) {}

  /** A line for `kind`, or null when the bot stays quiet this time (`force`: always say one). `nowMs` is any clock in ms. */
  pick(kind: LineKind, nowMs: number, chance = 1, force = false): string | null {
    if (!force && (nowMs - this.lastAt < 5000 || this.random() >= chance)) return null;
    const all = this.bot.lines[kind];
    if (!all.length) return null;
    let seen = this.used.get(kind);
    if (!seen || seen.size >= all.length) {
      seen = new Set();
      this.used.set(kind, seen);
    }
    const left = all.map((_, i) => i).filter((i) => !seen.has(i));
    const i = left[Math.floor(this.random() * left.length)]!;
    seen.add(i);
    this.lastAt = nowMs;
    return all[i]!;
  }
}

/** What the coach looks at after the fight: the player's own numbers (Duel stats) and the coach's. */
export interface TipStats {
  swings: number;
  hits: number;
  crits: number;
  sprintHits: number;
  longestCombo: number;
  blocked: number;
}

/**
 * The coach's one concrete tip after the fight (section 35), from what happened in it: the first rule that fits.
 * Every number in the tip is the player's own.
 */
export function coachTip(me: TipStats, coach: TipStats, kit: KitId): string {
  const acc = me.swings ? me.hits / me.swings : 0;
  if (me.swings >= 8 && acc < 0.5) {
    return `You landed ${me.hits} of ${me.swings} swings. Click only when your crosshair is on me: a swing at the air stops your next swing for half a second.`;
  }
  if (coach.longestCombo >= 3) {
    return `I landed ${coach.longestCombo} hits in a row on you once. After two hits, strafe sideways out of my line instead of backing straight off.`;
  }
  if (KITS[kit].push) return 'Keep the middle of the ring behind you: then every push sends me towards the edge, and mine only sends you to the other half.';
  if (kit === 'axe_shield' && me.blocked === 0) {
    return 'You never blocked a hit. Hold right mouse to raise the shield while your weapon recharges, and lower it to swing.';
  }
  if (me.hits >= 5 && me.sprintHits / me.hits < 0.3 && kit !== 'mace_spear') {
    return `Only ${me.sprintHits} of your ${me.hits} hits were sprint hits. Sprint into the first hit of each exchange for extra knockback.`;
  }
  if (me.hits >= 5 && me.crits === 0 && kit !== 'mace_spear') {
    return 'No critical hits this time. Jump, then hit on the way down for 50% more damage.';
  }
  if (me.longestCombo < 3 && me.hits >= 5) {
    return `Your longest run of hits was ${me.longestCombo}. After a hit, release W for a moment (a W-tap) so your next hit knocks me back again.`;
  }
  return `Good fight: you landed ${Math.round(acc * 100)}% of your swings and a run of ${me.longestCombo} hits. Keep the same rhythm.`;
}
