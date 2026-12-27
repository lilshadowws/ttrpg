// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { seeded } from '@/core/random';
import {
  concat,
  equalBytes,
  fromBase64Url,
  fromUtf8,
  randomBytes,
  readU32,
  readU48,
  toBase64Url,
  utf8,
  writeU32,
  writeU48,
} from '../bytes';
import {
  checkIdentity,
  clientLinkKeys,
  createKeyPair,
  fingerprint,
  FrameCipher,
  hostLinkKeys,
  openWithRoomKey,
  proveIdentity,
  sealWithRoomKey,
} from '../crypto';
import { createRoomCode, formatRoomCode, normalizeRoomCode } from '../roomCode';
import { deriveRoomKeys } from '../roomKeys';

describe('bytes', () => {
  it('turns bytes into base64url and back at every length', () => {
    for (let length = 0; length < 70; length++) {
      const bytes = randomBytes(length);
      const text = toBase64Url(bytes);
      expect(text).toBe(Buffer.from(bytes).toString('base64url'));
      expect(equalBytes(fromBase64Url(text)!, bytes)).toBe(true);
    }
  });

  it('refuses text that is not base64url', () => {
    expect(fromBase64Url('ab$d')).toBeNull();
    expect(fromBase64Url('abcde')).toBeNull();
    expect(fromBase64Url('äbcd')).toBeNull();
  });

  it('stores numbers exactly', () => {
    const bytes = new Uint8Array(6);
    for (const value of [0, 1, 255, 256, 65535, 2 ** 31, 2 ** 32 - 1]) {
      writeU32(bytes, 1, value);
      expect(readU32(bytes, 1)).toBe(value);
    }
    for (const value of [0, 1, 2 ** 32 - 1, 2 ** 32, 2 ** 40 + 12345, 2 ** 48 - 1]) {
      writeU48(bytes, 0, value);
      expect(readU48(bytes, 0)).toBe(value);
    }
  });

  it('joins parts and keeps text intact', () => {
    expect(fromUtf8(concat(utf8('Grüße, '), new Uint8Array(0), utf8('🐉')))).toBe('Grüße, 🐉');
  });
});

describe('room codes', () => {
  it('makes codes that survive being read aloud and typed', () => {
    for (let i = 0; i < 200; i++) {
      const code = createRoomCode();
      expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
      expect(normalizeRoomCode(` ${formatRoomCode(code).toLowerCase()} `)).toBe(code);
      expect(normalizeRoomCode(code.replace(/0/g, 'o').replace(/1/g, 'l'))).toBe(code);
    }
  });

  it('refuses what cannot be a code', () => {
    for (const text of ['', 'ABC', 'ABCD-EFGHJ', 'ABCD-EFG!', 'ABCDEFGU']) {
      expect(normalizeRoomCode(text)).toBeNull();
    }
  });

  it('derives the same keys on every device, and others for another code', async () => {
    const one = await deriveRoomKeys('ABCDEFGH');
    const again = await deriveRoomKeys('ABCDEFGH');
    const other = await deriveRoomKeys('ABCDEFGJ');
    expect(one.topic).toMatch(/^[0-9a-f]{24}$/);
    expect(again).toEqual(one);
    expect(other.topic).not.toBe(one.topic);
    expect(equalBytes(other.secret, one.secret)).toBe(false);
  });
});

function shakeHands() {
  const roomSecret = randomBytes(32);
  const linkId = randomBytes(8);
  const clientEphemeral = createKeyPair();
  const clientStatic = createKeyPair();
  const hostEphemeral = createKeyPair();
  const hostStatic = createKeyPair();
  const input = {
    roomSecret,
    linkId,
    clientEphemeral: clientEphemeral.public,
    hostEphemeral: hostEphemeral.public,
    hostStatic: hostStatic.public,
  };
  return {
    input,
    clientStatic,
    hostEphemeral,
    hostStatic,
    client: clientLinkKeys(input, clientEphemeral.secret),
    host: hostLinkKeys(input, hostEphemeral.secret, hostStatic.secret),
  };
}

describe('encryption', () => {
  it('opens first contact only with the right code and in the right place', () => {
    const key = randomBytes(32);
    const sealed = sealWithRoomKey(key, utf8('hello'), 'room/h');
    expect(fromUtf8(openWithRoomKey(key, sealed, 'room/h')!)).toBe('hello');
    expect(openWithRoomKey(randomBytes(32), sealed, 'room/h')).toBeNull();
    expect(openWithRoomKey(key, sealed, 'room/c')).toBeNull();
    expect(openWithRoomKey(key, sealed.subarray(0, 20), 'room/h')).toBeNull();
    sealed[30] ^= 1;
    expect(openWithRoomKey(key, sealed, 'room/h')).toBeNull();
  });

  it('gives both sides matching keys, and an impostor different ones', () => {
    const { client, host, input } = shakeHands();
    expect(client.send).toEqual(host.receive);
    expect(client.receive).toEqual(host.send);
    expect(client.transcript).toEqual(host.transcript);
    const impostor = hostLinkKeys(input, createKeyPair().secret, createKeyPair().secret);
    expect(impostor.receive).not.toEqual(client.send);
  });

  it('proves who a player is', () => {
    const { client, clientStatic, host, hostEphemeral } = shakeHands();
    const proof = proveIdentity(clientStatic.secret, hostEphemeral.public, client.transcript);
    expect(checkIdentity(proof, clientStatic.public, hostEphemeral.secret, host.transcript)).toBe(
      true,
    );
    expect(
      checkIdentity(proof, createKeyPair().public, hostEphemeral.secret, host.transcript),
    ).toBe(false);
    expect(
      checkIdentity(randomBytes(32), clientStatic.public, hostEphemeral.secret, host.transcript),
    ).toBe(false);
    // An all-zero key would make the shared secret predictable.
    expect(checkIdentity(proof, new Uint8Array(32), hostEphemeral.secret, host.transcript)).toBe(
      false,
    );
  });

  it('gives a key a short stable name', () => {
    const { public: key } = createKeyPair();
    expect(fingerprint(key)).toHaveLength(16);
    expect(fingerprint(key)).toBe(fingerprint(key.slice()));
  });

  it('accepts each frame once, in any order, and nothing that was changed', () => {
    const { client, host } = shakeHands();
    const sender = new FrameCipher(client);
    const receiver = new FrameCipher(host);
    const frames = Array.from({ length: 300 }, (_, i) => sender.seal(utf8(`frame ${i}`)));
    const random = seeded(7);
    const order = frames.map((_, i) => i).sort(() => random() - 0.5);
    for (const i of order) expect(fromUtf8(receiver.open(frames[i])!)).toBe(`frame ${i}`);
    for (const frame of frames) expect(receiver.open(frame)).toBeNull();
    const damaged = sender.seal(utf8('x'));
    damaged[damaged.length - 1] ^= 1;
    expect(receiver.open(damaged)).toBeNull();
    expect(new FrameCipher(client).open(sender.seal(utf8('y')))).toBeNull();
  });

  it('forgets very old frame numbers instead of accepting them again', () => {
    const { client, host } = shakeHands();
    const sender = new FrameCipher(client);
    const receiver = new FrameCipher(host);
    const first = sender.seal(utf8('first'));
    const second = sender.seal(utf8('second'));
    expect(receiver.open(first)).not.toBeNull();
    let last = second;
    for (let i = 0; i < 5000; i++) last = sender.seal(utf8('.'));
    expect(receiver.open(last)).not.toBeNull();
    expect(receiver.open(first)).toBeNull();
    expect(receiver.open(second)).toBeNull();
  });
});
