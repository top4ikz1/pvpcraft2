/**
 * Play and Queue (sections 7 to 9, 16, 19, 20, 26, 28): Quick Duel first and largest with every kit. Pick a kit to
 * see its preview (hotbar, off-hand, armor and its healing rule) and tick every kit you are happy to play: the first
 * match found wins. Kit and map are preselected from last time and change without leaving the queue. Maps can be
 * starred as favorites; the map is banned and drawn once a player is found. Who else is waiting, an estimated wait,
 * Cancel, warm-up while waiting, and the bot offer after 15 s. Bot duels (4 levels) use the same kit and any arena.
 * Training (section 12): the tutorial and one lesson per kit with its goal and your best.
 */
import { h, btn, icon, clear, head, botTag, kbd, fmtTime, toggle, disable } from '../core/dom.ts';
import { register, nav, errorBox, toast } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { lobby, queueKits } from '../net/lobby.ts';
import { queue } from '../net/queue.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { mapInfo, mapsInOrder, isFav, toggleFav } from '../game/map-info.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { LESSONS, best } from '../game/coach.ts';
import { ARMOR, BOT_LEVELS, ITEMS, KITS, KIT_ORDER, weaponStats, type Kit, type KitId } from '../../../shared/src/config/game.ts';
import { ARENAS } from '../../../shared/src/world/maps.ts';
import { STYLE_NAMES, botById, botsAtLevel } from '../../../shared/src/bot/roster.ts';
import { sound } from '../core/sound.ts';

const BOT_TEXT = [
  'Slow to react, swings early and often misses. A good first opponent.',
  'Reacts like a casual player, strafes a little and sometimes resets its sprint.',
  'Quick, strafes a lot, uses sprint resets and the odd critical hit.',
  'Fast reactions, steady aim, sprint resets and crit jumps. Strafe well and it still misses.',
];

export { KIT_ART };

const HEALING: Record<Kit['healing'], string> = {
  none: 'None during a round',
  apples: 'Golden apples only',
  potions: 'Healing potions, 3 s apart',
  apples_regen: 'Golden apples, slow regeneration',
  apples_potions: 'Golden apples and potions',
};

