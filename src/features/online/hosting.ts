import { prepareDice } from '@/core/dice';
import {
  ALLOWED,
  getBackend,
  LocalBackend,
  refuse,
  setBackend,
  subscribeSession,
  type SessionState,
  type Verdict,
} from '@/core/session';
import { assets, getPref } from '@/core/storage';
import { db } from '@/core/storage/db';
import { HostBackend } from '@/core/sync/host';
import { TabBus } from '@/core/sync/net/bus';
import { fromBase64Url } from '@/core/sync/net/bytes';
import { realClock } from '@/core/sync/net/clock';
import { fingerprint, keyPairFrom, type KeyPair } from '@/core/sync/net/crypto';
import { Exchange } from '@/core/sync/net/exchange';
import { MqttBus } from '@/core/sync/net/mqtt';
import { createRoomCode } from '@/core/sync/net/roomCode';
import { deriveRoomKeys } from '@/core/sync/net/roomKeys';
import { claim, type Claim } from './claims';
import { iceServers, invitePath, OWN_RELAY, parseRelay, relayServers, type Invite } from './config';
import { followTablePacks, shareOwnPacks } from './packs';
import { createHostedTable } from './newRecords';
import { hostedTables, setWindowVisit, type HostedTable } from './records';
import { useOnline } from './state';
import { keepAwake, whenNetworkChanges, whenPageCloses } from './surroundings';

/** Opens the running session to other windows and other devices. This window stays the authority. */

interface Hosting {
  table: HostedTable;
  invite: Invite;
  backend: HostBackend;
  claim: Claim;
  stops: (() => void)[];
}

let current: Hosting | null = null;
let queue: Promise<unknown> = Promise.resolve();

/** Starting and stopping take a moment, so they wait for each other. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

const keysOf = (table: HostedTable): KeyPair => {
  const secret = fromBase64Url(table.secret);
  if (secret?.length !== 32) throw new Error('The key of this table is damaged.');
  return keyPairFrom(secret);
};

/** With the fingerprint in the link, nobody else can answer for this table. */
function inviteTo(table: HostedTable): Invite {
  const relay = getPref(OWN_RELAY, '');
  return {
    code: table.code,
    host: fingerprint(keysOf(table).public),
    ...(relay && parseRelay(relay) ? { relay } : {}),
  };
}

const publicBuses = () => relayServers().map((server) => new MqttBus(server, realClock));

/* ---------------------------------------------------------------- starting */

/** Lets everyone with the code join. */
export const hostOnline = (): Promise<Verdict> => inTurn(() => reach('everyone'));

/** Lets only windows of this browser join, such as the one on the TV. Needs no network. */
export const hostHere = (): Promise<Verdict> => inTurn(() => reach('here'));

async function reach(wanted: 'here' | 'everyone'): Promise<Verdict> {
  const backend = getBackend();
  if (!backend) return refuse('Open a game first.');
  if (backend.kind === 'client') return refuse('Only the game master can open this table.');
  if (current?.backend === backend) {
    if (wanted === 'everyone' && current.table.reach !== 'everyone') {
      current.backend.openTo(publicBuses());
      stayOpen(current);
      update({ reach: 'everyone' });
    }
    return ALLOWED;
  }
  const session = backend.getState();
  const table = (await hostedTables.get(session.id)) ?? createHostedTable(session);
  return start(
    { ...table, reach: wanted },
    // What people do while the keys are made counts too, so the state is read at the last moment.
    () => (getBackend() === backend ? backend.getState() : null),
    backend.getViewer().id,
  );
}

/** A table that was online this recently opens again by itself. Later, the game master decides. */
const STILL_OPEN = 8 * 60 * 60 * 1_000;
const HEARTBEAT = 5 * 60 * 1_000;

/**
 * Opens a session that this device hosted a moment ago, for example before a reload. Resolves to false when it
 * was not online, or when that was long ago.
 */
export const reopen = (sessionId: string): Promise<boolean> =>
  inTurn(async () => {
    // Asked twice in a row, this window must not take the table away from itself.
    if (current?.table.id === sessionId && getBackend() === current.backend) return true;
    const table = await hostedTables.get(sessionId);
    if (!table || table.reach === 'nobody') return false;
    if (Date.now() - table.updatedAt > STILL_OPEN) return false;
    const verdict = await start(table, () => savedSession(sessionId));
    return verdict.ok;
  });

/** Straight from the disk, because the window that hosted it until now has only just saved it. */
async function savedSession(id: string): Promise<SessionState | null> {
  const record = await (await db()).get('docs', ['sessions', id]);
  return (record?.doc as SessionState | undefined) ?? null;
}

