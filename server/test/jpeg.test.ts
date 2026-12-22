/** Pictures for the Ideas board: what the server keeps of a picture and what it refuses. */
import { describe, expect, it } from 'vitest';
import { PIC_MAX_BYTES, cleanJpeg } from '../src/jpeg.ts';
import { PLAIN, PROGRESSIVE, TAGGED } from './jpegs.ts';

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const text = (b: Uint8Array) => String.fromCharCode(...b);
const clean = (b: Uint8Array) => {
  const r = cleanJpeg(b);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('cleanJpeg', () => {
  it('keeps a plain picture as it is and reads its size', () => {
    const r = clean(bytes(PLAIN));
    expect([r.w, r.h]).toEqual([64, 40]);
    expect(text(r.jpg)).toBe(text(bytes(PLAIN)));
  });
  it('removes camera data and comments, and nothing of the picture', () => {
    expect(text(bytes(TAGGED))).toContain('SECRET');
    const r = clean(bytes(TAGGED));
    expect(text(r.jpg)).not.toContain('SECRET');
    expect(text(r.jpg)).toBe(text(bytes(PLAIN)));
  });
  it('takes a picture saved in several passes', () => {
    expect(clean(bytes(PROGRESSIVE))).toMatchObject({ w: 64, h: 40 });
  });
  it('cuts off anything after the end of the picture', () => {
    const b = bytes(PLAIN), more = new Uint8Array(b.length + 40).fill(65);
    more.set(b);
    expect(clean(more).jpg.length).toBe(b.length);
  });
  it('refuses other files, damaged ones and pictures that are too big', () => {
    const b = bytes(PLAIN);
    expect(cleanJpeg(new TextEncoder().encode('<svg onload="alert(1)">'.repeat(20))).ok).toBe(false);
    expect(cleanJpeg(b.subarray(0, 60)).ok).toBe(false);
    expect(cleanJpeg(b.subarray(0, b.length - 2)).ok).toBe(false); // no end
    expect(cleanJpeg(new Uint8Array(PIC_MAX_BYTES + 1).fill(255)).ok).toBe(false);
    const wide = bytes(PLAIN);
    const at = wide.findIndex((v, i) => v === 0xff && wide[i + 1] === 0xc0);
    wide[at + 7] = 0x40; // 16,448 pixels wide
    expect(cleanJpeg(wide)).toEqual({ ok: false, error: 'Pictures can be up to 1280 pixels wide or high.' });
  });
  it('never hangs or throws on random bytes', () => {
    const b = bytes(TAGGED);
    for (let n = 0; n < 3000; n++) {
      const c = b.slice();
      for (let k = 0; k < 4; k++) c[2 + ((n * 7919 + k * 104729) % (c.length - 2))] = (n * 31 + k * 17) & 255;
      cleanJpeg(c);
    }
  });
});
