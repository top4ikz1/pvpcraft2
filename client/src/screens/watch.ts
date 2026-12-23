/**
 * Watching a duel (sections 19, 28 and 34; spec 30 "people watching" in custom lobbies). Three cameras: behind a player,
 * through that player's eyes, or flying freely. At the top both players with their hearts and hotbar, the score and the
 * round; at the bottom the cameras; at the bottom left the chat of the people watching (the two players never see it
 * before the duel is over, so nobody can be coached). Watching sends nothing into the duel.
 */
import * as THREE from 'three';
import { h, btn, clear, fmtTime, head, icon, item, kbd } from '../core/dom.ts';
import { register, nav, popup } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings, keyName } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { loading } from '../core/loading.ts';
import { noteKey } from '../core/notify.ts';
import { cleanCross, crossSvg } from '../core/custom.ts';
import { engine } from '../game/engine.ts';
import { stopMenuWorld } from '../game/menu-scene.ts';
import { mapInfo } from '../game/map-info.ts';
import { Effects } from '../game/effects.ts';
import { Outside } from '../game/outside.ts';
import { ViewModel } from '../game/view-model.ts';
import { Props } from '../game/props.ts';
import { Input } from '../game/input.ts';
import { ModTools } from '../game/mod-tools.ts';
import { ModMenu } from './mod-menu.ts';
import { OnlineHost, type Pose, type Who } from '../game/hosts.ts';
import { heartRow } from '../game/hud-art.ts';
import { fxProfile } from '../game/fx-pack.ts';
import { playFinalKill } from '../game/replay.ts';
import { lobby } from '../net/lobby.ts';
import { social } from '../net/social.ts';
import { DuelChat } from './duel-chat.ts';
import { ruleWords } from './duel-setup.ts';
import { nameEl, openPerson } from './people.ts';
import { charge, weaponOf, type DuelEvent, type PlayerState } from '../../../shared/src/sim/duel.ts';
import { lookVector } from '../../../shared/src/sim/physics.ts';
import { rayBlock } from '../../../shared/src/sim/ray.ts';
import { BODY, ITEMS, KITS, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { HOME_MAP, MAPS } from '../../../shared/src/world/maps.ts';
import { emoteVerb } from '../../../shared/src/cosmetics/catalog.ts';
import { REACTIONS, type LiveMatch, type Person } from '../../../shared/src/social/social.ts';
import type { MatchResult } from '../../../shared/src/net/protocol.ts';

type Cam = 'behind' | 'eyes' | 'fly';
const CAMS: { id: Cam; name: string; icon: string; tip: string }[] = [
  { id: 'behind', name: 'Behind', icon: 'camera', tip: 'Behind the player. Click the game to look around.' },
  { id: 'eyes', name: 'Their eyes', icon: 'eye', tip: 'What the player sees.' },
  { id: 'fly', name: 'Fly', icon: 'star', tip: 'Fly anywhere, also through blocks.' },
];
/** The camera and side used last, kept while the game is open. */
let lastCam: Cam = 'behind';

const D = Math.PI / 180;
/** Esc on this screen: set while it is open. */
let escape: (() => void) | null = null;

/** The next duel of the same two, or of the same lobby. */
const paramsOf = (l: LiveMatch, code: string) => ({ matchId: l.id, kit: l.kit, map: l.map, players: l.players, region: lobby.region, code });

register({
  id: 'watch', title: 'Watching', layout: 'full', auth: true,
  render(ctx) {
    const p = ctx.params, root = ctx.root;
    root.classList.add('game', 'watching');
    const people = (Array.isArray(p['players']) ? p['players'] : []) as Person[];
    const known = typeof p['map'] === 'string' && !!MAPS[p['map']];
    if (!engine.init()) {
      root.append(h('div', { class: 'gcard card' }, h('h2', null, '3D graphics are off in this browser'),
        h('p', { class: 'muted' }, 'This browser could not start WebGL, so the duel cannot be drawn.'), btn('Back', { onClick: () => nav.back() })));
      return;
    }
    stopMenuWorld();
    engine.showWorld = true;

    // ------------------------------------------------------------------ the duel
    const kit0: KitId = isKit(p['kit']) ? p['kit'] : 'sword';
    const who0 = [0, 1].map((i) => ({ nick: people[i]?.nick ?? `Player ${i + 1}`, username: people[i]?.username ?? '', skin: people[i]?.skin ?? 's1', gear: '', bot: false, connected: true })) as [Who, Who];
    const host = new OnlineHost(String(p['matchId']), String(p['region'] ?? ''), who0, known ? String(p['map']) : HOME_MAP, kit0, { code: String(p['code'] ?? ''), watch: true });
    engine.covered = true;
    let built = false, asked = false;
    const showWorld = () => {
      const first = !asked;
      asked = true;
      if (first) loading.show({ map: host.duel.map.id, mode: 'Watching', kit: host.duel.kit, tone: 'qd' });
      void engine.setMap(host.duel.map.id, host.duel.map, first ? (f) => loading.progress(f * 0.6, 'Building the arena') : undefined).then(async () => {
        if (!first || ctx.gone) return;
        await engine.warm((f) => loading.progress(0.6 + f * 0.24, 'Preparing the arena'));
        built = true;
      });
    };
    host.onWorld = showWorld;
    if (known) showWorld();

    // ------------------------------------------------------------------ scene pieces
    const layer = h('div', { class: 'glayer' }), catcher = h('div', { class: 'catcher', 'aria-hidden': 'true' });
    root.append(catcher, layer);
    const cam = engine.camera, baseFov = cam.fov;
    const fx = new Effects(layer), out = new Outside(host, fx, cam), props = new Props();
    const vms = [0, 1].map((i) => new ViewModel(host.who[i]!.skin, false)) as [ViewModel, ViewModel];
    const removeViews = vms.map((v) => engine.addView({ scene: v.scene, camera: v.camera, el: root }));
    for (const v of vms) v.visible = false;
    const swung = [false, false];

    // ------------------------------------------------------------------ the cameras
    let mode: Cam = lastCam, side: 0 | 1 = 0;
    const input = new Input();
    input.attach(catcher);
    const eyeH = [BODY.eye, BODY.eye] as number[];
    const at = new THREE.Vector3(), q = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YXZ');
    const fly = new THREE.Vector3();
    let yawS: number | null = null;
    let cinema = false;
    const nobob = new THREE.Matrix4();

    const setCam = (m: Cam, s: 0 | 1 = side) => {
      if (m === mode && s === side) return;
      if (m === 'fly' && mode !== 'fly') {
        // Start flying from where the picture is now.
        fly.copy(cam.position);
        e3.setFromQuaternion(cam.quaternion, 'YXZ');
        input.yaw = 180 - e3.y / D;
        input.pitch = -e3.x / D;
      } else if (m !== 'fly') input.yaw = input.pitch = 0;
      if (s !== side) yawS = null;
      mode = lastCam = m;
      side = s;
      sound.ui('toggle');
      if (m === 'eyes') input.unlock();
      drawBar();
    };
    const other = () => setCam(mode === 'fly' ? 'behind' : mode, (1 - side) as 0 | 1);

    const look = (yaw: number, pitch: number) => {
      e3.set(-pitch * D, Math.PI - yaw * D, 0, 'YXZ');
      cam.quaternion.copy(q.setFromEuler(e3));
    };
    function placeCamera(dt: number, o: [Pose, Pose]): void {
      const v = o[side];
      for (const i of [0, 1] as const) eyeH[i]! += ((o[i].sneaking ? BODY.eye - 0.35 : BODY.eye) - eyeH[i]!) * Math.min(1, dt * 14);
      const inside = mode === 'eyes' && v.alive;
      out.inside = inside ? side : -1;
      cam.fov = settings.s.fov;
      if (mode === 'fly') {
        const w = host.duel.world, c = input.sample(false, true), k = dt * (input.holds('sprint') ? 22 : 11);
        const [dx, , dz] = lookVector(input.yaw, 0);
        fly.x = Math.max(-24, Math.min(w.sx + 24, fly.x + (dx * c.forward + dz * c.strafe) * k));
        fly.z = Math.max(-24, Math.min(w.sz + 24, fly.z + (dz * c.forward - dx * c.strafe) * k));
        fly.y = Math.max(2, Math.min(w.sy + 30, fly.y + ((input.holds('jump') ? 1 : 0) - (input.holds('sneak') ? 1 : 0)) * k));
        cam.position.copy(fly);
        look(input.yaw, input.pitch);
      } else if (inside) {
        cam.position.set(v.x, v.y + eyeH[side]!, v.z);
        look(v.yaw, v.pitch);
      } else {
        // Behind them, turning a little after them so fast mouse movements do not shake the picture.
        if (yawS === null) yawS = v.yaw;
        yawS += (((v.yaw - yawS + 540) % 360 + 360) % 360 - 180) * (1 - Math.exp(-dt * 7));
        const yaw = yawS + input.yaw, pitch = Math.max(-35, Math.min(80, 16 + v.pitch * 0.25 + input.pitch));
        input.pitch = Math.max(-51, Math.min(64, input.pitch));
        const [dx, dy, dz] = lookVector(yaw, pitch);
        at.set(v.x, v.y + (v.alive ? 1.75 : 0.9), v.z);
        const free = rayBlock(host.duel.world, at.x, at.y, at.z, -dx, -dy, -dz, 4.6);
        const r = Math.max(0.6, Math.min(4.3, free - 0.3));
        cam.position.set(at.x - dx * r, at.y - dy * r, at.z - dz * r);
        look(yaw, pitch);
      }
      cam.position.x += fx.shake.x;
      cam.position.y += fx.shake.y;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
      tools?.camera(dt);
      if (tools?.outside) out.inside = -1;
    }

    // ------------------------------------------------------------------ the display
    const flip = (i: 0 | 1, ...els: (Node | null)[]) => (i ? els.reverse() : els);
    const cards = [0, 1].map((n) => {
      const i = n as 0 | 1;
      const face = h('span', { class: 'wface' }), name = h('b', { class: 'wname' }), hearts = h('div', { class: 'ohearts', role: 'img' }), bar = h('div', { class: 'wslots' });
      const el = h('button', { class: `wp s${i}`, type: 'button', 'data-side': i }, ...flip(i, face, h('span', { class: 'wbody' }, h('span', { class: 'wline' }, ...flip(i, name, kbd(String(i + 1)))), hearts, bar)));
      el.addEventListener('click', () => setCam(mode === 'fly' ? 'behind' : mode, i));
      return { el, face, name, hearts, bar, key: '', hp: '', slots: '' };
    });
    const score = h('div', { class: 'wscore' }), pips = h('div', { class: 'pips' }), roundEl = h('span', { class: 'rt' });
    const top = h('div', { class: 'wtop' }, cards[0]!.el, h('div', { class: 'wmid' }, roundEl, score, pips), cards[1]!.el);
    const seen = h('span', { class: 'wseen' }), sig = h('span', { class: 'wsig' }), kitPic = h('span', { class: 'itile' }), what = h('b'), where = h('span', { class: 'wwhere' }), rules = h('span', { class: 'wrules' });
    const info = h('div', { class: 'winfo' }, kitPic, h('div', { class: 'col', style: 'gap:2px;min-width:0' }, h('span', { class: 'wline' }, h('span', { class: 'livetag' }, 'LIVE'), what), where, rules, h('span', { class: 'wline wsmall' }, seen, sig)));
    const plates = [0, 1].map((i) => {
      const hearts = h('div', { class: 'ohearts' }), nm = h('div', { class: 'nm' });
      return { el: h('div', { class: `plate s${i}` }, hearts, nm), hearts, nm };
    });
    const banner = h('div', { class: 'hbanner', role: 'status', 'aria-live': 'polite' }), notice = h('div', { class: 'notice', role: 'status' }), modEl = h('div', { class: 'modtag', role: 'status' });
    const cross = h('div', { class: 'cross' });
    cross.innerHTML = crossSvg(cleanCross(settings.s.cross));
    const bar = h('div', { class: 'wbar', role: 'group', 'aria-label': 'Camera' }), chatbox = h('div', { class: 'chatbox' });
    const card = h('div', { class: 'wres' });
    const hud = h('div', { class: `hud whud${settings.s.noFlash ? ' noflash' : ''}`, style: `--gui:${settings.s.guiScale}`, 'aria-label': 'Duel display' }, top, info, ...plates.map((x) => x.el), cross, banner, notice, modEl, chatbox, bar, card);
    root.append(hud);
    const chat = new DuelChat(() => (ended ? 'everybody here' : 'the others watching'));
    chatbox.append(chat.el);
    input.onChat = () => chat.show();
    chat.onOpen = (on) => { input.typing = on; };

    let bannerTimer: ReturnType<typeof setTimeout> | null = null;
    const say = (big: string, sub: string, kind: string, ms: number) => {
      banner.className = `hbanner on k-${kind}`;
      banner.replaceChildren(h('div', { class: 'big' }, big), ...(sub ? [h('div', { class: 'sub' }, sub)] : []));
      if (bannerTimer) clearTimeout(bannerTimer);
      if (ms) bannerTimer = setTimeout(() => banner.classList.remove('on'), ms);
    };
    /** A reaction or an emote, for a moment under that player's card. */
    const bubble = (i: number, text: string, ico?: string) => {
      const c = cards[i]!.el;
      c.querySelector('.wbub')?.remove();
      const b = h('span', { class: 'wbub', role: 'status' }, ico ? icon(ico, 's') : null, text);
      c.append(b);
      setTimeout(() => b.remove(), 3500);
    };

    function drawWho(): void {
      out.setWho();
      for (const i of [0, 1] as const) {
        const w = host.who[i]!, c = cards[i]!, key = `${w.nick}|${w.skin}|${w.gear}`;
        if (c.key === key) continue;
        c.key = key;
        c.face.replaceChildren(head(w.skin, 46));
        c.name.replaceChildren(nameEl({ username: w.username, nick: w.nick, skin: w.skin }));
        c.el.title = `Follow ${w.nick}`;
        plates[i]!.nm.textContent = w.nick;
        vms[i]!.setSkin(w.skin);
        vms[i]!.setGear(w.gear);
      }
      const k = KITS[host.duel.kit];
      kitPic.replaceChildren(item(ITEMS[k.hotbar[0]![0]].sprite, 'ico'));
      what.textContent = k.name;
      where.textContent = mapInfo(host.duel.map.id).name;
      const r = ruleWords(host.duel.rules);
      rules.textContent = r.map((x, i) => (i ? x.toLowerCase() : x)).join(', ');
      rules.hidden = !r.length;
    }

    function drawBar(): void {
      const b = CAMS.map((c) => {
        const el = h('button', { type: 'button', class: mode === c.id ? 'on' : '', 'aria-pressed': String(mode === c.id), title: c.tip, 'data-cam': c.id }, icon(c.icon, 's'), c.name);
        el.addEventListener('click', () => setCam(c.id));
        return el;
      });
      const k = settings.s.keys, n = (a: 'forward' | 'left' | 'back' | 'right' | 'jump' | 'sneak') => keyName(k[a]);
      const hint = mode === 'fly'
        ? input.locked ? [kbd(`${n('forward')} ${n('left')} ${n('back')} ${n('right')}`), 'fly', kbd(n('jump')), 'up', kbd(n('sneak')), 'down', kbd('Esc'), 'frees the mouse'] : ['Click the game to fly']
        : mode === 'behind' ? (input.locked ? ['Move the mouse to look around', kbd('Esc'), 'frees the mouse'] : ['Click the game to look around']) : [`You see what ${host.who[side]!.nick} sees`];
      const swap = h('button', { class: 'btn sm', type: 'button', title: 'Follow the other player' }, icon('people', 's'), h('span', null, 'Other player'), kbd('Space'));
      swap.addEventListener('click', other);
      const leave = h('button', { class: 'btn sm wleave', type: 'button' }, icon('door', 's'), h('span', null, inLobby() ? 'Back to the lobby' : 'Leave'), kbd('Esc'));
      leave.addEventListener('click', () => { sound.ui('click'); away(); });
      bar.replaceChildren(h('div', { class: 'whint' }, ...hint), h('div', { class: 'wrow' }, h('div', { class: 'seg' }, ...b), kbd('C'), mode === 'fly' ? '' : swap, leave));
      for (const i of [0, 1]) cards[i]!.el.classList.toggle('on', mode !== 'fly' && side === i);
    }

    let roundStart = -1, lastCount = -1, line = '';
    function drawTop(o: [Pose, Pose]): void {
      const d = host.duel, st = settings.s.hudStyle;
      for (const i of [0, 1] as const) {
        const c = cards[i]!, pl = d.players[i]!, hp = Math.max(0, Math.ceil(o[i].health)), abs = Math.ceil(pl.absorption), hk = `${hp}:${abs}`;
        if (c.hp !== hk) {
          c.hp = hk;
          c.hearts.innerHTML = plates[i]!.hearts.innerHTML = heartRow(hp, abs, st.hearts, st.heartC);
          c.hearts.setAttribute('aria-label', `${host.who[i]!.nick}'s health: ${hp} of 20`);
          c.el.classList.toggle('low', hp > 0 && hp <= 6);
        }
        c.el.classList.toggle('dead', !o[i].alive);
        // Their hotbar: what is left of arrows, apples, potions and blocks, and what they hold.
        const slots = [...pl.inv, pl.off], sk = `${pl.slot}|${pl.arrows}|${slots.map((s) => `${s.n ? s.id : ''}${s.n}`).join()}`;
        if (c.slots === sk) continue;
        c.slots = sk;
        c.bar.replaceChildren(...slots.flatMap((s, n) => (s.id && s.n > 0 ? [h('i', { class: `${n === pl.slot ? 'on' : ''}${n === 6 ? ' off' : ''}`, title: ITEMS[s.id].name }, item(ITEMS[s.id].sprite), s.id === 'bow' ? h('em', null, String(pl.arrows)) : s.n > 1 ? h('em', null, String(s.n)) : null)] : [])));
      }
      const secs = d.phase === 'fight' && roundStart >= 0 ? `, ${fmtTime(Math.max(0, (d.tick - roundStart) / 20))}` : '';
      const now = `${d.round}${secs}|${d.score}|${d.rules.firstTo}|${host.watchers}|${host.ping}`;
      if (now !== line) {
        line = now;
        roundEl.textContent = `Round ${d.round}${secs}`;
        score.replaceChildren(h('span', { class: 'a' }, String(d.score[0])), h('i', null, '-'), h('span', { class: 'b' }, String(d.score[1])));
        const n = d.rules.firstTo, pip = (s: number, c: string) => Array.from({ length: n }, (_, i) => h('i', { class: i < s ? c : '' }));
        pips.replaceChildren(...pip(d.score[0], 'b'), h('span', { class: 'gap' }), ...pip(d.score[1], 'r'));
        seen.replaceChildren(icon('eye', 's'), `${host.watchers} watching`);
        sig.replaceChildren(icon('signal', 's'), host.ping ? `${host.ping} ms` : '...');
      }
      if (d.phase === 'countdown') {
        const n = Math.ceil(d.phaseTicks / 20);
        if (n !== lastCount) {
          lastCount = n;
          if (n <= 3 && n > 0) {
            say(String(n), `Round ${d.round}`, 'count', 900);
            sound.play('count', 'combat', { vol: 0.6 });
          } else if (n > 3) say(`Round ${d.round}`, d.round === 1 ? `First to ${d.rules.firstTo}` : `${d.score[0]} - ${d.score[1]}`, 'count', 0);
        }
      }
      const gone = [0, 1].find((i) => !host.who[i]!.connected);
      const text = ended || gone === undefined ? '' : host.opponentAway
        ? `${host.who[gone]!.nick} lost connection, ${Math.max(0, Math.ceil((host.opponentAway - Date.now()) / 1000))} s to come back` : `Waiting for ${host.who[gone]!.nick} to join`;
      if (notice.textContent !== text) notice.textContent = text;
      notice.classList.toggle('on', !!text);
    }

    /** Names and hearts over both heads; behind a block they are only fainter: watching is not playing. */
    function drawPlates(o: [Pose, Pose]): void {
      for (const i of [0, 1] as const) {
        const v = o[i], el = plates[i]!.el, topY = v.y + (v.sneaking ? BODY.sneakHeight : BODY.height);
        at.set(v.x, topY + 0.35, v.z);
        const dx = v.x - cam.position.x, dy = topY - 0.2 - cam.position.y, dz = v.z - cam.position.z, d = Math.hypot(dx, dy, dz) || 1;
        const hid = rayBlock(host.duel.world, cam.position.x, cam.position.y, cam.position.z, dx / d, dy / d, dz / d, d) < d;
        at.project(cam);
        const on = at.z < 1 && Math.abs(at.x) < 1.1 && Math.abs(at.y) < 1.1 && v.alive && out.inside !== i && !(mode === 'behind' && side === i);
        el.style.display = on ? '' : 'none';
        if (!on) continue;
        el.style.opacity = hid ? '.45' : '1';
        el.style.transform = `translate(${((at.x * 0.5 + 0.5) * innerWidth).toFixed(0)}px, ${((-at.y * 0.5 + 0.5) * innerHeight).toFixed(0)}px) translate(-50%, -100%)`;
      }
    }

    // ------------------------------------------------------------------ what happens
    let ended = false, final: { skip: () => void } | null = null, finalDone = false, showResult = false;
    host.onEvent = (e: DuelEvent) => {
      out.event(e);
      if (e.t === 'swing') swung[e.p] = true;
      if (e.t === 'hit' && out.inside === e.a) vms[side].impact();
      if (e.t === 'phase' && e.phase === 'countdown') lastCount = -1;
      if (e.t === 'phase' && e.phase === 'fight') {
        roundStart = host.duel.tick;
        say('FIGHT', '', 'fight', 900);
        sound.play('fight', 'combat', { vol: 0.7 });
      }
      if (e.t === 'round') {
        const w = e.winner, last = w >= 0 && Math.max(...e.score) >= host.duel.rules.firstTo;
        sound.play('round-win', 'combat', { vol: 0.7 });
        if (last) return finalKill(w, e.score);
        say(w < 0 ? 'DRAW' : host.who[w]!.nick.toUpperCase(), w < 0 ? `${e.score[0]} - ${e.score[1]}` : `takes round ${host.duel.round}, ${e.score[0]} - ${e.score[1]}`, w === 0 ? 'win' : 'lose', 2600);
      }
    };
    const winText = (w: number, s: [number, number]) => say(`${host.who[w]!.nick.toUpperCase()} WINS`, `${s[0]} - ${s[1]}`, w === 0 ? 'win' : 'lose', 0);

    /** The final kill (section 21), as the two players see it: slowed, then the winner's pose. */
    function finalKill(w: number, s: [number, number]): void {
      if (final || finalDone) return;
      const skip = h('div', { class: 'finalbar', role: 'button', tabindex: '0', 'aria-label': 'Skip the final kill' }, h('div', { class: 'lb top' }), h('div', { class: 'lb bot' }, h('span', { class: 'fk' }, 'Final kill'), h('span', { class: 'skip' }, 'Skip', kbd('Space'))));
      setTimeout(() => {
        if (ctx.gone) return;
        cinema = true;
        input.unlock();
        root.classList.add('cinema');
        root.append(skip);
        skip.addEventListener('click', () => final?.skip());
        for (const v of vms) {
          v.visible = false;
          v.render(0, nobob, 0, 0, 1);
        }
        out.models[0].root.visible = out.models[0].shadow.visible = false;
        cam.fov = 55;
        cam.updateProjectionMatrix();
        final = playFinalKill({
          rec: out.rec, who: [host.who[0]!, host.who[1]!], me: 0, winner: w, fx, camera: cam, oppModel: out.models[1],
          slow: fxProfile().slowMo, still: settings.s.reducedMotion, solid: (x, y, z) => host.duel.world.solid(x, y, z),
          onPose: () => {
            winText(w, s);
            sound.play('victory', 'combat', { vol: 0.8 });
          },
          onMark: (m, rate) => {
            if (m.kind !== 'swing') sound.play(m.kind === 'death' ? 'death' : m.strong ? 'hit-strong' : 'hit', 'combat', { vol: 0.7, rate });
          },
          onEnd: () => {
            skip.remove();
            root.classList.remove('cinema');
            cinema = false;
            final = null;
            finalDone = true;
            finish();
          },
        });
      }, 300);
    }

    const inLobby = () => !!social.room && !!host.code && social.room.code === host.code;
    function away(): void {
      if (inLobby()) nav.reset('room');
      else if (nav.stack.length > 1) nav.back();
      else nav.reset('home');
    }
    /** Both numbers of one row, the better one bright. */
    const statRow = (name: string, a: number, b: number, show: (n: number) => string = String) => h('div', { class: 'wst' }, h('b', { class: a > b ? 'best' : '' }, show(a)), h('span', null, name), h('b', { class: b > a ? 'best' : '' }, show(b)));
    function finish(): void {
      const r = host.result;
      if (!r || final || showResult || ctx.gone) return;
      if (!finalDone && !r.forfeit) return void setTimeout(finish, 400);
      showResult = ended = true;
      modBox.classList.remove('on');
      banner.classList.remove('on');
      drawResult(r);
    }
    function drawResult(r: MatchResult): void {
      const w = r.winner === 1 ? 1 : 0, [a, b] = r.stats as [MatchResult['stats'][number], MatchResult['stats'][number]];
      const acc = (s: MatchResult['stats'][number]) => (s.swings ? Math.round((s.hits / s.swings) * 100) : 0);
      const face = (i: 0 | 1) => {
        const x = host.who[i]!, f = h('button', { class: `wrf s${i}${w === i ? ' won' : ''}`, type: 'button', title: `Open ${x.nick}'s card` }, head(x.skin, 60), h('b', null, x.nick));
        f.addEventListener('click', () => openPerson({ username: x.username, nick: x.nick, skin: x.skin }));
        return f;
      };
      const votes = host.votes.flatMap((v, i) => (v ? [host.who[i]!.nick] : []));
      clear(card);
      card.className = 'wres on card hc-gold';
      card.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('trophy')), h('div', { class: 'col', style: 'gap:0;min-width:0' }, h('h2', null, `${host.who[w]!.nick.toUpperCase()} WINS`), h('span', { class: 'phsub' }, r.forfeit ? `${host.who[1 - w]!.nick} left the duel` : `${KITS[host.duel.kit].name} on ${mapInfo(host.duel.map.id).name}, ${fmtTime(r.durationS)}`))),
        h('div', { class: 'wrhead' }, face(0), h('div', { class: 'wscore' }, h('span', { class: 'a' }, String(r.score[0])), h('i', null, '-'), h('span', { class: 'b' }, String(r.score[1]))), face(1)),
        h('div', { class: 'wstats' }, statRow('Damage', a.damageDealt, b.damageDealt, (n) => n.toFixed(1)), statRow('Hits', a.hits, b.hits), statRow('Accuracy', acc(a), acc(b), (n) => `${n}%`), statRow('Critical hits', a.crits, b.crits), statRow('Longest combo', a.longestCombo, b.longestCombo)),
        h('div', { class: 'wrnote' }, votes.length ? icon('redo', 's') : icon('clock', 's'), votes.length ? `${votes.join(' and ')} want${votes.length > 1 ? '' : 's'} a rematch` : inLobby() ? 'The next duel of this lobby opens here by itself' : 'If they play again, you see that duel too'));
    }

    /** They play again, or this lobby starts its next duel: go along. */
    let moved = false;
    const follow = (id: string, l?: LiveMatch) => {
      if (moved || ctx.gone || !id || id === host.matchId) return;
      moved = true;
      nav.replace('watch', l ? paramsOf(l, host.code) : { ...p, matchId: id, kit: host.duel.kit, map: host.duel.map.id, code: host.code });
    };
    host.onInfo = (m) => {
      if (m.kind === 'rematch' && m.next) follow(m.next, lobby.live.find((l) => l.id === m.next));
      else if (m.kind === 'rematch' && showResult && host.result) drawResult(host.result);
    };
    const nextInLobby = () => {
      const r = social.room;
      // Someone put on a seat gets their own duel through the queue; the bench goes along.
      if (ended && r && r.code === host.code && r.playing && !r.seats.includes(account.user?.username ?? '')) follow(r.playing, lobby.live.find((l) => l.id === r.playing));
    };
    ctx.cleanup(social.on(nextInLobby));
    ctx.cleanup(lobby.on(nextInLobby));

    // ------------------------------------------------------------------ connection
    const over = h('div', { class: 'gover' });
    root.append(over);
    let shown = '';
    function drawOver(): void {
      const st = host.state;
      const left = st === 'reconnecting' ? Math.max(0, Math.ceil((host.reconnectUntil - Date.now()) / 1000)) : 0, key = `${st}${left}`;
      if (key === shown) return;
      shown = key;
      clear(over);
      const on = st === 'connecting' || st === 'reconnecting' || (st === 'failed' && !showResult);
      over.classList.toggle('on', on);
      if (!on) return;
      if (st === 'failed') loading.drop();
      hud.hidden = st === 'failed' && !built;
      over.append(h('div', { class: 'gcard card hc-blue' },
        h('div', { class: 'ph' }, h('span', { class: 'itile' }, st === 'failed' ? icon('eye') : h('span', { class: 'spin' })), h('h2', null, st === 'failed' ? "YOU CAN'T WATCH THIS DUEL" : st === 'connecting' ? 'OPENING THE DUEL' : 'RECONNECTING')),
        h('p', { class: 'muted' }, st === 'failed' ? host.failReason : st === 'connecting' ? 'Connecting to the duel.' : `The connection dropped. Trying again for ${left} s.`),
        btn(inLobby() ? 'Back to the lobby' : 'Back', { cls: st === 'failed' ? 'primary' : 'ghost', key: 'Esc', onClick: away })));
    }
    host.onChange = () => {
      drawWho();
      drawOver();
      if (host.state === 'ended') finish();
    };
    host.onEmote = (i, id) => {
      out.emote(i, id);
      bubble(i, emoteVerb(id));
    };
    host.onReact = (i, id) => {
      const r = REACTIONS.find((x) => x.id === id);
      if (r) bubble(i, r.text, r.icon);
    };
    let stopped = false;
    host.onMods = () => {
      tools?.changed();
      if (host.duel.mods.paused !== stopped) {
        stopped = host.duel.mods.paused;
        if (stopped) say('PAUSED', `${host.modBy || 'The owner'} paused the duel`, 'count', 0);
        else say('GO ON', '', 'fight', 900);
      }
      modEl.classList.toggle('on', host.modded);
      modEl.replaceChildren(icon('hammer', 's'), h('b', null, 'Owner tools'), `${host.modBy || 'The owner'} uses them here. This duel counts for nobody's record.`);
    };

    // ------------------------------------------------------------------ the frame
    host.onTick = () => {
      for (const i of [0, 1] as const) {
        const pl: PlayerState = host.duel.players[i]!, o = out.pose[i];
        vms[i].tick({ charge: charge(pl, weaponOf(pl).cooldownTicks), swung: swung[i]!, yaw: o.yaw, pitch: o.pitch, main: o.main, off: o.off, using: o.using, useOff: o.useOff, useTicks: o.useTicks, pos: [o.x, o.y, o.z], onGround: o.onGround });
        vms[i].lightFrom(host.duel.world, o.x, o.y + BODY.eye, o.z);
        swung[i] = false;
      }
    };
    const unFrame = engine.on((dt) => {
      if (ctx.gone) return;
      if (built && loading.up && host.state !== 'connecting') {
        engine.covered = false;
        loading.hide();
      }
      host.frame(dt * 1000);
      if (cinema) return;
      const o: [Pose, Pose] = [host.pose(0), host.pose(1)];
      placeCamera(dt, o);
      if (!fx.holding) out.frame(dt);
      for (const i of [0, 1] as const) {
        vms[i].visible = out.inside === i;
        vms[i].render(host.alpha, nobob, o[i].yaw, o[i].pitch, innerWidth / Math.max(1, innerHeight));
      }
      cross.classList.toggle('on', out.inside >= 0);
      props.update(host.props(), host.alpha, cam, performance.now() / 1000);
      fx.frame(dt, cam);
      tools?.frame(dt);
      drawTop(o);
      drawPlates(o);
      if (host.state === 'reconnecting') drawOver();
    });

    // ------------------------------------------------------------------ the owner's mod menu (section 42)
    const modBox = h('div', { class: 'gover mods' });
    root.append(modBox);
    const modsShown = () => modBox.classList.contains('on');
    const tools = !account.user?.owner ? null : new ModTools({
      host, input, cam, root, watching: true, open: modsShown,
      close: () => modBox.classList.remove('on'),
      toggle: () => {
        if (modsShown()) return void modBox.classList.remove('on');
        if (ended || cinema || host.state !== 'playing') return;
        input.unlock();
        modBox.classList.add('on');
        menu!.refresh();
      },
    });
    const menu = tools && new ModMenu(tools);
    if (menu) modBox.append(menu.el);

    // ------------------------------------------------------------------ mouse and keys
    catcher.addEventListener('mousedown', () => {
      chat.close();
      if (mode !== 'eyes' && !cinema && !input.locked) input.lock();
    });
    input.onLock = () => drawBar();
    const onKey = (e: KeyboardEvent) => {
      if (chat.open || popup.open || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
      if (final && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault();
        e.stopPropagation();
        return final.skip();
      }
      if (cinema || modsShown()) return;
      if (e.code === 'Digit1' || e.code === 'Digit2') setCam(mode === 'fly' ? 'behind' : mode, e.code === 'Digit1' ? 0 : 1);
      else if (e.code === 'KeyC') setCam(CAMS[(CAMS.findIndex((c) => c.id === mode) + 1) % CAMS.length]!.id);
      else if (e.code === 'Space' && mode !== 'fly') other();
      else if (e.code === settings.s.keys.chat && !input.locked) chat.show();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey, { capture: true });
    escape = () => {
      if (final) final.skip();
      else away();
    };

    lobby.state('watch', host.matchId);
    drawWho();
    drawBar();
    drawOver();
    host.onMods();
    if (import.meta.env.DEV) Object.assign(window, { __watch: { host, input, out, cam, tools, menu, get mode() { return mode; }, get side() { return side; } } });

    ctx.cleanup(() => {
      escape = null;
      document.removeEventListener('keydown', onKey, { capture: true });
      unFrame();
      loading.drop();
      engine.covered = false;
      final?.skip();
      if (bannerTimer) clearTimeout(bannerTimer);
      chat.dispose();
      menu?.dispose();
      tools?.dispose();
      input.detach();
      for (const f of removeViews) f();
      for (const v of vms) v.dispose();
      out.dispose();
      fx.dispose();
      props.dispose();
      cam.fov = baseFov;
      cam.updateProjectionMatrix();
      host.dispose();
      if (!moved) lobby.state('menu');
    });
  },
  onKey(e) {
    // Y and N answer a corner card, as in a duel.
    if (!(e.target instanceof HTMLInputElement) && noteKey(e)) return true;
    if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement)) {
      escape?.();
      return true;
    }
    return false;
  },
});
