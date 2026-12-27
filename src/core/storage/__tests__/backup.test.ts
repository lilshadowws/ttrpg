// @vitest-environment node
// jsdom has a Blob of its own that can not be saved in the test database.
import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { collection, putAsset, assets } from '..';
import { compareBackup, eraseEverything, looksLikeBackup, readBackup, removeUnusedPictures, restoreBackup, writeBackup } from '../backup';
import { db } from '../db';

const doc = (id: string, updatedAt: number, extra: Record<string, unknown> = {}) => ({ id, name: `Name of ${id}`, createdAt: 1, updatedAt, ...extra });

async function wipe() {
  for (const kind of ['characters', 'boards']) for (const one of await collection(kind).list()) await collection(kind).remove(one.id);
  await eraseEverything();
}

describe('backup', () => {
  beforeEach(wipe);

  it('brings records and the pictures they use back', async () => {
    const picture = await putAsset(new Blob(['portrait'], { type: 'image/png' }));
    await putAsset(new Blob(['nobody uses this'], { type: 'image/png' }));
    await collection('characters').put(doc('mira', 5, { look: { portraits: [{ asset: picture }] } }));
    await collection('boards').put(doc('crypt', 6));
    const file = await writeBackup();
    expect(await looksLikeBackup(file)).toBe(true);
    await wipe();
    expect(await collection('characters').list()).toHaveLength(0);

    const backup = await readBackup(file);
    expect(backup.docs.map((record) => record.id).sort()).toEqual(['crypt', 'mira']);
    expect([...backup.assets.keys()]).toEqual([picture]);
    expect(await compareBackup(backup)).toEqual({ added: 2, newer: 0, older: 0, same: 0 });
    expect(await restoreBackup(backup)).toBe(2);
    expect(await collection('characters').get('mira')).toMatchObject({ name: 'Name of mira', updatedAt: 5 });
    expect(await (await assets.get(picture))!.text()).toBe('portrait');
  });

  it('packs only what was asked for', async () => {
    await collection('characters').put(doc('mira', 5));
    await collection('characters').put(doc('tobin', 5));
    const backup = await readBackup(await writeBackup([{ kind: 'characters', id: 'tobin' }]));
    expect(backup.docs.map((record) => record.id)).toEqual(['tobin']);
  });

  it('keeps the newer version unless told otherwise', async () => {
    await collection('characters').put(doc('mira', 5, { level: 1 }));
    await collection('boards').put(doc('crypt', 5, { size: 1 }));
    const backup = await readBackup(await writeBackup());
    await collection('characters').put(doc('mira', 9, { level: 2 }));
    await collection('boards').put(doc('crypt', 2, { size: 2 }));
    expect(await compareBackup(backup)).toEqual({ added: 0, newer: 1, older: 1, same: 0 });

    expect(await restoreBackup(backup, 'keep')).toBe(0);
    expect(await restoreBackup(backup, 'newest')).toBe(1);
    expect(await collection('characters').get('mira')).toMatchObject({ level: 2 });
    expect(await collection('boards').get('crypt')).toMatchObject({ size: 1 });
    expect(await restoreBackup(backup, 'file')).toBe(2);
    expect(await collection('characters').get('mira')).toMatchObject({ level: 1 });
  });

  it('refuses files that are not from the app', async () => {
    await expect(readBackup(new Blob(['hello']))).rejects.toThrow(/damaged/);
    await expect(readBackup(new Blob([zipSync({ 'notes.txt': strToU8('hi') }) as Uint8Array<ArrayBuffer>]))).rejects.toThrow(/not saved by this app/);
    const future = zipSync({ 'backup.json': strToU8(JSON.stringify({ format: 'tabletop-backup', version: 7, docs: [] })) });
    await expect(readBackup(new Blob([future as Uint8Array<ArrayBuffer>]))).rejects.toThrow(/newer version/);
    const odd = zipSync({
      'backup.json': strToU8('{"format":"tabletop-backup","version":1,"docs":[{"kind":"characters","id":"a","doc":{"id":"b"}},{"kind":"characters","id":"c","doc":{"id":"c","__proto__":{"bad":1}}},null]}'),
    });
    const read = await readBackup(new Blob([odd as Uint8Array<ArrayBuffer>]));
    expect(read.docs.map((record) => record.id)).toEqual(['c']);
    expect(read.docs[0]!.doc).not.toHaveProperty('bad');
  });

  it('clears out pictures that nothing uses, but not fresh ones', async () => {
    const used = await putAsset(new Blob(['used']));
    const old = await putAsset(new Blob(['old and forgotten']));
    const fresh = await putAsset(new Blob(['fresh']));
    await collection('characters').put(doc('mira', 5, { portrait: used }));
    const database = await db();
    for (const id of [used, old]) await database.put('assets', { ...(await database.get('assets', id))!, addedAt: 0 });
    await removeUnusedPictures();
    expect(await assets.has(used)).toBe(true);
    expect(await assets.has(old)).toBe(false);
    expect(await assets.has(fresh)).toBe(true);
  });
});
