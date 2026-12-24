/** What a block sounds like under a boot, being set and being broken, and the color of its bits. */
import { Block, type World } from '../../../shared/src/world/world.ts';
import { ITEMS, type ItemId } from '../../../shared/src/config/game.ts';
import type { SoundName } from '../core/sound.ts';
import { TEAM_WOOL } from '../../../shared/src/sim/beds.ts';
import { TEAM_HEX } from './teams.ts';

export type Surface = 'grass' | 'stone' | 'wood' | 'sand' | 'snow' | 'cloth' | 'metal' | 'glass';
const B = Block, of = new Map<number, Surface>();
const all = (s: Surface, ...l: number[]) => l.forEach((b) => of.set(b, s));
all('grass', B.Grass, B.Dirt, B.Moss, B.OakLeaves, B.BirchLeaves, B.JungleLeaves, B.SpruceLeaves, B.CherryLeaves, B.AutumnLeaves, B.GoldLeaves, B.TallGrass, B.Fern, B.Hay, B.Wheat, B.Turf, B.TurfDark, B.Vines, B.Pumpkin, B.Path);
all('wood', B.OakLog, B.BirchLog, B.JungleLog, B.SpruceLog, B.CherryLog, B.Planks, B.SprucePlanks, B.RedPlanks, B.LightPlanks, B.Cookie, B.Chocolate, B.Bread);
all('sand', B.Sand, B.Gravel, B.MoonDust);
all('snow', B.Snow, B.Icing, B.Foam);
all('cloth', B.WoolWhite, B.WoolRed, B.WoolBlue, B.WoolYellow, B.WoolGreen, B.WoolPink, B.WoolOrange, B.WoolPurple, B.WoolBlack, B.WoolSky, B.Cake, B.Cheese, B.Paper, B.Page, B.Net, B.Bed, B.Rubber, B.Web, B.Candy);
all('metal', B.Metal, B.Gold, B.JumpPad, B.WindSpot, B.BrickRed, B.BrickYellow, B.BrickBlue, B.BrickGreen);
all('glass', B.Glass, B.ClearGlass, B.LitWindow, B.Crystal, B.Lamp, B.Glowstone, B.Ice, B.PackedIce, B.BlueIce);
/** Everything else is stone of some kind. */
export const surfaceOf = (b: number): Surface => of.get(b) ?? 'stone';

const HEX: Record<Surface, number> = { grass: 0x7fae4e, stone: 0x9aa0a8, wood: 0xa88452, sand: 0xdccf9a, snow: 0xf2f7fb, cloth: 0xe4e8ee, metal: 0xb9c0ca, glass: 0xc8ecf6 };
/** The color of its bits, as three numbers from 0 to 1; wool in its team's. */
export function crumbOf(b: number): [number, number, number] {
  const team = (TEAM_WOOL as readonly number[]).indexOf(b), c = team >= 0 ? TEAM_HEX[team]! : HEX[surfaceOf(b)];
  return [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
}

/** The sound of a step at this place: the block under the boot (a plant or a fence of air counts as what is below it). */
export const stepOn = (w: World, x: number, y: number, z: number): SoundName => {
  const X = Math.floor(x), Z = Math.floor(z), b = w.get(X, Math.floor(y - 0.2), Z);
  return `step-${surfaceOf(b || w.get(X, Math.floor(y - 1.2), Z))}`;
};
/** Axes and maces cut the air slower and deeper. */
export const swingOf = (id: ItemId | null): SoundName => (id && ['axe', 'mace', 'trident'].includes(ITEMS[id].weapon ?? '') ? 'swing-heavy' : 'swing');
