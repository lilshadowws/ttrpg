/** Shared id type. Every record, participant, token and action has one. */
export type Id = string;

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * A new random id, 16 characters by default (about 82 bits).
 * Use this instead of crypto.randomUUID, which does not exist on plain http addresses such as a
 * phone opening http://192.168.0.10.
 */
export function newId(length = 16): Id {
  const bytes = new Uint8Array(length * 2);
  crypto.getRandomValues(bytes);
  let id = '';
  for (const byte of bytes) {
    // Reject the tail of the range so that every character is equally likely.
    if (byte >= 252) continue;
    id += ALPHABET[byte % 36];
    if (id.length === length) return id;
  }
  return id + newId(length - id.length);
}
