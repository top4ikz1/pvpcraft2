/**
 * Gets the game ready for other free hosts (owner 2026-12-22: "host it on as many free platforms as possible"). Every
 * host gets the same one-file game that release/PvPCraft2.html is; it talks to the one game server on Cloudflare.
 *  - release/web/index.html      for hosts that take a folder (Cloudflare Pages, Netlify, Vercel, GitLab Pages)
 *  - release/PvPCraft2-web.zip   for game sites that take a zip with index.html at the top (itch.io, Game Jolt, Newgrounds)
 * Build the file first: node tools/singlefile.mjs. Then: node tools/platforms.mjs
 * Steps for each host, and which addresses the server must allow, are in docs/DEPLOY.md.
 */
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const REL = join(dirname(fileURLToPath(import.meta.url)), '..', 'release');
const GAME = join(REL, 'PvPCraft2.html');
mkdirSync(join(REL, 'web'), { recursive: true });
copyFileSync(GAME, join(REL, 'web', 'index.html'));

/** A zip with one file in it. */
function zipOne(name, data) {
  const n = Buffer.from(name), packed = deflateRawSync(data, { level: 9 }), crc = crc32(data);
  // DOS date 2026-01-01, so the same game gives the same zip.
  const common = (b, at) => {
    b.writeUInt16LE(20, at); b.writeUInt16LE(0, at + 2); b.writeUInt16LE(8, at + 4); b.writeUInt16LE(0, at + 6); b.writeUInt16LE(((2026 - 1980) << 9) | (1 << 5) | 1, at + 8);
    b.writeUInt32LE(crc, at + 10); b.writeUInt32LE(packed.length, at + 14); b.writeUInt32LE(data.length, at + 18); b.writeUInt16LE(n.length, at + 22);
  };
  const local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); common(local, 4);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); common(central, 6);
  const start = local.length + n.length + packed.length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + n.length, 12); end.writeUInt32LE(start, 16);
  return Buffer.concat([local, n, packed, central, n, end]);
}
const zip = join(REL, 'PvPCraft2-web.zip');
writeFileSync(zip, zipOne('index.html', readFileSync(GAME)));
const mb = (p) => `${(statSync(p).size / 1e6).toFixed(1)} MB`;
console.log(`release/web/index.html ${mb(join(REL, 'web', 'index.html'))}, release/PvPCraft2-web.zip ${mb(zip)}`);
