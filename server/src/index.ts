/**
 * The PvPCraft 2 API Worker: routes /api/* to the Accounts Durable Object, opens lobby and match sockets after
 * checking a one-time ticket, and turns "free limit reached" into a clear message (spec sections 41, 43).
 */
import { PROTOCOL_VERSION, isKit } from '../../shared/src/config/game.ts';
import { isMode } from '../../shared/src/config/modes.ts';
import { SECURITY_QUESTIONS, USERNAME_RULE, PASSWORD_RULE } from '../../shared/src/account/rules.ts';
import type { Env } from './env.ts';
import { sameString } from './crypto.ts';

export { Accounts } from './accounts.ts';
export { Lobby } from './lobby.ts';
export { Match } from './match.ts';

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

/**
 * Pages allowed to read the server's answers: the game's site, local development, and the game file opened from disk
 * (release/PvPCraft2.html, owner 2026-12-14: online play in the file, no redirecting), whose origin browsers send as
 * "null". Logins travel in the Authorization header, never in cookies, so another page cannot act for a player.
 */
function cors(origin: string | null, env: Env): Record<string, string> {
  const allowed = env.CLIENT_ORIGINS.split(',').map((s) => s.trim());
  const ok = origin && (allowed.includes(origin) || origin === 'null' || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
  return ok
    ? { 'Access-Control-Allow-Origin': origin!, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
    : { Vary: 'Origin' };
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function out(r: { ok: boolean; status?: number; error?: string; retryS?: number }): Response {
  if (r.ok) return json(r);
  return json({ ok: false, error: r.error, retryS: r.retryS }, r.status ?? 400, r.retryS ? { 'Retry-After': String(r.retryS) } : {});
}

function limitError(e: unknown): boolean {
  return /exceeded|free tier|daily limit|limit reached/i.test(String((e as Error)?.message ?? e));
}

function nextResetAt(): number {
  const d = new Date();
  d.setUTCHours(24, 0, 0, 0);
  return d.getTime();
}

/** "Chrome on ChromeOS" from the user agent: enough to tell devices apart, nothing more. */
function deviceName(ua: string): string {
  const os = /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : 'a computer';
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
}

async function body(req: Request, path: string): Promise<Record<string, unknown>> {
  if (req.method === 'GET') return {};
  const len = Number(req.headers.get('Content-Length') ?? 0);
  // Three board pictures of 230 kB, written as text, need about 930 kB; everything else is small.
  if (len > (path === '/api/feedback' ? 1_000_000 : 20_000)) throw new Error('too large');
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function api(req: Request, url: URL, env: Env): Promise<Response> {
  const acc = env.ACCOUNTS.getByName('main');
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
  const device = deviceName(req.headers.get('User-Agent') ?? '');
  const b = await body(req, url.pathname);
  const s = (k: string) => String(b[k] ?? '');
  const route = `${req.method} ${url.pathname}`;
  // A stored skin picture: public, never changes (its id comes from its pixels), so browsers keep it.
  const sk = /^\/api\/skins\/([0-9a-f]{16})\.png$/.exec(url.pathname);
  if (req.method === 'GET' && sk) {
    const png = await acc.skinPng(sk[1]!);
    if (!png) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    return new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  }
  // A picture on the Ideas board. Kept for an hour only, so one that is taken down goes away everywhere soon.
  const fp = /^\/api\/feedback\/pic\/([A-Za-z0-9_-]{16,64})\.jpg$/.exec(url.pathname);
  if (req.method === 'GET' && fp) {
    const jpg = await acc.feedbackPic(fp[1]!);
    if (!jpg) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    return new Response(jpg, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cross-Origin-Resource-Policy': 'cross-origin' } });
  }
  switch (route) {
    case 'GET /api/status': {
      const st = await env.LOBBY.getByName('main').status();
      return json({ ok: true, version: PROTOCOL_VERSION, ...st });
    }
    case 'POST /api/maintenance/bookmark':
    case 'POST /api/maintenance/restore': {
      // Backup restore (section 43). Off unless the RESTORE_KEY secret is set; a wrong or missing key looks the same
      // as a route that does not exist.
      if (!env.RESTORE_KEY || env.RESTORE_KEY.length < 24 || !sameString(req.headers.get('X-Restore-Key') ?? '', env.RESTORE_KEY)) return json({ ok: false, error: 'Not found' }, 404);
      if (route.endsWith('/bookmark')) return out(await acc.bookmarkNow());
      const at = typeof b['at'] === 'string' ? Date.parse(b['at']) : NaN;
      const bookmark = typeof b['bookmark'] === 'string' && b['bookmark'] ? b['bookmark'] : null;
      if (!bookmark && !Number.isFinite(at)) return json({ ok: false, error: 'Send "at" (a time such as 2026-12-05T14:00:00Z) or "bookmark".' }, 400);
      return out(await acc.restoreTo(Number.isFinite(at) ? at : null, bookmark));
    }
    case 'GET /api/rules':
      return json({ ok: true, username: USERNAME_RULE, password: PASSWORD_RULE, questions: SECURITY_QUESTIONS });
    case 'POST /api/register':
      return out(await acc.register(s('username'), s('password'), device, ip));
    case 'POST /api/login':
      return out(await acc.login(s('username'), s('password'), device, ip));
    case 'POST /api/logout':
      return out(await acc.logout(token));
    case 'GET /api/me':
      return out(await acc.me(token));
    case 'PUT /api/settings':
      return out(await acc.saveSettings(token, b['settings']));
    case 'POST /api/nickname':
      return out(await acc.setNick(token, s('nick')));
    case 'POST /api/password':
      return out(await acc.changePassword(token, s('old'), s('new')));
    case 'GET /api/devices':
      return out(await acc.devices(token));
    case 'POST /api/devices/logout':
      return out(await acc.logoutDevice(token, s('id')));
    case 'POST /api/devices/logout-others':
      return out(await acc.logoutOthers(token));
    case 'POST /api/account/delete':
      return out(await acc.deleteAccount(token, s('password')));
    case 'POST /api/recovery-codes':
      return out(await acc.newCodes(token, s('password')));
    case 'GET /api/recovery-codes/left':
      return out(await acc.codesLeft(token));
    case 'POST /api/security-questions':
      return out(await acc.setQuestions(token, s('password'), (b['questions'] as { q: number; a: string }[]) ?? []));
    case 'POST /api/recover/code':
      return out(await acc.recoverWithCode(s('username'), s('code'), s('password'), device, ip));
    case 'GET /api/recover/questions':
      return out(await acc.questionsFor(url.searchParams.get('username') ?? '', ip));
    case 'POST /api/recover/questions':
      return out(await acc.recoverWithQuestions(s('username'), (b['answers'] as string[]) ?? [], s('password'), device, ip));
    case 'POST /api/ticket':
      return out(await acc.ticket(token));
    case 'POST /api/skins':
      return out(await acc.uploadSkin(token, s('png'), b['slim'] !== false));
    case 'POST /api/skins/report':
      return out(await acc.reportSkin(token, s('id')));
    case 'GET /api/owner/skins':
      return out(await acc.ownerSkins(token));
    case 'POST /api/owner/skins/remove':
      return out(await acc.ownerRemoveSkin(token, s('id')));
    case 'GET /api/social':
      return out(await acc.socialDo(token, 'list', {}));
    case 'GET /api/progress':
      return out(await acc.progressDo(token, 'mine', { match: url.searchParams.get('match') ?? '' }));
    case 'GET /api/ranks':
      return out(await acc.progressDo(token, 'ranks', {}));
    case 'GET /api/stats':
      return out(await acc.progressDo(token, 'stats', {}));
    case 'GET /api/history':
      return out(await acc.history(token));
    case 'GET /api/feedback':
      return out(await acc.feedbackList(token));
    case 'POST /api/feedback':
      return out(await acc.feedbackPost(token, s('kind'), s('text'), b['pics']));
    case 'POST /api/feedback/delete':
      return out(await acc.feedbackDelete(token, Number(b['id'])));
    case 'POST /api/feedback/pics-ok':
      return out(await acc.feedbackPicsOk(token, Number(b['id'])));
    case 'POST /api/feedback/report':
      return out(await acc.feedbackReport(token, Number(b['id'])));
    case 'POST /api/bot-result': {
      const r = await acc.botResult(token, b as never);
      if (r.ok) {
        const me = await acc.me(token);
        if (me.ok) {
          const won = !!b['won'];
          const bot = { nick: `${String(b['botName'] ?? 'Bot').slice(0, 24)}`, bot: true };
          const human = { nick: (me as unknown as { user: { nick: string } }).user.nick, bot: false };
          const sc = (b['score'] as number[] | undefined) ?? [0, 0];
          if (isMode(b['mode']) && b['mode'] !== 'duel') return out(r); // the news shows team fights between people only
          await env.LOBBY.getByName('main').addFeed({
            at: Date.now(), kind: 'duel', kit: isKit(b['kit']) ? b['kit'] : 'sword', score: won ? [sc[0] ?? 0, sc[1] ?? 0] : [sc[1] ?? 0, sc[0] ?? 0],
            winner: won ? human : bot, loser: won ? bot : human,
          });
        }
      }
      return out(r);
    }
    default: {
      // Friends and the owner's tools: one address per action, all checked inside Accounts.
      const act = /^\/api\/(social|owner|progress)\/([a-z-]{2,20})$/.exec(url.pathname);
      if (req.method === 'POST' && act) return out(act[1] === 'social' ? await acc.socialDo(token, act[2]!, b) : act[1] === 'progress' ? await acc.progressDo(token, act[2]!, b) : await acc.ownerDo(token, act[2]!, b, ip));
      return json({ ok: false, error: 'Not found.' }, 404);
    }
  }
}

/** Refuse a socket with a reason the browser can read (the close code and text). */
function refuseSocket(code: number, reason: string): Response {
  const pair = new WebSocketPair();
  const [client, server] = [pair[0], pair[1]];
  server.accept();
  server.close(code, reason);
  return new Response(null, { status: 101, webSocket: client });
}

async function socket(req: Request, url: URL, env: Env): Promise<Response> {
  if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
  if (Number(url.searchParams.get('v')) !== PROTOCOL_VERSION) return refuseSocket(4001, 'A new version of PvPCraft 2 is out. Reload the page, or download the new game file.');
  const cf = (req as Request & { cf?: { continent?: string; longitude?: string } }).cf;
  const r = await env.ACCOUNTS.getByName('main').redeem(url.searchParams.get('ticket') ?? '', cf?.continent ?? '');
  if (!r.ok) return refuseSocket(4401, r.error);
  const headers = new Headers(req.headers);
  // Nicknames may hold any letters or emoji, and headers only plain ones.
  headers.set('X-User', encodeURIComponent(JSON.stringify(r.user)));
  headers.set('X-Rel', JSON.stringify(r.rel));
  headers.set('X-Cont', cf?.continent ?? '');
  headers.set('X-Lon', String(cf?.longitude ?? 0));
  const fwd = new Request(req.url, { headers, method: 'GET' });
  if (url.pathname === '/ws/lobby') return env.LOBBY.getByName('main').fetch(fwd);
  const id = url.pathname.slice('/ws/match/'.length);
  if (!/^[0-9a-f-]{36}$/.test(id)) return refuseSocket(4404, 'That match does not exist.');
  const res = await env.MATCH.get(env.MATCH.idFromName(id)).fetch(fwd);
  if (res.status !== 101) return refuseSocket(4404, await res.text());
  return res;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const c = cors(req.headers.get('Origin'), env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c });
    try {
      if (url.pathname.startsWith('/ws/')) return await socket(req, url, env);
      if (url.pathname.startsWith('/api/')) {
        const res = await api(req, url, env);
        for (const [k, v] of Object.entries(c)) res.headers.set(k, v);
        return res;
      }
      return new Response('PvPCraft 2 server. Play at the game link.', { headers: { 'Content-Type': 'text/plain' } });
    } catch (e) {
      if (limitError(e)) {
        return json({ ok: false, limit: true, error: "Today's free server limit is used up. Online play comes back at 00:00 UTC. Offline training still works.", resetAt: nextResetAt() }, 503, c);
      }
      console.log('error', String((e as Error)?.stack ?? e));
      return json({ ok: false, error: 'Something went wrong on the server. Try again.' }, 500, c);
    }
  },
} satisfies ExportedHandler<Env>;
