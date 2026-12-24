/**
 * Builds the whole game as one HTML file (release/PvPCraft2.html). Owner, 2026-12-14: "make online work in the file",
 * "i dont want any redirecting or anything". Opened from disk, the game inside the file starts at once and talks to
 * the game's server itself (log in, online duels, everything the site has); it never opens or loads the website.
 * When the server cannot be reached, the log in screen offers what runs on this computer: bot duels, the tutorial and
 * the lessons (section 4: "say so and offer offline bots").
 *
 * PVP2_API=<address> builds a file for another server (the automated test uses the local one). PVP2_OFFLINE=1 builds
 * a file that plays on this computer only and contacts nothing.
 *
 * Vite builds the client into a folder in client/dist-single with everything in one script. Then every file under /assets
 * (pictures, sounds, fonts, atlas.json) goes into the page as a data URL: the stylesheet's url(...) are rewritten at
 * build time, and a small script before the game maps the game's own "/assets/..." addresses to them when the game
 * fetches a file, sets a picture's src, or sets a style with a background picture.
 *
 * Opened from disk, the page has no web address of its own, so the game server (which accepts only the game's site)
 * is unreachable and the log in screen offers what runs on this computer: bot duels, the tutorial and the lessons.
 *
 * Run: node tools/singlefile.mjs [output name]
 */
import { build } from 'vite';
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync } from 'node:fs';
import { basename, join, extname, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT = join(ROOT, 'client');
// A folder of its own per run: two tests building at once wrote into each other's files.
const OUT = join(CLIENT, 'dist-single', String(process.pid));
const name = process.argv[2] ?? 'PvPCraft2.html';
if (process.env.PVP2_API) process.env.VITE_API_BASE = process.env.PVP2_API;
if (process.env.PVP2_OFFLINE === '1') process.env.VITE_OFFLINE_ONLY = '1';

await build({
  root: CLIENT,
  configFile: join(CLIENT, 'vite.config.ts'),
  mode: 'production',
  logLevel: 'warn',
  build: { outDir: OUT, emptyOutDir: true, modulePreload: false, rolldownOptions: { output: { codeSplitting: false } } },
});

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.avif': 'image/avif', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain',
};

function walk(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const files = walk(join(OUT, 'assets'));
const js = files.filter((f) => /[\\/]index-[^\\/]+\.js$/.test(f));
const css = files.filter((f) => /[\\/]index-[^\\/]+\.css$/.test(f));
if (js.length !== 1 || css.length !== 1) throw new Error(`expected one script and one stylesheet, got ${js.length} and ${css.length}`);

const assets = {}, songs = [];
let bytes = 0;
for (const f of files) {
  if (f === js[0] || f === css[0]) continue;
  const mime = MIME[extname(f).toLowerCase()];
  if (!mime) throw new Error(`no type for ${f}`);
  // The arenas' full-screen pictures have a smaller copy for this file (tools/make_map_cards.py).
  const small = join(CLIENT, 'onefile', basename(f));
  // Songs: only those with a small copy come along (client/src/core/music.ts reads the list).
  if (extname(f) === '.webm') { if (!existsSync(small)) continue; songs.push(basename(f, '.webm')); }
  const buf = readFileSync(existsSync(small) ? small : f);
  bytes += buf.length;
  assets['/' + relative(OUT, f).split('\\').join('/')] = `data:${mime};base64,${buf.toString('base64')}`;
}

const urlRe = /url\((['"]?)(\/assets\/[^'")]+)\1\)/g;
let style = readFileSync(css[0], 'utf8').replace(urlRe, (m, _q, p) => (assets[p.split(/[?#]/)[0]] ? `url("${assets[p.split(/[?#]/)[0]]}")` : m));
style = style.replace(/<\/style/gi, '<\\/style');
const script = readFileSync(js[0], 'utf8').replace(/<\/script/gi, '<\\/script');

// Runs before the game: "/assets/..." addresses become the data URLs above.
const patch = `(() => {
  window.__MUSIC = ${JSON.stringify(songs)};
  const A = ${JSON.stringify(assets)};
  const look = (u) => {
    if (typeof u !== 'string' || u.startsWith('data:') || u.startsWith('blob:')) return null;
    const i = u.indexOf('/assets/');
    return i < 0 ? null : A[u.slice(i).split(/[?#]/)[0]] || null;
  };
  const fetch0 = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
    const d = look(u);
    return d ? fetch0(d) : fetch0(input, init);
  };
  for (const proto of [HTMLImageElement.prototype, HTMLMediaElement.prototype, HTMLSourceElement.prototype]) {
    const desc = Object.getOwnPropertyDescriptor(proto, 'src');
    if (!desc) continue;
    Object.defineProperty(proto, 'src', { configurable: true, enumerable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, look(String(v)) || v); } });
  }
  const setAttr = Element.prototype.setAttribute;
  const styleRe = /url\\((['"]?)([^'")]*\\/assets\\/[^'")]*)\\1\\)/g;
  Element.prototype.setAttribute = function (n, v) {
    if (typeof v === 'string' && v.includes('/assets/') && !v.startsWith('data:')) {
      if (n === 'src' || n === 'href' || n === 'poster') v = look(v) || v;
      else if (n === 'style') v = v.replace(styleRe, (m, q, p) => { const d = look(p); return d ? 'url("' + d + '")' : m; });
    }
    return setAttr.call(this, n, v);
  };
})();`;


const icon = assets['/assets/icon-32.png'] ?? '';
const boot = assets['/assets/icon-192.png'] ?? '';
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0a0d14">
<title>PvPCraft 2</title>
<link rel="icon" type="image/png" href="${icon}">
<style>${style}</style>
</head>
<body>
<div id="app"><div class="boot"><img src="${boot}" alt="" width="96" height="96"><span>Loading PvPCraft 2</span></div></div>
<noscript>PvPCraft 2 needs JavaScript to run.</noscript>
<script>${patch}</script>
<script type="module">${script}</script>
</body>
</html>
`;
mkdirSync(join(ROOT, 'release'), { recursive: true });
const target = join(ROOT, 'release', name);
writeFileSync(target, html);
rmSync(OUT, { recursive: true, force: true });
console.log(`${target}: ${(html.length / 1048576).toFixed(2)} MB (${Object.keys(assets).length} files inlined, ${(bytes / 1048576).toFixed(2)} MB before encoding)`);
