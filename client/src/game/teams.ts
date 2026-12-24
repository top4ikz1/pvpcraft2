/**
 * The four teams' colors, as the arenas dye their bases, for the things drawn in the world and for the display. Every place
 * that uses a color also says the team's name or shows whose it is in words (section 26: never by color alone).
 */
import { TEAM_NAMES } from '../../../shared/src/config/modes.ts';

export const TEAM_HEX = [0x3b6fe0, 0xe0433f, 0x3fae52, 0xf0c22e] as const;
/** The wool texture and the wool item each team builds with. */
export const TEAM_CLOTH = ['blue', 'red', 'green', 'yellow'] as const;
export const teamName = (side: number): string => TEAM_NAMES[side] ?? 'Blue';
/** The bed or the flag of a team, as an icon (red is the plain one). */
export const teamIcon = (what: 'bed' | 'flag', side: number): string => (side === 1 || side < 0 ? what : `${what}-${TEAM_CLOTH[side]}`);
export const cloth = (side: number): string => TEAM_CLOTH[side % TEAM_CLOTH.length] ?? 'blue';
