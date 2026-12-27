import { strFromU8, strToU8, unzip, zip, type Zippable } from 'fflate';
import { collection, type CollectionKind, type StoredDoc } from './collection';
import { db, type DocRecord } from './db';

/** The ending of files this app saves: a zip with the records as JSON and the pictures next to them. */
export const BACKUP_EXTENSION = 'tabletop';

export interface RecordRef {
  kind: CollectionKind;
  id: string;
}

interface Manifest {
  format: 'tabletop-backup';
  version: 1;
  createdAt: number;
  docs: DocRecord[];
  assets: { id: string; type: string }[];
}

export interface Backup {
  createdAt: number;
  docs: (DocRecord & { doc: StoredDoc })[];
  assets: Map<string, Blob>;
}

/** What to do with a record that is already on this device. */
export type OnConflict = 'newest' | 'file' | 'keep';

/** No honest backup comes near this, and it protects from files that unpack to something enormous. */
const LARGEST_FILE = 80 * 1024 * 1024;
const LARGEST_TOTAL = 1024 * 1024 * 1024;

const SAFE_TYPE = /^(image|audio|video|font|model)\/[\w.+-]+$/;
const ASSET_FOLDER = 'pictures/';

/** Every text inside a record, however deep. Pictures are referred to by their id. */
function* texts(value: unknown): Generator<string> {
  if (typeof value === 'string') yield value;
  else if (Array.isArray(value)) for (const entry of value) yield* texts(entry);
  else if (value && typeof value === 'object') for (const entry of Object.values(value)) yield* texts(entry);
}

/** Packs records and the pictures they use into one file. Without `refs` it takes everything on this device. */
export async function writeBackup(refs?: readonly RecordRef[]): Promise<Blob> {
  const database = await db();
  const docs = refs
    ? (await Promise.all(refs.map(({ kind, id }) => database.get('docs', [kind, id])))).filter((record) => record !== undefined)
    : await database.getAll('docs');
  const known = new Set(await database.getAllKeys('assets'));
  const used = new Set<string>();
  for (const { doc } of docs) for (const text of texts(doc)) if (known.has(text)) used.add(text);

  const files: Zippable = {};
  const manifest: Manifest = { format: 'tabletop-backup', version: 1, createdAt: Date.now(), docs, assets: [] };
  for (const id of used) {
    const asset = await database.get('assets', id);
    if (!asset) continue;
    manifest.assets.push({ id, type: asset.blob.type });
    // Pictures are compressed already.
    files[ASSET_FOLDER + id] = [new Uint8Array(await asset.blob.arrayBuffer()), { level: 0 }];
  }
  files['backup.json'] = [strToU8(JSON.stringify(manifest)), { level: 6 }];
  const bytes = await new Promise<Uint8Array>((resolve, reject) => zip(files, (error, data) => (error ? reject(error) : resolve(data))));
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

export async function looksLikeBackup(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 3 && head[3] === 4;
}

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

/** Reads a file and checks it. Throws an Error with a message for the person when it can't be used. */
export async function readBackup(file: Blob): Promise<Backup> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let total = 0;
  const files = await new Promise<Record<string, Uint8Array>>((resolve, reject) =>
    unzip(
      bytes,
      {
        filter: (entry) => {
          total += entry.originalSize;
          return entry.originalSize <= LARGEST_FILE && total <= LARGEST_TOTAL;
        },
      },
      (error, data) => (error ? reject(new Error('This file is damaged and can’t be opened.')) : resolve(data)),
    ),
  );
  const raw = files['backup.json'];
  if (!raw) throw new Error('This file was not saved by this app.');
  let manifest: Partial<Manifest>;
  try {
    manifest = JSON.parse(strFromU8(raw), (key, value: unknown) => (UNSAFE.has(key) ? undefined : value)) as Partial<Manifest>;
  } catch {
    throw new Error('This file is damaged and can’t be opened.');
  }
  if (manifest.format !== 'tabletop-backup') throw new Error('This file was not saved by this app.');
  if (manifest.version !== 1) throw new Error('This file comes from a newer version of the app. Load the page again and try once more.');

  const docs = (Array.isArray(manifest.docs) ? manifest.docs : []).flatMap((record) => {
    const doc = record?.doc as Partial<StoredDoc> | undefined;
    if (typeof record?.kind !== 'string' || typeof record.id !== 'string' || !doc || typeof doc !== 'object' || doc.id !== record.id) return [];
    const at = Date.now();
    return [
      {
        kind: record.kind,
        id: record.id,
        doc: {
          ...doc,
          id: record.id,
          name: typeof doc.name === 'string' ? doc.name : 'Without a name',
          createdAt: typeof doc.createdAt === 'number' ? doc.createdAt : at,
          updatedAt: typeof doc.updatedAt === 'number' ? doc.updatedAt : at,
        },
      },
    ];
  });
  const assets = new Map<string, Blob>();
  for (const entry of Array.isArray(manifest.assets) ? manifest.assets : []) {
    if (typeof entry?.id !== 'string') continue;
    const content = files[ASSET_FOLDER + entry.id];
    const type = typeof entry.type === 'string' && SAFE_TYPE.test(entry.type) ? entry.type : 'application/octet-stream';
    if (content) assets.set(entry.id, new Blob([content as Uint8Array<ArrayBuffer>], { type }));
  }
  return { createdAt: typeof manifest.createdAt === 'number' ? manifest.createdAt : 0, docs, assets };
}

/** Which records of a backup are on this device already, and which side is newer. */
export async function compareBackup(backup: Backup): Promise<{ added: number; newer: number; older: number; same: number }> {
  const counts = { added: 0, newer: 0, older: 0, same: 0 };
  for (const { kind, id, doc } of backup.docs) {
    const mine = await collection(kind).get(id);
    if (!mine) counts.added++;
    else if (doc.updatedAt > mine.updatedAt) counts.newer++;
    else if (doc.updatedAt < mine.updatedAt) counts.older++;
    else counts.same++;
  }
  return counts;
}

/** Saves the records of a backup on this device. Returns how many were written. */
export async function restoreBackup(backup: Backup, onConflict: OnConflict = 'newest'): Promise<number> {
  const database = await db();
  // Pictures first, so that no record ever points to a missing one.
  for (const [id, blob] of backup.assets) {
    if (!(await database.getKey('assets', id))) await database.put('assets', { id, blob, addedAt: Date.now() });
  }
  let written = 0;
  for (const { kind, id, doc } of backup.docs) {
    const store = collection(kind);
    const mine = await store.get(id);
    if (mine && (onConflict === 'keep' || (onConflict === 'newest' && mine.updatedAt >= doc.updatedAt))) continue;
    await store.put(doc);
    written++;
  }
  return written;
}

/** Deletes pictures that no saved record uses any more. Returns how many bytes became free. */
export async function removeUnusedPictures(): Promise<number> {
  const database = await db();
  const used = new Set<string>();
  for (const { doc } of await database.getAll('docs')) for (const text of texts(doc)) used.add(text);
  let freed = 0;
  // A picture that was added a moment ago may belong to something that is not saved yet.
  const recent = Date.now() - 60 * 60 * 1000;
  for (const asset of await database.getAll('assets')) {
    if (used.has(asset.id) || asset.addedAt > recent) continue;
    freed += asset.blob.size;
    await database.delete('assets', asset.id);
  }
  return freed;
}

/** Removes every saved record and picture from this device. */
export async function eraseEverything(): Promise<void> {
  const database = await db();
  await Promise.all([database.clear('docs'), database.clear('assets')]);
}
