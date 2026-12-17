// Close-up of the check box on the sign-up form, in every menu look, with a red and the default accent.
// Run with the client dev server on 5190: node tests/screens/checkbox.mjs
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 4 });
await page.goto('http://localhost:5190/');
await page.getByText('Create an account').click();
await page.waitForSelector('#rg-agree');
const looks = ['block', 'crafted', 'smooth', 'glass'];
for (const accent of ['ff3b3b', '4c8dff']) for (const look of looks) {
  await page.evaluate(async ([l, a]) => {
    document.documentElement.dataset.look = l;
    const t = (await import('/src/core/theme.ts')).themeColors(a);
    const s = document.documentElement.style;
    s.setProperty('--accent', '#' + t.accent); s.setProperty('--accent-hi', '#' + t.hi); s.setProperty('--accent-lo', '#' + t.lo);
    s.setProperty('--accent-rgb', [0, 2, 4].map((i) => parseInt(t.accent.slice(i, i + 2), 16)).join(' '));
    const c = document.querySelector('#rg-agree'); if (!c.checked) c.click();
  }, [look, accent]);
  await page.waitForTimeout(300); // let the colour fade finish
  const box = await page.locator('label.check').boundingBox();
  await page.screenshot({ path: `tests/screens/out/check-${look}-${accent}.png`, clip: { x: box.x - 6, y: box.y - 6, width: 60, height: box.height + 12 } });
}
await browser.close();
console.log('saved tests/screens/out/check-*.png');
