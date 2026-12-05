/** Account rules shared by the Register screen and the server, so both say the same thing (spec sections 28, 29, 40). */

export const USERNAME_RULE = '3 to 16 letters, numbers or _';
export const PASSWORD_RULE = 'At least 8 characters, not your username';
export const NICK_RULE = '1 to 20 characters';

export function checkUsername(u: string): string | null {
  if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) return `Username: ${USERNAME_RULE}.`;
  return null;
}

export function checkPassword(p: string, username = ''): string | null {
  if (p.length < 8) return 'Password: at least 8 characters.';
  if (p.length > 128) return 'Password: at most 128 characters.';
  if (username && p.toLowerCase().includes(username.toLowerCase())) return 'Password must not contain your username.';
  return null;
}

export function cleanNick(n: string): string {
  // Printable characters only; no control characters or line breaks.
  return n.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 20);
}

/**
 * Security questions (section 40): answers are made up by the player, so nothing personal is collected and nothing
 * can be looked up or guessed from their life. Answers are hashed and attempts are rate-limited.
 */
export const SECURITY_QUESTIONS = [
  'Make up a secret word you will remember (not your password).',
  'Invent a name for a pet dragon.',
  'Invent the name of a legendary sword.',
  'Pick a number with at least 5 digits.',
  'Make up a three-word phrase.',
  'Invent a name for a sky island.',
] as const;

export const MIN_ANSWER = 4;

export const RECOVERY_CODE_COUNT = 8;
