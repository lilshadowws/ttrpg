import { db } from './db';

/** Hash of a file's content. Saved state holds this id, never the bytes. */
export type AssetId = string;

type Fetcher = (id: AssetId) => Promise<Blob | undefined>;

let remote: Fetcher | null = null;
const urls = new Map<AssetId, Promise<string | undefined>>();

/** SHA-256, or a 128-bit FNV-style hash on plain http where crypto.subtle is missing. */
async function hash(blob: Blob): Promise<AssetId> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return [...digest.slice(0, 20)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  const lanes = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  for (let i = 0; i < bytes.length; i++) {
    const lane = i & 3;
    lanes[lane] = Math.imul(lanes[lane] ^ bytes[i], 16777619 + lane * 2) >>> 0;
    lanes[(lane + 1) & 3] = (lanes[(lane + 1) & 3] + ((lanes[lane] << 5) | (lanes[lane] >>> 27))) >>> 0;
  }
  return `f${lanes.map((lane) => lane.toString(16).padStart(8, '0')).join('')}${bytes.length.toString(16)}`;
}

export const assets = {
  async put(blob: Blob): Promise<AssetId> {
    const id = await hash(blob);
    const database = await db();
    if (!(await database.getKey('assets', id))) {
      await database.put('assets', { id, blob, addedAt: Date.now() });
    }
    urls.delete(id);
    return id;
  },
  async get(id: AssetId): Promise<Blob | undefined> {
    const database = await db();
    const found = await database.get('assets', id);
    if (found) return found.blob;
    const blob = await remote?.(id);
    if (blob) await database.put('assets', { id, blob, addedAt: Date.now() });
    return blob;
  },
  async has(id: AssetId): Promise<boolean> {
    return Boolean(await (await db()).getKey('assets', id));
  },
  async remove(id: AssetId): Promise<void> {
    await (await db()).delete('assets', id);
    const url = await urls.get(id);
    if (url) URL.revokeObjectURL(url);
    urls.delete(id);
  },
  /** Asked when a file is not on this device. Online play sets it to fetch from the host. */
  setRemote(fetcher: Fetcher | null) {
    remote = fetcher;
  },
  /** An address for <img> or a texture. The same id always gives the same address. */
  url(id: AssetId): Promise<string | undefined> {
    let url = urls.get(id);
    if (!url) {
      url = assets.get(id).then((blob) => {
        if (!blob) {
          urls.delete(id);
          return undefined;
        }
        return URL.createObjectURL(blob);
      });
      urls.set(id, url);
    }
    return url;
  },
};

export type AssetStore = typeof assets;

export const putAsset = (blob: Blob): Promise<AssetId> => assets.put(blob);
