import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface DocRecord {
  kind: string;
  id: string;
  doc: unknown;
}

interface TableDb extends DBSchema {
  /** Every saved record: characters, boards, dice sets, sessions, packs. */
  docs: { key: [string, string]; value: DocRecord; indexes: { kind: string } };
  /** Pictures and other files, keyed by a hash of their content. */
  assets: { key: string; value: { id: string; blob: Blob; addedAt: number } };
}

const NAME = 'ttrpg';
const VERSION = 1;

let opening: Promise<IDBPDatabase<TableDb>> | null = null;

export function db(): Promise<IDBPDatabase<TableDb>> {
  opening ??= openDB<TableDb>(NAME, VERSION, {
    upgrade(database) {
      const docs = database.createObjectStore('docs', { keyPath: ['kind', 'id'] });
      docs.createIndex('kind', 'kind');
      database.createObjectStore('assets', { keyPath: 'id' });
    },
    blocking(_current, _blocked, event) {
      // Another window wants to upgrade the database: step aside so that it can.
      (event.target as IDBDatabase | null)?.close();
      opening = null;
    },
    terminated() {
      opening = null;
    },
  }).catch((error: unknown) => {
    opening = null;
    throw error;
  });
  return opening;
}
