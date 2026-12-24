/**
 * Profile (sections 21, 28, 29, 36, 38; the mockup approved with stage 1): my character, names, level and place in the
 * rankings, then four pages: my tier in every ranked kit with the numbers against people and bots apart, the match history, the
 * statistics with graphs, and the achievements.
 * The header shows what the player chose in Customize (section 22): banner, name color, title, up to three badges
 * and up to four showcased stats.
 */
import { h, btn, clear, botTag, fmtTime, ago, icon, item, nameStyle } from '../core/dom.ts';
import { MODES, MODE_ORDER } from '../../../shared/src/config/modes.ts';
import { register, nav, errorBox, addSearch } from '../core/ui.ts';
import { sound } from '../core/sound.ts';
import { progress } from '../net/progress.ts';
import { TIER_COLOR, crest, howFar, ladderIcon, ladderName, tierBar, tierName, tierTag } from '../game/tier-art.ts';
import { LADDERS, TIER_POINTS, TITLES, bestTier, titleOf } from '../../../shared/src/progress/ranks.ts';
import { placeOf, playRanked, regionTag } from './ranks.ts';
import { statsTab } from './stats-tab.ts';
import { goalsTab } from './goals-tab.ts';
import { api } from '../core/api.ts';
import { account, type HistoryRow } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { showMenuWorld, characterView } from '../game/menu-scene.ts';
import { errText } from './auth.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { KITS, KIT_ORDER, anyKit, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { cosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { SHOWCASE, statValue } from '../core/custom.ts';
import { countUp } from '../core/count.ts';
import { bannerCanvas, drawBanner } from '../game/banner-art.ts';
import { badgePicture } from '../game/cos-art.ts';
import { accentHex } from '../core/theme.ts';

