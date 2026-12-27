import { hkdf } from '@noble/hashes/hkdf.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { toHex, utf8 } from './bytes';

export interface RoomKeys {
  /** Public name of the room on the relays. It gives nothing away about the code. */
  topic: string;
  /** Encrypts the first contact between a player and the host. */
  secret: Uint8Array;
}

/**
 * Turns the code into the room's topic and key. The code has 40 bits, and a stranger who watches a public relay
 * sees the topic, so each guess has to be expensive. With scrypt, trying them all keeps a computer busy for centuries.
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
