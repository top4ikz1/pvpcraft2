/** One kit as a tile, wherever a kit is picked: its picture over its name, on a floor of its color, lit when picked. */
import { h, item } from '../core/dom.ts';
import { KIT_ART, KIT_COLOR } from './kit-art.ts';
import { KITS, type KitId } from '../../../shared/src/config/game.ts';

export function kitTile(id: KitId, on: boolean): HTMLButtonElement {
  const k = KITS[id];
  return h('button', { class: `kslot${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), title: `${k.name}: ${k.rule}`, style: `--k:${KIT_COLOR[id]}`, 'data-kit': id },
    item(KIT_ART[id]), h('span', { class: 'kn' }, k.short)) as HTMLButtonElement;
}
