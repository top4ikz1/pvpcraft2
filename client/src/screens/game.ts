/**
 * The match screen (sections 5 to 10, 13, 14, 20, 23, 24, 41): first-person view with both hands, the others as
 * blocky characters holding their items, the HUD, hit and item feedback and sound, arrows, wind charges and crystals
 * in the world, and blocks and water that players place. Runs online matches, bot duels, warm-up while queued and
 * offline training in any kit on any arena, and team fights and last one standing with up to twelve players: who is
 * knocked out there follows a team mate (or whoever is left) until the round is over. Esc opens the pause menu (Resume, Settings, Controls, Leave);
 * online matches keep running behind it.
 */
import { kitLine } from '../game/inventory.ts';
import { showOwnKit } from '../game/kit-art.ts';
import { bigPicture } from '../game/map-info.ts';
import { matchCard, pauseSide } from './pause-card.ts';
import { crumbOf, stepOn, surfaceOf, swingOf } from '../game/surface.ts';
import * as THREE from 'three';
import { h, btn, clear, botTag, kbd, fmtTime, headImg, icon } from '../core/dom.ts';
import { register, nav, popup, confirmBox, toast } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account } from '../core/account.ts';
import { lessonReward } from './unlock-show.ts';
import type { Progress } from '../../../shared/src/cosmetics/goals.ts';
import { settings, keyName } from '../core/settings.ts';
import { sound, type SoundName } from '../core/sound.ts';
import { note } from '../core/errors.ts';
import { engine } from '../game/engine.ts';
import { stopMenuWorld } from '../game/menu-scene.ts';
import { loading } from '../core/loading.ts';
import { PlayerModel } from '../game/player-model.ts';
import { ViewModel } from '../game/view-model.ts';
import { Effects } from '../game/effects.ts';
import { cleanGearCode, effectLook, gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { accentHex } from '../core/theme.ts';
import { fxProfile } from '../game/fx-pack.ts';
import { Recorder, playFinalKill, type Snap } from '../game/replay.ts';
import { EMOTE_SECONDS } from '../game/poses.ts';
import { orderOf } from '../core/custom.ts';
import { cosItem, emoteVerb, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { Props } from '../game/props.ts';
import { Hud } from '../game/hud.ts';
import { CrowdHud } from '../game/crowd-hud.ts';
import { GoalHud } from '../game/goal-hud.ts';
import { ShopPanel } from '../game/shop-panel.ts';
import { TEAM_HEX, cloth, teamName } from '../game/teams.ts';
import { LANDS, kitFx } from '../game/kit-fx.ts';
import { ArenaExtras } from '../game/arena-extras.ts';
import { Chase } from '../game/chase.ts';
import { Input } from '../game/input.ts';
import { ModTools } from '../game/mod-tools.ts';
import { ModMenu } from './mod-menu.ts';
import { LocalHost, OnlineHost, holdMatch, rememberMatch, type Host, type Pose, type Table, type Who } from '../game/hosts.ts';
import { Coach, coachMap, TUTORIAL_KIT, TUTORIAL_TITLES, best, lessonById, type CoachResult } from '../game/coach.ts';
import { Tips } from '../game/tips.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { lobby } from '../net/lobby.ts';
import { gameParams, queue } from '../net/queue.ts';
import { social } from '../net/social.ts';
import { holdNotes, noteKey } from '../core/notify.ts';
import { DuelChat } from './duel-chat.ts';
import { ruleWords } from './duel-setup.ts';
import { settingsPanel } from './settings.ts';
import { skinButton } from './skin-report.ts';
import { crest, rankedTag, tierName } from '../game/tier-art.ts';
import { progress } from '../net/progress.ts';
import type { Gains } from '../../../shared/src/progress/engine.ts';
import { bossById } from '../../../shared/src/progress/events.ts';
import { tierFor } from '../../../shared/src/progress/ranks.ts';
import { charge, type DuelEvent, type DuelInput, type PlayerState, type RoundRecap } from '../../../shared/src/sim/duel.ts';
import { bowPower } from '../../../shared/src/sim/control.ts';
import { mainItem, offItem } from '../../../shared/src/sim/state.ts';
import { boxAt, eyeHeight, lookVector } from '../../../shared/src/sim/physics.ts';
import { rayBox, rayBlock } from '../../../shared/src/sim/ray.ts';
import { PICKUPS } from '../../../shared/src/config/modes.ts';
import { BODY, BOT_LEVELS, BOW, ITEMS, KITS, SHIELD, isKit, weaponStats, type ItemId, type KitId, type UseKind } from '../../../shared/src/config/game.ts';
import { ARENAS, HOME_MAP, MAPS, mapsFor, customMaps } from '../../../shared/src/world/maps.ts';
import { frictionOf } from '../../../shared/src/world/world.ts';
import { EMOTE_GAP_MS, type MatchResult } from '../../../shared/src/net/protocol.ts';
import { REACTIONS, REACTION_GAP_MS, cleanRules, type DuelRules, countsFor } from '../../../shared/src/social/social.ts';
import { MODES, cleanShape, isMode, kitsFor, mvpPoints, type Shape } from '../../../shared/src/config/modes.ts';
import { PEARL } from '../../../shared/src/config/bedwars.ts';
import { LinePicker, botById, botsAtLevel, pickBots, type LineKind, type NamedBot } from '../../../shared/src/bot/roster.ts';
import { BotTalk } from '../../../shared/src/bot/talk.ts';

/** The tutorial and the lessons (section 12) run in training too, with their own panel and end card. */
type GameMode = ResultData['kind'] | 'tutorial' | 'lesson';

/** `id`: the event or the boss; `rung`: 1 to 12 on the bot ladder. */
export interface Special { kind: 'daily' | 'boss' | 'ladder'; id?: string; rung?: number }

export interface RoundRow { winner: number; secs: number; hpLeft: number }

/** What the result screen gets. */
export interface ResultData {
  kind: 'online' | 'bot' | 'warmup' | 'training';
  me: number;
  /** The side that won, and rounds won by side; in a duel a side is a player. */
  winner: number;
  score: number[];
  who: Who[];
  /** A match of more than two (stage 6). */
  table?: Table;
  /** Which place each side came in (matches with a goal). */
  places?: number[];
  /** I was out for good and left before it was over. */
  early?: boolean;
  stats: MatchResult['stats'];
  rounds: RoundRow[];
  durationS: number;
  forfeit: boolean;
  level?: number;
  /** The named bot played (section 35), for its record and the coach's tip. */
  botId?: string;
  matchId?: string;
  region?: string;
  /** It moved tiers. */
  ranked?: boolean;
  /** Played as today's event, against the boss of the week, or on the bot ladder. */
  special?: Special;
  kit: KitId;
  map: string;
  /** A challenge or a custom lobby's duel: its rules, and the lobby's code. */
  rules?: DuelRules;
  code?: string;
  /** The owner's tools were used: it counts for nobody's record. */
  modded?: boolean;
  /** The map the owner picked for the next duel (mod menu). */
  next?: string | undefined;
  /** Your record when the duel started: the result shows how far each goal moved. */
  before?: Progress;
}

/** The named bot for a bot duel: the one asked for, else any of the level's (section 35). */
function pickBot(want: unknown, level: number): NamedBot {
  const asked = botById(want);
  if (asked) return asked;
  const pool = botsAtLevel(level);
  return pool[Math.floor(Math.random() * pool.length)] ?? botsAtLevel(1)[0]!;
}

/**
 * The map for a duel on this computer: the one asked for (any arena), else a favorite, else any arena at random
 * (section 16).
 */
export function localMap(want: unknown, all: readonly string[] = ARENAS): string {
  if (typeof want === 'string' && all.includes(want)) return want;
  const favs = settings.s.favMaps.filter((m) => all.includes(m));
  const pool = favs.length ? favs : all;
  return pool[Math.floor(Math.random() * pool.length)]!;
}

const D = Math.PI / 180;

/** The quick reactions on the wheel, between the emotes: top right, bottom right, bottom left, top left. */
const QUICK = ['gg', 'nice', 'close', 'glhf'].map((id) => REACTIONS.find((r) => r.id === id)!);

/** The mode's name on the loading screen. */
const MODE_NAMES: Record<GameMode, string> = {
  online: 'Online duel', bot: 'Bot duel', warmup: 'Warm-up', training: 'Training', tutorial: 'Tutorial', lesson: 'Lesson',
};

/** Another player as this screen draws them. */
interface Body {
  i: number;
  model: PlayerModel;
  skin: string;
  walk: number;
  next: number;
  last: { x: number; y: number; z: number };
  use: { using: UseKind; ticks: number };
  /** Their emote while it plays (section 21). */
  act: { id: string; at: number } | null;
}

/** Keys may answer a corner card right now (the game has the mouse, and nothing is being written). */
let noteOk = (): boolean => false;

register({
  id: 'game', title: 'Duel', layout: 'full',
  render(ctx) {
    const p = ctx.params;
    const mode = (p['mode'] as GameMode) ?? 'bot';
    const startProgress = { ...account.progress };
    const level = Math.max(0, Math.min(3, Number(p['level'] ?? settings.s.botLevel) || 0));
    const learning = mode === 'tutorial' || mode === 'lesson';
    const lesson = mode === 'lesson' ? lessonById(p['lesson']) : null;
    if (mode === 'lesson' && !lesson) {
      nav.reset('home');
      nav.go('play');
      return;
    }
    if (mode !== 'training' && !learning && !account.user) {
      nav.reset('login');
      return;
    }
    const root = ctx.root;
    root.classList.add('game');
    // As the server shows it to others: a rare item not earned is the default.
    const myGear = cleanGearCode(settings.s.gear, account.earned);
    const me: Who = account.user
      ? { nick: account.user.nick, username: account.user.username, skin: account.skin, gear: myGear, bot: false, connected: true, ...(account.user.t ? { t: account.user.t } : {}) }
      : { nick: 'You', username: 'you', skin: settings.s.skin || 's1', gear: myGear, bot: false, connected: true };

    if (!engine.init()) {
      root.append(h('div', { class: 'gcard card' }, h('h2', null, '3D graphics are off in this browser'),
        h('p', { class: 'muted' }, 'This browser could not start WebGL, so the duel cannot be drawn. Turn on hardware acceleration in the browser settings, or try another browser.'),
        btn('Back', { onClick: () => nav.back() })));
      return;
    }
    stopMenuWorld();
    engine.showWorld = true;

    // ------------------------------------------------------------------ host
    const crowdMode = isMode(p['crowd']) && p['crowd'] !== 'duel' ? p['crowd'] : null, table = p['table'] as Table | undefined;
    /** Flags or beds: one long match in which you come back. */
    const goal = MODES[crowdMode ?? table?.mode ?? 'duel'].goal ?? null;
    const own = p['rules'] ? cleanRules(p['rules']) : null;
    showOwnKit(own?.own);
    const kit: KitId = goal === 'bed' ? 'bed' : p['kit'] === 'custom' && own?.own ? 'custom' : lesson ? lesson.kit : mode === 'tutorial' ? TUTORIAL_KIT
      : ((k: KitId) => (kitsFor(crowdMode ?? table?.mode ?? 'duel').includes(k) ? k : 'sword'))(isKit(p['kit']) ? p['kit'] : mode === 'warmup' ? (settings.s.queueKits.find(isKit) ?? settings.s.lastKit) : settings.s.lastKit);
    /** Today's event, the boss of the week, or a rung of the bot ladder (screens/events.ts). */
    const special = mode === 'bot' ? (p['special'] as Special | undefined) : undefined, boss = special?.kind === 'boss' ? bossById(special.id) : null;
    let host: Host, forFun = false;
    let coach: Coach | null = null;
    // More than two: with bots on this computer (`crowd`), or on the server (`table`).
    if (mode === 'online') {
      const opp = p['opponent'] as { nick?: string; username?: string; skin?: string; gear?: string; t?: string } | undefined;
      const seats = Array.isArray(p['players']) ? (p['players'] as Partial<Who>[]) : null;
      const who: Who[] = table && seats ? seats.map((x, i) => (i === p['you'] ? me : { nick: x.nick ?? 'Player', username: x.username ?? '', skin: x.skin ?? 's1', gear: x.gear ?? '', bot: !!x.bot, connected: !!x.bot, ...(x.t ? { t: x.t } : {}) })) : [me, { nick: opp?.nick ?? 'Opponent', username: opp?.username ?? '', skin: opp?.skin ?? 's1', gear: opp?.gear ?? '', bot: false, connected: true, ...(opp?.t ? { t: opp.t } : {}) }];
      const map = typeof p['map'] === 'string' && MAPS[p['map']] ? p['map'] : HOME_MAP;
      const custom = p['rules'] ? { rules: cleanRules(p['rules']), code: String(p['code'] ?? '') } : {};
      host = new OnlineHost(String(p['matchId']), String(p['region'] ?? ''), who, map, kit, { ...custom, ...(p['ranked'] ? { ranked: true } : {}), ...(table && seats ? { table, me: Number(p['you'] ?? 0) } : {}) });
      rememberMatch({ matchId: String(p['matchId']), region: String(p['region'] ?? ''), opponent: opp ?? null, map, kit, ...custom, ...(p['ranked'] ? { ranked: true } : {}), ...(table && seats ? { table, players: who, you: Number(p['you'] ?? 0) } : {}) });
    } else if (learning) {
      const local = new LocalHost('training', lesson ? lesson.level : 0, me, kit, coachMap(kit));
      host = local;
      coach = new Coach(local, lesson);
      coach.begin();
      host.paused = true;
    } else if (crowdMode) {
      // The same bots again for a rematch, else new ones about as good as the level.
      const m = MODES[crowdMode], again = (Array.isArray(p['bots']) ? p['bots'] : []).flatMap((id) => botById(id) ?? []);
      const shape: Shape | null = goal ? cleanShape(crowdMode, p['shape']) : null;
      const n = (shape ? shape.teams * shape.per : Math.max(m.min, Math.min(m.max, Number(p['size']) || (crowdMode === 'last' ? 8 : m.max)))) - 1;
      host = new LocalHost('bot', level, me, kit, localMap(p['map'] ?? 'random', own ? customMaps(crowdMode) : mapsFor(crowdMode, kit)), null, { mode: crowdMode, bots: again.length === n ? again : pickBots(n, level, Date.now() & 0xffffff), versus: p['versus'] === true && !!account.user?.owner, ...(shape ? { teams: shape.teams } : {}) }, own ?? undefined);
      if (p['tools']) host.duel.modded = true; // the owner's own match: it counts for nothing
      host.paused = true;
    } else {
      host = new LocalHost(mode as 'bot' | 'warmup' | 'training', mode === 'warmup' ? 0 : level, me, kit, localMap(p['map'] ?? (mode === 'bot' ? settings.s.botMap : 'random'), own ? customMaps('duel') : mapsFor('duel', kit)), boss ?? (mode === 'bot' || p['offline'] || botById(p['bot']) ? pickBot(p['bot'], level) : null), undefined, own ?? undefined, boss ?? undefined);
      // Other rules than the game's: it is for fun, like a match with the owner's tools.
      if (own && !countsFor(own)) forFun = true;
      host.paused = true; // until the first click
    }
    const online = host instanceof OnlineHost ? host : null;
    /** The sky these rules want, for everybody; else as the arena has it. */
    const sky = () => engine.forceTime(host.duel.rules.sky === 'own' ? null : host.duel.rules.sky);
    sky();
    ctx.cleanup(() => engine.forceTime(null));
    /** Both players side by side on the loading screen, with their tiers in this kit. */
    const faceOff = () => {
      const one = (w: Who, cls: string) => { const t = tierFor(w.t, kit); return h('div', { class: `ldp ${cls}` }, headImg(w.skin, 0, 'hh'), h('div', null, h('b', null, w.nick), t >= 0 || online?.ranked ? h('span', null, crest(t, 18), t >= 0 ? tierName(t) : 'In placement') : h('span', null, w === me ? 'You' : boss ? boss.title : `@${w.username}`))); };
      return h('div', { class: 'ldvs' }, one(host.who[host.me]!, 'me'), h('i', null, 'VS'), one(host.who[host.opp]!, 'them'));
    };
    /** "First to 3 rounds", and what else is different in a custom duel. */
    const firstTo = () => (goal === 'bed' ? 'Last team standing' : `First to ${host.duel.rules.firstTo} ${goal ? 'flag' : 'round'}${host.duel.rules.firstTo > 1 ? 's' : ''}`);
    const extraRules = () => ruleWords({ ...host.duel.rules, firstTo: 3 }).map((w) => w.toLowerCase());
    // Training shows the bow's draw meter and arc (section 8); the tutorial and lessons are training too.
    const training = mode === 'training' || learning;
    // The loading screen (owner 2026-12-15) covers building the arena and, online, joining the duel; it fades once
    // the first picture of the match is ready, instead of a black screen or a freeze.
    loading.show({ map: host.duel.map.id, versus: (online || boss) && !host.crowd ? faceOff() : null, mode: special ? (special.kind === 'daily' ? "Today's event" : special.kind === 'boss' ? 'Boss of the week' : `Bot ladder, rung ${special.rung}`) : online?.ranked ? `Ranked ${host.crowd ? MODES[host.duel.mode].name : 'duel'}` : host.crowd ? MODES[host.duel.mode].name : lesson ? lesson.title : p['rules'] ? 'Custom duel' : MODE_NAMES[mode], kit, tone: mode === 'bot' ? 'bt' : learning ? 'tr' : 'qd', ...(goal === 'flag' ? { tips: ['flag', 'pad'] } : {}) });
    engine.covered = true;
    let built = false;
    // The duel's own world is the one drawn, so placed blocks and water show (and a rejoin can swap it).
    const showWorld = (again = false) => {
      if (again === true) engine.dropMap(); // the same arena, whole again after it had sunk
      const first = !built;
      void engine.setMap(host.duel.map.id, host.duel.map, first ? (f) => loading.progress(f * 0.6, 'Building the arena') : undefined, host.duel.goal?.bases)
        .then(async () => {
          if (!first || ctx.gone) return;
          const end = online ? 0.84 : 0.99;
          await engine.warm((f) => loading.progress(0.6 + f * (end - 0.6), 'Preparing the arena'));
          if (ctx.gone) return;
          built = true;
          if (online?.state === 'connecting') loading.progress(0.85, 'Joining the duel');
        });
    };
    /** "duel" or "match", for the words on the cards. */
    const word = host.crowd ? 'match' : 'duel';
    host.onSink = (cells) => sunk(cells);
    host.onWorld = () => { sky(); showWorld(); };
    showWorld();

    // ------------------------------------------------------------------ scene pieces
    const layer = h('div', { class: 'glayer' });
    root.append(layer);
    const hud = new Hud(root, host, !!online);
    const crowd = host.crowd ? new CrowdHud(hud.root, host) : null, extras = host.crowd || host.duel.ring || host.duel.withPickups ? new ArenaExtras() : null, ringHud = !host.crowd && host.duel.ring ? new CrowdHud(hud.root, host, false, true) : null, chase = new Chase();
    const myTeam = () => host.duel.sides[host.me]!;
    const ghud = goal ? new GoalHud(hud.root, hud.partEl('score'), host) : null;
    const fx = new Effects(layer);
    if (boss) hud.setBoss(boss.name, boss.color);
    const vm = new ViewModel(me.skin);
    const removeView = engine.addView({ scene: vm.scene, camera: vm.camera, el: root });
    /** Everybody else, by seat. */
    const bodies: Body[] = [];
    const bodyOf = (i: number) => bodies.find((b) => b.i === i);
    /** One body for every other player, with the skin they have now (a bot can take somebody's place). */
    const syncBodies = () => {
      const seats = host.who.flatMap((_, i) => (i === host.me ? [] : [i]));
      while (bodies.length > seats.length) dropBody(bodies.pop()!);
      seats.forEach((i, k) => {
        const skin = host.who[i]!.skin, b = bodies[k];
        b?.model.setTeam(host.duel.sides[i]!, !!goal);
        if (!b) {
          const model = new PlayerModel(skin, null, false, true);
          model.setTeam(host.duel.sides[i]!, !!goal);
          engine.dynamic.add(model.root, model.shadow);
          bodies.push({ i, model, skin, walk: 0, next: 1, last: { x: 0, y: 0, z: 0 }, use: { using: 'none', ticks: 0 }, act: null });
          return;
        }
        b.i = i;
        if (b.skin === skin) return;
        b.skin = skin;
        b.model.setSkin(skin);
      });
    };
    const dropBody = (b: Body) => {
      engine.dynamic.remove(b.model.root, b.model.shadow);
      b.model.dispose();
    };
    syncBodies();
    const props = new Props(fx);
    // The bow's arrow arc (training only, section 8).
    const arcGeo = new THREE.BufferGeometry();
    const arcPos = new Float32Array(64 * 3);
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPos, 3));
    const arc = new THREE.Line(arcGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.85, depthTest: true }));
    arc.frustumCulled = false;
    arc.visible = false;
    engine.dynamic.add(arc);
    const ringM = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.66, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5fe8c8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    ringM.visible = false;
    engine.dynamic.add(ringM);
    // The pearl's line is made of dots: it starts at your hand, where a thin line could not be seen end on.
    const dots = new THREE.Points(arcGeo, new THREE.PointsMaterial({ color: 0x5fe8c8, size: 10, sizeAttenuation: false, transparent: true, opacity: 0.95 }));
    dots.frustumCulled = false;
    dots.visible = false;
    engine.dynamic.add(dots);
    ctx.cleanup(settings.on((_, ch) => { if (ch.includes('hiddenSkins') || ch.includes('showCustomSkins')) for (const b of bodies) b.model.redrawSkin(); }));
    // The last seconds as drawn, for the final-kill replay (section 21). Drawing only: the duel never sees it.
    const rec = new Recorder();
    let cinema = false;
    let finalState: 'none' | 'running' | 'done' = 'none';
    /** When I last emoted (one per EMOTE_GAP_MS). */
    let lastEmote = 0;
    let afterFinal: (() => void) | null = null;
    let finalScene: { skip: () => void } | null = null;
    // Tips as you play (section 12), never in the tutorial or a lesson; their panel says what to do instead.
    const tips = new Tips(hud.root, kit, !learning && (!host.crowd || !!goal));
    let lastSwingCharge = 1, lastTarget = -1;
    let coachEnd: CoachResult | null = null;
    if (coach) {
      coach.mount(hud.root);
      coach.onWho = () => {
        hud.setWho(host.who);
        syncBodies();
      };
      coach.onDone = (r) => {
        coachEnd = r;
        ended = true;
        const good = r.kind === 'tutorial' || r.met;
        sound.play(good ? 'victory' : 'round-lose', 'combat', { vol: 0.8 });
        input.unlock();
        drawOverlay();
      };
    }
    const input = new Input();
    hud.cloth = vm.team = cloth(myTeam());
    /** The shop in BedWars, the kits in Capture the Flag. */
    const shop = goal ? new ShopPanel(root, host, input, (k) => settings.set('lastKit', k)) : null;
    input.onShop = () => finalState === 'none' && !ended && shop?.toggle();
    const catcher = h('div', { class: 'catcher', 'aria-hidden': 'true' });
    root.prepend(catcher);
    input.attach(catcher);

    // Chat with the other player (section 10: Enter). A bot answers too, and always says it is one (section 34); lessons
    // have nobody to read it.
    const talk = mode === 'bot' && host instanceof LocalHost ? new BotTalk(host.named) : null;
    const face = (i: number) => ({ username: '', nick: host.who[i]!.nick, skin: host.who[i]!.skin });
    const chat = online || talk ? new DuelChat(() => (host.crowd ? (talk ? 'the bots' : 'everybody') : host.who[host.opp]!.nick), talk && { who: () => face(host.opp), me: () => face(host.me), answer: (t) => talk.answer(t) }, host.team && !talk) : null;
    if (chat) {
      hud.partEl('chat').prepend(chat.el);
      input.onChat = () => {
        shop?.close(true);
        if (finalState === 'none') chat.show();
      };
      chat.onOpen = (on) => { input.typing = on; };
    }

    const cam = engine.camera;
    const baseFov = cam.fov;
    let fovMod = 1, oFovMod = 1;
    let eyeH: number = BODY.eye, oEyeH: number = BODY.eye;
    let bob = 0, oBob = 0, walkDist = 0, oWalkDist = 0, nextStep = 1;
    let hurtDir = 0;
    let age = 0;
    let started = false;
    let ended = false;
    let lastCount = -1;
    let roundStartTick = 0;
    const rounds: RoundRow[] = [];
    const bobM = new THREE.Matrix4();
    const tmpM = new THREE.Matrix4();
    const tmpV = new THREE.Vector3();
    const camQ = new THREE.Quaternion();
    let switchOpen = mode === 'bot' && !!p['switchable'];

    // The named bot's short lines (sections 34, 35): a few per match, never the same one twice in a row.
    const named = host instanceof LocalHost ? host.named : null;
    const lines = named ? new LinePicker(named) : null;
    let greeted = false, saidCombo = false, saidLow = false;
    const botSay = (kind: LineKind, chance = 1, force = false) => {
      const text = lines?.pick(kind, performance.now(), chance, force);
      if (text) chat?.line(text);
    };

    // Start the camera at my spawn, looking where the spawn faces.
    const lookOut = () => {
      const s = host.duel.players[host.me]!;
      input.yaw = s.yaw;
      input.pitch = 0;
    };
    lookOut();

    // ------------------------------------------------------------------ knocked out: following somebody who is still in
    let outAt = 0, follow = -1, outBy = '';
    /** Whom I may watch: my team mates (section 13), or in last one standing everybody left. */
    const watchable = () => {
      // With my whole team out for good there is no team mate left to watch: then anybody.
      const back = host.duel.goal?.back, all = !host.team || (!!back && back.every((b, i) => b === -1 || !host.mate(i)));
      return host.who.flatMap((_, i) => (i !== host.me && host.duel.players[i]!.alive && (all || host.mate(i)) ? [i] : []));
    };
    const nextFollow = (step = 1) => {
      const l = watchable();
      if (!l.length) return void (follow = -1);
      const at = l.indexOf(follow);
      follow = at < 0 ? (l.find((i) => i > follow) ?? l[0]!) : l[(at + step + l.length) % l.length]!;
      chase.reset();
      input.yaw = input.pitch = 0;
    };
    /** My own body has fallen and somebody is left to watch. */
    const isFollowing = () => host.crowd && follow >= 0;
    const backIn = () => {
      outAt = 0;
      follow = -1;
      crowd?.following(null);
    };

    // ------------------------------------------------------------------ controls -> inputs
    /** The kit's slot at hotbar position `i`: the saved order only rearranges the hotbar (section 22). */
    const slotAt = (i: number) => orderOf(settings.s.slotOrder, host.kit)[i] ?? i;
    /** The weapon in the slot the controls point at (a new slot takes effect on this tick). */
    function heldWeapon(self: PlayerState) {
      const st = self.inv[slotAt(input.slot)];
      return host.duel.armed(st && st.n > 0 ? st.id : null);
    }
    host.sample = (): DuelInput => {
      const self = host.self();
      const w = heldWeapon(self);
      const ch = charge(self, w.cooldownTicks);
      const base = input.sample(mode !== 'online', ch >= 1);
      let target = -1;
      if (outAt) {
        // Out until the next round: a click goes on to the next one to watch.
        if (base.attack && isFollowing()) {
          nextFollow();
          sound.ui('toggle');
        }
        return { ...base, attack: false, attackHeld: false, use: false, swap: false, potion: false, forward: 0, strafe: 0, jump: false, target: -1, viewTick: host.viewTick(), ahead: host.ahead() };
      }
      if (base.attack) {
        target = aim(base.yaw, base.pitch, w.reach);
        lastSwingCharge = ch;
        coach?.swing(ch);
      }
      lastTarget = target;
      const out = { ...base, slot: slotAt(base.slot), target, viewTick: host.viewTick(), ahead: host.ahead() };
      return tools ? tools.filter(out) : out;
    };

    /** True when no solid block is between the camera and a point (the opponent's name plate needs this). */
    function canSee(from: { x: number; y: number; z: number }, x: number, y: number, z: number): boolean {
      const dx = x - from.x, dy = y - from.y, dz = z - from.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 0.01) return true;
      return rayBlock(host.duel.world, from.x, from.y, from.z, dx / d, dy / d, dz / d, d) >= d;
    }

    /** The nearest player under the crosshair I can hurt, or -1 (a swing goes past team mates). */
    function aim(yaw: number, pitch: number, reach: number): number {
      const s = host.self();
      const ox = s.x, oy = s.y + eyeHeight(s), oz = s.z;
      const [dx, dy, dz] = lookVector(yaw, pitch);
      let best = -1, near = reach;
      for (const { i } of bodies) {
        const o = host.pose(i);
        if (!o.alive || !host.duel.harms(host.me, i)) continue;
        const d = rayBox(ox, oy, oz, dx, dy, dz, boxAt(o.x, o.y, o.z, o.sneaking ? BODY.sneakHeight : BODY.height));
        if (d < 0 || d > near) continue;
        near = d;
        best = i;
      }
      return best >= 0 && rayBlock(host.duel.world, ox, oy, oz, dx, dy, dz, near) >= near ? best : -1;
    }

    host.onTick = ({ swung }) => {
      const s = host.self();
      const w = host.duel.armed(mainItem(s));
      vm.tick({ charge: Math.min(1, (s.attackTicker + 1) / w.cooldownTicks), swung, yaw: input.yaw, pitch: input.pitch, main: mainItem(s), off: offItem(s), using: s.using, useOff: s.useOff, useTicks: s.useTicks, pos: [s.x, s.y, s.z], onGround: s.onGround });
      vm.lightFrom(host.duel.world, s.x, s.y + eyeHeight(s), s.z);
      // Breaking a placed block swings the arm every 5 ticks, as in Minecraft.
      if (s.mineProg > 0 && age % 5 === 0) vm.swingHand(false);
      if (swung && online) host.duel.stats[host.me]!.swings++;
      if (swung) tools?.swung(lastTarget);
      if (swung) playAt(swingOf(mainItem(s)), s.x, s.y + 1.4, s.z);
      useFeedback(mineUse, s.using, s.useTicks, s.x, s.y + 1.5, s.z, true, s.useOff ? offItem(s) : mainItem(s));
      // View bobbing and footsteps (Minecraft: bob eases 40% a tick towards the step speed, max 0.1).
      oBob = bob;
      oWalkDist = walkDist;
      const dist = Math.hypot(s.vx, s.vz);
      bob += ((s.onGround && host.duel.players[host.me]!.alive ? Math.min(0.1, dist) : 0) - bob) * 0.4;
      if (s.onGround) walkDist += dist * 0.6;
      if (walkDist > nextStep && s.onGround && dist > 0.01) {
        nextStep = Math.floor(walkDist) + 1;
        if (!s.sneaking) sound.play(stepOn(host.duel.world, s.x, s.y, s.z), 'steps');
      }
      oFovMod = fovMod;
      const target = s.sprinting ? 1 + 0.15 * settings.s.fovFx : 1;
      fovMod += (target - fovMod) * 0.5;
      oEyeH = eyeH;
      eyeH += (eyeHeight(s) - eyeH) * 0.5;
      age++;
      if (!learning && !host.crowd && host.duel.phase === 'fight' && s.alive) tickTips(s);
      if (goal && host.duel.phase === 'fight' && s.alive && age % 10 === 0) goalTips(s);
    };

    /** Tips that come from my own state: low health with healing left, the bow in hand, standing on ice. */
    function tickTips(s: PlayerState): void {
      if (s.health <= 8) {
        if (s.inv.some((x) => x.id === 'healing_potion' && x.n > 0)) tips.show('potion');
        else if (s.inv.some((x) => x.id === 'golden_apple' && x.n > 0)) tips.show('apple');
      }
      if (mainItem(s) === 'bow') tips.show('bow');
      const below = host.duel.world.get(Math.floor(s.x), Math.floor(s.y - 0.5), Math.floor(s.z));
      if (s.onGround && frictionOf(below) > 0.9) tips.show('ice');
    }

    /** The first times in Capture the Flag and BedWars, one after the other. */
    function goalTips(s: PlayerState): void {
      if (shop?.open) return;
      const t = host.duel.tick - roundStartTick, wool = s.inv.some((x) => x.id === 'wool' && x.n > 0);
      if (host.duel.world.pads.size && s.onGround && [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([x, z]) => host.duel.world.pads.has(host.duel.world.idx(Math.floor(s.x) + x!, Math.floor(s.y - 0.5), Math.floor(s.z) + z!)))) tips.show('pad');
      if (goal === 'flag') return void (t > 60 && tips.show('flag'));
      if (t > 200 && !wool) tips.show('shop');
      else if (wool) void (tips.show('cover') || tips.show('bridge'));
      if (t > 1200) tips.show('gems');
      if (mainItem(s) === 'pearl') tips.show('pearl');
    }

    /** Tips that come from what happens: an early hit, their shield, lava, their crystal, the kit's own items. */
    function eventTips(e: DuelEvent): void {
      const meI = host.me;
      if (e.t === 'hit' && e.a === meI && !e.ranged && lastSwingCharge < 0.6) tips.show('charge');
      else if (e.t === 'block' && e.a === meI && e.v !== meI && !e.disabled) tips.show('oppShield');
      else if (e.t === 'env' && e.p === meI && e.cause === 'lava') tips.show('lava');
      else if (e.t === 'use' && e.what === 'crystal' && e.p !== meI) tips.show('crystal');
      else if (e.t === 'phase' && e.phase === 'fight' && e.round === 1) tips.kitIntro();
    }

    // ------------------------------------------------------------------ using items: sounds and crumbs
    const mineUse = { using: 'none' as UseKind, ticks: 0 };
    /** Sounds for raising a shield, drawing a bow and eating (Minecraft: crunch and crumbs every 4 ticks). */
    function useFeedback(st: { using: UseKind; ticks: number }, using: UseKind, ticks: number, x: number, y: number, z: number, mine: boolean, held: ItemId | null): void {
      if (using === 'bow' && st.using !== 'bow') playAt('bow-draw', x, y, z);
      // The shield's sound comes when it is up and blocks, not when it starts to rise.
      if (using === 'shield' && ticks >= SHIELD.raiseTicks && !(st.using === 'shield' && st.ticks >= SHIELD.raiseTicks)) playAt('shield-up', x, y, z);
      if (using === 'eat' && ticks !== st.ticks && ticks >= 7 && ticks % 4 === 0) {
        playAt(ITEMS[held ?? 'golden_apple'].sprite.includes('potion') ? 'drink' : 'eat', x, y, z);
        if (!mine) fx.crumbs(x, y, z);
      }
      st.using = using;
      st.ticks = ticks;
    }

    /** Which hand an item use came from (to swing it in first person). */
    function useHand(s: PlayerState, kinds: string[]): boolean {
      const m = mainItem(s);
      return !(m && kinds.includes(ITEMS[m].use));
    }

    // ------------------------------------------------------------------ swing trails
    /** The arc of a swing in front of a player (from upper right to lower left, as Minecraft's arm swings). */
    function swingArc(x: number, y: number, z: number, yaw: number, pitch: number): [number, number, number][] {
      const r = yaw * D, fx0 = -Math.sin(r), fz0 = Math.cos(r), rx = -Math.cos(r), rz = -Math.sin(r);
      const dip = -Math.sin(pitch * D) * 0.9;
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, a = 0.95 - 1.7 * t, hgt = 0.32 - 0.8 * t + dip, d = 0.95;
        pts.push([x + (fx0 * Math.cos(a) + rx * Math.sin(a)) * d, y + hgt, z + (fz0 * Math.cos(a) + rz * Math.sin(a)) * d]);
      }
      return pts;
    }
    /** My own swing, seen from my eyes: a curve low on the right, at least half a block from the crosshair. */
    function myArc(): [number, number, number][] {
      cam.updateMatrixWorld();
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, u = 1 - t;
        const x = u * u * 0.62 + 2 * u * t * 0.58 + t * t * -0.02, y = u * u * 0.3 + 2 * u * t * -0.48 + t * t * -0.52;
        const v = new THREE.Vector3(x, y, -1).applyMatrix4(cam.matrixWorld);
        pts.push([v.x, v.y, v.z]);
      }
      return pts;
    }

    // ------------------------------------------------------------------ sounds placed in the world
    function playAt(name: SoundName, x: number, y: number, z: number, vol = 1, cat: 'combat' | 'steps' = 'combat'): void {
      const c = cam.position;
      const dx = x - c.x, dz = z - c.z;
      const dist = Math.hypot(dx, y - c.y, dz);
      const fall = Math.max(0.15, 1 - dist / 24);
      const r = input.yaw * D;
      const right = dx * -Math.cos(r) + dz * -Math.sin(r);
      sound.play(name, cat, { vol: vol * fall, pan: dist > 0.5 ? Math.max(-0.8, Math.min(0.8, right / Math.max(1, dist))) : 0 });
    }

    // ------------------------------------------------------------------ events from the duel
    host.onEvent = (e: DuelEvent) => {
      const meI = host.me, mine = host.duel.sides[meI]!;
      coach?.event(e);
      crowd?.event(e);
      ghud?.event(e);
      if (!learning && !host.crowd) eventTips(e);
      if (kitFx(e, playAt, fx)) {
        if (e.t === 'burst') {
          const s = host.self(), near = 1 - Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z) / 9;
          if (near > 0) fx.kick(near * 0.7);
        } else if (e.t === 'use' && e.p === meI) {
          if (e.what === 'totem') hud.totem();
          else if (e.what === 'trident') vm.threw();
          else if (e.what === 'caught') vm.caught();
          else if (e.what !== 'uncart' && e.what !== 'drink' && e.what !== 'splat') vm.swingHand(useHand(host.self(), ['trident', 'riptide', 'fireball', 'cart', 'snowball']));
        }
        return;
      }
      switch (e.t) {
        case 'swing': {
          if (online) host.duel.stats[e.p]!.swings++;
          rec.mark({ t: performance.now(), kind: 'swing', p: e.p });
          const o = host.pose(e.p);
          if (e.p !== meI) playAt(swingOf(o.main), o.x, o.y + 1.4, o.z);
          // The swinger's trail (cosmetic): mine runs low on the right of my view, never across the crosshair.
          const tr = effectLook(gearOf(host.who[e.p]!.gear), 'trail');
          if (!tr.startsWith('none')) fx.trailArc(tr, e.p === meI ? myArc() : swingArc(o.x, o.y + (o.sneaking ? 1.27 : 1.62), o.z, o.yaw, o.pitch), e.p === meI ? 0.7 : 1, e.p === meI ? accentHex() : undefined);
          break;
        }
        case 'hit': {
          if (named && e.a === meI && host.duel.stats[meI]!.combo >= 4 && !saidCombo) {
            saidCombo = true;
            botSay('combo', 0.7);
          }
          if (host.crowd && e.a === meI) host.focus = e.v;
          else if (host.crowd && e.v === meI) host.focus = e.a;
          if (named && e.v !== meI && !saidLow) {
            const hp = host.duel.players[e.v]!.health;
            if (hp > 0 && hp <= 6) {
              saidLow = true;
              botSay('low', 0.5);
            }
          }
          if (online) {
            // The server keeps the real totals (they come with the result); this tally feeds the Tab scoreboard.
            const sa = host.duel.stats[e.a]!, sv = host.duel.stats[e.v]!;
            sa.hits++;
            sa.damageDealt += e.dmg;
            sv.damageTaken += e.dmg;
            sa.combo++;
            sv.combo = 0;
          }
          const strong = e.crit || e.sprint || e.smash;
          rec.mark({ t: performance.now(), kind: 'hit', a: e.a, v: e.v, x: e.x, y: e.y, z: e.z, dmg: e.dmg, crit: !!e.crit, strong: !!strong });
          // My hits sound in my hit sound set (Customize); other hits keep the classic sound.
          if (e.a === meI) sound.hit(settings.s.hitSound, !!strong);
          else playAt(strong ? 'hit-strong' : 'hit', e.x, e.y, e.z);
          if (e.crit) playAt('crit', e.x, e.y, e.z);
          if (e.smash) {
            // Mace smash (section 24: mace shockwave).
            playAt('smash', e.x, e.y, e.z);
            const v = host.pose(e.v);
            fx.shockwave(v.x, v.y, v.z, e.dmg >= 9);
            if (e.a === meI || e.v === meI) fx.kick(0.7);
          }
          if (e.ranged && LANDS[e.weapon]) playAt(LANDS[e.weapon]!, e.x, e.y, e.z, 0.8);
          // Particles and the number sit on the player who was hit. When that is me they would be inside the camera,
          // so my own hits taken show on the hearts, the tilt and the red edge instead.
          if (e.v !== meI) {
            // The player hit flinches away from the blow and flashes white (Hit reactions, Stronger hits), and sparks fly
            // the way the hit went (Stronger hits).
            const a = host.pose(e.a), v = host.pose(e.v);
            bodyOf(e.v)?.model.struck(v.x - a.x, v.z - a.z);
            if (settings.s.hitPunch) fx.punch(e.x, e.y, e.z, v.x - a.x, v.z - a.z, !!strong);
            // Hit particles in the hitter's style (cosmetic), an impact ring on strong hits (effect pack, Flashes).
            fx.hitFx(effectLook(gearOf(host.who[e.a]!.gear), 'hitfx'), e.x, e.y, e.z, e.dmg, e.a === meI ? accentHex() : undefined);
            if (strong) fx.impact(e.x, e.y, e.z, !!e.crit);
            if (e.crit) fx.crit(e.x, e.y, e.z);
            if (e.dmg > 0) fx.number(e.x, e.y + 0.4, e.z, e.dmg, e.crit, e.a === meI); // in Sumo a hit only pushes
          }
          if (e.sweep) {
            const a = host.pose(e.a);
            fx.sweep(a.x, a.y + 1.0, a.z, a.yaw);
          }
          if (e.a === meI) {
            vm.impact();
            hud.hitMarker(e.crit);
            hud.combo(host.duel.stats[meI]!.combo);
            if (e.crit || e.dmg >= 6) fx.hitStop(e.crit ? 70 : 45);
            if (e.crit) fx.kick(0.6);
          }
          if (e.v === meI) {
            hud.combo(0);
            if (e.dmg > 0) sound.play('hurt', 'combat');
            const a = host.pose(e.a), s = host.self();
            hurtDir = (Math.atan2(a.z - s.z, a.x - s.x) * 180) / Math.PI - input.yaw;
            if (e.dmg >= 5 || (!e.dmg && e.sprint)) fx.kick(0.35);
          }
          break;
        }
        case 'env':
          if (e.p === meI) {
            sound.play('hurt', 'combat');
            hurtDir = 0;
          } else {
            const o = host.pose(e.p);
            playAt('hurt', o.x, o.y + 1, o.z);
          }
          break;
        case 'block': {
          // A shield stopped a hit; an axe knocks it down for 3 s (section 24: shield-break shatter).
          const v = host.pose(e.v);
          const fxX = e.v === meI ? v.x + Math.sin(-input.yaw * D) * 0.6 : e.x;
          const fxZ = e.v === meI ? v.z + Math.cos(input.yaw * D) * 0.6 : e.z;
          if (e.disabled) {
            playAt('shield-break', e.x, e.y, e.z, 1);
            fx.shieldBreak(fxX, e.y, fxZ);
            if (e.v === meI) fx.kick(0.4);
          } else {
            playAt('block', e.x, e.y, e.z, 0.9);
            fx.shieldBlock(fxX, e.y, fxZ);
          }
          if (online) host.duel.stats[e.v]!.blocked++;
          break;
        }
        case 'heal': {
          if (e.cause === 'regen') break;
          const o = host.pose(e.p);
          fx.heal(o.x, o.y, o.z);
          playAt('heal', o.x, o.y + 1, o.z, 0.6);
          break;
        }
        case 'use': {
          const mine = e.p === meI;
          const s = host.self();
          switch (e.what) {
            case 'shoot': playAt('bow-shoot', e.x, e.y, e.z); break;
            case 'wind':
              playAt('throw', e.x, e.y, e.z);
              if (mine) vm.swingHand(useHand(s, ['throw']));
              break;
            case 'potion': {
              playAt('potion', e.x, e.y, e.z);
              fx.splash(e.x, e.y, e.z);
              break;
            }
            case 'eat': {
              playAt('eat', e.x, e.y, e.z);
              if (!mine) fx.crumbs(e.x, e.y, e.z);
              break;
            }
            case 'pearl':
              playAt('throw', e.x, e.y, e.z);
              if (mine) vm.swingHand(useHand(s, ['pearl']));
              break;
            case 'landed':
              playAt('stagger', e.x, e.y, e.z);
              fx.poof(e.x, e.y, e.z);
              break;
            case 'tnt':
              playAt('place-grass', e.x, e.y, e.z);
              if (mine) vm.swingHand(useHand(s, ['tnt']));
              break;
            case 'pad':
              playAt('wind-burst', e.x, e.y, e.z, mine ? 0.7 : 0.5);
              fx.windBurst(e.x, e.y, e.z);
              break;
            case 'place':
              playAt(`place-${surfaceOf(e.b ?? 0)}`, e.x, e.y, e.z);
              fx.bits(e.x, e.y, e.z, crumbOf(e.b ?? 0), 6);
              if (mine) vm.swingHand(useHand(s, ['place']));
              break;
            case 'break':
              playAt(`break-${surfaceOf(e.b ?? 0)}`, e.x, e.y, e.z);
              fx.bits(e.x, e.y, e.z, crumbOf(e.b ?? 0), 16);
              break;
            case 'bucket':
              playAt('bucket', e.x, e.y, e.z);
              fx.water(e.x, e.y, e.z);
              if (mine) vm.swingHand(useHand(s, ['bucket']));
              break;
            case 'crystal':
              playAt('crystal-place', e.x, e.y, e.z);
              if (mine) vm.swingHand(useHand(s, ['crystal']));
              break;
            case 'stagger':
              playAt('stagger', e.x, e.y, e.z);
              fx.stagger(e.x, e.y, e.z);
              break;
          }
          break;
        }
        case 'burst':
          if (e.kind === 'wind') {
            playAt('wind-burst', e.x, e.y, e.z);
            fx.windBurst(e.x, e.y, e.z);
          } else {
            playAt('explosion', e.x, e.y, e.z);
            fx.explosion(e.x, e.y, e.z);
            const s = host.self();
            const dist = Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z);
            if (dist < 12) fx.kick(1 - dist / 12);
          }
          break;
        case 'pick': {
          playAt('pickup', e.x, e.y + 1, e.z);
          fx.heal(e.x, e.y, e.z);
          if (e.p === meI) hud.gain(e.kind === 'heal' ? `+${PICKUPS.heal} health` : e.kind === 'apple' ? 'Golden Apple' : `${PICKUPS.wind} Wind Charges`, e.kind === 'heal' ? 'healing-potion' : e.kind === 'apple' ? 'golden-apple' : 'wind-charge');
          break;
        }
        case 'back': {
          fx.heal(host.duel.players[e.p]!.x, host.duel.players[e.p]!.y, host.duel.players[e.p]!.z);
          if (e.p !== meI) break;
          backIn();
          input.yaw = e.yaw;
          input.pitch = 0;
          sound.play('round-win', 'combat', { vol: 0.45, rate: 1.3 });
          break;
        }
        case 'flag': {
          if (online && e.p >= 0 && e.what === 'captured') host.duel.stats[e.p]!.caps++;
          if (online && e.p >= 0 && e.what === 'returned') host.duel.stats[e.p]!.returns++;
          if (e.what !== 'captured') break;
          const o = host.pose(e.p), won = host.duel.sides[e.p] === mine;
          rec.mark({ t: performance.now(), kind: 'flag', p: e.p, x: o.x, y: o.y, z: o.z });
          fx.killFx(effectLook(gearOf(host.who[e.p]!.gear), 'kill'), o.x, o.y + 1, o.z);
          // The last flag ends the match, and that says it louder.
          if (Math.max(...host.duel.score) >= host.duel.rules.firstTo || host.duel.goal?.late) break;
          ghud?.quiet();
          hud.banner(`${teamName(host.duel.sides[e.p]!).toUpperCase()} SCORES`, `${e.p === meI ? 'You' : host.who[e.p]!.nick} brought it home`, won ? 'win' : 'lose', 2400);
          sound.play(won ? 'round-win' : 'round-lose', 'combat', { vol: 0.8 });
          break;
        }
        case 'bed': {
          if (online && e.by >= 0) host.duel.stats[e.by]!.beds++;
          const b = host.duel.goal?.bases[e.side]?.bed;
          if (b) {
            playAt('break-wood', b.x + 0.5, b.y + 0.5, b.z + 0.5);
            playAt('break-cloth', b.x + 0.5, b.y + 0.5, b.z + 0.5);
            fx.poof(b.x + 0.5, b.y, b.z + 0.5);
          }
          if (e.side === mine) {
            ghud?.quiet();
            hud.banner('YOUR BED IS GONE', `${e.by >= 0 ? host.who[e.by]!.nick : 'Somebody'} broke it. You do not come back any more`, 'lose', 3600);
            sound.play('round-lose', 'combat', { vol: 1 });
          } else {
            ghud?.say(`${e.by === meI ? 'You' : e.by >= 0 ? host.who[e.by]!.nick : 'Somebody'} broke the ${teamName(e.side)} bed`, 'good', 'bed', e.side);
            sound.play('round-win', 'combat', { vol: 0.7 });
          }
          break;
        }
        case 'gem':
          playAt('heal', e.x, e.y + 1, e.z, 0.5);
          if (e.p === meI) hud.gain('+1 gem', '', 'gem');
          break;
        case 'bought':
          if (e.p === meI) sound.play('ui-pluck-click', 'combat', { vol: 0.8, rate: 1.15 });
          break;
        case 'late':
          ghud?.quiet();
          hud.banner(goal === 'bed' ? 'SUDDEN DEATH' : 'OVERTIME', goal === 'bed' ? 'All beds are gone. Nobody comes back now' : 'The next flag wins, and yours does not have to be home', 'count', 3600);
          sound.play('fight', 'combat', { vol: 0.9 });
          break;
        case 'blocks':
          if (e.whole) showWorld(true);
          engine.worldChanged(e.list.map(([x, y, z]) => [x, y, z] as [number, number, number]));
          break;
        case 'death': {
          const o = host.pose(e.p);
          playAt('death', o.x, o.y + 1, o.z);
          fx.poof(o.x, o.y, o.z);
          // The other player's kill effect (cosmetic).
          const by = e.by >= 0 && e.by !== e.p ? e.by : host.crowd ? -1 : e.p === meI ? host.opp : meI;
          if (by >= 0) fx.killFx(effectLook(gearOf(host.who[by]!.gear), 'kill'), o.x, o.y, o.z);
          rec.mark({ t: performance.now(), kind: 'death', p: e.p, by: e.by, x: o.x, y: o.y, z: o.z });
          if (online && e.by >= 0 && e.by !== e.p) host.duel.stats[e.by]!.kills++;
          if (online && goal) host.duel.stats[e.p]!.deaths++;
          if (online && e.final && e.by >= 0) host.duel.stats[e.by]!.finals++;
          if (host.crowd && e.p === meI) {
            outAt = performance.now();
            outBy = e.by >= 0 && e.by !== meI ? `${host.who[e.by]!.nick} knocked you out` : "You're out";
            follow = e.by >= 0 && !host.team ? e.by - 1 : -1;
            sound.play('round-lose', 'combat', { vol: 0.6 });
          } else if (host.crowd && e.by === meI) hud.gain(`${host.who[e.p]!.nick} is out${e.final ? ' for good' : ''}`, '', 'swords');
          break;
        }
        case 'phase':
          if (e.phase === 'countdown') {
            // Corner cards wait until this round is over (section 31).
            holdNotes(true);
            lastCount = -1;
            hud.recap(null, '');
            if (host.crowd) {
              backIn();
              lookOut();
            }
          } else if (e.phase === 'fight') {
            holdNotes(true);
            roundStartTick = host.duel.tick;
            hud.roundStartTick = roundStartTick;
            hud.banner('FIGHT', '', 'fight', 900);
            if (named && !greeted) {
              greeted = true;
              botSay('hello');
            }
            sound.play('fight', 'combat', { vol: 0.8 });
          }
          break;
        case 'round': {
          const won = e.winner === mine, [a, b] = hud.rounds(host.duel);
          // The round that wins the match goes straight to the final kill, whose pose scene says VICTORY or DEFEAT.
          const matchPoint = e.winner >= 0 && (!!goal || Math.max(...e.score) >= host.duel.rules.firstTo);
          shop?.close(true);
          if (!matchPoint) holdNotes(false);
          if (matchPoint && !learning) startFinal(e.winner);
          else if (goal) hud.banner('DRAW', scoreLine(), 'count', 2600);
          else hud.banner(e.winner === -1 ? 'DRAW' : won ? 'ROUND WON' : 'ROUND LOST', host.duel.mode === 'last' && !won && e.winner >= 0 ? `${host.who[e.winner]!.nick} takes it` : `${a} - ${b}`, won ? 'win' : 'lose', 2600);
          sound.play(won ? 'round-win' : 'round-lose', 'combat', { vol: 0.8 });
          const how: RoundRecap = e.recap[meI]!;
          if (how.cause && !goal) hud.recap(how, how.killedBy >= 0 ? host.who[how.killedBy]!.nick : 'Your opponent');
          rounds.push({ winner: e.winner, secs: Math.max(0, (host.duel.tick - roundStartTick) / 20), hpLeft: Math.max(0, host.duel.players[meI]!.health) });
          saidLow = false;
          if (named && e.winner >= 0 && Math.max(...e.score) < host.duel.rules.firstTo) botSay(e.winner !== mine ? 'roundWon' : 'roundLost', 0.6);
          if (switchOpen) {
            switchOpen = false;
            lobby.switchable(false);
            if (offerOpen) popup.closeAll();
          }
          break;
        }
        case 'end':
          finish(e.winner);
          break;
      }
    };

    // ------------------------------------------------------------------ the end of the match
    /** "3 - 1": my side's rounds and the other's (in last one standing, the best of the others). */
    const scoreLine = () => (goal === 'bed' ? `${teamName(host.duel.winner >= 0 ? host.duel.winner : host.duel.goal!.bases.findIndex((_, s) => host.duel.places()[s] === 1))} is the last team standing` : hud.rounds(host.duel).join(' - '));
    /** `early`: I am out for good and go now, while the others play on. */
    function finish(winner: number, early = false): void {
      if (ended) return;
      ended = true;
      shop?.close(true);
      if (view === 'mods') {
        view = 'none';
        drawOverlay();
      }
      const won = winner === host.duel.sides[host.me], score = host.duel.score;
      hud.recap(null, '');
      crowd?.following(null);
      // With the final kill playing, its pose scene shows the banner and the result waits for the scene to end.
      if (finalState === 'none' && !early) {
        hud.banner(won ? 'VICTORY' : winner < 0 ? 'DRAW' : 'DEFEAT', scoreLine(), won ? 'win' : 'lose', 0);
        sound.play(won ? 'victory' : 'defeat', 'combat', { vol: 0.9 });
      }
      const after = (next: () => void) => {
        if (early) return next();
        if (finalState === 'running') afterFinal = next;
        else setTimeout(next, finalState === 'done' ? 600 : 2400);
      };
      if (named) botSay(won ? 'matchLost' : 'matchWon', 1, true);
      rememberMatch(null);
      if (online) {
        // The result message carries the stats; it arrives with the end of the match.
        const go = () => {
          if (ctx.gone) return;
          const r = online.result;
          if (!r) return void setTimeout(go, 300);
          holdMatch(online);
          handedOff = true;
          nav.replace('result', { data: { ...resultData(r.winner, r.score, r.stats, r.durationS, r.forfeit), ...(r.places ? { places: r.places } : {}) } });
        };
        after(go);
        return;
      }
      const local = host as LocalHost;
      const d = host.duel;
      const stats = d.stats.map((s) => ({ swings: s.swings, hits: s.hits, damageDealt: s.damageDealt, damageTaken: s.damageTaken, crits: s.crits, sprintHits: s.sprintHits, longestCombo: s.longestCombo, roundsWon: s.roundsWon, blocked: s.blocked, broken: s.broken, smashes: s.smashes, arrows: s.arrows, blasts: s.blasts, kills: s.kills, deaths: s.deaths, assists: s.assists, ...(goal ? { caps: s.caps, returns: s.returns, beds: s.beds, finals: s.finals } : {}) }));
      const places = goal ? d.places() : null;
      if (early && places && host.beds) {
        // The others play on: their places are open. With a team mate still in it, mine is the last of the teams left.
        const left = places.map((_, s) => host.beds!.inIt(s)), side = d.sides[host.me]!, n = left.filter(Boolean).length;
        if (left[side]) places[side] = n;
        left.forEach((up, s) => { if (up && s !== side) places[s] = 0; });
      }
      const durationS = Math.round((Date.now() - local.startedAt) / 1000);
      // With the owner's tools it counts for nothing: no record against the bot, no goals, no history (section 42).
      if (named && !host.modded && !forFun) {
        const rec = { ...settings.s.botRecord };
        const [w, l] = rec[named.id] ?? [0, 0];
        rec[named.id] = won ? [w + 1, l] : [w, l + 1];
        settings.set('botRecord', rec);
      }
      if (mode === 'bot' && account.user && !host.modded && (!forFun || special)) {
        const body = { id: local.id, level: local.level, botName: host.who[1]!.nick, kit: host.kit, map: host.duel.map.id, won, score: [...score], stats: stats[0], durationS, ...(special ? { special } : {}), ...(host.crowd ? { mode: host.duel.mode, names: host.who.slice(1).map((w) => w.nick), winner } : {}), ...(places ? { teams: places.length, places } : {}) };
        const match = `bot-${account.user.id}-${local.id}`;
        api<{ gains?: Gains }>('POST', '/api/bot-result', body).then((r) => { progress.took(match, r.gains); return account.refresh(); }, () => note('bot result not saved'));
      }
      after(() => {
        if (ctx.gone) return;
        nav.replace('result', { data: { ...resultData(winner, [...score], stats, durationS, false), ...(places ? { places } : {}), ...(early ? { early } : {}) } });
      });
    }

    /** Final kill (section 21): about 3 s of the last moments, slowed, then the winner's victory pose. Click, Space,
     *  Enter or Esc skips. Drawing only: the duel keeps running underneath and never slows. */
    function startFinal(winner: number): void {
      if (finalState !== 'none') return;
      finalState = 'running';
      const won = winner === host.duel.sides[host.me];
      // Who strikes the pose: the winner; in a team whoever ended it, else who did the most of those still standing.
      const team = host.who.map((_, i) => i).filter((i) => host.duel.sides[i] === winner);
      // Capture the Flag ends with a flag, or with the clock: then there is only the pose.
      const flag = goal === 'flag' ? rec.lastFlag() : null, end = goal === 'flag' ? (flag && performance.now() - flag.t < 1500 ? flag : null) : rec.lastDeath();
      const hero = team.length === 1 ? team[0]! : end && team.includes(end.by) ? end.by : team.reduce((a, b) => (value(b) > value(a) ? b : a));
      let shown = false;
      const banner = () => {
        if (shown) return;
        shown = true;
        hud.banner(won ? 'VICTORY' : 'DEFEAT', scoreLine(), won ? 'win' : 'lose', 0);
        sound.play(won ? 'victory' : 'defeat', 'combat', { vol: 0.9 });
      };
      const label = h('span', { class: 'fk' }, goal === 'flag' ? 'The last flag' : 'Final kill');
      const bar = h('div', { class: 'finalbar', role: 'button', tabindex: '0', 'aria-label': 'Skip the final kill' },
        h('div', { class: 'lb top' }), h('div', { class: 'lb bot' }, label, h('span', { class: 'skip' }, 'Skip', kbd('Space'))));
      const onKey = (ev: KeyboardEvent) => {
        if (ev.code !== 'Space' && ev.code !== 'Escape' && ev.code !== 'Enter') return;
        ev.preventDefault();
        finalScene?.skip();
      };
      // A short beat on the live view first, so the cut to the replay is not sudden.
      setTimeout(() => {
        if (ctx.gone || finalState !== 'running') return;
        cinema = true;
        input.unlock();
        root.classList.add('cinema');
        root.append(bar);
        hud.hideBanner();
        vm.visible = false;
        vm.render(0, bobM, 0, 0, 1);
        cam.fov = 55;
        cam.updateProjectionMatrix();
        addEventListener('keydown', onKey);
        bar.addEventListener('click', () => finalScene?.skip());
        finalScene = playFinalKill({
          rec, moment: end, who: host.who, me: host.me, winner: hero, fx, camera: cam, models: host.who.map((_, i) => bodyOf(i)?.model ?? null),
          slow: fxProfile().slowMo, still: settings.s.reducedMotion, accent: accentHex(),
          solid: (x, y, z) => host.duel.world.solid(x, y, z),
          onPose: () => {
            label.textContent = host.who[hero]!.nick;
            banner();
          },
          onMark: (m, rate) => {
            if (m.kind === 'hit') {
              if (m.a === host.me) sound.hit(settings.s.hitSound, m.strong, { vol: 0.75, rate });
              else sound.play(m.strong ? 'hit-strong' : 'hit', 'combat', { vol: 0.7, rate });
            } else if (m.kind === 'death') sound.play('death', 'combat', { vol: 0.8, rate });
          },
          onEnd: () => {
            removeEventListener('keydown', onKey);
            bar.remove();
            root.classList.remove('cinema');
            cinema = false;
            finalScene = null;
            finalState = 'done';
            banner();
            const next = afterFinal;
            afterFinal = null;
            next?.();
          },
        });
      }, 300);
    }

    /** What a player did in this match, by the formula the result shows. */
    const value = (i: number) => mvpPoints(host.duel.stats[i]!);
    function resultData(winner: number, score: number[], stats: MatchResult['stats'], durationS: number, forfeit: boolean): ResultData {
      return {
        kind: mode as ResultData['kind'], me: host.me, winner, score, who: host.who.map((w) => ({ ...w })), ...(host.crowd ? { table: { mode: host.duel.mode, sides: [...host.duel.sides] } } : {}), stats, rounds, durationS, forfeit,
        level: host instanceof LocalHost ? host.level : undefined, botId: named?.id, matchId: online?.matchId ?? (host instanceof LocalHost ? `bot-${account.user?.id ?? 0}-${host.id}` : undefined), region: online?.region, ...(online?.ranked ? { ranked: true } : {}),
        ...(special ? { special } : {}), kit: host.kit, map: host.duel.map.id, next: host.duel.nextMap || undefined, before: startProgress, modded: host.modded,
        ...(online ? (online.code || p['rules'] ? { rules: host.duel.rules, code: online.code } : {}) : own ? { rules: own } : {}),
      };
    }

    // ------------------------------------------------------------------ the frame
    let handedOff = false;
    const unFrame = engine.on((dt) => {
      if (ctx.gone) return;
      if (built && loading.up && online?.state !== 'connecting') {
        engine.covered = false;
        loading.hide();
      }
      host.frame(dt * 1000);
      // During the final kill the replay moves the players and the camera itself.
      if (cinema) return;
      draw(dt);
      if (!learning) rec.push(performance.now(), host.who.map((_, i) => snap(i)));
    });

    function snap(i: number): Snap {
      const p = host.pose(i);
      return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, sneaking: p.sneaking, alive: p.alive, main: p.main, off: p.off, using: p.using, useOff: p.useOff, useTicks: p.useTicks };
    }

    /** Blocks that went under behind the ring: gone from the picture, with a little dust at the edge. */
    function sunk(cells: [number, number, number][]): void {
      engine.worldChanged(cells);
      for (let k = 0; k < cells.length; k += Math.max(24, cells.length >> 3)) fx.bits(cells[k]![0] + 0.5, cells[k]![1] + 0.5, cells[k]![2] + 0.5, [0.55, 0.5, 0.45], 5);
    }

    function draw(dt: number): void {
      const s = host.self();
      const a = host.alpha;
      const pos = host.myPos();
      const alive = host.duel.players[host.me]!.alive;
      const eye = oEyeH + (eyeH - oEyeH) * a;
      const yaw = input.yaw, pitch = input.pitch;
      // Camera: position, look, then hurt tilt and view bobbing as in Minecraft's bobHurt and bobView.
      bobM.identity();
      const hurt = host.duel.players[host.me]!.hurtTime;
      if (hurt > 0 && alive && settings.s.tilt > 0) {
        let f = Math.max(0, hurt - a) / 10;
        f = Math.sin(f * f * f * f * Math.PI);
        bobM.multiply(tmpM.makeRotationY(-hurtDir * D));
        bobM.multiply(tmpM.makeRotationZ(-f * 14 * settings.s.tilt * D));
        bobM.multiply(tmpM.makeRotationY(hurtDir * D));
      }
      if (settings.s.viewBob && !settings.s.reducedMotion) {
        const wd = -(oWalkDist + (walkDist - oWalkDist) * a);
        const b = oBob + (bob - oBob) * a;
        bobM.multiply(tmpM.makeTranslation(Math.sin(wd * Math.PI) * b * 0.5, -Math.abs(Math.cos(wd * Math.PI) * b), 0));
        bobM.multiply(tmpM.makeRotationZ(Math.sin(wd * Math.PI) * b * 3 * D));
        bobM.multiply(tmpM.makeRotationX(Math.abs(Math.cos(wd * Math.PI - 0.2) * b) * 5 * D));
      }
      const deadDrop = alive ? 0 : 1.2;
      tmpV.set(pos.x + fx.shake.x, pos.y + eye - deadDrop + fx.shake.y, pos.z);
      camQ.setFromEuler(new THREE.Euler(-pitch * D, Math.PI - yaw * D, 0, 'YXZ'));
      tmpM.compose(tmpV, camQ, new THREE.Vector3(1, 1, 1)).multiply(new THREE.Matrix4().copy(bobM).invert());
      tmpM.decompose(cam.position, cam.quaternion, tmpV);
      cam.fov = settings.s.fov * (oFovMod + (fovMod - oFovMod) * a);
      cam.updateProjectionMatrix();
      // Out in a match of more than two: a moment at the place I fell, then behind somebody who is still in.
      if (outAt && host.duel.phase === 'fight' && performance.now() - outAt > 1300) {
        if (follow < 0 || !host.duel.players[follow]!.alive) nextFollow();
        if (follow >= 0) {
          chase.place(cam, host.duel.world, host.pose(follow), input, dt);
          cam.fov = settings.s.fov;
          cam.updateProjectionMatrix();
          crowd?.following(follow, outBy);
        }
      }
      tools?.camera(dt);
      vm.visible = alive && started && !tools?.hideHand;
      vm.render(a, bobM, yaw, pitch, innerWidth / Math.max(1, innerHeight));
      props.update(host.props(), host instanceof LocalHost && host.paused ? 0 : a, cam, performance.now() / 1000);
      drawArc(s);
      ghud?.frame(outBy, !!shop?.open);
      shop?.frame();

      // The others.
      const shown = bodies.map((b) => host.pose(b.i));
      if (!fx.holding) bodies.forEach((b, k) => drawBody(b, shown[k]!, dt, a));
      extras?.frame(host.duel, dt, performance.now() / 1000, { me: host.me, pose: (i) => host.pose(i) });
      fx.frame(dt, cam);
      tools?.frame(dt);

      // Hearts and name over their heads, only while you can see them. A block between your eye and both their
      // head and their chest hides it (owner 2026-12-17: no ESP through walls). The camera's place is worked out first:
      // from the last frame's, the name trailed behind the head while turning.
      cam.updateMatrixWorld();
      const fighting = host.duel.phase === 'fight';
      bodies.forEach((b, k) => {
        const o = shown[k]!, topY = o.y + (o.sneaking ? BODY.sneakHeight : BODY.height), pl = host.duel.players[b.i]!;
        tmpV.set(o.x, topY + 0.35, o.z).project(cam);
        const inView = tmpV.z < 1 && Math.abs(tmpV.x) < 1.2 && Math.abs(tmpV.y) < 1.2 && o.alive && !(outAt && b.i === follow);
        hud.plate(b.i, (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight, inView && (canSee(cam.position, o.x, topY - 0.2, o.z) || canSee(cam.position, o.x, o.y + 0.9, o.z)),
          { hp: o.health, abs: pl.absorption, prot: fighting && pl.protectedTicks > 0 });
      });
      (crowd ?? ringHud)?.frame({ x: pos.x, z: pos.z, yaw });

      // HUD.
      hud.order = orderOf(settings.s.slotOrder, host.kit);
      if (input.wheel) hud.emoteWheel(emoteList().map((e) => e.name), wheelPick(), input.wheel.x, input.wheel.y, online ? QUICK : []);
      if (online) hud.watching = online.watchers;
      const w = host.duel.armed(mainItem(s));
      if (boss) hud.boss(host.duel.players[host.opp]!.health, boss.health);
      hud.update(host.duel, {
        myHealth: host.duel.players[host.me]!.health, myAlive: alive, charge: charge(s, w.cooldownTicks), slot: input.slot,
        oppHealth: host.pose(host.opp).health, ping: host.ping, oppPing: host.oppPing, hurt: hurt > 0,
        myProtected: host.duel.phase === 'fight' && host.duel.players[host.me]!.protectedTicks > 0,
        self: s, them: host.duel.players[host.opp]!, bow: training && s.using === 'bow' ? bowPower(s.useTicks) : null,
      });
      // Countdown numbers.
      const d = host.duel;
      if (d.phase === 'countdown') {
        const n = Math.ceil(d.phaseTicks / 20);
        if (n !== lastCount) {
          lastCount = n;
          if (n <= 3 && n > 0) {
            hud.banner(String(n), goal ? firstTo() : `Round ${d.round}`, 'count', 900);
            sound.play('count', 'combat', { vol: 0.7 });
          } else if (n > 3 && goal) hud.banner(MODES[d.mode].name.toUpperCase(), `You are ${teamName(myTeam())}. ${goal === 'flag' ? `${keyName(settings.s.keys.shop)} changes your kit` : `${keyName(settings.s.keys.shop)} opens the shop at your base`}`, 'count', 0);
          else if (n > 3) hud.banner(`Round ${d.round}`, d.round === 1 ? [firstTo(), ...extraRules()].join(', ') : scoreLine(), 'count', 0);
        }
      }
      drawNotice();
      if (boardOpen) hud.board(true, host.duel, host.ping, host.pings);
    }

    /** One of the others: walking, items, using, emotes, and their footsteps. */
    function drawBody(b: Body, o: Pose, dt: number, a: number): void {
      const moved = Math.hypot(o.x - b.last.x, o.z - b.last.z), ticks = Math.max(0.001, dt * 20), { model } = b;
      model.walk(Math.min(1, moved / ticks), ticks);
      if (o.onGround && o.alive) {
        b.walk += Math.min(4, moved) * 0.6;
        if (b.walk > b.next && moved > 0.001) {
          b.next = Math.floor(b.walk) + 1;
          if (!o.sneaking) playAt(stepOn(host.duel.world, o.x, o.y, o.z), o.x, o.y, o.z, 1.3, 'steps');
        }
      }
      b.last = { x: o.x, y: o.y, z: o.z };
      const ground = groundBelow(o.x, o.y, o.z);
      model.setGear(host.who[b.i]!.gear);
      model.setItems(o.main, o.off);
      model.setArmor(o.armor);
      let act: { id: string; t: number } | null = null;
      if (b.act) {
        const t = (performance.now() - b.act.at) / 1000;
        if (t > EMOTE_SECONDS || !o.alive || o.swing > 0 || o.using !== 'none') b.act = null;
        else act = { id: b.act.id, t };
      }
      model.update({ x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: o.pitch, moving: moved > 0.001, attack: o.swing, crouch: o.sneaking, age: age + a, hurt: o.hurtTime / 10, dead: !o.alive, dt, groundY: ground, visible: true, using: o.using, useOff: o.useOff, useTicks: o.useTicks, act });
      // Kill shatter (Settings, Effects): as the fallen body reaches the ground it breaks into bits of its skin.
      if (!o.alive && settings.s.killShatter && !model.shattered && model.deathTicks >= 13.5) {
        fx.shatter(model.shatterBits(56), o.x, o.z, ground);
        model.shattered = true;
      }
      useFeedback(b.use, o.using, o.useTicks, o.x, o.y + 1.5, o.z, false, o.useOff ? o.off : o.main);
    }

    /** The arrow's path for the bow being drawn (training only): Minecraft's arrow flight, until it meets a block. And the
     *  ender pearl's while you hold one (section 15: "ender pearl with an aim arc preview"), with a ring where it lands. */
    function drawArc(s: PlayerState): void {
      const pearl = goal === 'bed' && mainItem(s) === 'pearl' && s.alive && !shop?.open;
      const show = pearl || (training && s.using === 'bow' && s.alive);
      ringM.visible = dots.visible = pearl;
      arc.visible = show && !pearl;
      if (!show) return;
      const power = Math.max(BOW.minPower, bowPower(s.useTicks)), v0 = pearl ? PEARL.speed : BOW.speed * power, drag = pearl ? PEARL.drag : BOW.arrowDrag, fall = pearl ? PEARL.gravity : BOW.arrowGravity;
      
      const [dx, dy, dz] = lookVector(input.yaw, input.pitch);
      const pos = host.myPos();
      const hand = -input.yaw * D;
      let x = pos.x, y = pos.y + eyeHeight(s) - 0.1, z = pos.z;
      let vx = dx * v0, vy = dy * v0, vz = dz * v0;
      const w = host.duel.world;
      let n = 0;
      for (; n < 64; n++) {
        // From the hand, a little to the right and below, onto the real path within a few ticks.
        const off = pearl ? Math.max(0, 1 - n / 9) : 0;
        arcPos[n * 3] = x - Math.cos(hand) * 0.42 * off;
        arcPos[n * 3 + 1] = y - 0.3 * off;
        arcPos[n * 3 + 2] = z + Math.sin(hand) * 0.42 * off;
        // A tick covers up to three blocks: look between, so the line ends at the block and not behind it.
        const len = Math.hypot(vx, vy, vz), hit = rayBlock(w, x, y, z, vx / len, vy / len, vz / len, len);
        if (hit < len) {
          n++;
          x += (vx / len) * hit;
          y += (vy / len) * hit;
          z += (vz / len) * hit;
          if (n < 64) arcPos.set([x, y, z], n++ * 3);
          break;
        }
        if (y < host.duel.map.voidY) {
          n++;
          break;
        }
        x += vx;
        y += vy;
        z += vz;
        vx *= drag;
        vy = vy * drag - fall;
        vz *= drag;
      }
      if (pearl) {
        // Green where you would stand, red over nothing.
        const ok = y > host.duel.map.voidY + 1 && n < 64;
        ringM.visible = ok;
        ringM.position.set(x, y + 0.06, z);
      }
      arcGeo.setDrawRange(1, Math.max(0, n - 1));
      (arcGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      arc.computeLineDistances();
    }

    function groundBelow(x: number, y: number, z: number): number {
      const w = host.duel.world;
      for (let yy = Math.floor(y); yy > Math.floor(y) - 8; yy--) if (w.solid(Math.floor(x), yy - 1, Math.floor(z))) return yy;
      return -99;
    }

    // ------------------------------------------------------------------ notices (connection, warm-up)
    let lastStateKey = '';
    function drawNotice(): void {
      if (online) {
        if (host.crowd && !ended) {
          const gone = host.who.findIndex((w, i) => i !== host.me && !w.connected), till = online.away[gone];
          hud.notice(gone < 0 || online.state !== 'playing' ? null : till ? `${host.who[gone]!.nick} lost connection. ${Math.max(0, Math.ceil((till - Date.now()) / 1000))} s to come back, then a bot plays on.` : `Waiting for ${host.who.filter((w) => !w.connected).map((w) => w.nick).join(', ')}`, till ? 'bad' : '');
        } else if (online.opponentAway && !ended) {
          const left = Math.max(0, Math.ceil((online.opponentAway - Date.now()) / 1000));
          hud.notice(`${host.who[host.opp]!.nick} lost connection. ${left} s for them to come back, or you win.`, 'bad');
        } else if (online.state === 'playing' && !host.who[host.opp]!.connected && !ended) {
          hud.notice(`Waiting for ${host.who[host.opp]!.nick} to join`);
        } else hud.notice(null);
        const key = `${online.state}`;
        if (key !== lastStateKey || online.state === 'reconnecting') {
          lastStateKey = key;
          drawOverlay();
        }
      } else if (mode === 'warmup') {
        hud.notice(queue.state === 'queued' ? `Warm-up · looking for ${queue.modes.length === 1 && queue.modes[0] === 'duel' ? 'a player' : 'players'} ${fmtTime(queue.waitedS)}` : 'Warm-up');
      } else if (switchOpen) {
        hud.notice('Bot duel · if a person joins the queue before round 1 ends, you can switch to them');
      } else hud.notice(null);
    }

    // ------------------------------------------------------------------ overlays: start, pause, connection
    const overlay = h('div', { class: 'gover' });
    root.append(overlay);
    let view: 'start' | 'pause' | 'none' | 'conn' | 'mods' = 'start';
    let pauseTab: 'menu' | 'settings' | 'controls' = 'menu';
    let boardOpen = false;

    input.onScoreboard = (show) => {
      boardOpen = show;
      hud.board(show, host.duel, host.ping, host.pings);
    };

    // Emotes (sections 10 and 21, B emote wheel): hold the key, point with the mouse and let go, or press 1 to 4.
    // The four emotes chosen in Customize, unlocked ones only. Drawing only: the duel never sees an emote.
    function emoteList(): CosItem[] {
      return settings.s.emotes.flatMap((id) => {
        const e = cosItem('emote', id);
        return e && account.has('emote', id) ? [e] : [];
      }).slice(0, 4);
    }
    /** What the mouse points at: emotes 0 top, 1 right, 2 bottom, 3 left; online the reactions between them, 4 to 7
     *  clockwise from the top right; -1 near the middle. */
    function wheelPick(): number {
      const w = input.wheel;
      if (!w || Math.hypot(w.x, w.y) < 28) return -1;
      if (!online) return Math.abs(w.x) > Math.abs(w.y) ? (w.x > 0 ? 1 : 3) : w.y > 0 ? 2 : 0;
      const part = Math.round((Math.atan2(w.x, -w.y) / Math.PI) * 4 + 8) % 8;
      return part % 2 ? 4 + (part - 1) / 2 : part / 2;
    }
    let lastReact = 0;
    function react(id: string): void {
      const r = REACTIONS.find((x) => x.id === id), now = performance.now();
      if (!r || !online || now - lastReact < REACTION_GAP_MS) return;
      lastReact = now;
      hud.emoteLine(host.who[host.me]!, r.text, r.icon);
      online.react(id);
    }
    function playEmote(i: number): void {
      if (i >= 4) return react(QUICK[i - 4]!.id);
      const e = emoteList()[i];
      const now = performance.now();
      if (!e || now - lastEmote < EMOTE_GAP_MS) return;
      lastEmote = now;
      hud.emoteLine(host.who[host.me]!, emoteVerb(e.id));
      online?.emote(e.id);
    }
    input.onWheel = (ev, i) => {
      if (ev === 'open') {
        if (ended || learning || finalState !== 'none' || !emoteList().length) input.wheel = null;
        else hud.emoteWheel(emoteList().map((e) => e.name), -1, 0, 0, online ? QUICK : []);
        return;
      }
      const pick = ev === 'pick' ? (i ?? -1) : ev === 'release' ? wheelPick() : -1;
      hud.emoteWheel(null);
      if (pick >= 0) playEmote(pick);
    };

    input.onLock = (st) => {
      chat?.close();
      shop?.close(true);
      if (st === 'locked') {
        started = true;
        view = 'none';
        if (host instanceof LocalHost && !offerOpen) host.paused = false;
        drawOverlay();
      } else if (!ended && finalState === 'none') {
        view = view === 'conn' || view === 'mods' ? view : 'pause';
        pauseTab = 'menu';
        if (host instanceof LocalHost) host.paused = true;
        drawOverlay();
      }
    };

    // The owner's mod menu (section 42), over any duel: made for the owner's account only.
    const modsShown = () => view === 'mods' && !ended;
    const tools = !account.user?.owner ? null : new ModTools({
      host, input, cam, root, watching: false, open: modsShown,
      close: () => {
        view = 'pause';
        drawOverlay();
        resume();
      },
      toggle: () => {
        if (modsShown()) return tools!.p.close();
        if (ended || finalState !== 'none' || (online && online.state !== 'playing')) return;
        view = 'mods';
        if (host instanceof LocalHost) host.paused = true;
        input.unlock();
        drawOverlay();
      },
    });
    const menu = tools && new ModMenu(tools);

    function resume(): void {
      sound.unlock();
      input.lock();
    }

    function controlsList(): HTMLElement {
      const k = settings.s.keys;
      const kd = KITS[host.kit];
      const has = (id: ItemId) => kd.hotbar.some((x) => x?.[0] === id) || kd.offhand?.[0] === id;
      const usable = kd.offhand || kd.hotbar.some((x) => x && ITEMS[x[0]].use !== 'none');
      const useWhat = has('shield') ? 'Block with the shield' : has('crystal') ? 'Place a crystal' : has('golden_apple') ? 'Use (eat, throw)' : 'Use';
      const row = (label: string, key: string) => h('div', { class: 'ck' }, h('span', null, label), kbd(key));
      return h('div', { class: 'ckeys' },
        row('Move', `${keyName(k.forward)} ${keyName(k.left)} ${keyName(k.back)} ${keyName(k.right)}`),
        row('Sprint', k.sprint ? keyName(k.sprint) : `Double-tap ${keyName(k.forward)}`),
        row('Jump', keyName(k.jump)), row('Sneak', keyName(k.sneak)), row('Attack', keyName(k.attack)),
        usable ? row(useWhat, keyName(k.use)) : null,
        kd.offhand ? row('Swap with off-hand', keyName(k.swap)) : null,
        has('healing_potion') ? row('Throw a potion at your feet', keyName(k.potion)) : null,
        goal ? row(goal === 'bed' ? 'Shop, at your base' : 'Another kit', keyName(k.shop)) : null, goal === 'bed' ? row('Bridge: hold it and walk', keyName(k.bridge)) : null,
        row('Hotbar', `${keyName(k.slot1)} to ${keyName(k.slot9)}`),
        row('Scoreboard', keyName(k.scoreboard)), learning ? null : row(online ? 'Emotes, reactions' : 'Emote wheel', keyName(k.emote)),
        chat && (online || settings.s.botChat) ? row('Chat', keyName(k.chat)) : null, row('Menu', 'Esc'));
    }

    /** Every card in a match wears its mode's colour in the header, like the mode cards on Home: Quick Duel blue,
     * bot duels red, Training green. */
    const modeHc = mode === 'bot' ? 'hc-red' : learning ? 'hc-green' : 'hc-blue';
    const gHead = (pic: Node, title: string, sub?: (Node | string | null)[] | string | null, right?: Node | null): HTMLElement =>
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, pic),
        h('div', { class: 'col', style: 'gap:0;min-width:0' }, h('h2', null, title.toUpperCase()), sub ? h('span', { class: 'phsub' }, ...(Array.isArray(sub) ? sub : [sub])) : null),
        right ? h('span', { class: 'meta' }, right) : null);

    function drawOverlay(): void {
      clear(overlay);
      overlay.className = 'gover';
      if (online && (online.state === 'connecting' || online.state === 'reconnecting' || online.state === 'failed')) {
        overlay.classList.add('on');
        const st = online.state;
        if (st === 'failed') {
          overlay.append(h('div', { class: `gcard card ${modeHc}` }, gHead(icon('swords'), 'The match ended'), h('p', { class: 'muted' }, online.failReason),
            btn('Back to Home', { cls: 'primary', key: 'Enter', onClick: () => leaveTo('home') })));
          rememberMatch(null);
          input.unlock();
          return;
        }
        const left = Math.max(0, Math.ceil((online.reconnectUntil - Date.now()) / 1000));
        overlay.append(h('div', { class: `gcard card ${modeHc}` },
          gHead(h('span', { class: 'spin' }), st === 'connecting' ? `Joining the ${word}` : 'Reconnecting'),
          h('p', { class: 'muted' }, st === 'connecting'
            ? `Connecting to the match server${online.region ? ` in ${online.region}` : ''}.`
            : `The connection dropped. Trying again for ${left} s; after that ${host.crowd ? 'a bot plays on for you and it' : 'the match'} counts as a loss.`),
          btn('Leave', { cls: 'ghost', onClick: () => void askLeave() })));
        return;
      }
      if (coachEnd) {
        overlay.classList.add('on');
        overlay.append(learnEnd(coachEnd));
        return;
      }
      if (view === 'none' || ended) return;
      overlay.classList.add('on');
      if (view === 'mods' && menu) {
        overlay.classList.add('mods');
        overlay.append(menu.el);
        menu.refresh();
        return;
      }
      if (view === 'start' && learning) {
        overlay.append(learnStart());
        return;
      }
      if (view === 'start') {
        const cm = host.crowd ? MODES[host.duel.mode] : null, foes = host.who.filter((_, i) => !host.mate(i)).length;
        const what = goal ? `You are ${teamName(myTeam())}` : cm ? (host.team ? `You and ${host.who.filter((_, i) => i !== host.me && host.mate(i)).map((w) => w.nick).join(' and ')}` : `You against ${foes} others`) : mode === 'online' ? `vs ${host.who[host.opp]!.nick}` : mode === 'warmup' ? 'Warm-up while you wait' : named ? `vs ${named.name}, ${BOT_LEVELS[named.level]!.name}` : `${BOT_LEVELS[level]!.name} bot`;
        const kd = KITS[host.kit];
        overlay.append(h('div', { class: `gcard card start ${modeHc}` },
          gHead(goal ? icon(cm!.icon) : h('img', { class: 'ico', src: `/assets/items/${KIT_ART[host.kit]}.png`, alt: '', style: 'image-rendering:pixelated' }), cm ? cm.name : `${kd.name} duel`, [what, ', ', host.duel.map.name], mode !== 'online' ? botTag() : online?.ranked ? rankedTag() : null),
          h('div', { class: 'small muted' }, goal === 'flag' ? 'Take the flag from their stand and carry it to yours. Your own flag has to be at home for it to count. You are back 5 seconds after a knockout, with any kit you like.'
            : goal === 'bed' ? `Money comes by itself: spend it in the shop. While your bed stands you are back 5 seconds after a knockout. Break the other beds, and be the last team left.` : cm ? `${cm.rule}. ${host.team ? 'You can not hurt your own team. Whoever is out watches until the round is over.' : 'Outside the ring you lose health.'} Kit: ${kd.name}.` : kd.rule),
          extraRules().length ? h('div', { class: 'grules' }, icon('gear', 's'), `Rules: ${extraRules().join(', ')}`) : null,
          goal === 'bed' ? null : kitLine(host.duel.kitOf(host.me)),
          controlsList(),
          h('button', { class: 'btn primary xl resume', type: 'button', onclick: () => resume() }, 'Click to play'),
          h('div', { class: 'tiny dim' }, mode === 'online' ? `The countdown runs already. ${firstTo()}.${online?.ranked ? ' Leaving counts as a loss.' : ''}` : `${firstTo()}. ${cm ? 'Matches with bots' : 'Bot duels'} never change ranked tiers.`)));
        return;
      }
      // Pause menu.
      const tabs = h('div', { class: 'tabs' });
      for (const [id, label, pic] of [['menu', 'Menu', 'swords'], ['settings', 'Settings', 'gear'], ['controls', 'Controls', 'keyboard']] as const) {
        const b = h('button', { class: `tab${pauseTab === id ? ' on' : ''}`, type: 'button' }, icon(pic, 's'), label);
        b.addEventListener('click', () => {
          pauseTab = id;
          sound.ui('toggle');
          drawOverlay();
        });
        tabs.append(b);
      }
      let body: HTMLElement;
      if (pauseTab === 'menu' && learning) {
        body = h('div', { class: 'col', style: 'gap:10px' },
          h('button', { class: 'btn primary xl resume', type: 'button', onclick: () => resume() }, 'Click to resume'),
          h('div', { class: 'small muted' }, mode === 'tutorial' ? 'The tutorial is paused.' : 'The lesson is paused.'),
          mode === 'tutorial'
            ? btn('Skip the tutorial', { cls: 'ghost', onClick: () => skipTutorial() })
            : btn('Restart the lesson', { cls: 'ghost', onClick: () => restartLesson() }),
          btn(mode === 'tutorial' ? 'Leave the tutorial' : 'Back to Training', { cls: 'danger', onClick: () => leaveTo('play') }));
      } else if (pauseTab === 'menu') {
        const open = (id: typeof pauseTab) => () => { pauseTab = id; drawOverlay(); };
        body = h('div', { class: 'pbody' }, matchCard(host, !!online, [firstTo(), ...extraRules()], !!online?.ranked), pauseSide(
          h('button', { class: 'btn primary xl resume', type: 'button', onclick: () => resume() }, 'Click to resume'),
          h('div', { class: 'pnote' }, icon(online ? 'clock' : 'pause', 's'), online ? `The ${word} keeps running while this menu is open.` : `The ${word} is paused.`),
          h('div', { class: 'ptwo' }, btn('Settings', { icon: 'gear', onClick: open('settings') }), btn('Controls', { icon: 'keyboard', onClick: open('controls') })),
          tools ? btn('Mod menu', { icon: 'hammer', key: keyName(settings.s.modMenu.key), onClick: () => tools.p.toggle() }) : null,
          online && !host.crowd ? skinButton(host.who[host.opp]!.skin, host.who[host.opp]!.nick) : null,
          btn(mode === 'warmup' ? 'Leave warm-up' : amOut() ? 'Leave, it still counts' : `Leave ${word}`, { cls: amOut() ? 'ghost' : 'danger', icon: 'door', onClick: () => (amOut() ? leaveOut() : void askLeave()) })));
      } else body = h('div', { class: 'pset' }, settingsPanel(pauseTab === 'controls' ? 'controls' : 'video', { inGame: true, map: host.duel.map.id }));
      const cm = host.crowd ? MODES[host.duel.mode] : null, top = gHead(goal ? icon(cm!.icon) : h('img', { class: 'ico', src: `/assets/items/${KIT_ART[host.kit]}.png`, alt: '', style: 'image-rendering:pixelated' }), online ? 'Menu' : 'Paused',
        `${cm ? cm.name : `${KITS[host.kit].name} duel`} on ${host.duel.map.name}`, online?.ranked ? h('div', { class: 'row', style: 'gap:10px' }, rankedTag(), tabs) : tabs);
      top.classList.add('sban');
      top.setAttribute('style', `--pic:url(${bigPicture(host.duel.map.id)})`);
      overlay.append(h('div', { class: `gcard card pause ${modeHc}${pauseTab === 'menu' ? (learning ? '' : ' mid') : ' wide'}` }, top, body));
    }

    // ------------------------------------------------------------------ the tutorial and lessons: start and end cards
    const kitImg = () => h('img', { class: 'ico', src: `/assets/items/${KIT_ART[host.duel.kit]}.png`, alt: '', style: 'image-rendering:pixelated' });

    function learnStart(): HTMLElement {
      if (!lesson) {
        const b = best('tutorial');
        return h('div', { class: `gcard card start learn ${modeHc}` },
          gHead(kitImg(), 'Tutorial', `${KITS[host.duel.kit].name}, ${host.duel.map.name}, under 3 minutes`),
          h('ol', { class: 'tutsteps' }, ...TUTORIAL_TITLES.map((t) => h('li', null, t))),
          h('div', { class: 'small muted' }, 'The panel on the left says what to do. Nobody can lose until the last step.'),
          controlsList(),
          h('button', { class: 'btn primary xl resume', type: 'button', onclick: () => resume() }, 'Click to start'),
          h('div', { class: 'row between' }, btn('Skip the tutorial', { cls: 'ghost sm', onClick: () => skipTutorial() }),
            b !== null ? h('span', { class: 'tiny dim' }, `Your best: ${fmtTime(b)}`) : null));
      }
      const b = best(lesson.id);
      return h('div', { class: `gcard card start learn ${modeHc}` },
        gHead(kitImg(), lesson.title, `Lesson, ${KITS[lesson.kit].name}, ${host.duel.map.name}`),
        h('p', { class: 'small', style: 'margin:0' }, lesson.text()),
        h('div', { class: 'goal' }, h('b', null, `Goal: ${lesson.goalText}`), h('span', { class: 'muted' }, b === null ? 'No best yet' : `Your best: ${b} ${lesson.unit}`)),
        controlsList(),
        h('button', { class: 'btn primary xl resume', type: 'button', onclick: () => resume() }, 'Click to start'),
        h('div', { class: 'tiny dim' }, 'Lessons run on this computer and never change ranked tiers.'));
    }

    function learnEnd(r: CoachResult): HTMLElement {
      // The end card comes up where the round banner and the recap are.
      hud.hideBanner();
      hud.recap(null, '');
      if (r.kind === 'tutorial') {
        return h('div', { class: `gcard card start learn ${modeHc}` },
          gHead(h('img', { class: 'ico', src: '/assets/ui/check.png', alt: '' }), 'Tutorial complete'),
          h('p', { class: 'muted', style: 'margin:0' }, `Done in ${fmtTime(r.secs)}. You can move, sprint hit, time your charge, land crits, block and knock a shield down.`),
          r.best < r.secs ? h('div', { class: 'tiny dim' }, `Your best: ${fmtTime(r.best)}`) : null,
          lessonReward(),
          h('div', { class: 'small muted' }, 'Each kit has a lesson under Training on the Play screen.'),
          h('div', { class: 'row', style: 'gap:8px' },
            btn('Go to Play', { cls: 'primary', key: 'Enter', onClick: () => leaveTo('play') }),
            btn('Home', { cls: 'ghost', onClick: () => leaveTo('home') })));
      }
      const l = r.lesson;
      return h('div', { class: `gcard card start learn ${modeHc}` },
        gHead(kitImg(), l.title, `Lesson, ${KITS[l.kit].name}`),
        h('div', { class: 'lscore' }, h('b', { class: 'num' }, String(r.score)), h('span', null, l.unit)),
        h('div', { class: `goal${r.met ? ' met' : ''}` }, h('b', null, r.met ? '✓ Goal met' : `Goal: ${l.goalText}`),
          h('span', { class: 'muted' }, r.newBest && r.score > 0 ? 'New best' : `Your best: ${r.best}`)),
        lessonReward(),
        h('div', { class: 'row', style: 'gap:8px' },
          btn('Try again', { cls: 'primary', key: 'Enter', onClick: () => restartLesson() }),
          btn('Back to Training', { cls: 'ghost', onClick: () => leaveTo('play') })));
    }

    function skipTutorial(): void {
      settings.set('tutorialDone', true);
      toast('Tutorial skipped. It stays under Training on the Play screen.', 'info');
      leaveTo('home');
    }

    function restartLesson(): void {
      if (lesson) nav.replace('game', { mode: 'lesson', lesson: lesson.id });
    }

    /** Out for good while the others play on: leaving costs nothing then, the match counts as I played it. */
    const amOut = () => goal === 'bed' && !ended && host.duel.goal?.back[host.me] === -1;
    function leaveOut(): void {
      if (!online) return finish(-1, true);
      online.leave();
      toast('You were out already, so the match counts as you played it.', 'info');
      leaveTo('home');
    }

    async function askLeave(): Promise<void> {
      const text = online
        ? online.state === 'ended' ? 'The match is over.' : online.ranked ? `This is a ranked ${word}: leaving counts as a loss and moves your tier down.${host.crowd ? ' A bot plays on in your place.' : ''}` : host.crowd ? 'A bot plays on in your place, and for you it counts as a loss.' : 'Leaving now counts as a loss for this match.'
        : mode === 'warmup' ? 'You stay in the queue.' : `This bot ${word} will not be saved.`;
      const ok = await confirmBox(online ? `Leave the ${online.ranked && online.state !== 'ended' ? 'ranked ' : ''}${word}?` : mode === 'warmup' ? 'Leave warm-up?' : `Leave the bot ${word}?`, text, 'Leave', true);
      if (!ok) return;
      if (online && online.state !== 'ended') {
        online.leave();
        toast(`You left the ${word}. It counts as a loss.`, 'info');
      }
      leaveTo(mode === 'warmup' ? 'play' : 'home');
    }

    function leaveTo(where: 'home' | 'play'): void {
      // From the tutorial or a lesson, Play opens at Training.
      rememberMatch(null);
      if (where === 'play') {
        nav.reset('home');
        nav.go('play', learning ? { training: true } : {});
      } else if (!account.user) nav.reset('login');
      else nav.reset('home');
    }

    // ------------------------------------------------------------------ queue and the human-switch offer
    let offerOpen = false;
    // The lobby must hear "bot duel" before "can switch": it only accepts the switch during a bot duel.
    lobby.state(mode === 'online' ? 'match' : mode === 'warmup' ? 'warmup' : mode === 'bot' ? 'bot' : 'training', undefined, false, host.crowd ? host.duel.mode : undefined);
    if (!online) {
      // A match from the queue, a challenge answered with Y, or a custom lobby that starts: it takes over at once.
      queue.onMatch = (m) => {
        note('matched during a bot duel');
        host.dispose();
        nav.replace('game', gameParams(m));
      };
      // A player was found: stop here while both vote for a map.
      queue.onVote = () => {
        input.unlock();
        if (host instanceof LocalHost) host.paused = true;
      };
    }
    if (switchOpen) {
      lobby.switchable(true, kit);
      lobby.onOffer = (o) => {
        if (!switchOpen) return lobby.answerOffer(false);
        offerOpen = true;
        input.unlock();
        if (host instanceof LocalHost) host.paused = true;
        const timer = setTimeout(() => popup.cancel(), 5000);
        popup.show({
          title: 'A player is ready',
          body: h('div', { class: 'col', style: 'gap:8px' }, h('div', { class: 'row', style: 'gap:10px' }, headImg(o.skin, 40), h('b', null, o.nick), h('span', { class: 'muted small' }, `@${o.username}`), o.ranked ? rankedTag() : null),
            h('span', { class: 'muted' }, `Switch to a ${o.ranked ? 'ranked ' : ''}${KITS[kit].name} duel against them now? This bot duel ends without counting.`)),
          actions: [
            { label: 'Keep playing the bot', cls: 'ghost', run: () => { clearTimeout(timer); offerOpen = false; lobby.answerOffer(false); } },
            { label: 'Switch to player', cls: 'primary', key: 'Enter', run: () => { clearTimeout(timer); offerOpen = false; lobby.answerOffer(true); } },
          ],
          cancel: () => { clearTimeout(timer); offerOpen = false; lobby.answerOffer(false); },
        });
      };
    }

    let crowdWho = '';
    if (online) {
      online.onEmote = (p, id) => {
        const b = bodyOf(p);
        if (!b || ended) return;
        b.act = { id, at: performance.now() };
        hud.emoteLine(online.who[p]!, emoteVerb(id));
      };
      online.onReact = (p, id) => {
        const r = REACTIONS.find((x) => x.id === id);
        if (!r || p === online.me || !settings.s.duelReact || social.muted(online.who[p]!.username)) return;
        hud.emoteLine(online.who[p]!, r.text, r.icon);
        sound.ui('toggle');
      };
      let asked = false;
      online.onChange = () => {
        // Capture the Flag: the kit I picked last is mine from the start, however the match was made.
        if (goal === 'flag' && !asked && online.state === 'playing') {
          asked = true;
          if (online.kit !== settings.s.lastKit && kitsFor('ctf').includes(settings.s.lastKit) && online.duel.phase === 'countdown') online.act({ do: 'kit', kit: settings.s.lastKit });
        }
        hud.setMe(online.me);
        hud.setWho(online.who);
        syncBodies();
        const now = JSON.stringify([online.who.map((w) => [w.nick, w.skin, w.bot]), online.duel.sides]);
        if (now !== crowdWho) {
          crowdWho = now;
          crowd?.who();
        }
        // The result can arrive without the end event (the opponent forfeited): it ends the match all the same.
        if (online.state === 'ended' && online.result && !ended) finish(online.result.winner);
        drawOverlay();
      };
    }
    // Keep the rejoin note fresh so a refresh can come back (section 41).
    const keep = setInterval(() => {
      if (online && !ended && online.state !== 'failed') rememberMatch({ matchId: online.matchId, region: online.region, opponent: online.who[online.opp], map: online.duel.map.id, kit: online.duel.kit, ...(host.crowd ? { table: { mode: host.duel.mode, sides: [...host.duel.sides] }, players: online.who, you: online.me } : {}), ...(online.code || p['rules'] ? { rules: online.duel.rules, code: online.code } : {}) });
    }, 4000);

    // Everybody in the duel sees it when the owner's tools are used (section 42).
    let stopped = false;
    host.onMods = () => {
      // The teams may have been swapped.
      if (host.crowd) {
        hud.setWho(host.who);
        crowd?.who();
      }
      hud.rulesText = [firstTo(), ...extraRules()].join(', ');
      tools?.changed();
      // A pause of the owner's stands in the middle of everybody's screen until it is over.
      if (host.duel.mods.paused !== stopped) {
        stopped = host.duel.mods.paused;
        if (stopped) hud.banner('PAUSED', `${host.modBy || 'The owner'} paused the ${word}`, 'count', 0);
        else hud.banner('GO ON', '', 'fight', 900);
      }
      hud.mods(host.modded && online ? `${host.modBy || 'The owner'} uses them here. This ${word} counts for nobody's record.` : null);
    };
    host.onMods();
    noteOk = () => input.locked && !input.typing;

    drawOverlay();
    // Development builds let the automated duel test read the match (never in the released game).
    if (import.meta.env.DEV) Object.assign(window, { __game: { host, input, hud, bodies, get model() { return bodies[0]?.model; }, get follow() { return follow; }, tools, menu, vmLight: () => vm.lightNow } });

    ctx.cleanup(() => {
      unFrame();
      loading.drop();
      engine.covered = false;
      afterFinal = null;
      finalScene?.skip();
      clearInterval(keep);
      noteOk = () => false;
      holdNotes(false);
      chat?.dispose();
      coach?.dispose();
      menu?.dispose();
      tools?.dispose();
      tips.dispose();
      removeView();
      input.detach();
      hud.dispose();
      fx.dispose();
      props.dispose();
      engine.dynamic.remove(arc, ringM, dots);
      (dots.material as THREE.Material).dispose();
      ringM.geometry.dispose();
      (ringM.material as THREE.Material).dispose();
      shop?.dispose();
      ghud?.dispose();
      arcGeo.dispose();
      (arc.material as THREE.Material).dispose();
      vm.dispose();
      for (const b of bodies) dropBody(b);
      crowd?.dispose();
      extras?.dispose();
      cam.fov = baseFov;
      cam.updateProjectionMatrix();
      if (!handedOff) host.dispose();
      queue.onMatch = null;
      queue.onVote = null;
      lobby.onOffer = null;
      if (switchOpen) lobby.switchable(false);
      // Warm-up keeps the queue place on the server (and the map vote its pairing); anything else is back in the menus.
      if (queue.state === 'idle') lobby.state('menu', undefined, handedOff);
    });
  },
  onKey(e) {
    // Y and N answer a corner card between rounds: the mouse is in the game then.
    if (noteOk() && noteKey(e)) return true;
    // Esc inside the duel is handled by the pause menu (pointer lock); never step back out of a match by accident.
    if (e.key === 'Escape') return true;
    return false;
  },
});