register({
  id: 'play', title: 'Play', layout: 'menu', nav: 'play', auth: true,
  render(ctx) {
    void showMenuWorld();
    lobby.connect();

    // ------------------------------------------------------------------ kits
    let kit: KitId = settings.s.lastKit;
    const grid = h('div', { class: 'kitgrid', role: 'radiogroup', 'aria-label': 'Kit' });
    const preview = h('div', { class: 'kitprev' });
    const queueLine = h('span', { class: 'r' });
    /** Re-send the queue with the new kits, keeping the place (section 20: change without leaving the queue). */
    const requeue = () => {
      if (queue.state === 'queued') lobby.queue();
    };
    const setTicks = (list: KitId[]) => {
      settings.set('queueKits', KIT_ORDER.filter((k) => list.includes(k)));
      requeue();
    };
    const drawKits = () => {
      clear(grid);
      const ticked = queueKits();
      for (const id of KIT_ORDER) {
        const k = KITS[id];
        const on = id === kit, tick = ticked.includes(id);
        const tile = h('button', { class: `kt${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), title: k.rule },
          h('img', { src: `/assets/items/${KIT_ART[id]}.png`, alt: '', draggable: 'false' }),
          h('span', { class: 'nm' }, k.name),
          k.casual ? h('span', { class: 'cas' }, 'Casual') : null);
        tile.addEventListener('click', () => {
          if (kit === id) return;
          kit = id;
          settings.set('lastKit', id);
          // The kit you pick is always one you queue for.
          if (!settings.s.queueKits.includes(id)) setTicks([...queueKits(), id]);
          sound.ui('toggle');
          drawKits();
        });
        const box = h('button', { class: `ktick${tick ? ' on' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(tick), 'aria-label': `Queue for ${k.name}`, title: tick ? `Queueing for ${k.name}. Click to stop.` : `Also queue for ${k.name}` }, tick ? icon('check', 's') : null);
        box.addEventListener('click', () => {
          const now = queueKits();
          if (tick && now.length === 1) {
            toast('Queue for at least one kit.', 'info');
            return;
          }
          setTicks(tick ? now.filter((x) => x !== id) : [...now, id]);
          sound.ui('toggle');
          drawKits();
        });
        grid.append(h('div', { class: 'ktcell' }, tile, box));
      }
      const names = ticked.map((k) => KITS[k].short);
      queueLine.textContent = ticked.length === 1 ? `Queueing for ${KITS[ticked[0]!].name}` : `Queueing for ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
      drawPreview();
      drawQueue();
      drawBotKit();
    };

    const drawPreview = () => {
      clear(preview);
      const k = KITS[kit];
      const slot = (st: [string, number] | null, key: string, sel: boolean) => {
        const it = st ? ITEMS[st[0] as keyof typeof ITEMS] : null;
        return h('span', { class: `mslot${sel ? ' on' : ''}${it ? '' : ' empty'}`, title: it ? it.name : 'Empty' },
          h('span', { class: 'k' }, key),
          it ? h('img', { class: 'px', src: `/assets/items/${it.sprite}.png`, alt: '', draggable: 'false' }) : null,
          it && st![0] === 'bow' ? h('span', { class: 'n' }, String(k.arrows)) : it && st![1] > 1 ? h('span', { class: 'n' }, String(st![1])) : null);
      };
      const bar = h('div', { class: 'row kbar', style: 'gap:4px' }, ...k.hotbar.map((st, i) => slot(st, String(i + 1), i === 0)));
      if (k.offhand) bar.append(h('span', { class: 'offsep', title: 'Off-hand: F swaps it with your hand' }, 'F'), slot(k.offhand, '', false));
      const a = ARMOR[k.armor];
      const armorText = [`blocks ${Math.round(a.reduction * 100)}%`, a.speedMul > 1 ? `${Math.round((a.speedMul - 1) * 100)}% faster` : '', a.knockbackResist ? `${Math.round(a.knockbackResist * 100)}% less knockback` : ''].filter(Boolean).join(', ');
      const main = k.hotbar[0]?.[0];
      const w = main ? weaponStats(main) : null;
      preview.append(
        h('div', { class: 'row between wrap', style: 'gap:8px' },
          h('div', { class: 'row', style: 'gap:8px' }, h('h3', null, k.name), k.casual ? h('span', { class: 'cas' }, 'Casual only: never ranked') : null),
          h('span', { class: 'tiny dim' }, 'Same kit for both players')),
        bar,
        h('div', { class: 'rules3' },
          rule('heart', 'Healing', HEALING[k.healing]),
          rule('check', 'Reset', 'Everything restored between rounds'),
          rule('lock', 'Armor', `${a.name}: ${armorText}`)),
        h('div', { class: 'small muted' }, k.rule),
        h('div', { class: 'tiny dim' }, w ? `${w.name}: ${w.damage} damage, ${(w.cooldownTicks / 20).toFixed(2).replace(/0$/, '')} s to full charge, ${w.reach} blocks reach.` : ''));
    };

    // ------------------------------------------------------------------ maps (favorites; the map itself is banned and drawn)
    const mapRow = h('div', { class: 'mapstrip' });
    const drawMaps = () => {
      clear(mapRow);
      for (const id of mapsInOrder()) {
        const m = mapInfo(id);
        const fav = isFav(id);
        const star = h('button', { class: `star${fav ? ' on' : ''}`, type: 'button', 'aria-pressed': String(fav), 'aria-label': fav ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`, title: fav ? 'Favorite: listed first, and random bot duels use favorites' : 'Add to favorites' }, fav ? '★' : '☆');
        star.addEventListener('click', () => {
          toggleFav(id);
          sound.ui('toggle');
          drawMaps();
          drawBotMaps();
        });
        mapRow.append(h('div', { class: 'map', style: `background-image:url(${m.img})` }, star,
          id === settings.s.lastMap ? h('span', { class: 'tag' }, 'Last played') : null,
          h('div', { class: 't' }, h('b', null, m.name), h('span', null, m.blurb))));
      }
    };

    // ------------------------------------------------------------------ queue panel
    const qpanel = h('div', { class: 'queue' });
    const waitList = h('div');
    const est = h('div', { class: 'est' });
    const findBtn = h('button', { class: 'btn primary findbtn', type: 'button' }, icon('swords'), h('span', null, 'Find duel'), kbd('Enter'));
    findBtn.addEventListener('click', () => find());
    const limitMsg = h('div');
    const find = () => {
      if (queue.state !== 'idle') return;
      sound.ui('click');
      if (!queue.start()) toast("Can't reach the game server. Try a bot duel.", 'bad');
    };
    const botNow = toggle(settings.s.fillBotNow, (v) => settings.set('fillBotNow', v), 'Offer a bot right away');
    const drawQueue = () => {
      clear(qpanel);
      clear(waitList);
      const me = account.user!.username;
      const mine = queueKits();
      const waiting = lobby.online.filter((o) => o.state === 'queue' && o.username !== me);
      for (const w of waiting.slice(0, 5)) {
        const theirs = KITS[w.kit as KitId]?.name ?? 'Sword';
        waitList.append(h('div', { class: 'wait' }, head(w.skin || 's1', 36), h('div', { class: 'who' }, h('b', null, w.nick), h('span', null, `${theirs} · waiting ${fmtTime((Date.now() - w.since) / 1000)}`))));
      }
      if (!waiting.length) waitList.append(h('div', { class: 'small muted', style: 'padding:6px 0' }, queue.state === 'queued' ? 'Only you right now.' : 'Nobody is waiting right now.'));
      clear(est);
      const e = lobby.est;
      est.append(icon('clock'), h('div', { class: 'col', style: 'gap:0' }, h('b', null, !lobby.connected ? 'Offline' : e === null ? 'No one else online' : `About ${e} s`), h('span', { class: 'tiny muted' }, e === null ? 'A bot duel is offered at once.' : 'No human after 15 s? You get a bot offer.')));
      qpanel.append(h('div', { class: 'ph', style: 'margin-bottom:0' }, h('span', { class: 'itile sm' }, icon('people')), h('h3', null, 'Waiting now'), h('span', { class: 'meta' }, mine.length === 1 ? KITS[mine[0]!].short : `${mine.length} kits`)), waitList, est, limitMsg);
      if (!lobby.connected) {
        qpanel.append(errorBox(lobby.problem || "Can't reach the game server. Bot duels still work.", () => lobby.refresh()));
        disable(findBtn, 'Not connected to the game server');
      } else disable(findBtn, null);
      if (queue.state === 'ban') {
        qpanel.append(h('div', { class: 'qstate col' }, h('div', { class: 'row', style: 'gap:8px' }, h('span', { class: 'live' }), h('b', { class: 'h' }, 'Player found: banning maps'))));
      } else if (queue.state === 'queued') {
        const s = queue.waitedS;
        const box = h('div', { class: 'qstate col' },
          h('div', { class: 'row between' }, h('span', { class: 'row', style: 'gap:8px' }, h('span', { class: 'live' }), h('b', { class: 'h' }, 'Looking for a player')), h('b', { class: 'num' }, fmtTime(s))),
          h('div', { class: 'row wrap', style: 'gap:8px' },
            btn('Warm up while you wait', { cls: 'sm', icon: 'target', onClick: () => nav.go('game', { mode: 'warmup', kit }) }),
            btn('Cancel', { cls: 'sm ghost', key: 'Esc', onClick: () => { queue.cancel(); sound.ui('back'); } })));
        if (queue.offerBot) {
          box.append(h('div', { class: 'botoffer' },
            h('div', { class: 'row', style: 'gap:8px' }, botTag(), h('b', null, 'No one yet. Play a bot while you wait?')),
            h('div', { class: 'tiny muted' }, 'If a person queues before round 1 ends, you can switch to them.'),
            btn(`Bot duel: ${BOT_LEVELS[settings.s.botLevel]!.name}, ${KITS[kit].name}`, { cls: 'primary sm', onClick: () => startBotFromQueue(kit) })));
        }
        qpanel.append(box);
      } else {
        qpanel.append(h('div', { class: 'forge', style: 'margin-top:auto' }, findBtn),
          h('label', { class: 'row small muted', style: 'gap:8px;justify-content:space-between' }, h('span', null, 'Offer a bot right away'), botNow));
      }
    };
    ctx.cleanup(lobby.on(drawQueue));
    ctx.cleanup(queue.on(drawQueue));
    if (ctx.params['autoQueue'] && queue.state === 'idle') find();

    // Free daily limit (section 41): say so before anyone queues.
    api<{ hoursLeft: number; resetAt: number }>('GET', '/api/status').then((st) => {
      if (ctx.gone || st.hoursLeft > 0.2) return;
      limitMsg.append(errorBox(`Today's free server time is almost used up. Online duels come back at ${new Date(st.resetAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Bot duels always work.`));
    }, () => {});

    // ------------------------------------------------------------------ bot duels
    let level = settings.s.botLevel;
    const levels = h('div', { class: 'levels', role: 'radiogroup', 'aria-label': 'Bot level' });
    const levelText = h('div', { class: 'small muted' });
    const drawLevels = () => {
      clear(levels);
      BOT_LEVELS.forEach((l, i) => {
        const b = h('button', { class: `lvlbtn${i === level ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(i === level) }, h('b', null, l.name), h('span', { class: 'tiny dim' }, `Reacts in about ${l.reactMs} ms`));
        b.addEventListener('click', () => {
          level = i;
          settings.set('botLevel', i);
          // A named bot has its own level: picking another level means any bot of that level.
          if (botById(settings.s.botPick)?.level !== i) settings.set('botPick', '');
          sound.ui('toggle');
          drawLevels();
        });
        levels.append(b);
      });
      levelText.textContent = BOT_TEXT[level] ?? '';
      drawOpponents();
    };

    // The named bots of the level (section 35): any of them, or one with its own style, kit and map.
    const opponents = h('div', { class: 'mapchips', role: 'radiogroup', 'aria-label': 'Opponent' });
    const profile = h('div', { class: 'botprof' });
    const drawOpponents = () => {
      clear(opponents);
      clear(profile);
      const pool = botsAtLevel(level);
      const picked = pool.find((b) => b.id === settings.s.botPick) ?? null;
      const chip = (id: string, label: (Node | string)[], title: string) => {
        const on = (picked?.id ?? '') === id;
        const b = h('button', { class: `chipbtn opp${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), title }, ...label);
        b.addEventListener('click', () => {
          settings.set('botPick', id);
          sound.ui('toggle');
          drawOpponents();
        });
        opponents.append(b);
      };
      chip('', [`Any ${BOT_LEVELS[level]!.name} bot`], 'A different bot of this level each duel');
      for (const b of pool) chip(b.id, [head(b.skin, 20), b.name], `${STYLE_NAMES[b.style]}: ${b.blurb}`);
      if (!picked) {
        profile.append(h('span', { class: 'small muted' }, `Each duel is against one of ${pool.map((b) => b.name).join(', ').replace(/, ([^,]*)$/, ' or $1')}, picked at random.`));
        return;
      }
      const rec = settings.s.botRecord[picked.id];
      const use = btn('Use their kit and map', {
        cls: 'sm ghost', onClick: () => {
          kit = picked.kit;
          settings.set('lastKit', picked.kit);
          if (!settings.s.queueKits.includes(picked.kit)) settings.set('queueKits', KIT_ORDER.filter((k) => [...queueKits(), picked.kit].includes(k)));
          settings.set('botMap', picked.map);
          sound.ui('toggle');
          drawKits();
          drawBotMaps();
        },
      });
      profile.append(head(picked.skin, 44),
        h('div', { class: 'col', style: 'gap:2px;min-width:0;flex:1' },
          h('div', { class: 'row wrap', style: 'gap:8px' }, h('b', null, picked.name), botTag(), h('span', { class: 'small muted' }, `${STYLE_NAMES[picked.style]} · ${BOT_LEVELS[picked.level]!.name}`)),
          h('span', { class: 'small' }, picked.blurb),
          h('span', { class: 'tiny dim' }, `Likes ${KITS[picked.kit].name} on ${mapInfo(picked.map).name}`, ' · ', rec ? `You: ${rec[0]} won, ${rec[1]} lost` : 'You have not played them yet')),
        use);
    };
    const botKit = h('span', { class: 'row', style: 'gap:6px' });
    const drawBotKit = () => {
      clear(botKit);
      botKit.append(h('img', { class: 'px ico', src: `/assets/items/${KIT_ART[kit]}.png`, alt: '' }), h('b', null, KITS[kit].name), h('span', { class: 'muted' }, '(pick above)'));
    };
    const botMaps = h('div', { class: 'mapchips', role: 'radiogroup', 'aria-label': 'Bot duel map' });
    const drawBotMaps = () => {
      clear(botMaps);
      // Every arena: the open ones, then the ones with buildings (out of Quick Duel, still here).
      const cur = settings.s.botMap === 'random' || ARENAS.includes(settings.s.botMap) ? settings.s.botMap : 'random';
      const favs = settings.s.favMaps.filter((m) => ARENAS.includes(m));
      const opts: [string, string][] = [['random', favs.length ? 'Random favorite' : 'Random'], ...mapsInOrder(ARENAS).map((id): [string, string] => [id, mapInfo(id).name])];
      for (const [id, label] of opts) {
        const b = h('button', { class: `chipbtn${cur === id ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(cur === id) }, id !== 'random' && isFav(id) ? '★ ' : '', label);
        b.addEventListener('click', () => {
          settings.set('botMap', id);
          sound.ui('toggle');
          drawBotMaps();
        });
        botMaps.append(b);
      }
    };
    drawLevels();
    drawMaps();
    drawBotMaps();
    drawKits();

    const playBot = () => {
      settings.set('lastMode', 'bot');
      nav.go('game', { mode: 'bot', level, bot: botById(settings.s.botPick)?.level === level ? settings.s.botPick : undefined, kit, map: settings.s.botMap });
    };

    // ------------------------------------------------------------------ training (section 12): tutorial and lessons
    const tutBest = best('tutorial');
    const lessonsGrid = h('div', { class: 'lessons' }, ...LESSONS.map((l) => {
      const b = best(l.id);
      const met = b !== null && b >= l.goal;
      const el = h('button', { class: 'lesson', type: 'button' },
        h('span', { class: 'lk' }, h('img', { src: `/assets/items/${KIT_ART[l.kit]}.png`, alt: '' }), KITS[l.kit].name),
        h('b', null, l.title), h('span', { class: 'g' }, l.goalText),
        h('span', { class: `bs${met ? ' met' : ''}` }, b === null ? 'Not tried yet' : met ? `✓ Goal met · best ${b}` : `Best ${b}`));
      el.addEventListener('click', () => {
        sound.ui('click');
        nav.go('game', { mode: 'lesson', lesson: l.id });
      });
      return el;
    }));
    const done = settings.s.tutorialDone;
    const trainCard = h('section', { class: 'card traincard' },
      h('div', { class: 'row wrap', style: 'gap:var(--s3)' }, h('span', { class: 'itile' }, icon('star')),
        h('div', { class: 'col', style: 'gap:0;flex:1;min-width:200px' }, h('h2', null, 'Training'),
          h('span', { class: 'small muted' }, 'Learn the basics, then practise one skill per kit. Runs on this computer and never changes ranked tiers.'))),
      h('div', { class: 'tut' },
        h('div', { class: 't' }, h('b', null, 'Tutorial'),
          h('span', { class: 'small muted' }, 'Move, sprint hit, charge timing, critical, shield, axe disable, win one round. Under 3 minutes.'),
          h('span', { class: 'tiny dim' }, done ? (tutBest !== null ? `Done · best ${fmtTime(tutBest)}` : 'Skipped') : 'Not done yet')),
        btn(done ? 'Play it again' : 'Start tutorial', { cls: done ? 'ghost' : 'primary', icon: 'star', onClick: () => nav.go('game', { mode: 'tutorial' }) })),
      h('div', { class: 'sub' }, icon('target', 's'), 'Lessons', h('span', { class: 'r' }, 'One per kit, each with a goal; your best is kept')),
      lessonsGrid);
    if (ctx.params['training']) requestAnimationFrame(() => trainCard.scrollIntoView({ block: 'start' }));

    ctx.root.append(
      h('section', { class: 'card qd marks' }, h('span', { class: 'mk tl' }), h('span', { class: 'mk br' }),
        h('div', { style: 'min-width:0' },
          h('div', { class: 'row', style: 'gap:var(--s3)' }, h('span', { class: 'itile' }, icon('swords')), h('div', { class: 'col', style: 'gap:0' }, h('h2', null, 'Quick Duel'), h('span', { class: 'small muted' }, '1v1 against a person, first to 3 rounds'))),
          h('div', { class: 'sub' }, icon('chest', 's'), 'Kit', queueLine),
          h('div', { class: 'tiny dim', style: 'margin:-4px 0 8px' }, 'Pick a kit to see it. Tick every kit you are happy to play: the first match found wins.'),
          grid, preview,
          h('div', { class: 'sub' }, icon('search', 's'), 'Map', h('span', { class: 'r' }, 'When a player is found, each bans one map; then random, never your last')), mapRow),
        qpanel),
      h('section', { class: 'card botcard' },
        h('div', { class: 'row wrap', style: 'gap:var(--s3)' }, h('span', { class: 'itile' }, icon('target')),
          h('div', { class: 'col', style: 'gap:0;flex:1;min-width:200px' }, h('h2', null, 'Bot duel ', botTag()), h('span', { class: 'small muted' }, 'Practice against a computer player on this computer. First to 3. Never changes ranked tiers.')),
          btn('Play bot duel', { cls: 'primary', icon: 'swords', onClick: playBot })),
        levels, levelText,
        h('div', { class: 'row small wrap', style: 'gap:8px' }, h('span', { class: 'muted' }, 'Opponent'), opponents),
        profile,
        h('div', { class: 'row wrap', style: 'gap:var(--s4)' },
          h('div', { class: 'row small', style: 'gap:8px' }, h('span', { class: 'muted' }, 'Kit'), botKit),
          h('div', { class: 'row small wrap', style: 'gap:8px' }, h('span', { class: 'muted' }, 'Map'), botMaps))),
      trainCard,
    );
  },
  onKey(e) {
    if (e.key === 'Escape' && queue.state === 'queued') {
      queue.cancel();
      sound.ui('back');
      return true;
    }
    if (e.key === 'Enter' && queue.state === 'idle' && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement)) {
      if (lobby.connected) queue.start();
      return true;
    }
    return false;
  },
});

function rule(ico: string, k: string, v: string): HTMLElement {
  return h('div', { class: 'rl' }, icon(ico, 's'), h('span', { class: 'k' }, k), h('span', { class: 'v' }, v));
}

/** Accept the bot offer: play a bot duel in the kit picked and stay open to a human for round 1 (section 20). */
function startBotFromQueue(kit: KitId): void {
  queue.cancel();
  settings.set('lastMode', 'quickduel');
  nav.go('game', { mode: 'bot', level: settings.s.botLevel, switchable: true, kit, map: settings.s.botMap });
}
