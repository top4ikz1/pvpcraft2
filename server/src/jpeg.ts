/**
 * Pictures for the Ideas board. The page shrinks a picture and saves it as a new JPEG before sending; the server
 * trusts none of that: it walks the file part by part, checks the size in pixels, and writes a new file without the
 * parts that can carry anything else (camera data with the place a photo was taken, comments, anything after the end).
 */
export const PIC_MAX_BYTES = 230_000;
export const PIC_MAX_SIDE = 1280;

export function cleanJpeg(b: Uint8Array): { ok: true; jpg: Uint8Array; w: number; h: number } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  const damaged = 'That picture is damaged. Try another one.';
  if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8) return bad('That is not a picture the board can show.');
  if (b.length > PIC_MAX_BYTES) return bad('That picture is too big.');
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let p = 2, w = 0, h = 0, scans = 0;
  while (p < b.length) {
    if (b[p] !== 0xff) return bad(damaged);
    while (b[p + 1] === 0xff) p++; // fill bytes before a marker
    const m = b[p + 1];
    if (m === undefined) return bad(damaged);
    if (m === 0xd9) {
      if (!w || !scans) return bad(damaged);
      keep.push(b.subarray(p, p + 2));
      const jpg = new Uint8Array(keep.reduce((a, k) => a + k.length, 0));
      let o = 0;
      for (const k of keep) {
        jpg.set(k, o);
        o += k.length;
      }
      return { ok: true, jpg, w, h };
    }
    if (p + 4 > b.length) return bad(damaged);
    const len = (b[p + 2]! << 8) | b[p + 3]!;
    let end = p + 2 + len;
    if (len < 2 || end > b.length) return bad(damaged);
    const frame = m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
    if (frame) {
      if (w || len < 8) return bad(damaged); // one picture per file
      h = (b[p + 5]! << 8) | b[p + 6]!;
      w = (b[p + 7]! << 8) | b[p + 8]!;
      if (w < 8 || h < 8 || w > PIC_MAX_SIDE || h > PIC_MAX_SIDE) return bad(`Pictures can be up to ${PIC_MAX_SIDE} pixels wide or high.`);
    }
    if (m === 0xda) {
      if (!w) return bad(damaged);
      scans++;
      // The picture itself: up to the next marker that is not a restart marker or an escaped 0xff.
      while (end < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && !(b[end + 1]! >= 0xd0 && b[end + 1]! <= 0xd7))) end++;
    }
    // Tables, the frame and the scans; the JFIF header and Adobe's color note (some pictures need it). Nothing else.
    const wanted = frame || m === 0xda || m === 0xdb || m === 0xc4 || m === 0xdd || (m === 0xe0 && len <= 16) || (m === 0xee && len === 14);
    if (wanted) keep.push(b.subarray(p, end));
    else if (!((m >= 0xe0 && m <= 0xef) || m === 0xfe)) return bad(damaged);
    p = end;
  }
  return bad(damaged); // no end marker
}
