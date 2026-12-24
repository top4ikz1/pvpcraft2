/**
 * Matches of your own, armor, the music player, Settings and the pause menu (2026-12-23). Parts (all by default):
 *   bot     the editor from Home: a new kit from the shelf, armor by piece, any arena, a ready mix; the bot duel has all of it
 *   room    a custom lobby: the guest sees the kit; both play with it
 *   pause   the pause menu shows the match; Settings in it work; the song changes
 *   sound   sounds and songs load and play without an error, steps by what is under the boot
 * Needs the dev API (8790) and client (5190). Run: node --experimental-transform-types tests/screens/custom.mjs [part ...]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, openPage, sleep } from './crowd.mjs';

const OUT = 'tests/screens/out';
mkdirSync(OUT, { recursive: true });
const run = process.argv.slice(2).length ? process.argv.slice(2) : ['bot', 'room', 'pause', 'sound'];
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const open = async (nick, o = {}) => {
  const p = await openPage(browser, await Person.make(nick, { quality: 'low', tips: false, botChat: false, ...o }));
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(String(e)));
  return p;
};
const seen = (p, f, a, ms = 15000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const duel = (p) => p.evaluate(() => { const d = window.__game.host.duel, a = d.players[window.__game.host.me]; return { map: d.map.id, hp: a.health, inv: a.inv.map((x) => x.id), off: a.off.id, armor: a.armor, rules: d.rules }; });
const fight = async (p) => {
  await p.waitForSelector('.gover.on .btn.primary', { timeout: 40000 });
  await sleep(400);
  await p.click('.gover.on .btn.primary');
  await p.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 25000 });
};

const parts = {
  async bot() {
    const p = await open('Kestrel', { homeMode: 'bot', lastKit: 'uhc' });
    await p.evaluate(() => window.__pvp.nav.go('home'));
    await p.click('[data-own]');
    await p.click('.cbpage .kslot[data-kit=uhc]');
    check((await p.locator('.kitshow .khot .hs').count()) === 14, 'a ready-made kit is shown whole: nine slots, the off-hand, four pieces');
    await p.click('.cbpage .addkit');
    check((await p.locator('.bbar .bslot').count()) === 10 && (await p.locator('.shelf .bslot').count()) === 38, 'the builder: ten places, 38 things on the shelf');
    await p.click('.builder [data-set=netherite]');
    await p.click('.builder [data-arm="0gold"]');
    await p.click('[data-slot="7"]');
    await p.click('[data-item=mace]');
    await p.click('[data-item=trident]');
    await p.click('[data-slot="0"]', { button: 'right' });
    await p.click('[data-slot=off]');
    await p.click('[data-item=totem]');
    await p.fill('.bhead .field', 'Thunder');
    await p.keyboard.press('Tab');
    check(await seen(p, () => window.__pvp.settings.s.ownKits[0]?.name === 'Thunder' && window.__pvp.settings.s.ownKits[0].armor === 'gnnn'), 'it is kept under its name, with a golden helmet');
    await p.hover('[data-item=god_apple]');
    check(/Absorption \(8 hearts\)/.test(await p.locator('.mctip').textContent()), "Minecraft's tooltip says what an item does");
    await p.screenshot({ path: `${OUT}/custom-kit.png` });
    await p.click('.cbtab[data-tab=arena]');
    check((await p.locator('.cbpage .mapcard[data-map]').count()) >= 27, 'every arena there is');
    await p.click('.mapcard[data-map=thin_ice]');
    await p.click('[data-tool=sky] [data-v=night]');
    await p.click('.cbtab[data-tab=rules]');
    await p.click('[data-mix=Giants]');
    await p.click('[data-tool=fall] .toggle');
    check((await p.locator('.cbwords').textContent()).includes('40 hearts') && /Just for fun/.test(await p.locator('.countnote').textContent()), 'what it comes to is said below');
    await p.screenshot({ path: `${OUT}/custom-rules.png` });
    await p.click('.pop.huge .btn.primary');
    await fight(p);
    const d = await duel(p);
    check(d.map === 'thin_ice' && d.hp === 80 && d.armor === 'gnnn' && d.off === 'totem' && d.inv[0] === null && d.inv[7] === 'mace' && d.inv[8] === 'trident', `the duel has all of it: ${JSON.stringify(d.inv)}`);
    check(d.rules.fall === false && d.rules.sky === 'night' && (await p.evaluate(() => window.__pvp.engine.dayTime)) === 'night', 'no fall damage, at night');
    check((await p.evaluate(() => window.__game.host.duel.players[1].armor)) === 'gnnn', 'the bot has the same');
    await sleep(400);
    await p.screenshot({ path: `${OUT}/custom-duel-own.png` });
    await p.close();
  },

  async room() {
    const a = await open('Kestrel', { homeMode: 'custom' }), b = await open('Nova');
    await a.evaluate(() => window.__pvp.social.roomDo('create', { open: false, setup: { kit: 'sword', map: 'random', rules: { firstTo: 1 } } }));
    await a.waitForSelector('.room');
    await sleep(700);
    await a.screenshot({ path: `${OUT}/custom-room-plain.png` });
    await a.click('.rsetup .addkit');
    await a.click('.cbpage .addkit');
    await a.click('.builder [data-set=gold]');
    await a.click('.pop.huge .btn.primary');
    const code = await a.evaluate(() => window.__pvp.social.room.code);
    await b.evaluate((c) => window.__pvp.social.roomDo('join', { code: c }), code);
    check(await seen(b, () => document.querySelectorAll('.rown .khot .hs').length === 5), 'the guest sees what is in the kit: the sword and four golden pieces');
    await a.click('.rrules');
    await a.click('[data-mix=Moon]');
    await a.click('.pop.huge .btn.primary');
    check(await seen(b, () => /Gravity 30%/i.test(document.querySelector('.rrules').textContent) || /Gravity 30%/i.test(document.querySelector('.bigplay').textContent)), 'and the rules');
    await sleep(300);
    await a.screenshot({ path: `${OUT}/custom-room.png` });
    await b.click('.bigplay');
    await seen(a, () => !document.querySelector('.bigplay').disabled);
    await a.click('.bigplay');
    check(await seen(b, () => window.__game?.host.kind === 'online' && window.__game.host.state === 'playing', null, 30000), 'it starts');
    const d = await duel(b);
    check(d.armor === 'gggg' && d.rules.gravity === 0.3 && d.rules.own?.name === 'My Sword', `both have it: ${d.armor}, gravity ${d.rules.gravity}`);
    await a.close();
    await b.close();
  },

  async pause() {
    const p = await open('Kestrel');
    await p.evaluate(() => window.__pvp.nav.go('game', { mode: 'bot', level: 0, kit: 'smp', map: 'petal_garden' }));
    await fight(p);
    await p.evaluate(() => document.exitPointerLock());
    await p.waitForSelector('.gcard.pause');
    check((await p.locator('.pduel .pman').count()) === 2 && (await p.locator('.pkit .khot .hs').count()) === 12, 'both players, and what I carry');
    check(await seen(p, () => document.querySelector('.mnow.on b')?.textContent.length > 3, null, 6000), `a song plays: ${await p.locator('.mnow b').textContent()}`);
    const was = await p.locator('.mnow b').textContent();
    await p.click('.mnow [aria-label="Next song"]');
    check(await seen(p, (w) => document.querySelector('.mnow b').textContent !== w, was, 4000), 'next song');
    await p.screenshot({ path: `${OUT}/custom-pause.png` });
    await p.click('.gcard.pause .tab:has-text("Settings")');
    check((await p.locator('.srow[data-key=quality] .shot').count()) === 4, 'Settings: the graphics presets as pictures');
    const loaded = await p.evaluate(async () => { const l = [...document.querySelectorAll('.seg.pics img')]; for (const i of l) { i.loading = 'eager'; await i.decode().catch(() => {}); } return l.filter((i) => !i.naturalWidth).length; });
    check(loaded === 0, 'every picture is there');
    await p.click('.srow[data-key=clouds] [data-v=flat]');
    check((await p.evaluate(() => window.__pvp.settings.s.clouds)) === 'flat', 'a click on a picture picks it');
    await p.close();
  },

  async sound() {
    const p = await open('Kestrel');
    const r = await p.evaluate(async () => {
      const { sound } = await import('/src/core/sound.ts'), { SOUNDS } = await import('/src/core/sound-map.ts'), { SONGS } = await import('/src/core/music.ts'), { stepOn } = await import('/src/game/surface.ts');
      sound.unlock();
      await sound.load();
      const c = new AudioContext(), b = await c.decodeAudioData(await (await fetch('/assets/sounds/game.ogg')).arrayBuffer()), x = b.getChannelData(0), quiet = [];
      let last = 0;
      for (const [n, l] of Object.entries(SOUNDS)) for (const [at, len] of l) {
        last = Math.max(last, at + len);
        let peak = 0, first = 0;
        for (let i = Math.floor(at * b.sampleRate); i < (at + len) * b.sampleRate; i++) peak = Math.max(peak, Math.abs(x[i] ?? 0));
        for (let i = Math.floor(at * b.sampleRate); !first && i < (at + len) * b.sampleRate; i++) if (Math.abs(x[i]) > peak * 0.3) first = i / b.sampleRate - at;
        if (peak < 0.02) quiet.push(n);
        if (/^(hit|block|ui-click|crit)/.test(n) && first > 0.012) quiet.push(`${n} starts after ${Math.round(first * 1000)} ms`);
        sound.play(n, 'ui');
      }
      const songs = await Promise.all(SONGS.map((s) => new Promise((ok) => { const a = new Audio(`/assets/music/${s.id}.webm`); a.onloadedmetadata = () => ok(Math.abs(a.duration - s.secs) < 2 ? '' : `${s.id} ${a.duration}`); a.onerror = () => ok(`${s.id} broken`); })));
      const w = { get: (_x, y) => (y === 9 ? 6 : 0) };
      return { long: b.duration, last, quiet, songs: songs.filter(Boolean), n: songs.length, step: stepOn(w, 0.5, 10, 0.5) };
    });
    check(r.long >= r.last && !r.quiet.length, `every sound is in the file, loud enough, and hits start at once${r.quiet.length ? `: ${r.quiet.join(', ')}` : ''}`);
    check(!r.songs.length && r.n === 11, `eleven songs open and are as long as they say${r.songs.length ? `: ${r.songs.join(', ')}` : ''}`);
    check(r.step === 'step-sand', 'sand sounds like sand');
    await p.close();
  },
};
for (const part of run) {
  console.log(`-- ${part}`);
  try { await parts[part](); } catch (e) { check(false, `${part}: ${String(e).split('\n')[0]}`); }
}
check(!errors.length, `no errors on any page${errors.length ? `: ${errors[0]}` : ''}`);
await browser.close();
console.log(failed ? `${failed} failed` : 'all good');
process.exit(failed ? 1 : 0);
