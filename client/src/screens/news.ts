/**
 * Updates and ideas (2026-12-17). The owner: "make like a change list or a log list of what changes we made", "add an
 * option for anyone to send like messages or edits they want in the game to us", "make it so everybody can see it",
 * and a big button everybody sees (Home). Spec section 34: in-game patch notes, a feedback and bug button.
 * Left: what's new, newest first. Right: the ideas board, which every player can read; post an idea, a bug or a
 * message, report a post, take down your own.
 */
import { h, btn, icon, clear, head, ago } from '../core/dom.ts';
import { register, nav, toast, errorBox, confirmBox, addSearch } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account } from '../core/account.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { UPDATES, updateBlock, markUpdatesSeen } from '../core/updates.ts';
import { sound } from '../core/sound.ts';

type Kind = 'idea' | 'bug' | 'other';
interface Post { id: number; kind: Kind; text: string; at: number; username: string; nick: string; skin: string; mine: boolean; reports?: number }

const KINDS: { id: Kind; label: string; icon: string; hc: string; hint: string }[] = [
  { id: 'idea', label: 'Idea', icon: 'star', hc: 'gold', hint: 'Something you want in the game' },
  { id: 'bug', label: 'Bug', icon: 'bolt', hc: 'red', hint: 'Something that does not work right' },
  { id: 'other', label: 'Message', icon: 'bell', hc: 'blue', hint: 'Anything else you want to tell us' },
];
const MAX = 500;
let lastKind: Kind = 'idea';
let shown: Kind | 'all' = 'all';

