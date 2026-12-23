import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINE_MAX, LINES_MAX, TITLE_MAX, UPDATES } from '../src/core/update-list.ts';

describe('the updates players read stay short (owner 2026-12-22)', () => {
  it.each(UPDATES.map((u) => [u.id, u] as const))('%s', (_, u) => {
    expect(u.title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(u.items.length).toBeLessThanOrEqual(LINES_MAX);
    for (const [ic, line] of u.items) {
      expect(line.length, line).toBeLessThanOrEqual(LINE_MAX);
      expect(line, 'one line, no full stop at the end').not.toMatch(/\.$/);
      expect(existsSync(new URL(`../public/assets/ui/${ic}.png`, import.meta.url)), ic).toBe(true);
    }
    expect(existsSync(new URL(`../public/assets/ui/${u.icon}.png`, import.meta.url)), u.icon).toBe(true);
  });
  it('has a different id for each', () => expect(new Set(UPDATES.map((u) => u.id)).size).toBe(UPDATES.length));
});
