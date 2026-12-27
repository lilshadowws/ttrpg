import { getBackend, setBackend } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { assets, setPref } from '@/core/storage';
import { GuestConnection, type ClientBackend } from '@/core/sync/client';
import { TabBus } from '@/core/sync/net/bus';
import { fromBase64Url } from '@/core/sync/net/bytes';
import { realClock } from '@/core/sync/net/clock';
import { keyPairFrom } from '@/core/sync/net/crypto';
import { Exchange } from '@/core/sync/net/exchange';
import { MqttBus } from '@/core/sync/net/mqtt';
import { deriveRoomKeys } from '@/core/sync/net/roomKeys';
import type { Character } from '@/core/types/character';
import { claim, type Claim } from './claims';
import { iceServers, relayServers } from './config';
import { keepHomeCopies, type HomeCopies } from './homeCopies';
import { followTablePacks, sharePacksFor } from './packs';
import { rememberPerson, setWindowVisit, visits, windowVisit, type Visit } from './records';
import { useOnline } from './state';
import { whenNetworkChanges, whenPageCloses } from './surroundings';

/** A seat at someone else's table: finds the way in, stays connected, and tidies up afterwards. */

interface Stay {
  visit: Visit;
  connection: GuestConnection | null;
  claim: Claim | null;
  homeCopies: HomeCopies | null;
  stops: (() => void)[];
  over: boolean;
  /** Settles when the person is in (true), or when this ended before (false). */
  entered: Promise<boolean>;
  settle(entered: boolean): void;
}

let current: Stay | null = null;

/** One seat, one window. The newest window wins. */
export const visitClaim = (visit: Visit): string => `tabletop-seat:${visit.id}`;

function remember(stay: Stay, change: Partial<Visit>): void {
  stay.visit = { ...stay.visit, ...change, updatedAt: Date.now() };
  void visits.put(stay.visit);
  if (current === stay) show(stay);
}

function show(stay: Stay): void {
  const { connection, visit } = stay;
  if (!connection) return;
  const old = useOnline.getState().guest;
  const { phase } = connection;
  const same = old?.phase.at === phase.at && old.visit.id === visit.id;
  useOnline.setState({
    guest: {
      visit,
      phase,
      status: connection.status,
      since: same ? old.since : performance.now(),
    },
  });
}

/* ------------------------------------------------------------------ going in */

/**
 * Sits down at a table, or waits in front of it until the game master opens it. Resolves to true once the person
 * is in, and to false when that is not going to happen. `useOnline` has the details.
 */
export function join(visit: Visit): Promise<boolean> {
  if (current?.visit.id === visit.id && !current.over) return current.entered;
  leave();
  let settle: (entered: boolean) => void = () => {};
  const entered = new Promise<boolean>((resolve) => (settle = resolve));
  const stay: Stay = {
    visit,
    connection: null,
    claim: null,
    homeCopies: null,
    stops: [],
    over: false,
    entered,
    settle,
  };
  current = stay;
  setWindowVisit(visit.id);
  if (visit.as === 'player') rememberPerson(visit.person);
  useOnline.setState({
    farewell: null,
    guest: { visit, phase: { at: 'calling', reachable: true }, status: null, since: performance.now() },
  });
  remember(stay, {});
  connect(stay).catch((error: unknown) => {
    console.error('Could not start the connection', error);
    finish(stay);
    useOnline.setState({ guest: null });
  });
  return entered;
}

async function connect(stay: Stay): Promise<void> {
  const { visit } = stay;
  const secret = fromBase64Url(visit.secret);
  if (secret?.length !== 32) throw new Error('The key of this seat is damaged.');
  const keys = await deriveRoomKeys(visit.code);
  const claimed = await claim(visitClaim(visit), () => {
    // The person opened this seat in another window. The game master's side sends us away in a moment.
    stay.claim = null;
  });
  if (stay.over) {
    claimed.release();
    return;
  }
  stay.claim = claimed;
  const buses = [
    ...(TabBus.supported ? [new TabBus()] : []),
    ...(visit.here ? [] : relayServers(visit.relay).map((server) => new MqttBus(server, realClock))),
  ];
  const connection = new GuestConnection({
    exchange: new Exchange(buses, realClock),
    keys,
    identity: keyPairFrom(secret),
    expectHost: visit.host,
    profile: { ...visit.person, as: visit.as },
    iceServers: iceServers(),
    files: assets,
    onEnter: (backend, hostId) => sitDown(stay, connection, backend, hostId),
  });
  stay.connection = connection;
  stay.stops.push(
    connection.subscribe(() => follow(stay, connection)),
    whenNetworkChanges(() => connection.networkChanged()),
    whenPageCloses(() => connection.away()),
  );
  show(stay);
}

