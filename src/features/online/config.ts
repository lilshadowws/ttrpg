import { getPref } from '@/core/storage';
import type { MqttServer } from '@/core/sync/net/mqtt';
import { formatRoomCode } from '@/core/sync/net/roomCode';

/**
 * Where the players and the game master find each other.
 *
 * These relays are free and open to everyone, and nobody promises that they work tomorrow. So a table uses all of
 * them at once, and one that works is enough. They introduce people to each other, and carry the messages of those
 * who can't connect directly. Everything they see is encrypted.
 */
const PUBLIC_RELAYS: readonly MqttServer[] = [
  { url: 'wss://broker.emqx.io:8084/mqtt' },
  { url: 'wss://broker.hivemq.com:8884/mqtt' },
  { url: 'wss://test.mosquitto.org:8081/mqtt' },
  // The operator publishes this name and password for everyone to use.
  { url: 'wss://public.cloud.shiftr.io', username: 'public', password: 'public' },
];

/**
 * A second network of open relays, run by different people. They answer fast, so they introduce players who would
 * otherwise wait for a slow relay above. They carry messages only while nothing else works.
 */
const MEETING_POINTS: readonly string[] = [
  'wss://bucket.coracle.social',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://nos.lol',
  'wss://yabu.me',
];

/** Tell a browser its own public address, which a direct connection needs. They never see what is sent. */
const STUN_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
];

/** The person's own relay, from the settings on the online page. */
export const OWN_RELAY = 'online.relay';

/** Reads a relay address, with an optional name and password: wss://name:password@host/path. */
export function parseRelay(text: string): MqttServer | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'wss:' && url.protocol !== 'ws:') return null;
  // A secure page may only talk to secure servers, except on this computer.
  if (url.protocol === 'ws:' && location.protocol === 'https:' && !isThisComputer(url.hostname)) {
    return null;
  }
  const { username, password } = url;
  url.username = url.password = '';
  return {
    url: url.href,
    ...(username && { username: decodeURIComponent(username) }),
    ...(password && { password: decodeURIComponent(password) }),
  };
}

export function isThisComputer(host: string): boolean {
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');
}

/** An address that only exists inside a home or company network. */
export function isHomeNetwork(host: string): boolean {
  return (
    /^(10|127)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^\[(fc|fd|fe80)/i.test(host) ||
    host.endsWith('.local') ||
    host.endsWith('.lan') ||
    host.endsWith('.home.arpa') ||
    !/[.:]/.test(host)
  );
}

/** All relays to use, the closest first. `extra` comes with an invite link. */
export function relayServers(extra?: string | null): MqttServer[] {
  const built = import.meta.env.VITE_RELAY_URLS as string | undefined;
  const texts = built ? built.split(',') : [];
  const own = getPref(OWN_RELAY, '');
  const { protocol, host, hostname } = location;
  const servers: (MqttServer | null)[] = [
    extra ? parseRelay(extra) : null,
    own ? parseRelay(own) : null,
    // `npm run dev` and `npm run preview` have a relay built in, so a table at home needs no internet.
    isThisComputer(hostname) || isHomeNetwork(hostname)
      ? { url: `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/relay` }
      : null,
    ...(texts.length > 0 ? texts.map(parseRelay) : PUBLIC_RELAYS),
  ];
  const seen = new Set<string>();
  return servers.filter((server): server is MqttServer => {
    if (!server || seen.has(new URL(server.url).host)) return false;
    seen.add(new URL(server.url).host);
    return true;
  });
}

/** Whoever builds the app with relays of their own wants only those. */
export function meetingPoints(): readonly string[] {
  return import.meta.env.VITE_RELAY_URLS ? [] : MEETING_POINTS;
}

export function iceServers(): RTCIceServer[] {
  const built = import.meta.env.VITE_ICE_SERVERS as string | undefined;
  if (built) {
    try {
      return JSON.parse(built) as RTCIceServer[];
    } catch {
      console.error('VITE_ICE_SERVERS is not valid JSON, so the usual servers are used.');
    }
  }
  return STUN_SERVERS;
}

/* ------------------------------------------------------------------ links */

const appAddress = () => location.href.replace(/[?#].*$/, '');

export interface Invite {
  code: string;
  /** Fingerprint of the table's key. With it, nobody else can pretend to be the game master. */
  host?: string;
  /** The game master's own relay, when they have one. */
  relay?: string;
}

/** The part of an address after the #, for the router. */
export function invitePath(invite: Invite, kind: 'join' | 'watch' = 'join'): string {
  const query = new URLSearchParams();
  if (invite.host) query.set('k', invite.host);
  if (invite.relay) query.set('r', invite.relay);
  const text = query.toString();
  return `/${kind}/${formatRoomCode(invite.code)}${text ? `?${text}` : ''}`;
}

export function inviteLink(invite: Invite, kind: 'join' | 'watch' = 'join'): string {
  return `${appAddress()}#${invitePath(invite, kind)}`;
}

/** Finds the code in whatever somebody pasted: the code itself, or a whole link. */
export function readInvite(text: string): { code: string; host?: string; relay?: string } | null {
  const link = /\/(?:join|watch)\/([^?/#\s]+)(?:\?(\S*))?/.exec(text);
  if (!link) return { code: text };
  const query = new URLSearchParams(link[2] ?? '');
  const host = query.get('k');
  const relay = query.get('r');
  return {
    code: decodeURIComponent(link[1]),
    ...(host && { host }),
    ...(relay && { relay }),
  };
}

/** Links made on localhost only open on this computer. */
export const linksWorkElsewhere = (): boolean => !isThisComputer(location.hostname);
