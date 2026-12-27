import { collection, getPref, setPref, type StoredDoc } from '@/core/storage';

/**
 * What this device remembers about online play. The keys in here are secrets of this device.
 * This file stays light, because the app asks it on every start. `newRecords.ts` makes new ones.
 */

/** A table that is or was hosted here. The id is the session's. */
export interface HostedTable extends StoredDoc {
  code: string;
  /** Secret key of the table, base64url. Players recognise the table by it. */
  secret: string;
  /**
   * Who can reach it when the session is open: nobody, windows of this browser, or everyone with the code.
   * It is remembered, so that a reload opens the table again and everyone comes back by themselves.
   */
  reach: 'nobody' | 'here' | 'everyone';
}

/** A seat at someone else's table. */
export interface Visit extends StoredDoc {
  code: string;
  /** Fingerprint of the table's key, once it is known. */
  host?: string;
  relay?: string;
  /** The session, once we were let in. */
  sessionId?: string;
  hostName?: string;
  /** This person's secret key at this table, base64url. The game master's device knows them by it. */
  secret: string;
  as: 'player' | 'spectator';
  /** What this person asked to be called. */
  person: Person;
  /** Their name and colour at the table, where the game master and the others have a say too. */
  seat?: Person;
  /** Only look in this browser. Used by the second window. */
  here?: boolean;
  /** `updatedAt` of each own character when it was last the same here and at the table. */
  synced?: Record<string, number>;
}

export interface Person {
  name: string;
  color: string;
}

export const seatedAs = (visit: Visit): Person => visit.seat ?? visit.person;

export const hostedTables = collection<HostedTable>('online.tables');
export const visits = collection<Visit>('online.visits');

/* -------------------------------------------------- who this person is */

const ME = 'online.me';

/** The name and colour this person used last. */
export function rememberedPerson(): Person {
  return getPref<Person>(ME, { name: '', color: '' });
}

export function rememberPerson(person: Person): void {
  setPref(ME, person);
}

/* ------------------------------------------------- which visit is this window's */

const THIS_WINDOW = 'ttrpg.visit';

/** Each window can sit at its own table, so this is remembered for the window and survives a reload. */
export function windowVisit(): string | null {
  try {
    return sessionStorage.getItem(THIS_WINDOW);
  } catch {
    return null;
  }
}

export function setWindowVisit(id: string | null): void {
  try {
    if (id) sessionStorage.setItem(THIS_WINDOW, id);
    else sessionStorage.removeItem(THIS_WINDOW);
  } catch {
    // Without it, a reload asks who you are again.
  }
}
