import { afterEach, describe, expect, it } from 'vitest';
import { setPref } from '@/core/storage';
import { normalizeRoomCode } from '@/core/sync/net/roomCode';
import {
  inviteLink,
  invitePath,
  isHomeNetwork,
  isThisComputer,
  OWN_RELAY,
  parseRelay,
  readInvite,
  relayServers,
} from './config';

afterEach(() => setPref(OWN_RELAY, ''));

describe('invite links', () => {
  const invite = {
    code: 'K7QM2XTR',
    host: 'a1b2c3',
    relay: 'wss://mara:sand%20castle@relay.example/mqtt?x=1&y=2',
  };

  it('come back out of whatever somebody pastes', () => {
    const link = inviteLink(invite);
    expect(link).toContain('#/join/K7QM-2XTR');
    for (const text of [link, `Come and play: ${link}`, invitePath(invite), inviteLink(invite, 'watch')]) {
      const read = readInvite(text)!;
      expect({ ...read, code: normalizeRoomCode(read.code) }).toEqual(invite);
    }
    expect(normalizeRoomCode(readInvite(' k7qm 2xtr ')!.code)).toBe('K7QM2XTR');
  });

  it('stay short without a relay of your own', () => {
    expect(invitePath({ code: 'K7QM2XTR' })).toBe('/join/K7QM-2XTR');
  });
});

describe('relays', () => {
  it('understands an address with a name and a password', () => {
    expect(parseRelay(' wss://mara:p%40ss@relay.example:8084/mqtt ')).toEqual({
      url: 'wss://relay.example:8084/mqtt',
      username: 'mara',
      password: 'p@ss',
    });
    expect(parseRelay('wss://relay.example')).toEqual({ url: 'wss://relay.example/' });
    for (const wrong of ['', 'relay.example', 'https://relay.example', 'javascript:alert(1)']) {
      expect(parseRelay(wrong), wrong).toBeNull();
    }
  });

  it('uses all of them, each once, and the person’s own first', () => {
    const hosts = (extra?: string) => relayServers(extra).map((server) => new URL(server.url).host);
    const usual = hosts();
    expect(usual.length).toBeGreaterThanOrEqual(4);
    expect(new Set(usual).size).toBe(usual.length);
    setPref(OWN_RELAY, 'wss://relay.example/mqtt');
    expect(hosts()[0]).toBe('relay.example');
    expect(hosts('wss://from-the-link.example/')).toEqual(['from-the-link.example', 'relay.example', ...usual]);
    expect(hosts('wss://relay.example/another')).toEqual(['relay.example', ...usual]);
    expect(hosts('nonsense')).toEqual(['relay.example', ...usual]);
  });

  it('knows this computer and the home network from the rest of the world', () => {
    expect(['localhost', '127.0.0.1', '[::1]', 'app.localhost'].every(isThisComputer)).toBe(true);
    expect(isThisComputer('localhost.example.com')).toBe(false);
    const home = ['192.168.1.20', '10.0.0.3', '172.20.1.1', 'raspberry', 'pi.local', '[fd00::1]'];
    expect(home.filter((host) => !isHomeNetwork(host))).toEqual([]);
    const world = ['172.32.0.1', '8.8.8.8', 'someone.github.io', 'example.com', '[2001:db8::1]'];
    expect(world.filter(isHomeNetwork)).toEqual([]);
  });
});