function sitDown(stay: Stay, connection: GuestConnection, backend: ClientBackend, host: string) {
  const state = backend.getState();
  remember(stay, {
    host,
    sessionId: state.id,
    name: state.name,
    gameId: state.gameId,
    hostName: Object.values(state.participants).find((person) => person.role === 'gm')?.name,
  });
  // Everything in the app is filtered by the chosen game, and that is now the table's.
  if (stay.visit.as === 'player') setPref('game', state.gameId);
  setBackend(backend);
  assets.setRemote(connection.fetchFile);
  stay.stops.push(() => assets.setRemote(null), followTablePacks(backend));
  if (stay.visit.as === 'player') {
    const copies = keepHomeCopies(
      backend,
      {
        read: () => stay.visit.synced ?? {},
        write: (synced) => remember(stay, { synced }),
      },
      (changedAtHome) => {
        if (current === stay) useOnline.setState({ changedAtHome });
      },
    );
    stay.homeCopies = copies;
  }
}

function follow(stay: Stay, connection: GuestConnection): void {
  if (stay.over) return;
  const { phase } = connection;
  if (phase.at !== 'ended') {
    show(stay);
    if (phase.at === 'in') {
      stay.settle(true);
      const name = connection.backend?.getState().name;
      if (name && name !== stay.visit.name) remember(stay, { name });
    }
    return;
  }
  const { visit } = stay;
  finish(stay);
  if (phase.why === 'left') {
    useOnline.setState({ guest: null });
    return;
  }
  // The table stays on the screen behind the message. Nothing in it can be changed any more.
  useOnline.setState({ guest: null, farewell: { why: phase.why, visit } });
}

/* ---------------------------------------------------------------- going home */

function finish(stay: Stay): void {
  if (stay.over) return;
  stay.over = true;
  if (current === stay) current = null;
  if (windowVisit() === stay.visit.id) setWindowVisit(null);
  for (const undo of stay.stops) undo();
  const { homeCopies } = stay;
  void homeCopies?.flush().finally(() => homeCopies.stop());
  stay.claim?.release();
  useOnline.setState({ changedAtHome: [] });
  stay.settle(false);
  if (stay.visit.as === 'spectator') void visits.remove(stay.visit.id);
}

/** Gets up from the table. The seat stays theirs, so they can come back with the same code. */
export function leave(): void {
  const stay = current;
  if (!stay) return;
  const { connection } = stay;
  finish(stay);
  useOnline.setState({ guest: null });
  if (connection?.backend && getBackend() === connection.backend) setBackend(null);
  else connection?.leave();
}

/* ------------------------------------------------------------- own characters */

/** Brings a character from the player's library to the table, with the packs it needs. */
export async function bringCharacter(character: Character) {
  const backend = getBackend();
  if (!backend) return { ok: false, reason: 'You are not at a table.' } as const;
  if (backend.kind === 'client') {
    await sharePacksFor(backend, character).catch((error: unknown) =>
      console.error('Could not share the packs of this character', error),
    );
  }
  const { id } = backend.getViewer();
  const verdict = await backend.dispatch({
    type: 'characters/add',
    payload: { character, ownerId: id },
  });
  if (!verdict.ok) return verdict;
  const me = backend.getState().participants[id];
  const owned = Object.values(sliceOf(backend.getState(), 'characters'))
    .filter((entry) => entry.ownerId === id)
    .map((entry) => entry.character.id);
  const characterIds = [
    ...(me?.characterIds ?? []).filter((known) => owned.includes(known) && known !== character.id),
    character.id,
  ];
  return backend.dispatch({
    type: 'session/updateParticipant',
    payload: { id, patch: { characterIds } },
  });
}

/** The person decided which version of their character counts. */
export async function settleCharacter(id: string, use: 'home' | 'table'): Promise<void> {
  await (use === 'home'
    ? current?.homeCopies?.bring(id)
    : current?.homeCopies?.keepTable(id));
}
