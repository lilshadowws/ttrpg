/**
 * STAND-IN until the rules thread pushes the real one. It has the names and colours of the games,
 * so that the shell works, and no rules data. Owner: rules research.
 */
import type { ContentPack, GameId, GameMeta, Licence, Ruleset } from './types';

const unknownLicence: Licence = { name: 'To be confirmed', url: '', attribution: '' };

const stub = (meta: Pick<GameMeta, 'id' | 'name' | 'tagline' | 'pitch' | 'coreDice' | 'theme'> & Partial<GameMeta>): GameMeta => ({
  tone: [],
  complexity: 3,
  players: { min: 2, max: 6, ideal: '3 to 5' },
  sessionLength: '3 to 4 hours',
  needsGameMaster: true,
  gameMasterTitle: 'Game Master',
  dice: ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'],
  levels: { min: 1, max: 10, label: 'Level' },
  coverage: 'mechanics-only',
  coverageNote: '',
  licence: unknownLicence,
  ...meta,
});

export const GAMES: GameMeta[] = [
  stub({
    id: 'daggerheart',
    name: 'Daggerheart',
    tagline: 'Hope and fear on every roll',
    pitch: 'Heroic fantasy where every roll moves the story, for better or worse.',
    coreDice: '2d12',
    theme: { primary: '#6d4bd8', secondary: '#f2b134', accent: '#e0567a', surface: '#1b1530', ink: '#f6f1ff' },
  }),
  stub({
    id: 'twilight-sword',
    name: 'Twilight Sword',
    tagline: 'A bright world at the edge of night',
    pitch: 'Classic video game adventure at the table: hearts, songs, swords and friends.',
    coreDice: 'd12',
    theme: { primary: '#1f8a8a', secondary: '#f4a259', accent: '#f25f5c', surface: '#0f2430', ink: '#eefaf7' },
  }),
  stub({
    id: 'dnd5e-2024',
    name: 'Fifth Edition (2024 rules)',
    tagline: 'The classic, freshly revised',
    pitch: 'The best known fantasy rules in the world, in their newest version.',
    coreDice: 'd20',
    theme: { primary: '#c8372d', secondary: '#e8b04a', accent: '#3a7ca5', surface: '#231512', ink: '#fff4ec' },
  }),
];

export function loadRuleset(gameId: GameId): Promise<Ruleset> {
  return Promise.reject(new Error(`The rules of "${gameId}" are not in the app yet`));
}

export function withPacks(ruleset: Ruleset, _packs: ContentPack[]): Ruleset {
  return ruleset;
}

export function validatePack(_json: unknown): { pack?: ContentPack; errors: string[] } {
  return { errors: ['Packs are not in the app yet'] };
}

export type * from './types';
