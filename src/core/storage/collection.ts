import { db } from './db';

/** The fields every saved record has. Add your own fields next to them. */
export interface StoredDoc {
  id: string;
  name: string;
  /** The game this belongs to. Left out for things that suit every game, such as a dice tray. */
  gameId?: string;
  createdAt: number;
  updatedAt: number;
}

/** The collections in use. A new kind needs no setup, but list it here so nobody reuses the name. */
export type CollectionKind =
  | 'characters'
  | 'boards'
  | 'sessions'
  | 'packs'
  | 'dice.dies'
  | 'dice.collections'
  | 'dice.trays'
  | 'dice.macros'
  | 'dice.log'
  | (string & {});

export interface Collection<T extends StoredDoc> {
  readonly kind: CollectionKind;
  /** All records, last changed first. */
  list(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  /** Saves a record as it is. Use `save` to also set updatedAt. */
  put(doc: T): Promise<T>;
  /** Saves a record and sets updatedAt to now. */
  save(doc: T): Promise<T>;
  remove(id: string): Promise<void>;
  /** Called after every change, also when another window made it. */
  subscribe(listener: () => void): () => void;
  /** What is in memory now, or undefined while the first load is running. Stable until a change. */
  snapshot(): readonly T[] | undefined;
}

type Channel = { postMessage(message: unknown): void; onmessage: ((event: MessageEvent) => void) | null };

interface ChangeMessage {
  kind: string;
  id: string;
}

const collections = new Map<string, CollectionImpl<StoredDoc>>();

const channel: Channel | null =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('ttrpg.docs');
if (channel) {
  channel.onmessage = (event: MessageEvent<ChangeMessage>) => {
    void collections.get(event.data.kind)?.refresh(event.data.id);
  };
}

class CollectionImpl<T extends StoredDoc> implements Collection<T> {
  readonly kind: string;
  private items = new Map<string, T>();
  private sorted: readonly T[] | undefined;
  private loading: Promise<void> | null = null;
  private listeners = new Set<() => void>();

  constructor(kind: string) {
    this.kind = kind;
  }

  private load(): Promise<void> {
    this.loading ??= (async () => {
      const database = await db();
      const records = await database.getAllFromIndex('docs', 'kind', this.kind);
      for (const record of records) {
        // A record saved while the first load was running is newer than the one on disk.
        if (!this.items.has(record.id)) this.items.set(record.id, record.doc as T);
      }
      this.changed();
    })().catch((error: unknown) => {
      this.loading = null;
      throw error;
    });
    return this.loading;
  }

  private changed() {
    this.sorted = [...this.items.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    for (const listener of [...this.listeners]) listener();
  }

  /** Reads one record again after another window changed it. */
  async refresh(id: string) {
    if (!this.loading) return;
    await this.loading;
    const record = await (await db()).get('docs', [this.kind, id]);
    if (record) this.items.set(id, record.doc as T);
    else this.items.delete(id);
    this.changed();
  }

  async list() {
    await this.load();
    return [...(this.sorted ?? [])];
  }

  async get(id: string) {
    await this.load();
    return this.items.get(id);
  }

  async put(doc: T) {
    if (!doc.id) throw new Error(`A record in "${this.kind}" needs an id`);
    await this.load();
    await (await db()).put('docs', { kind: this.kind, id: doc.id, doc });
    this.items.set(doc.id, doc);
    this.changed();
    channel?.postMessage({ kind: this.kind, id: doc.id } satisfies ChangeMessage);
    return doc;
  }

  save(doc: T) {
    return this.put({ ...doc, updatedAt: Date.now() });
  }

  async remove(id: string) {
    await this.load();
    await (await db()).delete('docs', [this.kind, id]);
    this.items.delete(id);
    this.changed();
    channel?.postMessage({ kind: this.kind, id } satisfies ChangeMessage);
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot() {
    if (!this.loading) void this.load().catch((error: unknown) => console.error(`Could not load ${this.kind}`, error));
    return this.sorted;
  }
}

/** The store for one kind of record: `collection<Character>('characters')`. */
export function collection<T extends StoredDoc>(kind: CollectionKind): Collection<T> {
  let found = collections.get(kind);
  if (!found) {
    found = new CollectionImpl<StoredDoc>(kind);
    collections.set(kind, found);
  }
  return found as unknown as Collection<T>;
}
