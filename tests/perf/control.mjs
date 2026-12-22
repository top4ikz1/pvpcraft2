/**
 * Control for tests/perf/fps.mjs: a blank page doing the same fixed work on every frame, measured the same way under
 * the same CPU throttling. Its work never changes, so any frame that takes much longer than its median was slowed
 * by this PC (other programs, Chrome's throttling emulation), not by the page. Compare its spikes with the game's.
 *
 * Run: node tests/perf/control.mjs [ms of work per frame at full speed, default 0.8] [rates, default 1,4,6]
 */
import { chromium } from '../screens/browser.mjs';
const WORK = Number(process.argv[2] ?? 0.8);
const RATES = (process.argv[3] ?? '1,4,6').split(',').map(Number);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
for (const rate of RATES) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.setContent('<html><body style="margin:0;background:#123"></body></html>');
  // Find, in a warm frame loop at full speed, the loop count that takes WORK ms.
  const n = await page.evaluate(async (ms) => {
    const k = 200000, d = [];
    let x = 0;
    await new Promise((done) => {
      const tick = () => {
        const t = performance.now();
        for (let i = 0; i < k; i++) x += Math.sqrt(i);
        d.push(performance.now() - t);
        if (d.length < 120) requestAnimationFrame(tick);
        else done();
      };
      requestAnimationFrame(tick);
    });
    d.sort((p, q) => p - q);
    return Math.round((k * ms) / d[d.length >> 1]) + (x > 0 ? 0 : 1);
  }, WORK);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.evaluate((n) => {
    window.__w = [];
    let x = 0;
    const tick = () => {
      requestAnimationFrame(tick);
      const t = performance.now();
      for (let i = 0; i < n; i++) x += Math.sqrt(i);
      window.__w.push(performance.now() - t);
      window.__x = x;
    };
    requestAnimationFrame(tick);
  }, n);
  await page.waitForTimeout(3000);
  await page.evaluate(() => (window.__w.length = 0));
  await page.waitForTimeout(10000);
  const w = (await page.evaluate(() => window.__w.slice())).sort((a, b) => a - b);
  const q = (p) => w[Math.min(w.length - 1, Math.floor(w.length * p))].toFixed(1);
  console.log(`${rate}x: frames ${w.length}, work median ${q(0.5)} ms, 95% ${q(0.95)}, 99% ${q(0.99)}, max ${w[w.length - 1].toFixed(1)}, over 16.7 ms ${((100 * w.filter((x) => x > 16.7).length) / w.length).toFixed(1)}%`);
  await page.close();
}
await browser.close();
