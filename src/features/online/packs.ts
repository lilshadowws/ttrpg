import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { setTablePacks, type SavedPack } from '@/core/game';
import { sliceOf } from '@/core/session/engine';
import type { SessionBackend } from '@/core/session/types';
import { assets, collection, type AssetId } from '@/core/storage';
import type { SharedPack } from '@/core/sync/slices/room';
import type { Character } from '@/core/types/character';
import { validatePack } from '@/rules';
import type { ContentPack } from '@/rules/types';

/**
 * Homebrew and private rules content is saved on the device of whoever loaded it. While people share a table, their
 * packs travel along, so that everybody can read what a character can do. They are not added to anyone's library.
 */

/** No honest pack comes near this. */
const LARGEST = 12 * 1024 * 1024;

/** Creatures stay with the game master, so that nobody can look up what they are up against. */
function forPlayers(pack: SavedPack): ContentPack {
  const { format, version, id, name, gameId, author, collections, conditions, licence } = pack;
  return {
    format,
    version,
    id,
    name,
    gameId,
    ...(author !== undefined && { author }),
    collections,
    entities: [],
    ...(conditions && { conditions }),
    ...(licence && { licence }),
  };
}

function wrap(pack: ContentPack): Blob {
  const bytes = deflateSync(strToU8(JSON.stringify(pack)));
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
}

async function unwrap(blob: Blob | undefined): Promise<ContentPack | null> {
  if (!blob) return null;
  try {
    const bytes = inflateSync(new Uint8Array(await blob.arrayBuffer()), {
      out: new Uint8Array(LARGEST),
    });
    return validatePack(JSON.parse(strFromU8(bytes))).pack ?? null;
  } catch (error) {
    console.error('A pack from the table could not be read', error);
    return null;
  }
}

const packLibrary = () => collection<SavedPack>('packs');

async function ownPacks(gameId: string): Promise<SavedPack[]> {
  const all = await packLibrary().list();
  return all.filter((pack) => pack.gameId === gameId && pack.enabled !== false);
}

async function share(backend: SessionBackend, packs: readonly SavedPack[]): Promise<void> {
  const { id: byId, role } = backend.getViewer();
  for (const pack of packs) {
    const known = sliceOf(backend.getState(), 'room').packs[pack.id];
    if (known && known.byId !== byId && role !== 'gm') continue;
    const asset = await assets.put(wrap(forPlayers(pack)));
    if (known?.asset === asset) continue;
    const shared: SharedPack = { id: pack.id, name: pack.name, gameId: pack.gameId, asset, byId };
    await backend.dispatch({ type: 'room/sharePack', payload: { pack: shared } });
  }
}

/** The game master's packs for this game go to everyone, now and whenever they change. */
export function shareOwnPacks(backend: SessionBackend): () => void {
  const { gameId } = backend.getState();
  let stopped = false;
  let again = false;
  let busy = false;
  const run = async () => {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      do {
        again = false;
        const packs = await ownPacks(gameId);
        if (stopped) return;
        await share(backend, packs);
      } while (again);
    } catch (error) {
      console.error('Could not share the packs with the table', error);
    } finally {
      busy = false;
    }
  };
  void run();
  const stop = packLibrary().subscribe(() => void run());
  return () => {
    stopped = true;
    stop();
  };
}

/** Every text inside a piece of plain JSON. */
function textsIn(value: unknown, found = new Set<string>()): Set<string> {
  if (typeof value === 'string') found.add(value);
  else if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      found.add(key);
      textsIn(inner, found);
    }
  }
  return found;
}

/** A player brings only the packs that their character is made of. Call it before the character comes in. */
export async function sharePacksFor(backend: SessionBackend, character: Character): Promise<void> {
  const packs = await ownPacks(character.gameId);
  if (packs.length === 0) return;
  const used = textsIn([character.choices, character.sheet.inventory, character.sheet.ready]);
  await share(
    backend,
    packs.filter((pack) =>
      Object.values(pack.collections).some((options) => options.some((option) => used.has(option.id))),
    ),
  );
}

/**
 * Loads the packs that others brought to the table, and gives them to the rules while the table is open. `load` gets
 * the file. A player's device keeps it in memory only, because the pack belongs to somebody else.
 */
export function followTablePacks(
  backend: SessionBackend,
  load: (id: AssetId) => Promise<Blob | undefined> = assets.get,
): () => void {
  const loaded = new Map<AssetId, ContentPack | null>();
  let seen: unknown = null;
  let stopped = false;
  const look = () => {
    const { packs } = sliceOf(backend.getState(), 'room');
    if (packs === seen) return;
    seen = packs;
    const wanted = Object.values(packs).filter((pack) => pack.byId !== backend.getViewer().id);
    const show = () => {
      if (stopped || seen !== packs) return;
      setTablePacks(wanted.flatMap((pack) => loaded.get(pack.asset) ?? []));
    };
    show();
    for (const { asset } of wanted) {
      if (loaded.has(asset)) continue;
      loaded.set(asset, null);
      void load(asset)
        .then(unwrap)
        .then((pack) => {
          if (pack) loaded.set(asset, pack);
          else loaded.delete(asset);
          show();
        });
    }
  };
  look();
  const stop = backend.subscribe(look);
  return () => {
    stopped = true;
    stop();
    setTablePacks([]);
  };
}
