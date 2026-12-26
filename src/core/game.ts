import { use, useMemo } from 'react';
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

/**
 * All rules and options of a game, with the person's own packs added.
 * Suspends while the data loads, so put it under a <Suspense>.
 */
export function useRuleset(gameId: GameId): Ruleset {
  const base = use(loadRuleset(gameId));
  const packs = useCollection<SavedPack>('packs');
  return useMemo(() => {
    const mine = packs?.filter((pack) => pack.gameId === gameId && pack.enabled !== false) ?? [];
    return mine.length ? withPacks(base, [...mine]) : base;
  }, [base, packs, gameId]);
}