async function start(
  table: HostedTable,
  latest: () => SessionState | null | Promise<SessionState | null>,
  viewerId?: string,
  held?: Claim,
): Promise<Verdict> {
  let claimed: Claim | undefined;
  try {
    const keys = await deriveRoomKeys(table.code);
    const identity = keysOf(table);
    claimed = held ?? (await claim(`tabletop-host:${table.id}`, handOver));
    const state = await latest();
    if (!state) {
      claimed.release();
      return refuse('This game is no longer open.');
    }
    const buses = [
      ...(TabBus.supported ? [new TabBus()] : []),
      ...(table.reach === 'everyone' ? publicBuses() : []),
    ];
    const backend = new HostBackend(state, {
      exchange: new Exchange(buses, realClock),
      keys,
      identity,
      iceServers: iceServers(),
      files: assets,
      viewerId,
    });
    // Another session of this window may still be online.
    forget();
    const hosting: Hosting = {
      table,
      invite: inviteTo(table),
      backend,
      claim: claimed,
      stops: [],
    };
    current = hosting;
    setWindowVisit(null);
    setBackend(backend);
    assets.setRemote(backend.fetchFile);
    hosting.stops.push(
      () => assets.setRemote(null),
      // This window opened another session, or none.
      subscribeSession(() => {
        if (current === hosting && getBackend() !== backend) forget();
      }),
      whenPageCloses(() => backend.sayGoodbye('away')),
      whenNetworkChanges(() => backend.networkChanged()),
      shareOwnPacks(backend),
      followTablePacks(backend),
    );
    if (table.reach === 'everyone') stayOpen(hosting);
    update({ name: state.name, gameId: state.gameId });
    // This window throws the dice for everyone, so it needs the rules of the game.
    prepareDice(state.gameId).catch((error: unknown) =>
      console.error('The dice rules could not load', error),
    );
    return ALLOWED;
  } catch (error) {
    console.error('Could not open the table', error);
    claimed?.release();
    return refuse('The table could not be opened. Reload the page and try again.');
  }
}

/** For tables that others depend on: keeps the screen on, and remembers that the table is open. */
function stayOpen(hosting: Hosting): void {
  const beat = setInterval(() => update({}), HEARTBEAT);
  hosting.stops.push(keepAwake(), () => clearInterval(beat));
}

function update(change: Partial<HostedTable>): void {
  if (!current) return;
  current.table = { ...current.table, ...change, updatedAt: Date.now() };
  void hostedTables.put(current.table);
  const { table, backend, invite } = current;
  useOnline.setState({ host: { table, backend, invite } });
}

/* ---------------------------------------------------------------- stopping */

/** Lets go of everything around the backend. Whoever puts another backend in its place closes it. */
function detach(): Hosting | null {
  const old = current;
  current = null;
  for (const undo of old?.stops ?? []) undo();
  if (old) useOnline.setState({ host: null, inviting: false });
  return old;
}

/** The table is no longer open, and will not open by itself next time. */
function forget(): Hosting | null {
  const old = detach();
  if (!old) return null;
  old.claim.release();
  void hostedTables.put({ ...old.table, reach: 'nobody', updatedAt: Date.now() });
  return old;
}

/** Players sit at this device again, so that the game can go on without a connection. */
function seatEveryone(state: SessionState): SessionState {
  const participants = Object.fromEntries(
    Object.entries(state.participants).map(([id, person]) => [
      id,
      person.via === 'remote' ? { ...person, via: 'seat' as const, online: true } : person,
    ]),
  );
  return { ...state, participants, rev: state.rev + 1, updatedAt: Date.now() };
}

/** Sends everyone home and goes on alone. */
export const stopOnline = (): Promise<void> =>
  inTurn(async () => {
    const old = forget();
    if (!old) return;
    const { backend } = old;
    backend.sayGoodbye('closed');
    const next = new LocalBackend(seatEveryone(backend.getState()), {
      viewerId: backend.getViewer().id,
    });
    setBackend(next);
    // The host saves once more when it closes. Ours has to be the last word.
    await backend.flush();
    await next.flush();
  });

/** Another window of this browser opened the same session. It carries on from what is saved here. */
async function handOver(): Promise<void> {
  const old = detach();
  if (!old) return;
  const { backend, table } = old;
  backend.sayGoodbye('away');
  // The screen stays as it is until the person has read what happened, but nothing is saved from here on.
  setBackend(
    new LocalBackend(backend.getState(), { persist: false, viewerId: backend.getViewer().id }),
  );
  useOnline.setState({ farewell: { why: 'moved', table } });
  await backend.flush();
}

/** Makes a new code, for example because the old one went to the wrong people. Everyone has to join again. */
export const changeCode = (): Promise<Verdict> =>
  inTurn(async () => {
    const old = detach();
    if (!old) return refuse('This table is not open.');
    const { table, backend } = old;
    const viewerId = backend.getViewer().id;
    backend.sayGoodbye('closed');
    const verdict = await start(
      { ...table, code: createRoomCode() },
      () => backend.getState(),
      viewerId,
      old.claim,
    );
    if (!verdict.ok) setBackend(new LocalBackend(backend.getState(), { viewerId }));
    return verdict;
  });

/* ----------------------------------------------------------- second window */

/** Sends a window that was just opened to this table. A player's second window joins like a TV does. */
export async function showTableIn(target: Window): Promise<Verdict> {
  const { guest } = useOnline.getState();
  if (guest) {
    target.location.hash = invitePath(guest.visit, 'watch');
    return ALLOWED;
  }
  const verdict = await hostHere();
  if (!verdict.ok || !current) {
    target.close();
    return verdict.ok ? refuse('This table is not open.') : verdict;
  }
  target.location.hash = `${invitePath(current.invite, 'watch')}&here=1`;
  return ALLOWED;
}
