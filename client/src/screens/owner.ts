/**
 * The owner panel (spec sections 28, 40, 41, 42): players, reports, live duels, announcements and events, the server's
 * numbers, the mod menu's setup and the action log. Opening it changes nothing for anybody else: every button here asks
 * the server, which checks the owner rights of the account again for each action and writes it down.
 */
import { h, append, ago, botTag, btn, clear, head as headEl, copyText, disable, icon, item, runBusy, spinner } from '../core/dom.ts';
import { addSearch, addTopButton, confirmBox, errorBox, nav, popup, register, toast, type Ctx } from '../core/ui.ts';
import { api, API_BASE, ApiError } from '../core/api.ts';
import { account } from '../core/account.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { social } from '../net/social.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { mapInfo } from '../game/map-info.ts';
import { MODES, isTeam } from '../../../shared/src/config/modes.ts';
import { KITS, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { CATALOG, CAT_NAMES, CAT_ONE, cosItem, type Cat, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { BAN_HOURS, CHAT, EVENT_ICONS, REASON_NAMES, type Board, type LiveMatch, type Person, type ReportReason } from '../../../shared/src/social/social.ts';
import { openChat } from './chat.ts';
import { kitRow } from './duel-setup.ts';
import { doing, headOf, nameEl, portrait, tierTiles, watchDuel } from './people.ts';
import { coinsEl } from './purse.ts';
import { ladderIcon, ladderName, tierTag } from '../game/tier-art.ts';
import { LADDERS, RANKS, TIER_NAMES, packTiers, type Ladder } from '../../../shared/src/progress/ranks.ts';
import { reportedSkins } from './skin-report.ts';
import { itemThumb } from './wardrobe.ts';
import { modSetup } from './mod-menu.ts';

// ------------------------------------------------------------------ what the server answers

interface Line extends Person { created: number; owner: boolean; seen: number; banned: number; reason: string; hush: number; reports: number }
interface Full extends Line { wins: number; played: number; botPlayed: number; given: string[]; taken: string[]; temp: boolean; earned: string[]; log: { at: number; kind: string }[]; progress: Purse }
interface Purse { coins: number; made: number; level: number; tiers: Record<Ladder, { tier: number; name: string; n: number } | null> }
interface Report { id: number; about: Line; by: string; reason: ReportReason; note: string; proof: string; message: number; at: number; done: number; result: string }
interface Numbers { players: number; newWeek: number; activeDay: number; activeWeek: number; duels: number; duelsWeek: number; botDuels: number; openReports: number; posts: number; bytes: number }
interface Server { usage: { requests: number; gbs: number; matches: number; matchSeconds: number }; limits: { requests: number; gbs: number }; hoursLeft: number | null; resetAt: number }
interface LogRow { at: number; kind: string; detail: string; username: string | null }
interface Post { id: number; kind: string; text: string; at: number; username: string; nick: string; skin: string; reports?: number; picsHidden?: boolean; pics?: { id: string }[] }

const boss = <T = Record<string, unknown>>(action: string, body: object = {}): Promise<T> => api<T>('POST', `/api/owner/${action}`, body);
const FOREVER = 8_640_000_000_000;

// ------------------------------------------------------------------ words

const HOUR_NAMES: Record<number, string> = { 1: '1 hour', 24: '1 day', 168: '7 days', 720: '30 days', 0: 'For good' };
const REASON_ART: Record<ReportReason, [icon: string, hc: string]> = {
  harassment: ['fire', 'orange'], hate: ['hammer', 'red'], personal: ['lock', 'purple'], cheating: ['bolt', 'gold'], name: ['tunic', 'pink'], other: ['flag', 'slate'],
};
const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const clock = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const until = (t: number) => (t >= FOREVER ? 'for good' : `until ${clock(t)}`);
const past = (t: number) => { const a = ago(t); return a === 'now' ? 'just now' : `${a} ago`; };
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const big = (n: number) => n.toLocaleString('en-US');

/** Every line of the action log in plain words: icon, color, what happened. */
const LOG: Record<string, [icon: string, hc: string, text: string]> = {
  'owner-claim': ['crown', 'gold', 'Entered the owner code'], 'owner-code-wrong': ['lock', 'red', 'Tried a wrong owner code'], 'owner-code-used': ['lock', 'red', 'Tried an owner code that was used already'],
  'owner-ban': ['block', 'red', 'Banned'], 'owner-unban': ['undo', 'green', 'Took back the ban of'], 'owner-kick': ['door', 'orange', 'Kicked'],
  'owner-mute': ['mute', 'orange', 'Muted'], 'owner-unmute': ['chat', 'green', 'Unmuted'], 'owner-password': ['key', 'pink', 'One-time password:'],
  'owner-coins': ['coin', 'gold', 'Coins:'], 'owner-tier': ['crown', 'gold', 'Set a tier,'], 'owner-give': ['gift', 'gold', 'Gave'], 'owner-take': ['undo', 'slate', 'Took back'], 'owner-report-done': ['check', 'green', 'Finished'],
  'owner-message-remove': ['trash', 'red', 'Deleted a message by'], 'owner-announce': ['horn', 'gold', 'Announced'], 'owner-announce-remove': ['trash', 'slate', 'Took down announcement'],
  'owner-event': ['calendar', 'purple', 'New event'], 'owner-event-remove': ['trash', 'slate', 'Took down event'], 'owner-mod': ['hammer', 'purple', 'Mod menu:'],
  'skin-removed': ['tunic', 'red', 'Removed a skin'], 'feedback-remove': ['trash', 'red', 'Took down a post'], 'feedback-pics-ok': ['picture', 'green', 'Showed reported pictures again'],
};
const ACCOUNT_LOG: Record<string, string> = {
  register: 'Made the account', login: 'Logged in', password: 'Changed the password', recover: 'Got back in after forgetting the password', 'recovery-codes': 'Made new recovery codes', nick: 'Changed the display name',
};

type Tab = 'players' | 'reports' | 'live' | 'board' | 'numbers' | 'mods' | 'log';
const TABS: { id: Tab; label: string; icon: string; hc: string }[] = [
  { id: 'players', label: 'Players', icon: 'people', hc: 'blue' }, { id: 'reports', label: 'Reports', icon: 'flag', hc: 'red' }, { id: 'live', label: 'Live duels', icon: 'eye', hc: 'green' },
  { id: 'board', label: 'News and events', icon: 'horn', hc: 'gold' }, { id: 'numbers', label: 'Numbers', icon: 'signal', hc: 'teal' }, { id: 'mods', label: 'Mod menu', icon: 'hammer', hc: 'purple' },
  { id: 'log', label: 'Action log', icon: 'list', hc: 'slate' },
];
let last: Tab = 'players';

// ------------------------------------------------------------------ the owner code (section 42)

/** The code is typed here once, checked on the server, and never kept: the field empties itself after every try. */
export function ownerCodeBox(): void {
  const inp = h('input', { class: 'field', type: 'password', maxlength: '200', placeholder: 'Owner code', 'aria-label': 'Owner code', autocomplete: 'off', spellcheck: 'false' });
  const err = h('div', { class: 'formerr', role: 'alert' });
  const send = async (): Promise<boolean> => {
    const code = inp.value.trim();
    err.textContent = '';
    if (!code) {
      err.textContent = 'Type the code first.';
      inp.focus();
      return false;
    }
    inp.value = '';
    try {
      await boss('claim', { code });
    } catch (e) {
      err.textContent = (e as ApiError).kind === 'rate' ? 'Too many tries. Wait an hour, then try again.' : (e as Error).message;
      inp.focus();
      return false;
    }
    await account.refresh();
    toast('You are the owner now.', 'good');
    nav.go('owner');
    return true;
  };
  inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    void send().then((ok) => ok && popup.closeAll());
  });
  popup.show({
    title: 'Owner code', icon: 'crown',
    body: h('div', { class: 'col', style: 'gap:10px' }, h('p', { class: 'muted small' }, 'Only the person who runs this game has it. It works once, for this account, and gives the owner panel and the mod menu. After five wrong tries you wait an hour.'), inp, err),
    actions: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Use the code', cls: 'primary', run: send }],
  });
}

