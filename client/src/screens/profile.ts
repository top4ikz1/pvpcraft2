/**
 * Profile (sections 21, 29): my character, names, join date, stats against people with bot duels kept apart,
 * and the match history. Tiers and rankings arrive in stage 8 and are not shown until then (section 44).
 */
import { h, btn, clear, botTag, fmtTime, ago, item } from '../core/dom.ts';
import { register, nav, errorBox } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account, type HistoryRow } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { showMenuWorld, characterView } from '../game/menu-scene.ts';
import { errText } from './auth.ts';
import { KIT_ART } from './play.ts';
import { isKit } from '../../../shared/src/config/game.ts';

register({
  id: 'profile', title: 'Profile', layout: 'menu', nav: 'profile', auth: true,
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

    const headCard = h('div', { class: 'phead' },
      me3d,
      h('div', { class: 'col', style: 'gap:6px;min-width:0' },
        h('h1', null, u.nick),
        h('div', { class: 'row wrap', style: 'gap:8px' }, h('span', { class: 'muted' }, `@${u.username}`), h('span', { class: 'pill' }, `Joined ${new Date(u.created).toLocaleDateString()}`)),
        h('div', { class: 'small muted' }, st.played ? `${st.wins} wins, ${st.losses} losses against people` : 'No duels against people yet.')),
      h('div', { class: 'acts col', style: 'gap:8px' },
        btn('Change look or name', { cls: 'sm', icon: 'gear', onClick: () => nav.go('settings', { tab: 'account' }) })));

    const people = h('div', { class: 'card' },
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, h('img', { class: 'ico', src: '/assets/ui/swords.png', alt: '' })), h('h3', null, 'Against people'), h('span', { class: 'meta' }, 'Quick Duel')),
      h('div', { class: 'kv' },
        kv('trophy', String(st.wins), 'wins'), kv('swords', String(st.played), 'duels'), kv('star', `${winRate}%`, 'win rate'), kv('fire', String(st.bestStreak), 'best streak')));
    const combat = h('div', { class: 'card' },
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, item('sword', 'ico')), h('h3', null, 'Combat'), h('span', { class: 'meta' }, 'All duels')),
      h('div', { class: 'kv' },
        kv('target', `${acc}%`, 'accuracy'), kv('bolt', String(st.crits), 'critical hits'), kv('fire', String(st.longestCombo), 'longest combo'), kv('sword', st.damageDealt.toFixed(0), 'damage dealt', true)));
    const bots = h('div', { class: 'card' },
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, h('img', { class: 'ico', src: '/assets/ui/target.png', alt: '' })), h('h3', null, 'Bot duels '), botTag(), h('span', { class: 'meta' }, 'Kept apart')),
      h('div', { class: 'kv' }, kv('check', String(st.botWins), 'wins'), kv('swords', String(st.botPlayed), 'played')),
      h('div', { class: 'tiny dim', style: 'margin-top:8px' }, 'Bot duels never change ranked tiers or your record against people.'));

    const list = h('div', { class: 'hist' }, h('span', { class: 'muted small' }, 'Loading your matches'));
    let filter: 'all' | 'people' | 'bots' = 'all';
    let rows: HistoryRow[] = [];
    const segs = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Show' });
    const drawSegs = () => {
      clear(segs);
      for (const [id, label] of [['all', 'All'], ['people', 'People'], ['bots', 'Bots']] as const) {
        const b = h('button', { type: 'button', class: filter === id ? 'on' : '', role: 'radio', 'aria-checked': String(filter === id) }, label);
        b.addEventListener('click', () => {
          filter = id;
          drawSegs();
          drawList();
        });
        segs.append(b);
      }
    };
    const drawList = () => {
      clear(list);
      const show = rows.filter((r) => filter === 'all' || (filter === 'bots' ? r.bot : !r.bot));
      if (!show.length) {
        list.append(h('div', { class: 'empty' }, h('span', { class: 'muted' }, rows.length ? 'Nothing here with this filter.' : 'No matches yet. Your duels show here with their score and stats.'),
          rows.length ? null : btn('Play a duel', { cls: 'primary sm', onClick: () => nav.go('play') })));
        return;
      }
      for (const r of show) {
        list.append(h('div', { class: 'match' },
          h('span', { class: `r ${r.won ? 'w' : 'l'}` }, r.won ? 'W' : 'L'),
          item(isKit(r.kit) ? KIT_ART[r.kit] : 'sword', 'k'),
          h('span', { class: 'who' }, h('b', null, r.opponent), r.bot ? botTag() : null, r.forfeit ? h('span', { class: 'tiny muted' }, ' left early') : null),
          h('span', { class: 'num sc' }, `${r.score[0]}-${r.score[1]}`),
          h('span', { class: 'tiny muted' }, `${r.accuracy}% acc · ${r.dealt.toFixed(0)} dmg · ${fmtTime(r.durationS)}`),
          h('span', { class: 'd' }, ago(r.ended))));
      }
    };
    const load = () => {
      clear(list);
      list.append(h('span', { class: 'muted small' }, 'Loading your matches'));
      api<{ rows: HistoryRow[] }>('GET', '/api/history').then((r) => {
        if (ctx.gone) return;
        rows = r.rows;
        drawList();
      }, (e) => {
        if (ctx.gone) return;
        clear(list);
        list.append(errorBox(errText(e), load));
      });
    };
    drawSegs();
    load();

    ctx.root.append(h('div', { class: 'profile' },
      headCard,
      h('div', { class: 'pgrid' }, people, combat, bots),
      h('div', { class: 'card', style: 'margin-top:14px' },
        h('div', { class: 'ph' }, h('span', { class: 'itile' }, h('img', { class: 'ico', src: '/assets/ui/clock.png', alt: '' })), h('h3', null, 'Match history'), h('span', { class: 'meta' }, segs)),
        list)));

    const view = characterView(me3d, account.skin, { plinth: false, yaw: 20 });
    ctx.cleanup(() => view?.dispose());
    ctx.cleanup(settings.on((s, ch) => ch.includes('skin') && view?.setSkin(s.skin)));
  },
});
