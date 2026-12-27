import type { Bus } from './bus';
import { fromBase64Url, fromUtf8, randomBytes, toBase64Url, toHex, utf8, concat } from './bytes';
import type { Clock } from './clock';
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
  type KeyPair,
} from './crypto';
import type { DirectOptions } from './direct';
import type { Exchange } from './exchange';
import { Link, type LinkEnd, type LinkHandlers } from './link';
import type { RoomKeys } from './roomKeys';

/**
 * How a player and the host meet. The player calls into the room, the host answers, and both work out keys that nobody
 * else in the room has. Then the player proves who they are, so a returning player gets their own seat back.
 *
 *   player: hello   { link, key }            to everyone who hosts this room
 *   host:   welcome { key, host key }        to this player only
 *   player: auth    { player key, proof }    first message on the encrypted link
 */
export const PROTOCOL = 1;

const PACKET = { Contact: 1, Frame: 2 } as const;
const LINK_ID = 8;

interface Hello {
  v: number;
  link: string;
  key: string;
}

type Answer =
  | { kind: 'welcome'; v: number; key: string; host: string }
  /** The host speaks another version of this protocol. */
  | { kind: 'version'; v: number }
  /** The host doesn't know this link any more, for example after a reload. Dial again. */
  | { kind: 'again' };

const hostTopic = (keys: RoomKeys) => `${keys.topic}/h`;
/** The host says here that the room is open, so that waiting players don't lose time. */
const openTopic = (keys: RoomKeys) => `${keys.topic}/o`;
const linkTopic = (keys: RoomKeys, linkId: string) => `${keys.topic}/${linkId}`;

function sealJson(keys: RoomKeys, value: unknown, context: string): Uint8Array {
  const sealed = sealWithRoomKey(keys.secret, utf8(JSON.stringify(value)), context);
  return concat(Uint8Array.of(PACKET.Contact), sealed);
}

function openJson<T>(keys: RoomKeys, packet: Uint8Array, context: string): T | null {
  const plain = openWithRoomKey(keys.secret, packet.subarray(1), context);
  if (!plain) return null;
  try {
    return JSON.parse(fromUtf8(plain)) as T;
  } catch {
    return null;
  }
}

export interface ContactOptions {
  exchange: Exchange;
  keys: RoomKeys;
  clock: Clock;
  iceServers: RTCIceServer[] | null;
  createConnection?: DirectOptions['createConnection'];
}

/* ------------------------------------------------------------ player side */

export interface DialOptions extends ContactOptions {
  identity: KeyPair;
  /** Fingerprint of the host's key, from the invite link or an earlier visit. */
  expectHost?: string;
  handlers: LinkHandlers;
  onLink(link: Link, hostId: string): void;
  onProblem(problem: DialProblem): void;
}

export type DialProblem =
  /** Another version of the app hosts this room. */
  | { kind: 'version'; newer: boolean }
  /** Somebody answers for this room, but it isn't the host we know. */
  | { kind: 'impostor' };

/** Calls often at first, then seldom, because someone may wait an hour for the game master. */
const HELLO_WAITS = [500, 900, 1_600, 3_000, 3_000, 3_000, 5_000, 5_000, 10_000];

