import { validatePack } from '@/rules';
import type { SavedPack } from './game';
import { collection } from './storage';

/** The person's homebrew and content packs. `useRuleset` adds the enabled ones to their game. */
export const packs = () => collection<SavedPack>('packs');

export type PackReading = { pack: SavedPack; notes: string[] } | { pack?: undefined; notes: string[] };

/** Reads a pack from JSON text. `notes` says in plain words what is wrong or was left out. */
export function readPack(text: string): PackReading {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { notes: ['This file is not complete. Save or download it again.'] };
  }
  const { pack, errors } = validatePack(json);
  if (!pack) return { notes: errors };
  const at = Date.now();
  return { pack: { ...pack, createdAt: at, updatedAt: at, enabled: true }, notes: errors };
}

/** "210 cards and options, 264 creatures" */
export function packContents(pack: SavedPack): string {
  const options = Object.values(pack.collections).reduce((sum, list) => sum + list.length, 0);
  const parts = [
    options && `${options} ${options === 1 ? 'option' : 'options'}`,
    pack.entities.length && `${pack.entities.length} ${pack.entities.length === 1 ? 'creature' : 'creatures'}`,
    pack.environments?.length && `${pack.environments.length} ${pack.environments.length === 1 ? 'place' : 'places'}`,
    pack.conditions?.length && `${pack.conditions.length} ${pack.conditions.length === 1 ? 'condition' : 'conditions'}`,
  ].filter(Boolean);
  return parts.join(', ') || 'Nothing yet';
}
