/** Everything the game plays or shows by name is there: sounds, songs, the pictures on the setting cards, the icons on every row. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUNDS } from '../src/core/sound-map.ts';
import { ITEMS } from '../../shared/src/config/game.ts';
import { MATERIALS, PIECES } from '../../shared/src/config/armor.ts';

const read = (p: string) => readFileSync(p, 'utf8');
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}/${f.name}`) : f.name.endsWith('.ts') ? [`${d}/${f.name}`] : []));

describe('sounds', () => {
  const all = Object.entries(SOUNDS).flatMap(([n, l]) => l.map((t) => [n, ...t] as const));
  it('stand one after the other, none over another, all short', () => {
    let end = 0;
    for (const [n, at, len] of all) {
      expect(at, n).toBeGreaterThan(end);
      expect(len, n).toBeGreaterThan(0.01);
      expect(len, n).toBeLessThan(2.6);
      end = at + len;
    }
    expect(statSync('client/public/assets/sounds/game.ogg').size).toBeLessThan(700_000);
  });
  it('what is heard often has several takes, a hit is over in a fifth of a second', () => {
    for (const n of ['hit', 'hit-strong', 'swing', 'hurt', 'block', 'eat', 'ui-click', 'step-grass', 'step-stone', 'step-wood', 'step-sand', 'step-snow', 'step-cloth', 'step-metal', 'step-glass'] as const) expect(SOUNDS[n].length, n).toBeGreaterThan(1);
    for (const n of ['hit', 'hit-strong', 'block', 'ui-click', 'ui-hover'] as const) for (const [, len] of SOUNDS[n]) expect(len, n).toBeLessThan(0.21);
  });
  it('every place that plays one names a sound there is, and the credits name what each is made of', () => {
    for (const f of files('client/src')) for (const m of read(f).matchAll(/(?:sound\.play|playAt|this\.at|\bat)\('([a-z][a-z-]+)'/g)) expect(m[1]! in SOUNDS, `${m[1]} in ${f}`).toBe(true);
    const made = JSON.parse(read('tools/sound/sources.json')) as Record<string, string[]>;
    expect(Object.keys(made).sort()).toEqual(Object.keys(SOUNDS).sort());
  });
});

describe('songs', () => {
  const src = read('client/src/core/music.ts'), ids = [...src.matchAll(/S\('(menu|fight)', '([a-z0-9-]+)'/g)];
  it('are there, some for the menus and some for a fight, and named in the credits', () => {
    expect(ids.filter((m) => m[1] === 'menu').length).toBeGreaterThan(3);
    expect(ids.filter((m) => m[1] === 'fight').length).toBeGreaterThan(3);
    for (const [, , id] of ids) expect(existsSync(`client/public/assets/music/${id}.webm`), id).toBe(true);
    expect(readdirSync('client/public/assets/music').length).toBe(ids.length);
    for (const m of src.matchAll(/S\('(?:menu|fight)', '[a-z0-9-]+', '([^']+)'/g)) expect(read('CREDITS.md')).toContain(m[1]);
  });
  it('the one-file game carries one of each kind at least, small', () => {
    const small = readdirSync('client/onefile').filter((f) => f.endsWith('.webm')).map((f) => f.slice(0, -5));
    for (const k of ['menu', 'fight']) expect(ids.some((m) => m[1] === k && small.includes(m[2]!)), k).toBe(true);
    for (const f of small) expect(statSync(`client/onefile/${f}.webm`).size).toBeLessThan(1_000_000);
  });
});

describe('pictures', () => {
  it('every choice shown as a picture has one', () => {
    const defs = read('client/src/core/settings.ts');
    const pics = [...read('client/src/screens/setting-row.ts').match(/PICS = new Set\(\[([^\]]+)\]/)![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!);
    expect(pics.length).toBeGreaterThan(5);
    for (const k of pics) {
      const list = defs.slice(defs.indexOf(`{ key: '${k}'`)).match(/choices: \[([^\]]+)\]/)![1]!;
      for (const m of list.matchAll(/v: '([^']+)'/g)) expect(existsSync(`client/public/assets/set-${k}-${m[1]}.webp`), `${k} ${m[1]}`).toBe(true);
    }
  });
  it('every icon named for a setting or a rule is drawn', () => {
    const ui = (n: string) => existsSync(`client/public/assets/ui/${n}.png`), it = (n: string) => existsSync(`client/public/assets/items/${n}.png`);
    const row = read('client/src/screens/setting-row.ts'), art = row.slice(row.indexOf('const ART'), row.indexOf('export const art ='));
    for (const m of art.matchAll(/: '([^' ]+)'/g)) expect(m[1]!.startsWith('i:') ? it(m[1]!.slice(2)) : ui(m[1]!), m[1]).toBe(true);
    for (const m of read('client/src/screens/rule-list.ts').matchAll(/icon: '([a-z]+)'/g)) expect(ui(m[1]!), m[1]).toBe(true);
  });
  it('every item and every piece of armor has its picture', () => {
    for (const [id, d] of Object.entries(ITEMS)) expect(existsSync(`client/public/assets/items/${d.sprite}.png`), id).toBe(true);
    for (const m of MATERIALS) if (m !== 'none') for (const p of PIECES) expect(existsSync(`client/public/assets/items/${p}-${m}.png`), `${p} ${m}`).toBe(true);
  });
});