// ------------------------------------------------------------------ ban and mute: how long, why, and what they read

const WHY = ['Cheating', 'Bullying other players', 'Hate', 'Sharing personal information', 'Bad name or skin', 'Spam'];
export function punish(kind: 'ban' | 'mute', p: Person, done: (now: Full, how: string) => void, why = ''): void {
  let hours: number = kind === 'ban' ? 24 : 1;
  const err = h('div', { class: 'formerr', role: 'alert' });
  const seg = h('div', { class: 'seg olong', role: 'radiogroup', 'aria-label': 'How long' });
  const reason = h('textarea', { class: 'field', rows: '2', maxlength: String(CHAT.maxLen), placeholder: kind === 'ban' ? 'Why? The player reads this.' : 'Why? Only for your log.', 'aria-label': 'Reason' });
  reason.value = why;
  const says = h('div', { class: 'osays' });
  const draw = () => {
    clear(seg);
    for (const n of BAN_HOURS) {
      const b = h('button', { type: 'button', class: hours === n ? 'on' : '', role: 'radio', 'aria-checked': String(hours === n) }, HOUR_NAMES[n]!);
      b.addEventListener('click', () => { hours = n; sound.ui('toggle'); draw(); });
      seg.append(b);
    }
    says.textContent = kind === 'ban'
      ? `${p.nick} reads: You are banned ${hours ? until(Date.now() + hours * 3_600_000) : 'for good'}. Reason: ${reason.value.trim() || '...'}`
      : `${p.nick} can not write in any chat ${hours ? until(Date.now() + hours * 3_600_000) : 'any more'}. They can still play.`;
  };
  reason.addEventListener('input', draw);
  const quick = h('div', { class: 'owhy' });
  for (const w of WHY) {
    const b = h('button', { class: 'chipbtn', type: 'button' }, w);
    b.addEventListener('click', () => { reason.value = w; sound.ui('toggle'); err.textContent = ''; draw(); });
    quick.append(b);
  }
  draw();
  popup.show({
    title: `${kind === 'ban' ? 'Ban' : 'Mute'} ${p.nick}`, icon: kind === 'ban' ? 'block' : 'mute', wide: true,
    body: h('div', { class: 'col', style: 'gap:12px' }, h('div', { class: 'row', style: 'gap:12px' }, headOf(p, 40, null), h('div', { class: 'col', style: 'gap:2px' }, nameEl(p, 'pcname'), h('span', { class: 'small muted' }, `@${p.username}`))), seg, quick, reason, says, err),
    actions: [{ label: 'Cancel', cls: 'ghost' }, {
      label: kind === 'ban' ? 'Ban' : 'Mute', cls: 'danger', run: async () => {
        try {
          const r = await boss<{ player: Full }>(kind, { username: p.username, hours, reason: reason.value });
          toast(`${p.nick} is ${kind === 'ban' ? 'banned' : 'muted'} ${hours ? `for ${HOUR_NAMES[hours]}` : 'for good'}.`, 'good');
          done(r.player, `${kind === 'ban' ? 'Banned' : 'Muted'} ${hours ? `for ${HOUR_NAMES[hours]}` : 'for good'}`);
          return;
        } catch (e) {
          err.textContent = (e as Error).message;
          return false;
        }
      },
    }],
  });
}

export function kick(p: Person): void {
  const why = h('input', { class: 'field', type: 'text', maxlength: String(CHAT.maxLen), placeholder: 'Why? They read it (you can leave this empty)', 'aria-label': 'Reason' });
  const err = h('div', { class: 'formerr', role: 'alert' });
  popup.show({
    title: `Kick ${p.nick}`, icon: 'door', wide: true,
    body: h('div', { class: 'col', style: 'gap:10px' }, h('p', { class: 'muted small' }, 'Ends their connection now, also in a duel. They can come right back: ban them to keep them out.'), why, err),
    actions: [{ label: 'Cancel', cls: 'ghost' }, {
      label: 'Kick', cls: 'danger', run: async () => {
        try {
          await boss('kick', { username: p.username, reason: why.value });
          toast(`Kicked ${p.nick}.`, 'good');
          return;
        } catch (e) {
          err.textContent = (e as Error).message;
          return false;
        }
      },
    }],
  });
}

/** A one-time password is shown exactly once: it is not kept anywhere in a readable form (section 40). */
async function oneTime(p: Person): Promise<void> {
  if (!(await confirmBox(`One-time password for ${p.nick}?`, 'Only when they ask you because they can not log in. Their old password stops working and they are logged out everywhere. The new one works for one day, and they must pick their own right after.', 'Make one', true))) return;
  try {
    const { password } = await boss<{ password: string }>('password', { username: p.username });
    popup.show({
      title: `For @${p.username}`, icon: 'key',
      body: h('div', { class: 'col', style: 'gap:10px' }, h('div', { class: 'onetime num', 'aria-label': 'One-time password' }, password), h('p', { class: 'muted small' }, 'You see this only now. Give it to them yourself, and only to them. It works until tomorrow.')),
      actions: [{ label: 'Copy', run: async () => { toast((await copyText(password)) ? 'Copied.' : 'Could not copy. Select it and copy it yourself.', 'good'); return false; } }, { label: 'Done', cls: 'primary' }],
    });
  } catch (e) {
    toast((e as Error).message, 'bad');
  }
}

// ------------------------------------------------------------------ giving and taking back items

const GIFTS = CATALOG.filter((c) => c.unlock);
const keyOf = (c: CosItem) => `${c.cat}:${c.id}`;
const has = (p: Full, k: string) => (p.earned.includes(k) || p.given.includes(k)) && !p.taken.includes(k);

/** All items players have to earn, with what this player has. One click gives, one click takes back. */
function itemsBox(p: Full, done: (now: Full) => void): void {
  let cat: Cat | '' = '';
  const find = h('input', { class: 'field', type: 'search', placeholder: 'Find an item', 'aria-label': 'Find an item', autocomplete: 'off' });
  const cats = h('select', { class: 'field ocat', 'aria-label': 'Kind of item' }, h('option', { value: '' }, 'All kinds'), ...[...new Set(GIFTS.map((c) => c.cat))].map((c) => h('option', { value: c }, CAT_NAMES[c])));
  const list = h('div', { class: 'ogifts' });
  const tile = (c: CosItem): HTMLElement => {
    const k = keyOf(c), mine = has(p, k), given = p.given.includes(k), taken = p.taken.includes(k);
    const b = h('button', { class: `ogift${mine ? ' on' : ''}`, type: 'button', 'data-item': k, title: mine ? `Take ${c.name} back` : `Give ${c.name}` },
      h('span', { class: 'pic' }, itemThumb(c) ?? h('b', { class: 'ottl' }, c.name)), h('b', { class: 'nm' }, c.name),
      h('span', { class: `how ${mine ? 'yes' : ''}` }, mine ? icon(given ? 'gift' : 'check', 's') : taken ? icon('undo', 's') : null, given ? 'You gave it' : mine ? 'Earned it' : taken ? 'You took it back' : CAT_ONE[c.cat]));
    b.addEventListener('click', () => void runBusy(b, async () => {
      try {
        const r = await boss<{ player: Full }>(mine ? 'take' : 'give', { username: p.username, item: k });
        p = r.player;
        done(p);
        sound.ui('toggle');
        b.replaceWith(tile(c));
      } catch (e) {
        toast((e as Error).message, 'bad');
      }
    }));
    return b;
  };
  const draw = () => {
    clear(list);
    const q = find.value.trim().toLowerCase();
    const rows = GIFTS.filter((c) => (!cat || c.cat === cat) && (!q || `${c.name} ${CAT_NAMES[c.cat]} ${c.tags ?? ''}`.toLowerCase().includes(q)));
    if (!rows.length) list.append(h('p', { class: 'muted small' }, 'Nothing with that name.'));
    for (const c of rows) list.append(tile(c));
  };
  find.addEventListener('input', draw);
  cats.addEventListener('change', () => { cat = cats.value as Cat | ''; draw(); });
  popup.show({
    title: `Items for ${p.nick}`, icon: 'gift', wide: true,
    body: h('div', { class: 'col', style: 'gap:10px' }, h('p', { class: 'muted small' }, 'These are the items players have to earn. Click one to give it, click again to take it back. They see it right away.'), h('div', { class: 'row', style: 'gap:8px' }, find, cats), list),
    actions: [{ label: 'Done', cls: 'primary' }],
  });
  draw();
}