register({
  id: 'news', title: 'Updates and ideas', layout: 'menu', nav: 'play', auth: true, icon: 'bell',
  render(ctx) {
    void showMenuWorld();
    markUpdatesSeen();

    // ---------------------------------------------------------------- what's new
    const log = h('section', { class: 'card newslog hc-gold' },
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('crown')), h('h3', null, "WHAT'S NEW"), h('span', { class: 'meta' }, `${UPDATES.length} updates`)),
      h('div', { class: 'updlist' }, ...UPDATES.map((u, i) => updateBlock(u, i === 0))));

    // ---------------------------------------------------------------- the ideas board
    let kind: Kind = lastKind;
    const kindRow = h('div', { class: 'kinds', role: 'radiogroup', 'aria-label': 'What you are sending' });
    const text = h('textarea', { class: 'field', rows: '3', maxlength: String(MAX), placeholder: 'What do you want in the game? Write it here.', 'aria-label': 'Your idea, bug or message' });
    const count = h('span', { class: 'tiny dim' });
    const sendBtn = btn('Send', { cls: 'primary', icon: 'check', key: 'Ctrl Enter', onClick: () => send() });
    const drawKinds = () => {
      clear(kindRow);
      for (const k of KINDS) {
        const b = h('button', { class: `kindbtn hc-${k.hc}${k.id === kind ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(k.id === kind), title: k.hint },
          h('span', { class: 'itile sm' }, icon(k.icon)), k.label.toUpperCase());
        b.addEventListener('click', () => {
          kind = k.id;
          lastKind = k.id;
          sound.ui('toggle');
          drawKinds();
        });
        kindRow.append(b);
      }
    };
    const drawCount = () => {
      const n = text.value.trim().length;
      count.textContent = `${n} / ${MAX}`;
      count.classList.toggle('bad', n > MAX);
      sendBtn.disabled = n < 3;
    };
    text.addEventListener('input', drawCount);
    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !sendBtn.disabled) {
        e.preventDefault();
        sendBtn.click();
      }
    });
    drawKinds();
    drawCount();

    const form = h('div', { class: 'ideaform' },
      kindRow, text,
      h('div', { class: 'row between wrap', style: 'gap:10px' },
        h('span', { class: 'small muted row', style: 'gap:6px' }, icon('people', 's'), 'Everybody can read it. Never share personal information.'),
        h('div', { class: 'row', style: 'gap:10px' }, count, sendBtn)));

    const filterRow = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Show' });
    const list = h('div', { class: 'ideas' });
    const board = h('section', { class: 'card ideaboard hc-purple' },
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('people')), h('h3', null, 'IDEAS BOARD'), h('span', { class: 'meta' }, 'Everybody can see it')),
      form, h('div', { class: 'row between wrap', style: 'gap:10px;margin-top:4px' }, h('h3', { class: 'kh', style: 'margin:0' }, 'WHAT PLAYERS SENT'), filterRow), list);

    let posts: Post[] = [];
    const drawFilter = () => {
      clear(filterRow);
      for (const [id, label] of [['all', 'All'], ['idea', 'Ideas'], ['bug', 'Bugs'], ['other', 'Messages']] as const) {
        const b = h('button', { type: 'button', class: shown === id ? 'on' : '', role: 'radio', 'aria-checked': String(shown === id) }, label);
        b.addEventListener('click', () => {
          shown = id;
          sound.ui('toggle');
          drawFilter();
          drawList();
        });
        filterRow.append(b);
      }
    };
    const drawList = () => {
      clear(list);
      const rows = posts.filter((p) => shown === 'all' || p.kind === shown);
      if (!rows.length) {
        list.append(h('div', { class: 'empty small muted' }, posts.length ? 'Nothing here yet.' : 'No ideas yet. Be the first: write one above.'));
        return;
      }
      for (const p of rows) list.append(postRow(p));
    };
    const postRow = (p: Post) => {
      const k = KINDS.find((x) => x.id === p.kind) ?? KINDS[0]!;
      const acts = h('div', { class: 'pacts' });
      // The owner can take down any post and sees how often each was reported.
      const owner = !!account.user?.owner;
      if (p.mine || owner) {
        acts.append(btn('Take down', {
          cls: 'ghost sm', onClick: async () => {
            if (!(await confirmBox(p.mine ? 'Take down your post?' : `Take down ${p.nick}'s post?`, 'It is gone for everybody.', 'Take down'))) return;
            try {
              await api('POST', '/api/feedback/delete', { id: p.id });
              posts = posts.filter((x) => x.id !== p.id);
              drawList();
              toast('Taken down.', 'info');
            } catch (e) {
              toast((e as Error).message, 'bad');
            }
          },
        }));
      }
      if (!p.mine && !owner) {
        acts.append(btn('Report', {
          cls: 'ghost sm', title: 'Tell the owner this post breaks the rules', onClick: async (b) => {
            try {
              await api('POST', '/api/feedback/report', { id: p.id });
              b.replaceWith(h('span', { class: 'chip reported' }, icon('check', 's'), 'Reported'));
              toast('Reported. The owner will look at it.', 'info');
            } catch (e) {
              toast((e as Error).message, 'bad');
            }
          },
        }));
      }
      const body = h('p', { class: 'ptext' });
      body.textContent = p.text; // shown as text, never as code
      return h('article', { class: `idea hc-${k.hc}${p.mine ? ' mine' : ''}` },
        head(p.skin, 36),
        h('div', { class: 'col', style: 'gap:5px;min-width:0;flex:1' },
          h('div', { class: 'row wrap', style: 'gap:8px' },
            h('b', { class: 'pnick' }, p.nick), h('span', { class: 'tiny dim' }, `@${p.username}`),
            h('span', { class: 'kchip' }, icon(k.icon, 's'), k.label.toUpperCase()),
            p.mine ? h('span', { class: 'kchip you' }, 'YOU') : null,
            p.reports ? h('span', { class: 'kchip rep', title: 'Reports from players (only you see this)' }, icon('bolt', 's'), `${p.reports} REPORT${p.reports === 1 ? '' : 'S'}`) : null,
            h('span', { class: 'tiny dim', style: 'margin-left:auto' }, ago(p.at))),
          body),
        acts);
    };
    const load = async () => {
      clear(list);
      list.append(h('div', { class: 'empty small muted' }, 'Loading the ideas...'));
      try {
        const r = await api<{ posts: Post[] }>('GET', '/api/feedback');
        if (ctx.gone) return;
        posts = r.posts;
        drawList();
      } catch (e) {
        if (ctx.gone) return;
        clear(list);
        list.append(errorBox((e as Error).message, () => void load()));
      }
    };
    const send = async () => {
      const t = text.value.trim();
      if (t.length < 3) return;
      try {
        await api('POST', '/api/feedback', { kind, text: t });
        text.value = '';
        drawCount();
        sound.ui('click');
        toast('Sent. Everybody can see it now.', 'good');
        await load();
      } catch (e) {
        toast((e as Error).message, 'bad');
      }
    };
    drawFilter();
    void load();

    ctx.root.append(h('div', { class: 'news' }, log, board));
    if (ctx.params['focus'] === 'ideas') queueMicrotask(() => text.focus());
  },
});

addSearch(() => account.user ? [
  { label: "What's new", hint: 'Every update, newest first', icon: 'bell', keywords: 'updates patch notes changelog news changes', run: () => nav.go('news') },
  { label: 'Ideas board', hint: 'Send an idea, a bug or a message', icon: 'people', keywords: 'feedback suggest idea bug report message', run: () => nav.go('news', { focus: 'ideas' }) },
] : []);
