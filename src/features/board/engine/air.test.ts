import { describe, expect, it } from 'vitest';
import { applyPatch, createBoard } from '../model/board';
import { terrainCode, type TerrainId } from '../model/terrain';
import type { TimeOfDay, Weather } from '../model/types';
import { risers } from './air';
import { shaftsFor, skyFor } from './skies';

const board = (fill: TerrainId, time: TimeOfDay = 'day', weather: Weather = 'clear', width = 20) => createBoard({ gameId: 'freeform', width, depth: 20, fill, ambience: { time, weather } });
const flat = (cells: number) => ({ at: () => 0, liquid: new Float32Array(cells).fill(-Infinity) });
const kinds = (...args: Parameters<typeof board>) => new Set(risers(board(...args), flat(400), 900).map(({ kind }) => kind));

describe('what rises from the ground', () => {
  it('fits the ground and the time of day', () => {
    expect(kinds('lava')).toEqual(new Set(['ember', 'smoke']));
    expect(kinds('meadow')).toEqual(new Set(['pollen']));
    expect(kinds('meadow', 'night')).toEqual(new Set(['firefly']));
    expect(kinds('meadow', 'night', 'rain').size).toBe(0);
    expect(kinds('flagstone').size).toBe(0);
  });

  it('never goes over its limit, however large the board is', () => {
    const large = board('lava', 'day', 'clear', 96);
    const many = risers(large, flat(96 * 20), 300);
    expect(many.length).toBeLessThanOrEqual(300);
    expect(many.length).toBeGreaterThan(200);
    // Spread over the whole board, not only over its first rows.
    expect(Math.max(...many.map(({ z }) => z))).toBeGreaterThan(17);
  });

  it('rises from nothing where there is no ground', () => {
    const empty = applyPatch(board('lava'), { ground: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [i, terrainCode('void')])) } as never);
    expect(risers(empty, flat(400), 900)).toHaveLength(0);
  });
});

describe('the sky', () => {
  it('is not there underground, and has stars only at night', () => {
    expect(skyFor(board('rock', 'underground'), 'dungeon')).toBeNull();
    expect(skyFor(board('grass', 'night'), 'moonlight')?.stars).toBeGreaterThan(0.5);
    expect(skyFor(board('grass'), 'day')?.stars ?? 0).toBe(0);
  });
  it('is covered in bad weather', () => {
    expect(skyFor(board('grass', 'day', 'storm'), 'day')!.clouds).toBeGreaterThan(skyFor(board('grass'), 'day')!.clouds);
  });
  it('shows more light in the air when there is mist', () => {
    expect(shaftsFor(board('grass', 'day', 'mist'), 'day')!.strength).toBeGreaterThan(shaftsFor(board('grass'), 'day')!.strength);
    expect(shaftsFor(board('grass', 'day', 'rain'), 'day')).toBeNull();
  });
});