// ------------------------------------------------------------------ coins and tiers

/** Give or take coins, and put somebody on a tier or back to their placement matches. They see it right away. */
export function coinsBox(who: Person, done: (now: Full) => void = () => undefined): void {
  const box = h('div', { class: 'ocoins' }, h('div', { class: 'row muted', style: 'justify-content:center;padding:26px 0' }, spinner(), 'Loading'));
  const err = h('div', { class: 'formerr', role: 'alert' });
  const send = async (action: 'coins' | 'tier', body: object, say: string) => {
    err.textContent = '';
    try {
      const r = await boss<{ player: Full }>(action, { username: who.username, ...body });
      sound.ui('toggle');
      toast(say, 'good');
      draw(r.player);
      done(r.player);
    } catch (e) {
      err.textContent = (e as Error).message;
    }
  };
  const draw = (p: Full) => {
    const x = p.progress, coins = (n: number) => send('coins', { n }, n > 0 ? `${p.nick} got ${big(n)} coins.` : `Took ${big(-n)} coins from ${p.nick}.`);
    const inp = h('input', { class: 'field num', type: 'number', min: '1', max: '1000000', step: '1', placeholder: 'How many', 'aria-label': 'How many coins' });
    const own = (sign: 1 | -1) => () => { const n = Math.round(Number(inp.value)); if (n > 0) void coins(n * sign); else { err.textContent = 'Write how many coins first.'; inp.focus(); } };
    clear(box);
    append(box, [
      h('div', { class: 'ocrow' }, h('span', { class: 'itile' }, icon('coin')), h('div', { class: 'ocnow' }, h('b', { class: 'num' }, big(x.coins)), h('span', { class: 'small muted' }, `coins now, ${big(x.made)} earned in all, level ${x.level}`)),
        ...[100, 500, 2000].map((n) => btn(`+${big(n)}`, { cls: 'sm', onClick: () => void coins(n) }))),
      h('div', { class: 'row', style: 'gap:8px' }, inp, btn('Give', { cls: 'primary sm', icon: 'plus', onClick: own(1) }), btn('Take away', { cls: 'sm danger', onClick: own(-1) })),
      h('h3', { class: 'kh hc-gold' }, 'Tiers'),
      h('div', { class: 'octiers' }, ...LADDERS.map((l) => {
        const now = x.tiers[l], s = h('select', { class: 'field', 'aria-label': `Tier in ${ladderName(l)}`, 'data-ladder': l }, h('option', { value: '-1' }, now && now.tier < 0 ? `Placement, ${now.n} of ${RANKS.placements}` : 'Placement'), ...TIER_NAMES.map((n, i) => h('option', { value: String(i) }, n)));
        s.value = String(now ? now.tier : -1);
        s.addEventListener('change', () => { const t = Number(s.value); void send('tier', { ladder: l, tier: t }, t < 0 ? `${p.nick} plays placement again in ${ladderName(l)}.` : `${p.nick} is ${TIER_NAMES[t]} in ${ladderName(l)}.`); });
        return h('label', { class: 'octier' }, ladderIcon(l), h('b', null, ladderName(l)), tierTag(now?.tier ?? -1), s);
      })),
    ]);
  };
  popup.show({
    title: `Coins and tiers of ${who.nick}`, icon: 'coin', wide: true,
    body: h('div', { class: 'col', style: 'gap:10px' }, h('p', { class: 'muted small', style: 'margin:0' }, 'They see it right away. A higher tier also gives the badge and the item that come with it.'), box, err),
    actions: [{ label: 'Done', cls: 'primary' }],
  });
  boss<{ player: Full }>('player', { username: who.username }).then((r) => draw(r.player), (e: Error) => { clear(box); err.textContent = e.message; });
}

// ------------------------------------------------------------------ the screen

