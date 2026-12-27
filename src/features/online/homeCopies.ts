import { sliceOf } from '@/core/session/engine';
import { assets, collection } from '@/core/storage';
import type { ClientBackend } from '@/core/sync/client';
import type { Character } from '@/core/types/character';

/**
 * A player's character lives in their own library and is copied to the table. While they play, what happens at the
 * table is copied back, so wounds and treasure are still there when they are home. When the character was changed at
 * home in the meantime, for example for a new level, the person decides which version counts. A character that the
 * game master prepared for them comes home too, once: whoever deletes it from their library does not get it again.
 *
 * Clocks of different devices can't be compared, so this remembers which version both sides had in common.
 */
export interface HomeCopies {
  /** The version from home goes to the table. */
  bring(id: string): Promise<void>;
  /** The version at the table replaces the one at home. */
  keepTable(id: string): Promise<void>;
  /** Saves at once what has not been saved yet. */
  flush(): Promise<void>;
  stop(): void;
}

export interface SyncMemory {
  read(): Record<string, number>;
  write(synced: Record<string, number>): void;
}

const DELAY = 1_200;

export function keepHomeCopies(
  backend: ClientBackend,
  memory: SyncMemory,
  onChangedAtHome: (characters: Character[]) => void,
): HomeCopies {
  const library = collection<Character>('characters');
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> = Promise.resolve();
  let last: unknown = null;
  let stopped = false;

  const mine = () => {
    const { id } = backend.getViewer();
    return Object.values(sliceOf(backend.getConfirmed(), 'characters'))
      .filter((entry) => entry.ownerId === id)
      .map((entry) => entry.character);
  };
  const agree = (character: Character) => {
    if (memory.read()[character.id] === character.updatedAt) return;
    memory.write({ ...memory.read(), [character.id]: character.updatedAt });
  };

  const takeHome = async (character: Character) => {
    await library.put(character);
    agree(character);
    // Its picture may only be on the game master's device. Asking for it once keeps it here.
    if (character.portrait) void assets.get(character.portrait).catch(() => undefined);
  };

  const compare = async () => {
    const changed: Character[] = [];
    for (const atTable of mine()) {
      const atHome = await library.get(atTable.id);
      const common = memory.read()[atTable.id];
      if (!atHome) {
        if (common === undefined) await takeHome(atTable);
      } else if (atHome.updatedAt === atTable.updatedAt) agree(atTable);
      else if (common === atHome.updatedAt) await takeHome(atTable);
      else changed.push(atHome);
    }
    if (!stopped) onChangedAtHome(changed);
  };
  const run = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    running = running
      .then(compare)
      .catch((error: unknown) => console.error('Could not save your character at home', error));
    return running;
  };
  const soon = () => {
    if (!stopped) timer ??= setTimeout(() => void run(), DELAY);
  };

  const stopTable = backend.subscribe(() => {
    const now = sliceOf(backend.getConfirmed(), 'characters');
    if (now === last) return;
    last = now;
    soon();
  });
  const stopLibrary = library.subscribe(soon);
  void run();

  return {
    async bring(id) {
      const atHome = await library.get(id);
      if (!atHome) return;
      const { id: ownerId } = backend.getViewer();
      const verdict = await backend.dispatch({
        type: 'characters/add',
        payload: { character: atHome, ownerId },
      });
      if (verdict.ok) agree(atHome);
      await run();
    },
    async keepTable(id) {
      const atTable = mine().find((character) => character.id === id);
      if (!atTable) return;
      await takeHome(atTable);
      await run();
    },
    flush: () => (timer ? run() : running),
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      stopTable();
      stopLibrary();
    },
  };
}
