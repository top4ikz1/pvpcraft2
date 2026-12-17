/**
 * Just enough PNG for skins (spec section 22: "validate size and format on the server"). Reads only 64x64, 8-bit
 * RGBA, non-interlaced PNGs (the game always sends that form), and writes a clean copy with no extra chunks, so
 * nothing but pixels is ever stored or served.
 */

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function inflate(data: Uint8Array, maxOut: number): Promise<Uint8Array | null> {
  const ds = new DecompressionStream('deflate');
  const w = ds.writable.getWriter();
  void w.write(data).catch(() => {});
  void w.close().catch(() => {});
  const r = ds.readable.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  try {
    for (;;) {
      const { value, done } = await r.read();
      if (done) break;
      n += value.length;
      if (n > maxOut) return null;
      parts.push(value);
    }
  } catch {
    return null;
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('deflate');
  const w = cs.writable.getWriter();
  void w.write(data);
  void w.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

/** 64x64 RGBA pixels from PNG bytes, or a reason it was refused. */
export async function readSkinPng(bytes: Uint8Array): Promise<{ ok: true; px: Uint8Array } | { ok: false; error: string }> {
  const bad = (error: string) => ({ ok: false as const, error });
  if (bytes.length < 60 || bytes.length > 16_000) return bad('The skin file must be a small PNG (under 16 kB).');
  for (let i = 0; i < 8; i++) if (bytes[i] !== SIG[i]) return bad('That is not a PNG picture.');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 8;
  let w = 0, h = 0, depth = 0, type = 0, interlace = 0, seenHeader = false;
  const idat: Uint8Array[] = [];
  while (p + 12 <= bytes.length) {
    const len = dv.getUint32(p);
    const kind = String.fromCharCode(bytes[p + 4]!, bytes[p + 5]!, bytes[p + 6]!, bytes[p + 7]!);
    if (p + 12 + len > bytes.length) return bad('The PNG file is cut short.');
    const chunk = bytes.subarray(p + 8, p + 8 + len);
    if (crc32(bytes.subarray(p + 4, p + 8 + len)) !== dv.getUint32(p + 8 + len)) return bad('The PNG file is damaged.');
    if (kind === 'IHDR') {
      const c = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      w = c.getUint32(0);
      h = c.getUint32(4);
      depth = chunk[8]!;
      type = chunk[9]!;
      interlace = chunk[12]!;
      seenHeader = true;
    } else if (kind === 'IDAT') idat.push(chunk);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  if (!seenHeader) return bad('The PNG file has no header.');
  if (w !== 64 || h !== 64) return bad(`Skins must be 64 by 64 pixels; this one is ${w} by ${h}.`);
  if (depth !== 8 || type !== 6 || interlace !== 0) return bad('Save the skin as a 32-bit PNG with transparency.');
  const joined = new Uint8Array(idat.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of idat) {
    joined.set(c, o);
    o += c.length;
  }
  const stride = 64 * 4;
  const raw = await inflate(joined, (stride + 1) * 64);
  if (!raw || raw.length !== (stride + 1) * 64) return bad('The PNG pixels could not be read.');
  const px = new Uint8Array(stride * 64);
  for (let y = 0; y < 64; y++) {
    const f = raw[y * (stride + 1)]!;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? px[y * stride + x - 4]! : 0;
      const b = y > 0 ? px[(y - 1) * stride + x]! : 0;
      const c = x >= 4 && y > 0 ? px[(y - 1) * stride + x - 4]! : 0;
      let v = line[x]!;
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (f !== 0) return bad('The PNG pixels could not be read.');
      px[y * stride + x] = v & 255;
    }
  }
  return { ok: true, px };
}

/** A clean PNG of 64x64 RGBA pixels: header, pixels, end. Nothing else. */
export async function writeSkinPng(px: Uint8Array): Promise<Uint8Array> {
  const stride = 64 * 4;
  const raw = new Uint8Array((stride + 1) * 64);
  for (let y = 0; y < 64; y++) raw.set(px.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const z = await deflate(raw);
  const chunk = (kind: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = kind.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const hv = new DataView(ihdr.buffer);
  hv.setUint32(0, 64);
  hv.setUint32(4, 64);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const parts = [new Uint8Array(SIG), chunk('IHDR', ihdr), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of parts) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