function render(ctx: Ctx): void {
  void showMenuWorld();
  lobby.connect();
  if (!account.user?.owner) {
    // Nothing of the panel is drawn for anybody else, and the server would refuse every button anyway.
    ctx.root.append(h('div', { class: 'card hc-gold onone' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('crown')), h('h2', null, 'Only for the owner')),
      h('div', { class: 'fempty' }, h('span', { class: 'itile' }, icon('lock')), h('b', null, 'This part belongs to the person who runs the game'), h('p', { class: 'muted' }, 'Something wrong with another player? Open their card and press Report: the owner reads every report.'), btn('Back to Home', { cls: 'primary', onClick: () => nav.reset('home') }))));
    return;
  }
  const want = ctx.params['tab'] as Tab | undefined;
  let tab: Tab = want && TABS.some((t) => t.id === want) ? want : last;
  let person = String(ctx.params['who'] ?? '');
  let numbers: { n: Numbers; s: Server } | null = null;

  const band = h('div', { class: 'oband' });
  const tabs = h('div', { class: 'tabs ftabs otabs', role: 'tablist' });
  const main = h('section', { class: 'card fmain omain' });
  const body = h('div', { class: 'fbody' });
  /** Cleanups of the tab that shows now. */
  let offTab: (() => void)[] = [];
  let turn = 0;

  // ---------------------------------------------------------------- the band on top: how the game is doing right now
  const drawBand = () => {
    clear(band);
    const n = numbers?.n, s = numbers?.s, used = s ? Math.max(s.usage.requests / s.limits.requests, s.usage.gbs / s.limits.gbs) : 0;
    const t = (to: Tab, hc: string, ico: string, v: string, k: string, share: number | null = null) => {
      const b = h('button', { class: `otile hc-${hc}`, type: 'button', 'data-to': to }, h('span', { class: 'itile' }, icon(ico)), h('b', { class: 'num' }, v), h('span', { class: 'k' }, k), share === null ? null : h('span', { class: 'share' }, h('i', { style: `width:${Math.max(2, Math.round(share * 100))}%` })));
      b.addEventListener('click', () => { sound.ui('click'); show(to); });
      return b;
    };
    band.append(
      h('div', { class: 'ome' }, h('span', { class: 'itile' }, icon('crown')), h('div', null, h('b', null, account.user!.nick), h('span', { class: 'ownertag' }, icon('crown', 's'), 'OWNER'))),
      t('players', 'blue', 'people', n ? big(n.players) : '-', n ? `players, ${big(n.newWeek)} new` : 'players'),
      t('live', 'green', 'signal', lobby.connected ? String(lobby.online.length) : '-', 'online now'),
      t('live', 'orange', 'swords', lobby.connected ? String(lobby.live.length) : '-', lobby.live.length === 1 ? 'duel right now' : 'duels right now'),
      t('reports', 'red', 'flag', n ? String(n.openReports) : '-', n?.openReports === 1 ? 'open report' : 'open reports'),
      t('numbers', 'teal', 'clock', s ? `${Math.min(100, Math.round(used * 100))}%` : '-', 'of free server time', used));
  };
  const loadNumbers = async () => {
    try {
      const r = await boss<{ numbers: Numbers; server: Server }>('numbers');
      if (ctx.gone) return;
      numbers = { n: r.numbers, s: r.server };
      drawBand();
      drawTabs();
    } catch {
      /* the tabs show their own errors with a Retry */
    }
  };

  const drawTabs = () => {
    clear(tabs);
    for (const t of TABS) {
      const n = t.id === 'reports' ? numbers?.n.openReports ?? 0 : 0;
      const b = h('button', { class: `tab ctab hc-${t.hc}${tab === t.id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(tab === t.id), 'data-tab': t.id }, icon(t.icon), h('span', null, t.label), n ? h('i', { class: 'count' }, String(n)) : null);
      b.addEventListener('click', () => { if (tab !== t.id) { sound.ui('toggle'); show(t.id); } });
      tabs.append(b);
    }
  };
  const head = (title: string, ...meta: (Node | string | null)[]) => {
    const d = TABS.find((x) => x.id === tab)!;
    main.className = `card fmain omain o-${tab} hc-${d.hc}`;
    clear(main);
    append(main, [h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(d.icon)), h('h2', null, title), h('span', { class: 'meta' }, ...meta)), body]);
  };
  const waiting = (text: string) => h('div', { class: 'fempty' }, spinner(), h('span', { class: 'muted' }, text));
  const nothing = (ico: string, title: string, text: string) => h('div', { class: 'fempty' }, h('span', { class: 'itile' }, icon(ico)), h('b', null, title), h('p', { class: 'muted' }, text));
  const kh = (t: string, n: number | string | null, hc = '') => h('h3', { class: `kh ${hc}` }, t, n === null ? null : h('span', { class: 'khm num' }, String(n)));
  /** Fill `box` from the server: loading, then the rows, or the error with Retry. */
  const fill = async <T>(box: HTMLElement, text: string, get: () => Promise<T>, draw: (r: T) => void) => {
    const mine = turn;
    clear(box);
    box.append(waiting(text));
    try {
      const r = await get();
      if (ctx.gone || mine !== turn) return;
      clear(box);
      draw(r);
    } catch (e) {
      if (ctx.gone || mine !== turn) return;
      clear(box);
      box.append(errorBox((e as Error).message, () => void fill(box, text, get, draw)));
    }
  };
  const tags = (p: Line): HTMLElement[] => [
    p.owner ? h('span', { class: 'ownertag' }, icon('crown', 's'), 'OWNER') : null,
    p.banned ? h('span', { class: 'otag bad', title: `Banned ${until(p.banned)}: ${p.reason}` }, 'BANNED') : null,
    p.hush ? h('span', { class: 'otag warn', title: `Muted ${until(p.hush)}` }, 'MUTED') : null,
    p.reports ? h('span', { class: 'otag rep', title: 'Open reports' }, icon('flag', 's'), String(p.reports)) : null,
  ].filter((x) => x !== null);

  // ---------------------------------------------------------------- players
  let q = '', filter: 'all' | 'online' | 'reported' | 'banned' = 'all';
  const players = () => {
    const find = h('input', { class: 'field', type: 'search', placeholder: 'Name or username', 'aria-label': 'Find a player', autocomplete: 'off', spellcheck: 'false' });
    find.value = q;
    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Which players' });
    const list = h('ul', { class: 'flist olist2' }), side = h('div', { class: 'oside' });
    const row = (p: Line) => {
      const d = doing(p.username), b = h('button', { class: `frow orow ${p.banned ? 'ban' : d.cls}${person === p.username ? ' sel' : ''}`, type: 'button', 'data-user': p.username, style: `--k:${p.banned ? 'var(--c-red)' : d.on ? 'var(--c-green)' : '#59617f'}` },
        headOf(p, 36, d), h('span', { class: 'who' }, nameEl(p), h('span', { class: 'stt' }, d.on ? d.text : p.seen ? `@${p.username}, ${past(p.seen)}` : `@${p.username}`)), h('span', { class: 'otags' }, ...tags(p)));
      b.addEventListener('click', () => { sound.ui('click'); person = p.username; for (const x of list.querySelectorAll('.orow')) x.classList.toggle('sel', x === b); void open(); });
      return h('li', null, b);
    };
    let asked = 0;
    const load = async () => {
      const mine = ++asked;
      const names = filter === 'online' ? lobby.online.map((o) => o.username).slice(0, 60) : null;
      await fill(list, 'Loading the players', () => boss<{ players: Line[] }>('players', { q, show: filter, ...(names ? { names } : {}) }), (r) => {
        if (mine !== asked) return;
        if (!r.players.length) list.append(h('li', { class: 'muted small', style: 'padding:14px 4px' }, q ? 'Nobody with that name.' : filter === 'banned' ? 'Nobody is banned or muted.' : filter === 'reported' ? 'Nobody has an open report.' : 'Nobody is online.'));
        for (const p of r.players) list.append(row(p));
        if (r.players.length === 60) list.append(h('li', { class: 'muted tiny', style: 'padding:8px 4px' }, 'The 60 seen last. Search for a name to find the rest.'));
        if (!person && r.players[0] && !q) { person = (r.players.find((x) => !x.owner) ?? r.players[0]).username; list.querySelector(`[data-user="${person}"]`)?.classList.add('sel'); void open(); }
      });
    };
    const drawSeg = () => {
      clear(seg);
      for (const [id, label] of [['all', 'All'], ['online', 'Online'], ['reported', 'Reported'], ['banned', 'Banned']] as const) {
        const b = h('button', { type: 'button', class: filter === id ? 'on' : '', role: 'radio', 'aria-checked': String(filter === id), 'data-show': id }, label);
        b.addEventListener('click', () => { filter = id; sound.ui('toggle'); drawSeg(); void load(); });
        seg.append(b);
      }
    };
    let typing: ReturnType<typeof setTimeout> | undefined;
    find.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { q = find.value.trim(); void load(); }, 250); });
    offTab.push(() => clearTimeout(typing));

    // The player on the right: who they are, what I can do, their items and what happened with the account.
    const open = async () => {
      const name = person;
      if (!name) {
        clear(side);
        side.append(nothing('head', 'Pick a player', 'Everything about them, and what you can do, shows here.'));
        return;
      }
      await fill(side, 'Loading', () => boss<{ player: Full }>('player', { username: name }), (r) => { if (name === person) detail(r.player); });
    };
    const refreshRow = (p: Full) => { const li = list.querySelector(`[data-user="${p.username}"]`)?.parentElement; if (li) li.replaceWith(row(p)); };
    const detail = (p: Full) => {
      const d = doing(p.username), me = p.username === account.user!.username;
      const now = (x: Full) => { refreshRow(x); if (person === x.username) detail(x); };
      const run = (action: string, say: string) => async () => {
        try {
          now((await boss<{ player: Full }>(action, { username: p.username })).player);
          toast(say, 'good');
        } catch (e) {
          toast((e as Error).message, 'bad');
        }
      };
      const stat = (hc: string, ico: string, v: string, k: string) => h('div', { class: `pstat hc-${hc}` }, h('span', { class: 'itile sm' }, icon(ico)), h('b', { class: 'num' }, v), h('span', null, k));
      const pic = h('div', { class: 'pcpic' });
      void portrait(p).then((u) => u && pic.isConnected && pic.append(h('img', { src: u, alt: '', class: 'px' })));
      const kickB = btn('Kick', { icon: 'door', onClick: () => kick(p) });
      if (!d.on) disable(kickB, `${p.nick} is not online.`);
      const acts = me ? h('p', { class: 'muted small' }, 'This is you. Banning, muting and kicking yourself is switched off.') : h('div', { class: 'pcacts' },
        p.banned ? btn('Take back the ban', { cls: 'primary', icon: 'undo', onClick: run('unban', `${p.nick} may play again.`) }) : btn('Ban', { cls: 'danger', icon: 'block', onClick: () => punish('ban', p, now) }),
        p.hush ? btn('Unmute', { cls: 'primary', icon: 'chat', onClick: run('unmute', `${p.nick} can write again.`) }) : btn('Mute', { icon: 'mute', onClick: () => punish('mute', p, now) }),
        kickB, btn('One-time password', { icon: 'key', onClick: () => oneTime(p) }), btn('Message', { icon: 'chat', onClick: () => openChat('dm', p.username) }),
        d.live ? btn('Watch', { cls: 'gold', icon: 'eye', onClick: () => watchDuel(d.live!) }) : null);
      const chips = (keys: string[], action: 'give' | 'take', title: string) => h('div', { class: 'ochips' }, ...keys.map((k) => {
        const [c, id] = k.split(':') as [Cat, string], it = cosItem(c, id);
        if (!it) return null;
        const x = h('button', { class: 'ochip', type: 'button', title: `${title}: ${it.name}` }, h('span', { class: 'pic' }, itemThumb(it) ?? icon('star')), h('b', null, it.name), h('span', { class: 'x' }, '×'));
        x.addEventListener('click', () => void runBusy(x, async () => {
          try { now((await boss<{ player: Full }>(action, { username: p.username, item: k })).player); } catch (e) { toast((e as Error).message, 'bad'); }
        }));
        return x;
      }).filter((x) => x !== null));
      clear(side);
      append(side, [
        p.banned ? h('div', { class: 'ostate bad' }, icon('block'), h('div', null, h('b', null, `Banned ${until(p.banned)}`), h('span', null, p.reason))) : null,
        p.hush ? h('div', { class: 'ostate warn' }, icon('mute'), h('div', null, h('b', null, `Muted ${until(p.hush)}`), h('span', null, 'Can not write in any chat.'))) : null,
        p.temp ? h('div', { class: 'ostate' }, icon('key'), h('div', null, h('b', null, 'Has a one-time password'), h('span', null, 'Waiting for them to log in and pick a new one.'))) : null,
        h('div', { class: 'pctop' }, pic, h('div', { class: 'pcinfo' },
          h('div', { class: 'row wrap', style: 'gap:8px' }, nameEl(p, 'pcname'), ...tags(p)),
          h('div', { class: 'small muted' }, `@${p.username}, plays since ${day(p.created)}`),
          h('div', { class: `pcdo ${d.cls}` }, h('span', { class: `dot ${d.cls}` }), d.kit ? item(KIT_ART[d.kit], 'px ico s') : null, d.on ? d.text : p.seen ? `Last here ${past(p.seen)}` : 'Never came back'),
          h('div', { class: 'pstats' }, stat('gold', 'trophy', String(p.wins), 'wins'), stat('blue', 'swords', String(p.played), 'duels'), stat('teal', 'bot', String(p.botPlayed), 'bot duels'), stat('red', 'flag', String(p.reports), 'open reports')))),
        acts,
        h('h3', { class: 'kh hc-orange' }, 'Coins and tiers', h('span', { class: 'khm' }, btn('Change', { cls: 'sm', icon: 'coin', onClick: () => coinsBox(p, now) }))),
        h('div', { class: 'opurse' }, h('div', { class: 'ocnow' }, coinsEl(p.progress.coins, 'big'), h('span', { class: 'small muted' }, `level ${p.progress.level}`)), tierTiles(packTiers((l) => p.progress.tiers[l]?.tier ?? -1))),
        h('div', { class: 'osplit' },
          h('div', null, h('h3', { class: 'kh hc-gold' }, 'Items', h('span', { class: 'khm' }, btn('Give or take items', { cls: 'sm', icon: 'gift', onClick: () => itemsBox(p, now) }))),
            p.given.length ? h('div', { class: 'osub' }, 'You gave') : null, p.given.length ? chips(p.given, 'take', 'Take it back') : null,
            p.taken.length ? h('div', { class: 'osub' }, 'You took back') : null, p.taken.length ? chips(p.taken, 'give', 'Give it back') : null,
            !p.given.length && !p.taken.length ? h('p', { class: 'muted small', style: 'margin:0' }, `Nothing from you yet. ${p.nick} earned ${many(p.earned.length, 'item')} by playing.`) : null),
          h('div', null, h('h3', { class: 'kh hc-slate' }, 'Account'), h('ul', { class: 'olog mini' }, ...(p.log.length ? p.log.slice(0, 6).map((l) => h('li', null, h('span', null, ACCOUNT_LOG[l.kind] ?? l.kind), h('time', null, past(l.at)))) : [h('li', { class: 'muted' }, 'Nothing in the last 30 days.')])))),
      ]);
    };
    drawSeg();
    head('Players', seg, find);
    clear(body);
    body.append(h('div', { class: 'osplit2' }, list, side));
    void load();
    void open();
  };

  // ---------------------------------------------------------------- reports
  let doneToo = false;
  const reports = () => {
    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Which reports' });
    for (const [on, label] of [[false, 'Open'], [true, 'Finished']] as const) {
      const b = h('button', { type: 'button', class: doneToo === on ? 'on' : '', role: 'radio', 'aria-checked': String(doneToo === on) }, label);
      b.addEventListener('click', () => { if (doneToo !== on) { doneToo = on; sound.ui('toggle'); draw(); } });
      seg.append(b);
    }
    const left = h('div', { class: 'oreps' }), skins = h('div'), posts = h('div', { class: 'col', style: 'gap:8px' });
    const card = (r: Report): HTMLElement => {
      const [ico, hc] = REASON_ART[r.reason] ?? REASON_ART.other;
      const el = h('article', { class: `orep hc-${hc}`, 'data-report': r.id });
      const finish = async (result: string) => {
        try {
          await boss('report-done', { id: r.id, result });
          el.remove();
          if (!left.querySelector('.orep')) left.append(nothing('check', 'All done', 'No open reports. New ones show here with what was written.'));
          void loadNumbers();
        } catch (e) {
          toast((e as Error).message, 'bad');
        }
      };
      const at = r.proof.indexOf(': '), said = r.proof ? { where: r.proof.slice(0, at), text: r.proof.slice(at + 2) } : null;
      const WHERE: Record<string, string> = { lobby: 'in the lobby chat', party: 'in a party', room: 'in a custom lobby', match: 'in a duel', dm: 'in a private message' };
      const who = h('button', { class: 'who', type: 'button', title: 'Open this player' }, headOf(r.about, 34), h('span', null, nameEl(r.about), h('span', { class: 'stt' }, `@${r.about.username}`)));
      who.addEventListener('click', () => { sound.ui('click'); person = r.about.username; show('players'); });
      const gone = said && r.message && !r.done ? btn('Delete the message', { cls: 'ghost sm', icon: 'trash', onClick: async (b) => {
        try {
          await boss('message-remove', { id: r.message });
          toast('Deleted for everybody.', 'good');
          b.replaceWith(h('span', { class: 'small muted' }, 'Deleted'));
        } catch (e) {
          toast((e as Error).message, 'bad');
        }
      } }) : null;
      append(el, [
        h('header', null, h('span', { class: 'itile sm' }, icon(ico)), h('b', null, REASON_NAMES[r.reason] ?? r.reason), h('time', null, past(r.at))),
        h('div', { class: 'row', style: 'gap:10px' }, who, h('span', { class: 'otags' }, ...tags({ ...r.about, reports: 0 })), r.about.reports > 1 ? h('span', { class: 'small muted' }, `${r.about.reports} open reports`) : null),
        said ? h('blockquote', null, h('span', { class: 'tiny' }, `Written ${WHERE[said.where] ?? said.where}`), h('p', null, said.text)) : null,
        r.note ? h('p', { class: 'onote' }, h('b', null, `@${r.by}: `), r.note) : h('p', { class: 'small muted', style: 'margin:0' }, `Sent by @${r.by}`),
        r.done ? h('div', { class: 'odone' }, icon('check', 's'), h('span', null, r.result || 'Finished'), h('time', null, clock(r.done))) : h('footer', null,
          btn('Ban', { cls: 'danger sm', icon: 'block', onClick: () => punish('ban', r.about, (_, how) => void finish(how), REASON_NAMES[r.reason]) }),
          btn('Mute', { cls: 'sm', icon: 'mute', onClick: () => punish('mute', r.about, (_, how) => void finish(how), REASON_NAMES[r.reason]) }),
          gone, h('span', { class: 'grow' }), btn('Nothing wrong', { cls: 'ghost sm', onClick: () => finish('Nothing wrong') }), btn('Finished', { cls: 'primary sm', icon: 'check', onClick: () => finish('Looked at it') })),
      ]);
      return el;
    };
    const loadPosts = () => fill(posts, 'Loading', () => api<{ posts: Post[] }>('GET', '/api/feedback'), (r) => {
      const bad = r.posts.filter((p) => p.reports || p.picsHidden);
      if (!bad.length) return void posts.append(h('p', { class: 'muted small', style: 'margin:0' }, 'No post on the Ideas board is reported.'));
      for (const p of bad) {
        const el = h('div', { class: 'opost' }, h('div', { class: 'row', style: 'gap:8px' }, h('b', null, p.nick), h('span', { class: 'tiny muted' }, `@${p.username}`), h('span', { class: 'otag rep' }, icon('flag', 's'), String(p.reports ?? 0))), h('p', null, p.text),
          p.pics?.length ? h('div', { class: 'opics' }, ...p.pics.map((x) => h('img', { src: `${API_BASE}/api/feedback/pic/${x.id}.jpg`, alt: `Picture from ${p.nick}`, loading: 'lazy' }))) : null,
          h('div', { class: 'row', style: 'gap:6px' }, btn('Take down', { cls: 'danger sm', icon: 'trash', onClick: async () => {
            if (!(await confirmBox(`Take down ${p.nick}'s post?`, 'It is gone for everybody.', 'Take down', true))) return;
            await api('POST', '/api/feedback/delete', { id: p.id }).then(() => { el.remove(); toast('Taken down.', 'good'); }, (e: Error) => toast(e.message, 'bad'));
          } }), p.picsHidden ? btn('Pictures are fine', { cls: 'sm', icon: 'check', onClick: async (b) => { await api('POST', '/api/feedback/pics-ok', { id: p.id }).then(() => { b.remove(); toast('Everybody sees the pictures again.', 'good'); }, (e: Error) => toast(e.message, 'bad')); } }) : null));
        posts.append(el);
      }
    });
    const draw = () => {
      for (const b of seg.children) { const on = (b === seg.children[1]) === doneToo; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
      void fill(left, 'Loading the reports', () => boss<{ reports: Report[] }>('reports', { done: doneToo }), (r) => {
        if (!r.reports.length) left.append(doneToo ? nothing('list', 'Nothing finished yet', 'Reports you finish stay here with what you did.') : nothing('check', 'No open reports', 'When a player reports somebody, it shows here with the message they mean.'));
        for (const x of r.reports) left.append(card(x));
      });
    };
    head('Reports', seg);
    clear(body);
    skins.append(reportedSkins());
    body.append(h('div', { class: 'osplit2 wideleft' }, left, h('div', { class: 'col', style: 'gap:16px' }, h('div', null, kh('Reported skins', null, 'hc-pink'), skins), h('div', null, kh('Reported posts', null, 'hc-purple'), posts))));
    draw();
    void loadPosts();
  };

  // ---------------------------------------------------------------- live duels and who is online
  const live = () => {
    head('Live duels', h('span', null, 'You can watch any of them, also private ones'));
    clear(body);
    const left = h('div', { class: 'olive' }), right = h('div');
    body.append(h('div', { class: 'osplit2 wideleft' }, left, right));
    let key = '';
    const face = (p: Person | undefined, cls: string) => h('div', { class: `olp ${cls}` }, p ? headOf(p, 44, null) : null, p ? nameEl(p) : null);
    const card = (l: LiveMatch) => {
      const k = l.own?.name ?? (isKit(l.kit) ? KITS[l.kit].name : l.kit);
      return h('article', { class: 'olc', 'data-match': l.id }, h('header', null, h('span', { class: 'livetag' }, 'LIVE'), l.mode && MODES[l.mode].goal ? icon(MODES[l.mode].icon, 's') : isKit(l.kit) ? item(KIT_ART[l.kit], 'px ico s') : null, h('b', null, l.mode ? `${MODES[l.mode].name}${MODES[l.mode].goal ? '' : `, ${k}`}` : k), h('span', { class: 'small muted' }, mapInfo(l.map).name), l.custom ? h('span', { class: 'pill' }, 'Custom') : null, h('span', { class: 'grow' }), h('span', { class: 'small muted' }, l.watchers ? `${l.watchers} watching` : 'Nobody watches')),
        l.mode && l.sides ? h('div', { class: 'olv crowd' }, ...l.players.map((p, i) => h('span', { class: `olh ${MODES[l.mode!].goal ? `t${l.sides![i]}` : isTeam(l.mode!) ? `s${l.sides![i]}` : ''}`, title: p.nick }, headEl(p.skin, 30), h('b', null, p.nick), p.bot ? botTag() : null)), isTeam(l.mode) && MODES[l.mode].goal !== 'bed' ? h('b', { class: 'num' }, `${l.score[0]} - ${l.score[1]}`) : null)
        : h('div', { class: 'olv' }, face(l.players[0], 'you'), h('b', { class: 'num' }, `${l.score[0]} - ${l.score[1]}`), face(l.players[1], 'them')),
        h('footer', null, h('span', { class: 'small muted' }, `Started ${past(l.since)}`), h('span', { class: 'grow' }), btn('Watch', { cls: 'gold sm', icon: 'eye', onClick: () => watchDuel(l) })));
    };
    const draw = () => {
      const k = JSON.stringify([lobby.connected, lobby.live.map((l) => [l.id, l.score, l.watchers]), lobby.online.map((o) => [o.username, o.state, o.kit]), Math.floor(Date.now() / 60_000)]);
      if (k === key) return;
      key = k;
      clear(left);
      clear(right);
      if (!lobby.connected) return void left.append(lobby.connecting ? waiting('Connecting') : errorBox('Not connected to the game server.', () => lobby.connect()));
      if (!lobby.live.length) left.append(nothing('eye', 'No duels right now', 'Every duel between players shows here while it runs, with its score.'));
      for (const l of lobby.live) left.append(card(l));
      const list = [...lobby.online].sort((a, b) => a.nick.localeCompare(b.nick));
      right.append(kh('Online', list.length, 'hc-green'), h('ul', { class: 'flist' }, ...list.slice(0, 60).map((o) => {
        const d = doing(o.username), b = h('button', { class: `frow orow ${d.cls}`, type: 'button', style: '--k:var(--c-green)' }, headOf(o, 32, d), h('span', { class: 'who' }, nameEl(o), h('span', { class: 'stt' }, d.text)));
        b.addEventListener('click', () => { sound.ui('click'); person = o.username; show('players'); });
        return h('li', null, b);
      })));
    };
    draw();
    offTab.push(lobby.on(draw));
  };

  // ---------------------------------------------------------------- announcements and events
  const board = () => {
    head('News and events', h('span', null, 'Everybody sees these on Home and as a card in the corner'));
    clear(body);
    const says = h('div', { class: 'col', style: 'gap:8px' }), evs = h('div', { class: 'col', style: 'gap:8px' });
    const drawBoard = (b: Board) => {
      clear(says);
      clear(evs);
      const drop = (action: string, id: number, title: string) => { const x = h('button', { class: 'icobtn', type: 'button', title, 'aria-label': title }, icon('trash')); x.addEventListener('click', () => void runBusy(x, async () => { if (await confirmBox(`${title}?`, 'It disappears for everybody.', 'Take down', true)) await boss<{ board: Board }>(action, { id }).then((r) => drawBoard(r.board), (e: Error) => toast(e.message, 'bad')); })); return x; };
      if (!b.announcements.length) says.append(h('p', { class: 'muted small', style: 'margin:0' }, 'Nothing is announced right now.'));
      for (const a of b.announcements) says.append(h('div', { class: 'oitem hc-gold' }, h('span', { class: 'itile sm' }, icon('horn')), h('div', null, h('p', null, a.text), h('span', { class: 'tiny muted' }, `Shows ${until(a.until)}`)), drop('announce-remove', a.id, 'Take down this announcement')));
      if (!b.events.length) evs.append(h('p', { class: 'muted small', style: 'margin:0' }, 'No events are planned.'));
      for (const e of b.events) evs.append(h('div', { class: 'oitem hc-purple' }, h('span', { class: 'itile sm' }, icon(e.icon)), h('div', null, h('b', null, e.title), e.text ? h('p', null, e.text) : null, h('span', { class: 'tiny muted' }, `${clock(e.starts)} to ${clock(e.ends)}${isKit(e.kit) ? `, ${KITS[e.kit as KitId].name}` : ''}`)), e.starts <= Date.now() ? h('span', { class: 'livetag' }, 'NOW') : null, drop('event-remove', e.id, 'Take down this event')));
    };

    // Write an announcement.
    const text = h('textarea', { class: 'field', rows: '3', maxlength: String(CHAT.maxLen), placeholder: 'What should everybody know?', 'aria-label': 'Announcement' });
    const leftN = h('span', { class: 'num tiny muted' }, String(CHAT.maxLen));
    text.addEventListener('input', () => { leftN.textContent = String(CHAT.maxLen - text.value.length); });
    let hours = 24;
    const long = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'How long it shows' });
    const drawLong = () => {
      clear(long);
      for (const [n, t] of [[1, '1 hour'], [24, '1 day'], [72, '3 days'], [168, '7 days']] as const) {
        const b = h('button', { type: 'button', class: hours === n ? 'on' : '', role: 'radio', 'aria-checked': String(hours === n) }, t);
        b.addEventListener('click', () => { hours = n; sound.ui('toggle'); drawLong(); });
        long.append(b);
      }
    };
    drawLong();
    const sayErr = h('div', { class: 'formerr', role: 'alert' });
    const sayB = btn('Announce', { cls: 'primary', icon: 'horn', onClick: async () => {
      sayErr.textContent = '';
      try {
        drawBoard((await boss<{ board: Board }>('announce', { text: text.value, hours })).board);
        text.value = '';
        leftN.textContent = String(CHAT.maxLen);
        toast('Everybody can see it now.', 'good');
      } catch (e) {
        sayErr.textContent = (e as Error).message;
      }
    } });

    // Plan an event.
    const pad = (n: number) => String(n).padStart(2, '0');
    const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const next = new Date(Math.ceil((Date.now() + 1) / 3_600_000) * 3_600_000);
    const title = h('input', { class: 'field', type: 'text', maxlength: '40', placeholder: 'Name, like "Sword night"', 'aria-label': 'Name of the event' });
    const what = h('input', { class: 'field', type: 'text', maxlength: String(CHAT.maxLen), placeholder: 'What happens? (you can leave this empty)', 'aria-label': 'What happens' });
    const from = h('input', { class: 'field', type: 'datetime-local', value: local(next), 'aria-label': 'Starts' });
    const to = h('input', { class: 'field', type: 'datetime-local', value: local(new Date(next.getTime() + 7_200_000)), 'aria-label': 'Ends' });
    let ico = 'star', kit: KitId | '' = '';
    const icos = h('div', { class: 'oicons', role: 'radiogroup', 'aria-label': 'Picture' }), kits = h('div', { class: 'okits' });
    const drawPick = () => {
      clear(icos);
      for (const i of EVENT_ICONS) {
        const b = h('button', { type: 'button', class: `icobtn${ico === i ? ' on' : ''}`, role: 'radio', 'aria-checked': String(ico === i), 'aria-label': i }, icon(i));
        b.addEventListener('click', () => { ico = i; sound.ui('toggle'); drawPick(); });
        icos.append(b);
      }
      clear(kits);
      const any = h('button', { class: `chipbtn${kit ? '' : ' on'}`, type: 'button' }, 'Any kit');
      any.addEventListener('click', () => { kit = ''; sound.ui('toggle'); drawPick(); });
      kits.append(any, kitRow(() => kit, (k) => { kit = k; drawPick(); }));
    };
    drawPick();
    const evErr = h('div', { class: 'formerr', role: 'alert' });
    const evB = btn('Add the event', { cls: 'primary', icon: 'calendar', onClick: async () => {
      evErr.textContent = '';
      try {
        drawBoard((await boss<{ board: Board }>('event', { title: title.value, text: what.value, kit, icon: ico, starts: new Date(from.value).getTime(), ends: new Date(to.value).getTime() })).board);
        title.value = what.value = '';
        toast('Added. Players get a card when it starts.', 'good');
      } catch (e) {
        evErr.textContent = (e as Error).message;
      }
    } });
    const lab = (t: string, el: Node) => h('label', { class: 'olab' }, h('span', null, t), el);
    body.append(h('div', { class: 'osplit2 even' },
      h('div', { class: 'col', style: 'gap:12px' }, kh('Announcement', null, 'hc-gold'), h('div', { class: 'otext' }, text, leftN), h('div', { class: 'row between wrap', style: 'gap:10px' }, long, sayB), sayErr, kh('Showing now', null, 'hc-slate'), says),
      h('div', { class: 'col', style: 'gap:10px' }, kh('Event', null, 'hc-purple'), title, what, h('div', { class: 'otimes' }, lab('Starts', from), lab('Ends', to)), lab('Picture', icos), lab('Kit', kits), h('div', { class: 'row', style: 'justify-content:flex-end' }, evB), evErr, kh('Planned', null, 'hc-slate'), evs)));
    drawBoard(social.board);
    void boss<{ board: Board }>('board').then((r) => !ctx.gone && tab === 'board' && drawBoard(r.board), (e: Error) => toast(e.message, 'bad'));
  };

  // ---------------------------------------------------------------- numbers
  const stats = () => {
    head('Numbers', btn('Refresh', { cls: 'sm', icon: 'redo', onClick: () => draw() }));
    const draw = () => fill(body, 'Counting', () => boss<{ numbers: Numbers; server: Server }>('numbers'), (r) => {
      numbers = { n: r.numbers, s: r.server };
      drawBand();
      drawTabs();
      const n = r.numbers, s = r.server;
      const t = (hc: string, ico: string, v: string, k: string, sub: string) => h('div', { class: `ostat hc-${hc}` }, h('span', { class: 'itile' }, icon(ico)), h('b', { class: 'num' }, v), h('span', { class: 'k' }, k), h('span', { class: 'sub' }, sub));
      const bar = (name: string, used: number, max: number, say: string) => {
        const f = Math.min(1, used / max);
        return h('div', { class: 'obar' }, h('div', { class: 'row between' }, h('b', null, name), h('span', { class: 'num' }, `${Math.round(f * 100)}%`)), h('div', { class: `obarb${f > 0.9 ? ' bad' : f > 0.7 ? ' warn' : ''}`, role: 'img', 'aria-label': `${Math.round(f * 100)} percent used` }, h('i', { style: `width:${Math.max(1, f * 100)}%` })), h('span', { class: 'small muted' }, say));
      };
      const reset = Math.max(1, Math.round((s.resetAt - Date.now()) / 3_600_000));
      body.append(h('div', { class: 'ostats' },
        t('blue', 'people', big(n.players), 'players', `${big(n.newWeek)} new in 7 days`), t('green', 'signal', big(n.activeDay), 'played today', `${big(n.activeWeek)} in 7 days`),
        t('orange', 'swords', big(n.duels), 'duels between players', `${big(n.duelsWeek)} in 7 days`), t('teal', 'bot', big(n.botDuels), 'bot duels', 'Saved to a record'),
        t('red', 'flag', big(n.openReports), n.openReports === 1 ? 'open report' : 'open reports', 'Waiting for you'), t('purple', 'chat', big(n.posts), 'posts', 'On the Ideas board')),
      h('div', { class: 'osplit2 even', style: 'margin-top:16px' },
        h('div', null, kh('Free server time today', null, 'hc-teal'), h('div', { class: 'col', style: 'gap:10px' },
          bar('Messages', s.usage.requests, s.limits.requests, `${big(Math.round(s.usage.requests))} of ${big(s.limits.requests)} a day`),
          bar('Running time', s.usage.gbs, s.limits.gbs, `${big(Math.round(s.usage.gbs))} of ${big(s.limits.gbs)} a day (gigabyte-seconds)`)),
        h('p', { class: 'muted small' }, `Counted by the game itself. It starts at zero again in ${many(reset, 'hour')}. When it runs out, online play stops until then and bots keep working. It never costs money.`)),
        h('div', null, kh('Today', null, 'hc-orange'), h('ul', { class: 'olog mini' },
          h('li', null, h('span', null, 'Duels started'), h('b', { class: 'num' }, big(s.usage.matches))),
          h('li', null, h('span', null, 'Time spent in duels'), h('b', { class: 'num' }, s.usage.matchSeconds < 3600 ? `${Math.round(s.usage.matchSeconds / 60)} min` : `${(s.usage.matchSeconds / 3600).toFixed(1)} h`)),
          h('li', null, h('span', null, 'Hours of duels still free today'), h('b', { class: 'num' }, s.hoursLeft === null ? '-' : big(s.hoursLeft))),
          h('li', null, h('span', null, 'Saved data'), h('b', { class: 'num' }, n.bytes > 1e6 ? `${(n.bytes / 1e6).toFixed(1)} MB` : `${Math.round(n.bytes / 1e3)} KB`))))));
    });
    void draw();
  };

  // ---------------------------------------------------------------- the action log
  const log = () => {
    head('Action log', h('span', null, 'Everything done with owner rights'));
    const list = h('ul', { class: 'olog' });
    const row = (l: LogRow) => {
      const [ico, hc, text] = LOG[l.kind] ?? ['list', 'slate', l.kind];
      let detail = l.detail;
      if (l.kind === 'owner-give' || l.kind === 'owner-take') {
        const [k = '', ...rest] = detail.split(' '), [c, id] = k.split(':');
        detail = [cosItem(c as Cat, id ?? '')?.name ?? k, ...rest].join(' ');
      }
      if (l.kind === 'owner-claim') detail = '';
      return h('li', { class: `hc-${hc}` }, h('span', { class: 'itile sm' }, icon(ico)), h('span', { class: 't' }, h('b', null, text), detail ? ` ${detail}` : ''), h('span', { class: 'by' }, l.username ? `@${l.username}` : ''), h('time', { title: new Date(l.at).toLocaleString() }, clock(l.at)));
    };
    const get = (before = 0) => boss<{ log: LogRow[] }>('log', before ? { before } : {});
    const more = (rows: LogRow[]) => {
      for (const l of rows) list.append(row(l));
      if (rows.length < 60) return;
      const b = btn('Show older', { cls: 'sm', icon: 'clock', onClick: async () => { const r = await get(rows.at(-1)!.at).catch((e: Error) => (toast(e.message, 'bad'), null)); if (!r) return; b.parentElement?.remove(); more(r.log); } });
      list.append(h('li', { class: 'omore' }, b));
    };
    void fill(body, 'Loading the log', () => get(), (r) => {
      if (!r.log.length) return void body.append(nothing('list', 'Nothing yet', 'Bans, mutes, gifts, announcements and the rest are written down here.'));
      body.append(list);
      more(r.log);
    });
  };

  const mods = () => {
    head('Mod menu', h('span', null, 'Saved to your account'));
    modSetup(body);
  };

  const DRAW: Record<Tab, () => void> = { players, reports, live, board, numbers: stats, mods, log };
  const show = (t: Tab) => {
    for (const f of offTab) f();
    offTab = [];
    turn++;
    tab = last = t;
    drawTabs();
    body.scrollTop = 0;
    DRAW[t]();
  };
  let bandKey = '';
  ctx.cleanup(lobby.on(() => {
    const k = `${lobby.connected} ${lobby.online.length} ${lobby.live.length}`;
    if (k !== bandKey) { bandKey = k; drawBand(); }
  }));
  const timer = setInterval(() => void loadNumbers(), 60_000);
  ctx.cleanup(() => { clearInterval(timer); for (const f of offTab) f(); });
  ctx.root.append(h('div', { class: 'owner' }, band, tabs, main));
  drawBand();
  show(tab);
  void loadNumbers();
}

