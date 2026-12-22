/**
 * First-load test (section 4: small first download, playable load on slow Wi-Fi). Opens the production build on a
 * throttled connection with an empty cache and times the log in screen (new visitor) and the Home screen (logged
 * in), and counts the bytes that crossed the network.
 *
 * Needs the build served like Pages does (launch configuration "pvpcraft2-final-dist", port 5191) and the dev API
 * (8790), or pass the live addresses: node tests/perf/load.mjs [app url] [api url]. The test account is deleted at the end.
 */
import { chromium } from '../screens/browser.mjs';
const APP = process.argv[2] ?? 'http://127.0.0.1:5191';
const API = process.argv[3] ?? 'http://127.0.0.1:8790';
// Chrome's own network presets (DevTools), plus no throttling. Bytes per second; latency in ms.
const NETS = [
  { name: 'no throttling', down: -1, up: -1, latency: 0 },
  { name: 'Fast 4G (9 Mbps, 170 ms)', down: (9000 * 1000) / 8, up: (1500 * 1000) / 8, latency: 170 },
  { name: 'Slow 4G (1.6 Mbps, 563 ms)', down: (1600 * 1000) / 8, up: (750 * 1000) / 8, latency: 562.5 },
];
const CPU = Number(process.env.CPU ?? 4);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const reg = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'load' + Date.now().toString(36).slice(-6), password: 'load-test-pass' }) })).json();
const deleteTestAccount = () => fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${reg.token}` }, body: JSON.stringify({ password: 'load-test-pass' }) });
if (!reg.token) throw new Error(`could not make a test account: ${JSON.stringify(reg)}`);
// A returning player: setup finished, Low preset (the Chromebook setting).
await fetch(`${API}/api/settings`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${reg.token}` }, body: JSON.stringify({ settings: { v: 1, setupDone: true, quality: 'low' } }) });

async function run(net, loggedIn) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (loggedIn) await page.addInitScript((t) => { localStorage.setItem('pvp2.token', t); }, reg.token);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, downloadThroughput: net.down, uploadThroughput: net.up, latency: net.latency });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  let bytes = 0, requests = 0;
  const app = new URL(APP).host;
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; requests++; });
  const t0 = Date.now();
  await page.goto(APP, { waitUntil: 'commit' });
  const sel = loggedIn ? '.home' : '.authwrap input';
  await page.waitForSelector(sel, { timeout: 120000 });
  const shown = Date.now() - t0;
  await page.waitForLoadState('networkidle', { timeout: 120000 });
  const idle = Date.now() - t0;
  const hooks = await page.evaluate(() => typeof window.__pvp !== 'undefined' || typeof window.__game !== 'undefined');
  await ctx.close();
  return { shown, idle, bytes, requests, hooks, errors, app };
}

console.log(`CPU slowdown ${CPU}x, empty cache, ${APP}`);
try {
console.log('connection                    | log in screen | Home (logged in) | everything loaded | downloaded | requests');
for (const net of NETS) {
  const a = await run(net, false);
  const b = await run(net, true);
  console.log([
    net.name.padEnd(29), `${(a.shown / 1000).toFixed(1)} s`.padStart(13), `${(b.shown / 1000).toFixed(1)} s`.padStart(16),
    `${(b.idle / 1000).toFixed(1)} s`.padStart(17), `${(b.bytes / 1024).toFixed(0)} kB`.padStart(10), String(b.requests).padStart(8),
  ].join(' | '));
  if (a.hooks || b.hooks) console.log('  development hooks found in this build');
  for (const e of [...a.errors, ...b.errors]) console.log(`  page error: ${e}`);
}
} finally {
  await browser.close();
  console.log((await deleteTestAccount()).ok ? 'test account deleted' : 'could not delete the test account');
}
