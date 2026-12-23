/**
 * Talking to the PvPCraft 2 server: every request has a timeout and a plain error message (section 22), and a
 * reached free limit becomes a friendly message with the reset time (sections 41, 43).
 */
import { PROTOCOL_VERSION } from '../../../shared/src/config/game.ts';

export const API_BASE: string = (import.meta.env['VITE_API_BASE'] as string | undefined) ?? 'http://127.0.0.1:8790';
export const WS_BASE = API_BASE.replace(/^http/, 'ws');
/** A game file built to play on this computer only (tools/singlefile.mjs with PVP2_OFFLINE=1): no server calls. */
export const OFFLINE_ONLY = import.meta.env['VITE_OFFLINE_ONLY'] === '1';

const TOKEN_KEY = 'pvp2.token';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly kind: 'network' | 'timeout' | 'server' | 'auth' | 'limit' | 'rate',
    readonly resetAt?: number,
    readonly retryS?: number,
  ) {
    super(message);
  }
}

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setToken(t: string): void {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode: the login lasts this tab only */
  }
}

/** Called when the server says the login has ended; the app goes to the login screen. */
let onAuthLost: (msg: string) => void = () => {};
export function setAuthLostHandler(f: (msg: string) => void): void {
  onAuthLost = f;
}

/** `last`: the page is closing; the browser still finishes sending this (it allows that up to 64 KB). */
export async function api<T = Record<string, unknown>>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown, timeoutMs = 12_000, last = false): Promise<T> {
  if (OFFLINE_ONLY) throw new ApiError('This copy of PvPCraft 2 plays on this computer only.', 0, 'network');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    const headers: Record<string, string> = {};
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const text = body === undefined ? undefined : JSON.stringify(body);
    res = await fetch(API_BASE + path, { method, headers, body: text, signal: ctl.signal, keepalive: last && (text?.length ?? 0) < 60_000 });
  } catch (e) {
    clearTimeout(timer);
    if ((e as Error).name === 'AbortError') throw new ApiError('The server took too long to answer. Check your connection and try again.', 0, 'timeout');
    throw new ApiError("Can't reach the PvPCraft 2 server. Check your connection and try again.", 0, 'network');
  }
  clearTimeout(timer);
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }
  if (res.ok && data['ok'] !== false) return data as T;
  const msg = String(data['error'] ?? `The server answered with an error (${res.status}). Try again.`);
  if (res.status === 503 && data['limit']) throw new ApiError(msg, 503, 'limit', Number(data['resetAt']) || undefined);
  if (res.status === 429) throw new ApiError(msg, 429, 'rate', undefined, Number(data['retryS']) || undefined);
  if (res.status === 401) {
    const authPaths = ['/api/login', '/api/register', '/api/recover/code', '/api/recover/questions'];
    if (!authPaths.includes(path) && getToken()) onAuthLost(msg);
    throw new ApiError(msg, 401, 'auth');
  }
  throw new ApiError(msg, res.status, 'server');
}

/** A one-time ticket for opening a socket (sockets cannot carry the login header). */
export async function socketUrl(path: string): Promise<string> {
  const { ticket } = await api<{ ticket: string }>('POST', '/api/ticket');
  return `${WS_BASE}${path}?v=${PROTOCOL_VERSION}&ticket=${encodeURIComponent(ticket)}`;
}

export function limitText(e: ApiError): string {
  if (e.kind !== 'limit' || !e.resetAt) return e.message;
  const t = new Date(e.resetAt);
  return `${e.message} (back at ${t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} your time)`;
}
