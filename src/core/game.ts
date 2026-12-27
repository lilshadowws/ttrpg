import { use, useMemo, useSyncExternalStore } from 'react';
import { GAMES, loadRuleset, withPacks } from '@/rules';
import type { ContentPack, GameId, GameMeta, Ruleset } from '@/rules/types';
import { useCollection, usePref, type StoredDoc } from './storage';

/** The game everything is filtered by. The person picks it once and changes it in the top bar. */
export function useActiveGameId(): [GameId | null, (id: GameId | null) => void] {
  const [id, setId] = usePref<GameId | null>('game', null);
  return [id && GAMES.some((game) => game.id === id) ? id : null, setId];
}

export function gameMeta(id: GameId | null | undefined): GameMeta | undefined {
  return GAMES.find((game) => game.id === id);
}

/** Name, colours and wording of the chosen game. Small and instant. */
export function useActiveGame(): GameMeta | null {
  const [id] = useActiveGameId();
  return gameMeta(id) ?? null;
}

/** A saved homebrew pack. */
export type SavedPack = ContentPack & StoredDoc & { enabled?: boolean };

let tablePacks: readonly ContentPack[] = [];
const packListeners = new Set<() => void>();

/** Packs that came with the open online table. They count until the table closes, and are never saved. */
export function setTablePacks(packs: readonly ContentPack[]) {
  if (packs.length === 0 && tablePacks.length === 0) return;
  tablePacks = packs;
  for (const listener of [...packListeners]) listener();
}

function subscribeTablePacks(listener: () => void) {
  packListeners.add(listener);
  return () => {
    packListeners.delete(listener);
  };
}

/**
 * All rules and options of a game, with the person's own packs added, and those of the online table they sit at.
 * Suspends while the data loads, so put it under a <Suspense>.
 */
export function useRuleset(gameId: GameId): Ruleset {
  const base = use(loadRuleset(gameId));
  const packs = useCollection<SavedPack>('packs');
  const shared = useSyncExternalStore(subscribeTablePacks, () => tablePacks);
  return useMemo(() => {
    const mine = packs?.filter((pack) => pack.gameId === gameId && pack.enabled !== false) ?? [];
    const others = shared.filter(
      (pack) => pack.gameId === gameId && !mine.some((own) => own.id === pack.id),
    );
    return mine.length + others.length ? withPacks(base, [...mine, ...others]) : base;
  }, [base, packs, shared, gameId]);
}