/** One attempt to get through to the host. Keeps calling until it is answered or cancelled. */
export function dial(options: DialOptions): () => void {
  const { exchange, keys, clock } = options;
  const linkBytes = randomBytes(LINK_ID);
  const linkId = toHex(linkBytes);
  const ephemeral = createKeyPair();
  const frameHeader = concat(Uint8Array.of(PACKET.Frame), linkBytes);
  let link: Link | null = null;
  let hostKey = '';
  let calls = 0;
  let finished = false;
  let cancelCall: (() => void) | null = null;

  const hello = sealJson(
    keys,
    { v: PROTOCOL, link: linkId, key: toBase64Url(ephemeral.public) } satisfies Hello,
    'hello',
  );
  const call = (only?: Bus) => {
    exchange.publish(hostTopic(keys), hello, only);
  };
  const callAgain = () => {
    if (finished || link) return;
    call();
    const wait = HELLO_WAITS[Math.min(calls++, HELLO_WAITS.length - 1)];
    cancelCall = clock.after(wait, callAgain);
  };

  const stopListening = exchange.listen(linkTopic(keys, linkId), (packet, bus) => {
    if (finished) return;
    if (packet[0] === PACKET.Frame) {
      link?.receive(bus.id, packet.subarray(1));
      return;
    }
    if (packet[0] !== PACKET.Contact) return;
    const answer = openJson<Answer>(keys, packet, `answer ${linkId}`);
    if (!answer) return;
    if (answer.kind === 'version') {
      if (!link) options.onProblem({ kind: 'version', newer: answer.v > PROTOCOL });
      return;
    }
    if (answer.kind === 'again') {
      // Only believed when nothing else arrives, so that it can't end a link that works.
      if (link && link.silence > 1_200) finish({ kind: 'silent' });
      return;
    }
    if (link) {
      // The same answer over another relay. Now that one is known to work as well.
      if (answer.key === hostKey && !link.hasPath(bus.id)) {
        link.addPath(exchange.path(bus, hostTopic(keys), frameHeader), true);
      }
      return;
    }
    const hostEphemeral = fromBase64Url(answer.key);
    const hostStatic = fromBase64Url(answer.host);
    if (hostEphemeral?.length !== 32 || hostStatic?.length !== 32) return;
    const hostId = fingerprint(hostStatic);
    if (options.expectHost && options.expectHost !== hostId) {
      options.onProblem({ kind: 'impostor' });
      return;
    }
    const linkKeys = clientLinkKeys(
      {
        roomSecret: keys.secret,
        linkId: linkBytes,
        clientEphemeral: ephemeral.public,
        hostEphemeral,
        hostStatic,
      },
      ephemeral.secret,
    );
    hostKey = answer.key;
    link = new Link({
      role: 'client',
      cipher: new FrameCipher(linkKeys),
      clock,
      iceServers: options.iceServers,
      createConnection: options.createConnection,
      handlers: { ...options.handlers, onEnd: finish },
    });
    link.addPath(exchange.path(bus, hostTopic(keys), frameHeader), true);
    link.send({
      auth: {
        key: toBase64Url(options.identity.public),
        proof: toBase64Url(
          proveIdentity(options.identity.secret, hostEphemeral, linkKeys.transcript),
        ),
      },
    });
    cancelCall?.();
    options.onLink(link, hostId);
    link.goDirect();
  });

  const stopWaiting = exchange.listen(openTopic(keys), (packet) => {
    if (!finished && !link && openJson(keys, packet, 'open')) call();
  });

  const greeted = new Set<Bus>();
  const stopWatching = exchange.onChange(() => {
    if (finished) return;
    if (!link) {
      // A relay just came up. Don't wait for the next round.
      for (const bus of exchange.buses) {
        if (!bus.up) greeted.delete(bus);
        else if (!greeted.has(bus)) {
          greeted.add(bus);
          call(bus);
        }
      }
      return;
    }
    link.pathsChanged();
    for (const bus of exchange.up) if (!link.hasPath(bus.id)) call(bus);
  });

  function finish(end: LinkEnd) {
    if (finished) return;
    cancel();
    options.handlers.onEnd(end);
  }
  function cancel() {
    finished = true;
    cancelCall?.();
    stopListening();
    stopWaiting();
    stopWatching();
  }

  callAgain();
  return () => {
    if (finished) return;
    cancel();
    link?.close('left');
  };
}

/* -------------------------------------------------------------- host side */

export interface AnswerOptions extends ContactOptions {
  /** The host's lasting key for this table. */
  identity: KeyPair;
  /** A player proved who they are. Returns what should happen with the messages on this link. */
  onPlayer(link: Link, playerId: string): LinkHandlers;
}

interface Caller {
  link: Link;
  answer: Uint8Array;
  known: boolean;
  since: number;
}

/** Callers who never prove who they are. More than a full table would ever have at once. */
const MOST_STRANGERS = 24;
const STRANGER_TIMEOUT = 20_000;
const AGAIN_EVERY = 2_000;

