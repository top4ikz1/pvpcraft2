/**
 * Error boundary (section 44): anything that breaks shows a clear card with "Copy bug report", Back to Home and
 * Reload, instead of a stuck screen. The report holds no password, login or personal data.
 */
import { h, btn, copyText } from './dom.ts';
import { nav, setCrashHandler } from './ui.ts';
import { settings } from './settings.ts';
import { PROTOCOL_VERSION } from '../../../shared/src/config/game.ts';

export const VERSION = '0.2.0';
const log: string[] = [];

export function note(line: string): void {
  log.push(`${new Date().toISOString().slice(11, 19)} ${line}`);
  if (log.length > 40) log.shift();
}

/** The last lines of the log (mod menu, Error log). */
export const logLines = (): string[] => log.slice();
/** The bug report as text. Without an error it still says where and on what it was made. */
export function report(err: unknown): string {
  const e = err as Error;
  const s = settings.s;
  return [
    `PvPCraft 2 bug report`,
    `Version ${VERSION} (protocol ${PROTOCOL_VERSION})`,
    `Time ${new Date().toISOString()}`,
    `Screen ${nav.stack.map((x) => x.id).join(' > ') || '(none)'}`,
    `Browser ${navigator.userAgent}`,
    `Window ${innerWidth}x${innerHeight} at ${Math.round(devicePixelRatio * 100)}%`,
    `Graphics ${s.quality}, render ${s.renderScale}, device ${s.preset}`,
    ``,
    ...(err === null ? ['No error: copied by hand'] : [`Error: ${e?.message ?? String(err)}`, (e?.stack ?? '').split('\n').slice(0, 12).join('\n')]),
    ``,
    `Recent:`,
    ...log.slice(-20),
  ].join('\n');
}

let shown = false;

export function crash(err: unknown): void {
  console.error(err);
  note(`crash: ${(err as Error)?.message ?? String(err)}`);
  if (shown) return;
  shown = true;
  const text = report(err);
  const copyBtn = btn('Copy bug report', {
    cls: 'primary',
    onClick: async (b) => {
      const ok = await copyText(text);
      b.querySelector('span')!.textContent = ok ? 'Copied' : 'Select the text below and copy it';
    },
  });
  const box = h('div', { class: 'crash card', role: 'alertdialog', 'aria-label': 'Something went wrong' },
    h('h2', null, 'Something went wrong'),
    h('p', { class: 'muted' }, 'This screen hit an error. Your account and progress are safe. Copy the bug report and send it to the owner, then go back to Home.'),
    h('pre', { class: 'report' }, text),
    h('div', { class: 'acts' },
      copyBtn,
      btn('Back to Home', { onClick: () => { close(); nav.reset('home'); } }),
      btn('Reload', { cls: 'ghost', onClick: () => location.reload() })));
  const scrim = h('div', { class: 'scrim pop-scrim crash-scrim' }, box);
  const close = () => {
    scrim.remove();
    shown = false;
  };
  document.body.append(scrim);
}

export function installErrorBoundary(): void {
  setCrashHandler(crash);
  addEventListener('error', (e) => {
    // Resource load errors (a missing image) are not crashes.
    if (e.error) crash(e.error);
  });
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { kind?: string } | undefined;
    // Network errors are shown where they happen, with Retry.
    if (r && typeof r === 'object' && 'kind' in r) return;
    crash(e.reason);
  });
}
