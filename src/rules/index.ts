import type { ContentPack, GameId, Ruleset } from './types';
import { GAMES } from './games';

type Loader = () => Promise<{ default: (packs: ContentPack[]) => Ruleset }>;

/** One lazily loaded part of the app for each game. */
const LOADERS: Record<string, Loader> = {
  daggerheart: () => import('./daggerheart'),
  'twilight-sword': () => import('./twilight-sword'),
  'dnd5e-2024': () => import('./dnd5e/index-2024'),
  'dnd5e-2014': () => import('./dnd5e/index-2014'),
  cairn: () => import('./cairn'),
  'basic-fantasy': () => import('./basic-fantasy'),
  'dungeon-world': () => import('./dungeon-world'),
  freeform: () => import('./freeform'),
};

/**
 * Content that may not be published, such as the Daggerheart SRD, can be loaded on a private computer:
 * put the pack file into the folder private-packs/ (git ignores it). Only `npm run dev` picks it up. A build
 * leaves it out, so it can't end up on a public website, unless VITE_PRIVATE_PACKS=1 asks for it.
 */
const PRIVATE_PACKS: Record<string, () => Promise<ContentPack>> =
  import.meta.env.DEV || import.meta.env.VITE_PRIVATE_PACKS === '1'
    ? import.meta.glob<ContentPack>('/private-packs/*.pack.json', { import: 'default' })
    : {};

async function privatePacks(gameId: GameId): Promise<ContentPack[]> {
  const files = Object.entries(PRIVATE_PACKS).filter(([path]) => path.includes(`/${gameId}`));
  return Promise.all(files.map(([, load]) => load()));
}

const cache = new Map<GameId, Promise<Ruleset>>();

async function load(gameId: GameId): Promise<Ruleset> {
  const loader = LOADERS[gameId];
  if (loader) {
    const [module, packs] = await Promise.all([loader(), privatePacks(gameId)]);
    return module.default(packs);
  }
  // Games whose own rules are still being written play with the homebrew rules for now.
  if (GAMES.some((game) => game.id === gameId)) return (await import('./freeform')).standIn(gameId);
  throw new Error(`The rules of "${gameId}" are not in the app`);
}

/** All rules and data of a game. Always the same promise for the same game, so React can wait for it. */
export function loadRuleset(gameId: GameId): Promise<Ruleset> {
  const known = cache.get(gameId);
  if (known) return known;
  const loading = load(gameId);
  cache.set(gameId, loading);
  // A failed download may work the next time.
  loading.catch(() => cache.delete(gameId));
  return loading;
}

export { GAMES };
export { validatePack, withPacks } from './shared/packs';
export { referenceOf } from './shared/references';
export type * from './types';
