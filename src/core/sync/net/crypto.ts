import { xchacha20poly1305, chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concat, equalBytes, randomBytes, readU48, toBase64Url, utf8, writeU48 } from './bytes';

/**
 * Everything between a player and the host is encrypted end to end, whichever way it travels.
 * The libraries are pure JavaScript, because the browser's own crypto.subtle is missing on plain http pages,
 * for example when the app is opened over a home network address.
 */

export interface KeyPair {
  secret: Uint8Array;
  public: Uint8Array;
}

export function createKeyPair(): KeyPair {
  const secret = x25519.utils.randomSecretKey();
  return { secret, public: x25519.getPublicKey(secret) };
}

export function keyPairFrom(secret: Uint8Array): KeyPair {
  return { secret, public: x25519.getPublicKey(secret) };
}

/** Short, stable name for a public key. Used as the participant id and in invite links. */
export function fingerprint(publicKey: Uint8Array, length = 16): string {
  return toBase64Url(sha256(publicKey)).slice(0, length);
}

/* ------------------------------------------------------------ first contact */

const NONCE = 24;

/** Encrypts with the room key. `context` ties the message to where it belongs, so it can't be moved elsewhere. */
export function sealWithRoomKey(key: Uint8Array, plain: Uint8Array, context: string): Uint8Array {
  const nonce = randomBytes(NONCE);
  return concat(nonce, xchacha20poly1305(key, nonce, utf8(context)).encrypt(plain));
}

/** Null when the message was not made with this room key. */
export function openWithRoomKey(
  key: Uint8Array,
  sealed: Uint8Array,
  context: string,
): Uint8Array | null {
  if (sealed.length < NONCE + 16) return null;
  try {
    return xchacha20poly1305(key, sealed.subarray(0, NONCE), utf8(context)).decrypt(
      sealed.subarray(NONCE),
    );
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------- the handshake */

export interface LinkKeys {
  send: Uint8Array;
  receive: Uint8Array;
  /** Both sides sign this to prove who they are. */
  transcript: Uint8Array;
}

export interface HandshakeInput {
  roomSecret: Uint8Array;
  linkId: Uint8Array;
  clientEphemeral: Uint8Array;
  hostEphemeral: Uint8Array;
  hostStatic: Uint8Array;
}

/**
 * The keys mix two Diffie-Hellman results: ephemeral-ephemeral, so that old traffic stays secret, and
 * ephemeral-static, so that only the real host can compute them. Other players share the room key, but still
 * can't read what the host sends to someone else.
 */
function deriveLinkKeys(
  input: HandshakeInput,
  shared: Uint8Array,
): { toHost: Uint8Array; toClient: Uint8Array; transcript: Uint8Array } {
  const transcript = sha256(
    concat(
      utf8('link-v1'),
      input.linkId,
      input.clientEphemeral,
      input.hostEphemeral,
      input.hostStatic,
    ),
  );
  const keys = hkdf(sha256, shared, input.roomSecret, transcript, 64);
  return { toHost: keys.slice(0, 32), toClient: keys.slice(32, 64), transcript };
}

export function clientLinkKeys(input: HandshakeInput, clientEphemeralSecret: Uint8Array): LinkKeys {
  const shared = concat(
    x25519.getSharedSecret(clientEphemeralSecret, input.hostEphemeral),
    x25519.getSharedSecret(clientEphemeralSecret, input.hostStatic),
  );
  const keys = deriveLinkKeys(input, shared);
  return { send: keys.toHost, receive: keys.toClient, transcript: keys.transcript };
}

export function hostLinkKeys(
  input: HandshakeInput,
  hostEphemeralSecret: Uint8Array,
  hostStaticSecret: Uint8Array,
): LinkKeys {
  const shared = concat(
    x25519.getSharedSecret(hostEphemeralSecret, input.clientEphemeral),
    x25519.getSharedSecret(hostStaticSecret, input.clientEphemeral),
  );
  const keys = deriveLinkKeys(input, shared);
  return { send: keys.toClient, receive: keys.toHost, transcript: keys.transcript };
}

/** Shows the host that the player owns the key behind their participant id, so nobody can take their seat. */
export function proveIdentity(
  clientStaticSecret: Uint8Array,
  hostEphemeral: Uint8Array,
  transcript: Uint8Array,
): Uint8Array {
  return hmac(
    sha256,
    x25519.getSharedSecret(clientStaticSecret, hostEphemeral),
    concat(utf8('identity-v1'), transcript),
  );
}

export function checkIdentity(
  proof: Uint8Array,
  clientStatic: Uint8Array,
  hostEphemeralSecret: Uint8Array,
  transcript: Uint8Array,
): boolean {
  try {
    const expected = hmac(
      sha256,
      x25519.getSharedSecret(hostEphemeralSecret, clientStatic),
      concat(utf8('identity-v1'), transcript),
    );
    return equalBytes(expected, proof);
  } catch {
    return false;
  }
}

/* ---------------------------------------------------------------- link frames */

const WINDOW = 4096;

/** Remembers which of the last few thousand frame numbers were seen, so a frame that arrives twice counts once. */
class ReplayWindow {
  private highest = -1;
  private readonly seen = new Uint32Array(WINDOW / 32);

  /** True when this number is new. */
  accept(counter: number): boolean {
    if (counter > this.highest) {
      const from = Math.max(this.highest + 1, counter - WINDOW + 1);
      for (let i = from; i <= counter; i++) this.clear(i);
      this.highest = counter;
      this.mark(counter);
      return true;
    }
    if (counter <= this.highest - WINDOW) return false;
    const slot = counter % WINDOW;
    if (this.seen[slot >> 5] & (1 << (slot & 31))) return false;
    this.mark(counter);
    return true;
  }

  private mark(counter: number): void {
    const slot = counter % WINDOW;
    this.seen[slot >> 5] |= 1 << (slot & 31);
  }

  private clear(counter: number): void {
    const slot = counter % WINDOW;
    this.seen[slot >> 5] &= ~(1 << (slot & 31));
  }
}

const COUNTER = 6;

/** Encrypts and checks the frames of one link. Each direction has its own key and counter. */
export class FrameCipher {
  private counter = 0;
  private readonly window = new ReplayWindow();
  private readonly keys: LinkKeys;

  constructor(keys: LinkKeys) {
    this.keys = keys;
  }

  seal(plain: Uint8Array): Uint8Array {
    const header = new Uint8Array(COUNTER);
    writeU48(header, 0, this.counter++);
    return concat(header, chacha20poly1305(this.keys.send, nonceFor(header)).encrypt(plain));
  }

  /** Null for a frame that is damaged, forged or already seen. */
  open(frame: Uint8Array): Uint8Array | null {
    if (frame.length < COUNTER + 16) return null;
    const header = frame.subarray(0, COUNTER);
    let plain: Uint8Array;
    try {
      plain = chacha20poly1305(this.keys.receive, nonceFor(header)).decrypt(
        frame.subarray(COUNTER),
      );
    } catch {
      return null;
    }
    return this.window.accept(readU48(header, 0)) ? plain : null;
  }
}

function nonceFor(header: Uint8Array): Uint8Array {
  const nonce = new Uint8Array(12);
  nonce.set(header, 12 - COUNTER);
  return nonce;
}
