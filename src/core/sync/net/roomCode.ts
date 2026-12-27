import { hkdf } from '@noble/hashes/hkdf.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes, toHex, utf8 } from './bytes';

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

export interface RoomKeys {
  /** Public name of the room on the relays. It gives nothing away about the code. */
  topic: string;
  /** Encrypts the first contact between a player and the host. */
  secret: Uint8Array;
}

/**
 * Turns the code into the room's topic and key. The code has 40 bits, and a stranger who watches a public relay
 * sees the topic, so each guess has to be expensive. scrypt makes trying them all take centuries.
 */
export async function deriveRoomKeys(code: string): Promise<RoomKeys> {
  const root = await scryptAsync(utf8(code), utf8('tabletop-room-v1'), {
    N: 2 ** 14,
    r: 8,
    p: 1,
    dkLen: 32,
  });
  return {
    topic: toHex(hkdf(sha256, root, undefined, utf8('topic'), 12)),
    secret: hkdf(sha256, root, undefined, utf8('secret'), 32),
  };
}
