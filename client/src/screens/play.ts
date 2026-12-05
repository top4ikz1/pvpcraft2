/**
 * Play and Queue (sections 19, 20, 26, 28): Quick Duel first and largest, the kit preview with its healing rule,
 * the map, who else is waiting, an estimated wait, Cancel, warm-up while waiting, and the bot offer after 15 s.
 * Bot duels (the training bot, 4 levels) sit below. Other modes, map bans and custom lobbies come in later stages.
 */
import { h, btn, icon, clear, head, botTag, kbd, fmtTime, toggle, disable, item } from '../core/dom.ts';
import { register, nav, errorBox, toast } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { lobby } from '../net/lobby.ts';
import { queue } from '../net/queue.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { BOT_LEVELS, KITS, ARMOR, WEAPONS } from '../../../shared/src/config/game.ts';
import { sound } from '../core/sound.ts';

const BOT_TEXT = [
  'Slow to react and misses often. Good for learning the timing.',
  'Waits for a fuller charge and strafes a little.',
  'Quick, strafes a lot, uses sprint resets and the odd critical hit.',
  'Fast reactions, steady aim, sprint resets and crit jumps.',
];

register({
  id: 'play', title: 'Play', layout: 'menu', nav: 'play', auth: true,
  render(ctx) {
    void showMenuWorld();
    lobby.connect();
    const kit = KITS.sword, sword = WEAPONS.diamond_sword;

    // Kit preview: the hotbar, armor and the healing rule (section 9: show the rule on the kit preview).
    const hotbar = h('div', { class: 'row', style: 'gap:4px' }, ...kit.hotbar.map((w, i) => h('span', { class: `mslot${i === 0 ? ' on' : ' empty'}`, title: w ? sword.name : 'Empty' }, h('span', { class: 'k' }, String(i + 1)), w ? item('sword') : null)));
    const kitInfo = h('div', { class: 'kitinfo' },
      h('div', { class: 'kit on', role: 'radio', 'aria-checked': 'true' }, h('span', { class: 'art' }, h('img', { src: '/assets/items3d/sword.png', alt: '' })), h('span', { class: 'nm' }, 'Sword')),
      h('div', { class: 'col', style: 'gap:8px;min-width:0' }, hotbar,
        h('div', { class: 'rules3' },
          rule('heart', 'Healing', 'None during a round'),
          rule('check', 'Reset', 'Everything restored between rounds'),
          rule('lock', 'Armor', `${ARMOR.iron.name}: blocks ${Math.round(ARMOR.iron.reduction * 100)}%`)),
        h('div', { class: 'tiny dim' }, `${sword.name}: ${sword.damage} damage, ${(sword.cooldownTicks / 20).toFixed(1)} s to full charge, ${sword.reach} blocks reach. Same kit for both players.`)));

    const mapTile = h('div', { class: 'map', style: 'background-image:url(/assets/map-cloudstep.jpg)' }, h('div', { class: 't' }, h('b', null, 'Cloudstep'), h('span', null, 'Sky islands, mirrored for fairness. Watch the edges.')));

    // Queue panel.
    const qpanel = h('div', { class: 'queue' });
    const waitList = h('div');
    const est = h('div', { class: 'est' });
    const findBtn = h('button', { class: 'btn primary findbtn', type: 'button' }, icon('swords'), h('span', null, 'Find duel'), kbd('Enter'));
    findBtn.addEventListener('click', () => find());
    const limitMsg = h('div');
    const find = () => {
      if (queue.state === 'queued') return;
      sound.ui('click');
      if (!queue.start()) toast("Can't reach the game server. Try a bot duel.", 'bad');
    };
    const botNow = toggle(settings.s.fillBotNow, (v) => settings.set('fillBotNow', v), 'Offer a bot right away');
    const draw = () => {
      clear(qpanel);
      clear(waitList);
      const me = account.user!.username;
      const waiting = lobby.online.filter((o) => o.state === 'queue' && o.username !== me);
      for (const w of waiting.slice(0, 5)) waitList.append(h('div', { class: 'wait' }, head(w.skin || 's1', 36), h('div', { class: 'who' }, h('b', null, w.nick), h('span', null, `@${w.username} · waiting ${fmtTime((Date.now() - w.since) / 1000)}`))));
      if (!waiting.length) waitList.append(h('div', { class: 'small muted', style: 'padding:6px 0' }, queue.state === 'queued' ? 'Only you right now.' : 'Nobody is waiting right now.'));
      clear(est);
      const e = lobby.est;
      est.append(icon('clock'), h('div', { class: 'col', style: 'gap:0' }, h('b', null, !lobby.connected ? 'Offline' : e === null ? 'No one else online' : `About ${e} s`), h('span', { class: 'tiny muted' }, e === null ? 'A bot duel is offered at once.' : 'No human after 15 s? You get a bot offer.')));
      qpanel.append(h('div', { class: 'ph', style: 'margin-bottom:0' }, h('span', { class: 'itile sm' }, icon('people')), h('h3', null, 'Waiting now'), h('span', { class: 'meta' }, 'Sword')), waitList, est, limitMsg);
      if (!lobby.connected) {
        qpanel.append(errorBox(lobby.problem || "Can't reach the game server. Bot duels still work.", () => lobby.refresh()));
        disable(findBtn, 'Not connected to the game server');
      } else disable(findBtn, null);
      if (queue.state === 'queued') {
        const s = queue.waitedS;
        const box = h('div', { class: 'qstate col' },
          h('div', { class: 'row between' }, h('span', { class: 'row', style: 'gap:8px' }, h('span', { class: 'live' }), h('b', { class: 'h' }, 'Looking for a player')), h('b', { class: 'num' }, fmtTime(s))),
          h('div', { class: 'row wrap', style: 'gap:8px' },
            btn('Warm up while you wait', { cls: 'sm', icon: 'target', onClick: () => nav.go('game', { mode: 'warmup' }) }),
            btn('Cancel', { cls: 'sm ghost', key: 'Esc', onClick: () => { queue.cancel(); sound.ui('back'); } })));
        if (queue.offerBot) {
          box.append(h('div', { class: 'botoffer' },
            h('div', { class: 'row', style: 'gap:8px' }, botTag(), h('b', null, 'No one yet. Play a bot while you wait?')),
            h('div', { class: 'tiny muted' }, 'If a person queues before round 1 ends, you can switch to them.'),
            btn(`Bot duel: ${BOT_LEVELS[settings.s.botLevel]!.name}`, { cls: 'primary sm', onClick: () => startBotFromQueue() })));
        }
        qpanel.append(box);
      } else {
        qpanel.append(h('div', { class: 'forge', style: 'margin-top:auto' }, findBtn),
          h('label', { class: 'row small muted', style: 'gap:8px;justify-content:space-between' }, h('span', null, 'Offer a bot right away'), botNow));
      }
    };
    ctx.cleanup(lobby.on(draw));
    ctx.cleanup(queue.on(draw));
    draw();
    if (ctx.params['autoQueue'] && queue.state === 'idle') find();

    // Free daily limit (section 41): say so before anyone queues.
    api<{ hoursLeft: number; resetAt: number }>('GET', '/api/status').then((st) => {
      if (ctx.gone || st.hoursLeft > 0.2) return;
      limitMsg.append(errorBox(`Today's free server time is almost used up. Online duels come back at ${new Date(st.resetAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Bot duels always work.`));
    }, () => {});

    // Bot duels (the training bot).
    let level = settings.s.botLevel;
    const levels = h('div', { class: 'levels', role: 'radiogroup', 'aria-label': 'Bot level' });
    const levelText = h('div', { class: 'small muted' });
    const drawLevels = () => {
      clear(levels);
      BOT_LEVELS.forEach((l, i) => {
        const b = h('button', { class: `lvlbtn${i === level ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(i === level) }, h('b', null, l.name), h('span', { class: 'tiny dim' }, `Reacts in ${l.reactionTicks * 50} ms`));
        b.addEventListener('click', () => {
          level = i;
          settings.set('botLevel', i);
          sound.ui('toggle');
          drawLevels();
        });
        levels.append(b);
      });
      levelText.textContent = BOT_TEXT[level] ?? '';
    };
    drawLevels();

    ctx.root.append(
      h('section', { class: 'card qd marks' }, h('span', { class: 'mk tl' }), h('span', { class: 'mk br' }),
        h('div', null,
          h('div', { class: 'row', style: 'gap:var(--s3)' }, h('span', { class: 'itile' }, icon('swords')), h('div', { class: 'col', style: 'gap:0' }, h('h2', null, 'Quick Duel'), h('span', { class: 'small muted' }, '1v1 against a person, first to 3 rounds'))),
          h('div', { class: 'sub' }, icon('chest', 's'), 'Kit', h('span', { class: 'r' }, kit.rule)), kitInfo,
          h('div', { class: 'sub' }, icon('search', 's'), 'Map', h('span', { class: 'r' }, 'More maps and map bans come with the next update')), mapTile),
        qpanel),
      h('section', { class: 'card botcard' },
        h('div', { class: 'row wrap', style: 'gap:var(--s3)' }, h('span', { class: 'itile' }, icon('target')),
          h('div', { class: 'col', style: 'gap:0;flex:1;min-width:200px' }, h('h2', null, 'Bot duel ', botTag()), h('span', { class: 'small muted' }, 'Practice against a computer player on this computer. First to 3. Never changes ranked tiers.')),
          btn('Play bot duel', { cls: 'primary', icon: 'swords', onClick: () => { settings.set('lastMode', 'bot'); nav.go('game', { mode: 'bot', level }); } })),
        levels, levelText),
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

/** Accept the bot offer: play a bot duel and stay open to a human for round 1 (section 20). */
function startBotFromQueue(): void {
  queue.cancel();
  settings.set('lastMode', 'quickduel');
  nav.go('game', { mode: 'bot', level: settings.s.botLevel, switchable: true });
}