/** Answers everyone who calls into the room. Returns a way to stop. */
export function answerCalls(options: AnswerOptions): () => void {
  const { exchange, keys, clock, identity } = options;
  const callers = new Map<string, Caller>();
  const toldAgain = new Map<string, number>();
  let stopped = false;

  const reply = (linkId: string, answer: Answer) => sealJson(keys, answer, `answer ${linkId}`);

  const addPath = (caller: Caller, linkId: string, bus: Bus) => {
    if (caller.link.hasPath(bus.id)) return;
    caller.link.addPath(
      exchange.path(bus, linkTopic(keys, linkId), Uint8Array.of(PACKET.Frame)),
      true,
    );
  };

  const greet = (hello: Hello, bus: Bus) => {
    const linkId = hello.link;
    if (typeof linkId !== 'string' || !/^[0-9a-f]{16}$/.test(linkId)) return;
    if (hello.v !== PROTOCOL) {
      exchange.publish(
        linkTopic(keys, linkId),
        reply(linkId, { kind: 'version', v: PROTOCOL }),
        bus,
      );
      return;
    }
    let caller = callers.get(linkId);
    if (caller?.link.over) {
      callers.delete(linkId);
      caller = undefined;
    }
    if (!caller) {
      const clientEphemeral = fromBase64Url(String(hello.key));
      if (clientEphemeral?.length !== 32) return;
      dropStrangers();
      const created = meet(linkId, clientEphemeral);
      if (!created) return;
      caller = created;
      callers.set(linkId, caller);
    }
    exchange.publish(linkTopic(keys, linkId), caller.answer, bus);
    addPath(caller, linkId, bus);
  };

  const meet = (linkId: string, clientEphemeral: Uint8Array): Caller | null => {
    const ephemeral = createKeyPair();
    const linkBytes = Uint8Array.from(linkId.match(/../g) ?? [], (pair) => parseInt(pair, 16));
    let linkKeys;
    try {
      linkKeys = hostLinkKeys(
        {
          roomSecret: keys.secret,
          linkId: linkBytes,
          clientEphemeral,
          hostEphemeral: ephemeral.public,
          hostStatic: identity.public,
        },
        ephemeral.secret,
        identity.secret,
      );
    } catch {
      // Not a usable key.
      return null;
    }
    let handlers: LinkHandlers | null = null;
    const link: Link = new Link({
      role: 'host',
      cipher: new FrameCipher(linkKeys),
      clock,
      iceServers: options.iceServers,
      createConnection: options.createConnection,
      handlers: {
        onMessage(value) {
          if (handlers) {
            handlers.onMessage(value);
            return;
          }
          const auth = (value as { auth?: { key?: unknown; proof?: unknown } } | null)?.auth;
          const key = fromBase64Url(String(auth?.key));
          const proof = fromBase64Url(String(auth?.proof));
          if (
            key?.length !== 32 ||
            !proof ||
            !checkIdentity(proof, key, ephemeral.secret, linkKeys.transcript)
          ) {
            callers.delete(linkId);
            link.close('identity');
            return;
          }
          caller.known = true;
          handlers = options.onPlayer(link, fingerprint(key));
        },
        onFile: (label, bytes) => handlers?.onFile(label, bytes),
        onFast: (value) => handlers?.onFast(value),
        onStatus: () => handlers?.onStatus(),
        onEnd(end) {
          callers.delete(linkId);
          handlers?.onEnd(end);
        },
      },
    });
    const caller: Caller = {
      link,
      known: false,
      since: clock.now(),
      answer: reply(linkId, {
        kind: 'welcome',
        v: PROTOCOL,
        key: toBase64Url(ephemeral.public),
        host: toBase64Url(identity.public),
      }),
    };
    return caller;
  };

  const dropStrangers = () => {
    const strangers = [...callers].filter(([, caller]) => !caller.known);
    const now = clock.now();
    strangers.forEach(([linkId, caller], index) => {
      if (now - caller.since > STRANGER_TIMEOUT || strangers.length - index > MOST_STRANGERS) {
        callers.delete(linkId);
        caller.link.close('timeout');
      }
    });
  };

  const stopListening = exchange.listen(hostTopic(keys), (packet, bus) => {
    if (stopped) return;
    if (packet[0] === PACKET.Contact) {
      const hello = openJson<Hello>(keys, packet, 'hello');
      if (hello) greet(hello, bus);
      return;
    }
    if (packet[0] !== PACKET.Frame || packet.length < 1 + LINK_ID) return;
    const linkId = toHex(packet.subarray(1, 1 + LINK_ID));
    const caller = callers.get(linkId);
    if (caller?.link.over) {
      // Someone who was sent away and has not noticed yet.
      callers.delete(linkId);
      return;
    }
    if (caller) {
      addPath(caller, linkId, bus);
      caller.link.receive(bus.id, packet.subarray(1 + LINK_ID));
      return;
    }
    // A player who was connected before this page was reloaded.
    const now = clock.now();
    if (now - (toldAgain.get(linkId) ?? -Infinity) < AGAIN_EVERY) return;
    if (toldAgain.size > 200) toldAgain.clear();
    toldAgain.set(linkId, now);
    exchange.publish(linkTopic(keys, linkId), reply(linkId, { kind: 'again' }), bus);
  });
  const announced = new Set<Bus>();
  const announce = () => {
    for (const bus of exchange.buses) {
      if (!bus.up) announced.delete(bus);
      else if (!announced.has(bus)) {
        announced.add(bus);
        exchange.publish(openTopic(keys), sealJson(keys, { at: Date.now() }, 'open'), bus);
      }
    }
  };
  const stopWatching = exchange.onChange(() => {
    announce();
    for (const { link } of callers.values()) link.pathsChanged();
  });
  announce();

  return () => {
    stopped = true;
    stopListening();
    stopWatching();
    for (const { link } of callers.values()) link.close('closed');
    callers.clear();
  };
}
