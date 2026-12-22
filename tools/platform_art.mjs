/**
 * The cover and the pictures for the game sites' pages (docs/platforms/): the logo over pictures taken in the game by
 * tests/screens/map-tour.mjs and duel.mjs. Needs the client dev server (5190) for the logo and its font, and those
 * pictures in tests/screens/out. Run: node tools/platform_art.mjs
 */
import { chromium } from '../tests/screens/browser.mjs';
import { readFileSync, existsSync } from 'node:fs';
const OUT = 'docs/platforms', SHOTS = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const data = (f) => `data:image/png;base64,${readFileSync(`${SHOTS}/${f}.png`).toString('base64')}`;
/** A picture with the logo and one line under it. */
async function cover(file, w, h, shot, line) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  // The page is served at the dev server's address, so it may use the game's logo and fonts.
  const html = `<!doctype html><style>
    @font-face { font-family: 'Chakra Petch'; font-weight: 700; src: url(http://127.0.0.1:5190/assets/fonts/chakra-700.woff2); }
    @font-face { font-family: Mini; src: url(http://127.0.0.1:5190/assets/fonts/kenney-mini-square.ttf); }
    body { margin: 0; width: ${w}px; height: ${h}px; overflow: hidden; background: #0d0e14 url(${data(shot)}) center / cover; }
    .shade { position: absolute; inset: 0; background: linear-gradient(rgba(6,8,16,.62), rgba(6,8,16,.12) 40%, rgba(6,8,16,0) 55%); }
    .logo { position: absolute; left: 50%; top: ${Math.round(h * 0.07)}px; width: ${Math.round(w * 0.86)}px; transform: translateX(-50%); }
    .logo svg { display: block; width: 100%; height: auto; }
    .line { position: absolute; left: 0; right: 0; bottom: 0; padding: ${Math.round(h * 0.03)}px 0 ${Math.round(h * 0.025)}px; text-align: center; font: ${Math.round(w * 0.034)}px Mini; color: #fff; background: rgba(10,11,18,.86); border-top: 4px solid #ffc22e; }
  </style><div class="shade"></div><div class="logo"></div><div class="line">${line}</div>`;
  await page.route('**/__art', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('http://127.0.0.1:5190/__art');
  await page.evaluate(async () => {
    await Promise.all([document.fonts.load('700 100px "Chakra Petch"'), document.fonts.load('20px Mini')]);
    const { wordmark } = await import('http://127.0.0.1:5190/src/core/logo.ts');
    document.querySelector('.logo').append(wordmark());
    await document.fonts.ready;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${file}` });
  await page.close();
  console.log(`${OUT}/${file} ${w} x ${h}`);
}
/** A plain picture from the game, 1280 x 720 as JPEG. */
async function shot(file, from) {
  if (!existsSync(`${SHOTS}/${from}.png`)) { console.log('missing', from); process.exitCode = 1; return; }
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route('**/__art', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><body style="margin:0;height:720px;background:#000 url(${data(from)}) center / cover">` }));
  await page.goto('http://127.0.0.1:5190/__art');
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 88 });
  await page.close();
  console.log(`${OUT}/${file}`);
}
await cover('cover.png', 630, 500, 'tour-great_stump-menu', 'Online duels, bots and 22 arenas');
await cover('cover-wide.png', 1280, 720, 'tour-giants_table-menu', 'Online duels, bots and 22 arenas');
await shot('shot-1-duel.jpg', 'duel-fight1');
await shot('shot-2-chess.jpg', 'tour-grand_chess-menu');
await shot('shot-3-dragon.jpg', 'tour-dragons_rest-front');
await shot('shot-4-table.jpg', 'tour-giants_table-menu');
await shot('shot-5-ship.jpg', 'tour-broadside-deck');
await browser.close();
