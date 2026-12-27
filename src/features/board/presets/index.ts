/** All ready boards, and how to find the one that fits a scene. */

import { randomSeed, seedFrom } from '@/core/random';
import { boardProfile } from '../model/games';
import type { Board } from '../model/types';
import { BLANKS, DEPTHS } from './depths';
import { NATURE } from './nature';
import { PLACES } from './places';
import { Sketch } from './sketch';
import type { Preset } from './types';

export type { Preset } from './types';
export { BLANKS };

/** The ready boards as they stand on the shelf. */
export const PRESET_GROUPS: readonly { id: string; label: string; presets: readonly Preset[] }[] = [
  { id: 'places', label: 'Towns and buildings', presets: PLACES },
  { id: 'nature', label: 'Out in the wild', presets: NATURE },
  { id: 'depths', label: 'Ruins and dungeons', presets: DEPTHS },
];

export const PRESETS: readonly Preset[] = PRESET_GROUPS.flatMap((group) => group.presets);

export function presetById(id: string): Preset | undefined {
  return PRESETS.find((one) => one.id === id) ?? BLANKS.find((one) => one.id === id);
}

/** Whether a ready board was made for this game. */
export const suits = (preset: Preset, gameId: string): boolean => !preset.games || preset.games.includes(gameId);

/** Draws a ready board. Without a seed it always looks the same; a random one moves the trees around. */
export function drawPreset(preset: Preset, gameId: string, seed: number | 'random' = seedFrom(preset.id)): Board {
  const number = seed === 'random' ? randomSeed() : seed;
  const profile = boardProfile(gameId);
  const sketch = new Sketch({
    name: preset.name,
    gameId,
    seed: number,
    width: preset.width,
    depth: preset.depth,
    fill: preset.fill,
    ambience: preset.ambience,
    grid: { kind: profile.grid, visible: profile.gridVisible, ...preset.grid },
    description: preset.summary,
    tags: preset.tags,
  });
  preset.draw(sketch);
  sketch.board.origin = { presetId: preset.id, seed: number };
  return sketch.board;
}
