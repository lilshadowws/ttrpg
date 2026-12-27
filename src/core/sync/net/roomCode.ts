import { randomBytes } from './bytes';

/**
 * Room codes are eight Crockford base32 characters, shown as ABCD-EFGH.
 * The alphabet has no I, L, O or U, and typing one of the first three still finds the right room.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 8;

export function createRoomCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let code = '';
  // 256 is a multiple of 32, so the low five bits are evenly spread.
  for (const byte of bytes) code += ALPHABET[byte & 31];
  return code;
}

/** Accepts what people type or paste: lower case, spaces, dashes, O for 0. Null when it can't be a code. */
export function normalizeRoomCode(input: string): string | null {
  const code = input
    .toUpperCase()
    .replace(/[\s\-_.–—]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (code.length !== CODE_LENGTH) return null;
  for (const char of code) if (!ALPHABET.includes(char)) return null;
  return code;
}

export function formatRoomCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