register({
  id: 'profile', title: 'Profile', layout: 'menu', nav: 'profile', root: true, auth: true, icon: 'head',
  render(ctx) {
    void showMenuWorld();
    void account.refresh();
    const u = account.user!;
    const me3d = h('div', { class: 'me3d', role: 'img', 'aria-label': 'Your character' });
    const st = u.stats;
    const winRate = st.played ? Math.round((st.wins / st.played) * 100) : 0;
    const acc = st.swings ? Math.round((st.hits / st.swings) * 100) : 0;

    const kv = (ico: string, v: string, k: string, isItem = false) => h('div', null,
      isItem ? item(ico, 'ico s') : h('img', { class: 'ico s', src: `/assets/ui/${ico}.png`, alt: '' }), h('div', null, h('div', { class: 'v num' }, v), h('div', { class: 'k' }, k)));

    const bannerCv = bannerCanvas(settings.s.banner, 4, 'pbanner');
    const info = h('div', { class: 'col pinfo', style: 'gap:6px;min-width:0' });
    const drawInfo = () => {
      clear(info);
      const g = gearOf(settings.s.gear);
      const nc = cosItem('namecolor', g.namecolor)?.color ?? 'f2f4f8';
      const title = g.title ? cosItem('title', g.title)?.name ?? '' : '';
      const badges = settings.s.badges.filter((id) => account.has('badge', id)).map((id) => cosItem('badge', id)).filter((b) => !!b);
      const show = settings.s.showcase.map((id) => SHOWCASE.find((x) => x.id === id)).filter((x) => !!x);
      info.append(h('h1', { class: 'nick nmrun', style: nameStyle(nc) }, u.nick));
      if (title) info.append(h('div', { class: 'ptitle' }, title));
      const p = progress.ranks?.rows.find((r) => r.username === u.username), pts = p?.points ?? 0, L = progress.level;
      info.append(h('div', { class: 'row wrap', style: 'gap:8px' }, h('span', { class: 'lvtag big', title: `Level ${L.level}: ${L.into} of ${L.need} XP to the next` }, String(L.level)), h('span', { class: 'xpbar', title: `${L.into} of ${L.need} XP` }, h('i', { style: `width:${Math.round((L.into / L.need) * 100)}%` })), h('span', { class: 'muted' }, `@${u.username}`), h('span', { class: 'pill' }, `Joined ${new Date(u.created).toLocaleDateString()}`)));
      if (p && pts) {
        const b = h('button', { class: `prank tt${titleOf(pts)}`, type: 'button', title: 'Open the rankings' }, crest(bestTier(u.t), 22), h('b', null, `#${placeOf(progress.ranks!.rows, p)} overall`), h('span', null, `${TITLES[titleOf(pts)]!.name}, ${pts} ${pts === 1 ? 'point' : 'points'}`), regionTag(p.region));
        b.addEventListener('click', () => { sound.ui('click'); nav.go('ranks', { tab: 'all' }); });
        info.append(b);
      }
      if (badges.length) info.append(h('div', { class: 'pbadges' }, ...badges.map((b) => h('span', { class: 'pbadge', title: b.desc ?? b.name }, badgePicture(b.id, accentHex()), b.name))));
      if (show.length) info.append(h('div', { class: 'pshow' }, ...show.map((x) => h('div', null, h('b', { class: 'num' }, statValue(x.id, st)), h('span', null, x.label)))));
      else info.append(h('div', { class: 'small muted' }, st.played ? `${st.wins} wins, ${st.losses} losses against people` : 'No duels against people yet.'));
    };
    drawInfo();
    ctx.cleanup(settings.on((s, ch) => {
      if (ch.includes('banner')) drawBanner(bannerCv, s.banner, 4);
      if (ch.some((k) => k === 'gear' || k === 'badges' || k === 'showcase' || k === 'accent')) drawInfo();
    }));
    const headCard = h('div', { class: 'phead' },
      bannerCv, h('div', { class: 'pshade' }),
      me3d,
      info,
      h('div', { class: 'acts col', style: 'gap:8px' },
        btn('Customize profile', { cls: 'sm', icon: 'tunic', onClick: () => nav.go('customize', { tab: 'profile', group: 'banner' }) }),
        btn('Change name', { cls: 'ghost sm', icon: 'gear', onClick: () => nav.go('settings', { tab: 'account' }) })));

    // ------------------------------------------------------------------ four pages under the header
    type Page = 'over' | 'history' | 'stats' | 'goals';
    const PAGES: [Page, string, string][] = [['over', 'Overview', 'head'], ['history', 'History', 'clock'], ['stats', 'Statistics', 'bars'], ['goals', 'Achievements', 'trophy']];
    let page: Page = PAGES.some(([p]) => p === ctx.params['tab']) ? (ctx.params['tab'] as Page) : 'over';
    const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Profile' }), body = h('div', { class: 'pbodyy' });
    const go = (p: Page) => { page = p; drawPage(); };
    const drawPage = () => {
      headCard.classList.toggle('slim', page !== 'over');
      clear(tabs);
      for (const [id, label, ic] of PAGES) {
        const b = h('button', { class: `tab${page === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(page === id), 'data-page': id }, icon(ic), label);
        b.addEventListener('click', () => { if (page === id) return; sound.ui('toggle'); go(id); });
        tabs.append(b);
      }
      clear(body);
      if (page === 'over') body.append(overview());
      else if (page === 'history') body.append(history());
      else if (page === 'stats') body.append(statsTab(() => ctx.gone));
      else body.append(goalsTab());
    };

    /** My tier in each ranked kit, and in Team Fight: the crest, the bar and what is left to do. */
    const tierCards = () => h('div', { class: 'ptiers' }, ...LADDERS.map((l) => {
      const x = progress.mine?.tiers[l], t = x?.tier ?? -1, p = x?.peak ?? -1;
      const c = h('button', { class: `card ptier${t < 0 ? ' none' : ''}`, type: 'button', style: t >= 0 ? `--tc:${TIER_COLOR[t]}` : null, title: `Play ranked ${ladderName(l)}`, 'data-ladder': l }, h('span', { class: 'ptk' }, ladderIcon(l), ladderName(l)), crest(t, 54), h('b', null, t < 0 ? 'No tier' : tierName(t)), tierBar(x),
        h('span', { class: 'tiny muted' }, howFar(x)), h('span', { class: 'tiny dim' }, l === 'team' ? (x?.n ? `${x.wins} of ${x.n} won` : 'Not part of the points') : p > t ? `Best ${tierName(p)}, ${TIER_POINTS[p]} points` : p >= 0 ? `${TIER_POINTS[p]} ${TIER_POINTS[p] === 1 ? 'point' : 'points'}` : 'No points yet'));
      c.addEventListener('click', () => { sound.ui('click'); playRanked(l); });
      return c;
    }));

    const overview = (): HTMLElement => {
      const people = h('div', { class: 'card hc-blue' },
        h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('swords')), h('h3', null, 'Against people'), h('span', { class: 'meta' }, 'Duels')),
        h('div', { class: 'kv' }, kv('trophy', String(st.wins), 'wins'), kv('swords', String(st.played), 'duels'), kv('star', `${winRate}%`, 'win rate'), kv('fire', String(st.bestStreak), 'best streak')));
      const combat = h('div', { class: 'card hc-orange' },
        h('div', { class: 'ph' }, h('span', { class: 'itile' }, item('sword', 'ico')), h('h3', null, 'Combat'), h('span', { class: 'meta' }, 'All matches')),
        h('div', { class: 'kv' }, kv('target', `${acc}%`, 'accuracy'), kv('crit', String(st.crits), 'critical hits'), kv('combo', String(st.longestCombo), 'longest combo'), kv('damage', st.damageDealt.toFixed(0), 'damage dealt')));
      const teams = h('div', { class: 'card hc-teal' },
        h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('people')), h('h3', null, 'Bigger matches'), h('span', { class: 'meta' }, 'Won and played')),
        h('div', { class: 'kv' }, ...MODE_ORDER.filter((m) => m !== 'duel').map((m) => { const [played, wins] = st.modes?.[m] ?? [0, 0]; return kv(MODES[m].icon, `${wins} of ${played}`, MODES[m].short); })));
      const bots = h('div', { class: 'card hc-red' },
        h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('target')), h('h3', null, 'Bots '), botTag(), h('span', { class: 'meta' }, 'Kept apart')),
        h('div', { class: 'kv' }, kv('check', String(st.botWins), 'wins'), kv('swords', String(st.botPlayed), 'played'), kv('stairs', `${st.rung ?? 0} of 12`, 'ladder'), kv('bot', String(st.bosses ?? 0), 'bosses')));
      const recent = h('div', { class: 'card hc-gold' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('clock')), h('h3', null, 'Recent matches'), h('span', { class: 'meta' }, btn('All of them', { cls: 'ghost sm', onClick: () => go('history') }))), h('div', { class: 'hist' }, ...(rows ? rows.slice(0, 9).map(matchRow) : [h('span', { class: 'muted small' }, 'Loading your matches')])));
      if (rows && !rows.length) recent.querySelector('.hist')!.append(noMatches());
      return h('div', { class: 'col', style: 'gap:14px' }, tierCards(), h('div', { class: 'pgrid over' }, recent, people, combat, teams, bots));
    };

    // ------------------------------------------------------------------ the matches
    let filter: 'all' | 'ranked' | 'people' | 'bots' = 'all', kitOnly: KitId | '' = '', rows: HistoryRow[] | null = null, trouble = '';
    const noMatches = () => h('div', { class: 'empty' }, h('span', { class: 'muted' }, 'No matches yet. Your duels show here with their score and stats.'), btn('Play a duel', { cls: 'primary sm', onClick: () => nav.go('play') }));
    const matchRow = (r: HistoryRow): HTMLElement => h('div', { class: 'match' },
      h('span', { class: `r ${r.won ? 'w' : 'l'}` }, r.won ? 'W' : 'L'),
      r.mode && MODES[r.mode].goal === 'bed' ? icon('bed', 'k') : item(anyKit(r.kit) ? KIT_ART[r.kit] : 'sword', 'k'),
      h('span', { class: 'who' }, r.mode ? h('span', { class: 'modepill' }, icon(MODES[r.mode].icon, 's'), MODES[r.mode].short) : r.event ? h('span', { class: 'modepill ev' }, icon('calendar', 's'), r.event) : r.rank ? h('span', { class: 'modepill rk' }, icon('crown', 's'), 'Ranked') : null, h('b', { title: r.opponent }, r.opponent), r.bot ? botTag() : null, r.forfeit ? h('span', { class: 'tiny muted' }, ' left early') : null),
      r.rank ? h('span', { class: `mrank ${r.rank.by === null || !r.rank.by ? '' : r.rank.by > 0 ? 'good' : 'bad'}` }, r.rank.t >= 0 ? tierTag(r.rank.t) : null, r.rank.by === null ? 'Placement' : r.rank.by ? `${r.rank.by > 0 ? '+' : ''}${r.rank.by}` : '0') : h('span', { class: 'mrank' }),
      h('span', { class: 'num sc' }, r.place ? `${r.place}${['', 'st', 'nd', 'rd'][r.place] ?? 'th'}` : `${r.score[0]}-${r.score[1]}`),
      h('span', { class: 'tiny muted' }, `${r.caps !== undefined ? `${r.caps} flag${r.caps === 1 ? '' : 's'} · ` : r.beds !== undefined ? `${r.beds} bed${r.beds === 1 ? '' : 's'} · ` : ''}${r.mode ? `${r.kills ?? 0} knockout${r.kills === 1 ? '' : 's'}` : `${r.accuracy}% acc`} · ${r.dealt.toFixed(0)} dmg · ${fmtTime(r.durationS)}`),
      h('span', { class: 'd' }, ago(r.ended)));
    const history = (): HTMLElement => {
      const segs = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Show' }, ...([['all', 'All'], ['ranked', 'Ranked'], ['people', 'People'], ['bots', 'Bots']] as const).map(([id, label]) => {
        const b = h('button', { type: 'button', class: filter === id ? 'on' : '', role: 'radio', 'aria-checked': String(filter === id) }, label);
        b.addEventListener('click', () => { filter = id; sound.ui('toggle'); drawPage(); });
        return b;
      }));
      const kits = h('select', { class: 'field kitpick', 'aria-label': 'Kit' }, h('option', { value: '' }, 'Every kit'), ...KIT_ORDER.map((k) => h('option', { value: k }, KITS[k].name)));
      kits.value = kitOnly;
      kits.addEventListener('change', () => { kitOnly = isKit(kits.value) ? kits.value : ''; drawPage(); });
      const list = h('div', { class: 'hist' }), show = (rows ?? []).filter((r) => (filter === 'all' || (filter === 'ranked' ? !!r.rank : filter === 'bots' ? r.bot : !r.bot)) && (!kitOnly || r.kit === kitOnly));
      if (trouble) list.append(errorBox(trouble, load));
      else if (!rows) list.append(h('span', { class: 'muted small' }, 'Loading your matches'));
      else if (!rows.length) list.append(noMatches());
      else if (!show.length) list.append(h('div', { class: 'empty' }, h('span', { class: 'muted' }, 'Nothing here with this filter.')));
      for (const r of show) list.append(matchRow(r));
      return h('div', { class: 'card hc-gold' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('clock')), h('h3', null, 'Match history'), h('span', { class: 'meta' }, kits, segs)), list);
    };
    const load = () => {
      trouble = '';
      api<{ rows: HistoryRow[] }>('GET', '/api/history').then((r) => {
        if (ctx.gone) return;
        rows = r.rows;
        if (page === 'over' || page === 'history') drawPage();
      }, (e) => {
        if (ctx.gone) return;
        trouble = errText(e);
        if (page === 'history') drawPage();
      });
    };
    drawPage();
    load();
    void progress.load();
    void progress.loadRanks().catch(() => undefined);
    let seen = JSON.stringify([progress.mine?.tiers, progress.level.level]);
    ctx.cleanup(progress.on(() => {
      const now = JSON.stringify([progress.mine?.tiers, progress.level.level]);
      drawInfo();
      if (now === seen || page !== 'over') return;
      seen = now;
      drawPage();
    }));

    ctx.root.append(h('div', { class: 'profile' }, headCard, tabs, body));
    countUp(ctx.root, '.pshow .num, .kv .num');

    const view = characterView(me3d, account.skin, { plinth: false, yaw: 20, poses: true });
    ctx.cleanup(() => view?.dispose());
    ctx.cleanup(settings.on((s, ch) => ch.includes('skin') && view?.setSkin(s.skin)));
  },
});

addSearch(() => account.user ? [
  { label: 'Statistics', hint: 'Graphs by day and season, per kit and mode', icon: 'bars', keywords: 'stats graph accuracy win rate damage combo', run: () => nav.go('profile', { tab: 'stats' }) },
  { label: 'Match history', hint: 'Your last matches', icon: 'clock', keywords: 'history matches duels past', run: () => nav.go('profile', { tab: 'history' }) },
  { label: 'Achievements', hint: 'Every goal and what it gives', icon: 'trophy', keywords: 'goals achievements rewards progress', run: () => nav.go('profile', { tab: 'goals' }) },
] : []);
