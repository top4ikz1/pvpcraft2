/**
 * Custom skins that should not be there (spec section 22: "allow report and hide, give the owner (me) a removal tool,
 * and let players turn off others' custom skins"). A player who meets a custom skin can hide it or report it, from the
 * pause menu and the result screen; Settings shows hidden ones again; the owner sees what was reported and removes it.
 * Ready-made skins and clothes from the game have nothing to report, so nothing shows for them.
 */
import { h, btn, clear, head, ago } from '../core/dom.ts';
import { popup, toast, confirmBox, errorBox } from '../core/ui.ts';
import { api, API_BASE } from '../core/api.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { appearanceOf } from '../../../shared/src/cosmetics/look.ts';
import { LOCAL_UPLOAD } from '../game/skin-art.ts';

const HIDDEN_MAX = 64;

/** Hide one skin for me, everywhere; the newest 64 are kept. */
function hide(id: string): void {
  settings.set('hiddenSkins', [...settings.s.hiddenSkins.filter((x) => x !== id), id].slice(-HIDDEN_MAX));
}

/** The button under an opponent who wears a custom skin; null when there is nothing to report. */
export function skinButton(code: string, nick: string): HTMLElement | null {
  const id = appearanceOf(code).upload;
  if (!id || id === LOCAL_UPLOAD || !account.user || code === account.skin || !settings.s.showCustomSkins) return null;
  const box = h('div', { class: 'skinrep' });
  const draw = () => {
    clear(box);
    if (settings.s.hiddenSkins.includes(id)) {
      box.append(h('span', { class: 'small muted' }, 'Their skin is hidden for you.'),
        btn('Show it', { cls: 'ghost sm', onClick: () => { settings.set('hiddenSkins', settings.s.hiddenSkins.filter((x) => x !== id)); draw(); } }));
      return;
    }
    box.append(btn('Report or hide skin', { cls: 'ghost sm', onClick: () => ask() }));
  };
  const ask = () => popup.show({
    title: `${nick}'s skin`,
    body: h('div', { class: 'row', style: 'gap:14px;align-items:flex-start' }, head(code, 64),
      h('p', { class: 'muted', style: 'margin:0' }, 'A player drew or uploaded this skin. If it is rude or hurtful, report it and the owner will look at it. Hidden skins show as normal clothes, only for you.')),
    actions: [
      { label: 'Cancel', cls: 'ghost' },
      { label: 'Only hide it', run: () => { hide(id); draw(); } },
      {
        label: 'Report and hide', cls: 'primary', run: async () => {
          try {
            await api('POST', '/api/skins/report', { id });
          } catch (e) {
            toast((e as Error).message, 'bad');
            return false;
          }
          hide(id);
          draw();
          toast('Reported and hidden. The owner will look at it.', 'good');
          return;
        },
      },
    ],
  });
  draw();
  return box;
}

/** Under "Others' custom skins" in Settings: how many you hid, and showing them again. Empty when none is hidden. */
export function hiddenSkinsNote(): HTMLElement {
  const box = h('div', { class: 'skinrep note' });
  const draw = () => {
    clear(box);
    const n = settings.s.hiddenSkins.length;
    box.hidden = !n;
    if (n) box.append(h('span', { class: 'small muted' }, `You hid ${n} skin${n === 1 ? '' : 's'}.`), btn('Show again', { cls: 'ghost sm', onClick: () => { settings.set('hiddenSkins', []); draw(); } }));
  };
  draw();
  return box;
}

/** The owner's list: reported skins, most reports first, each with its whole picture and Remove. */
export function reportedSkins(): HTMLElement {
  const box = h('div', { class: 'col', style: 'gap:8px' }, h('span', { class: 'small muted' }, 'Loading'));
  const load = async () => {
    try {
      const r = await api<{ skins: { id: string; reports: number; by: string; last: number }[] }>('GET', '/api/owner/skins');
      clear(box);
      if (!r.skins.length) box.append(h('span', { class: 'small muted' }, 'Nothing is reported.'));
      for (const s of r.skins) {
        const row = h('div', { class: 'repskin' },
          h('img', { src: `${API_BASE}/api/skins/${s.id}.png`, alt: `The skin ${s.by} uploaded`, width: 96, height: 96 }),
          h('div', { class: 'col', style: 'gap:2px;flex:1' }, h('b', null, `@${s.by}`), h('span', { class: 'small muted' }, `${s.reports} report${s.reports === 1 ? '' : 's'}, the last ${ago(s.last)} ago`)),
          btn('Remove', {
            cls: 'sm danger', onClick: async () => {
              if (!(await confirmBox('Remove this skin?', 'Everybody who wears it goes back to normal clothes, and it cannot be uploaded again.', 'Remove', true))) return;
              try {
                await api('POST', '/api/owner/skins/remove', { id: s.id });
                row.remove();
                toast('Removed.', 'info');
              } catch (e) {
                toast((e as Error).message, 'bad');
              }
            },
          }));
        box.append(row);
      }
    } catch (e) {
      clear(box);
      box.append(errorBox((e as Error).message, () => void load()));
    }
  };
  void load();
  return box;
}
