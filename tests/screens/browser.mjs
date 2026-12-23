/**
 * The browser every test in this project uses. It is playwright's own `chromium`, with one change: a test page can never
 * take the computer's real mouse. The game locks the mouse when a duel starts, and on Windows even a hidden Chrome then
 * holds the real pointer in its window (owner 2026-12-22: "my mouse is getting locked when u are doing ur tests"). So the
 * pages get a pretend mouse lock: the game sees the same events and answers, and the real one is never asked for.
 *
 * Pages draw with the computer's graphics card. Drawing in software (what the tests ask for in their launch options)
 * filled all 12 processor cores with two tests, and clicks then took so long that good tests failed. SOFTWARE=1 brings
 * it back, for a computer without a graphics card.
 */
import { chromium as real } from 'playwright-core';

/** Runs in every page and frame before the game's own code. */
function pretendMouseLock() {
  let held = null;
  const changed = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange', { bubbles: true })), 0);
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => (held && held.isConnected ? held : null) });
  Element.prototype.requestPointerLock = function () {
    if (held !== this) { held = this; changed(); }
    return Promise.resolve();
  };
  Document.prototype.exitPointerLock = function () {
    if (held) { held = null; changed(); }
  };
  window.__pretendLock = true;
}

export const chromium = {
  async launch(options) {
    const args = (options?.args ?? []).filter((a) => process.env.SOFTWARE || !/swiftshader/.test(a));
    const browser = await real.launch({ ...options, args });
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (o) => {
      const context = await newContext(o);
      await context.addInitScript(pretendMouseLock);
      return context;
    };
    // The same for a page opened straight from the browser: its context goes through newContext above.
    browser.newPage = async (o) => {
      const context = await browser.newContext(o);
      const page = await context.newPage();
      page.once('close', () => void context.close().catch(() => {}));
      return page;
    };
    return browser;
  },
};
