/** Password hashing and random tokens (spec section 29: salted, slow hash). */

const enc = new TextEncoder();
/** Workers' PBKDF2 allows at most 100,000 iterations; we use the maximum. */
export const PBKDF2_ITERATIONS = 100_000;

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function randomToken(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** One-time recovery code: 10 characters, no look-alike letters, shown as XXXXX-XXXXX. */
export function recoveryCode(): string {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(10));
  let s = '';
  for (let i = 0; i < 10; i++) s += abc[r[i]! % abc.length];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

export function normalizeCode(c: string): string {
  return c.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function sha256(s: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))));
}

export async function pbkdf2(secret: string, salt: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations }, key, 256);
  return b64url(new Uint8Array(bits));
}

/** Constant-time string compare. */
export function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Security question answers: case, spaces and punctuation do not matter. */
export function normalizeAnswer(a: string): string {
  return a.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '');
}
