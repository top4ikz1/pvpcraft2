/**
 * Serves the production build (client/dist) the way Cloudflare Pages does: text files brotli-compressed, unknown
 * paths fall back to index.html. Used by tests/perf/load.mjs to time the first load on a slow connection.
 * Start it with the "pvpcraft2-final-dist" launch configuration (port 5191).
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { brotliCompressSync, constants } from 'node:zlib';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../client/dist', import.meta.url)));
const PORT = Number(process.argv[2] ?? 5191);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
};
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg']);
const cache = new Map();

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    let file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) return void res.writeHead(403).end();
    const s = await stat(file).catch(() => null);
    if (!s || s.isDirectory()) file = join(ROOT, 'index.html');
    const ext = extname(file);
    let body = await readFile(file);
    const headers = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'no-store' };
    if (TEXT.has(ext) && /\bbr\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
      if (!cache.has(file)) cache.set(file, brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }));
      body = cache.get(file);
      headers['content-encoding'] = 'br';
    }
    res.writeHead(200, { ...headers, 'content-length': body.length }).end(body);
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`client/dist on http://127.0.0.1:${PORT}`));
