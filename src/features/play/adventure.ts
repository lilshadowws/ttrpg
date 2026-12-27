import { dispatch, useSlice, type SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { Adventure, Ruleset, Scene } from '@/rules/types';

/** Where the table is in a ready adventure. Only the game master's device knows it. */
export interface Running {
  id: string;
  scene: string;
  done: string[];
}

const KEY = 'adventure';

const isRunning = (value: unknown): value is Running => typeof value === 'object' && value !== null && typeof (value as Running).id === 'string' && typeof (value as Running).scene === 'string';

export function useRunning(): Running | null {
  const value = useSlice('gm')?.extra[KEY];
  return isRunning(value) ? value : null;
}

const save = (running: Running | null) => void dispatch({ type: 'gm/extra', payload: { key: KEY, value: running } });

/** Where every adventure begins. */
export const firstStep = (adventure: Adventure): Running => ({ id: adventure.id, scene: adventure.scenes[0]?.id ?? '', done: [] });

export const startAdventure = (adventure: Adventure) => save(firstStep(adventure));

export const stopAdventure = () => save(null);

/** Goes to another scene. The one before it counts as played. */
export function goToScene(running: Running, scene: string) {
  if (scene === running.scene) return;
  save({ ...running, scene, done: [...new Set([...running.done, running.scene])].filter((id) => id !== scene) });
}

export const adventureOf = (ruleset: Ruleset, running: Running | null) => ruleset.adventures?.find((one) => one.id === running?.id);

/** How many of a foe a scene wants for this party. */
export function foeCount(foe: Scene['foes'][number], heroes: number): number {
  return Math.max(1, foe.count + (foe.perHero ? Math.round(heroes / foe.perHero) : 0));
}

export const heroCount = (session: SessionState) => Object.keys(sliceOf(session, 'characters')).length;

export const SCENE_KIND: Record<Scene['kind'], string> = { talk: 'Talk', explore: 'Explore', puzzle: 'Puzzle', fight: 'Fight', rest: 'Rest', ending: 'Ending' };