register({ id: 'owner', title: 'Owner panel', layout: 'menu', root: true, auth: true, icon: 'crown', render });

// The crown in the top bar: only the owner has it, with a number while reports wait.
addTopButton((keep) => {
  const b = h('button', { class: 'icobtn ownerbtn', type: 'button', 'data-nav': 'owner', hidden: true, title: 'Owner panel', 'aria-label': 'Owner panel' }, icon('crown'));
  b.addEventListener('click', () => { sound.ui('click'); if (nav.id !== 'owner') nav.go('owner'); });
  const fill = () => { b.hidden = !account.user?.owner; };
  fill();
  keep(account.on(fill));
  return b;
});

const open = (tab: Tab) => () => (nav.id === 'owner' ? nav.replace('owner', { tab }) : nav.go('owner', { tab }));
addSearch(() => (account.user?.owner ? [
  { label: 'Owner panel', hint: 'Players, reports, events and more', icon: 'crown', keywords: 'admin moderator ban', run: open('players') },
  { label: 'Reports', hint: 'What players reported', icon: 'flag', keywords: 'owner admin', run: open('reports') },
  { label: 'Announce something', hint: 'To everybody who plays', icon: 'horn', keywords: 'owner event news', run: open('board') },
  { label: 'Mod menu', hint: 'Its keys, favorites and saved sets', icon: 'hammer', keywords: 'owner mods tools fly', run: open('mods') },
  { label: 'Action log', hint: 'What was done with owner rights', icon: 'list', keywords: 'owner history', run: open('log') },
] : account.user ? [{ label: 'Owner code', hint: 'Settings · Account', icon: 'crown', keywords: 'admin claim', run: () => nav.go('settings', { tab: 'account' }) }] : []));
