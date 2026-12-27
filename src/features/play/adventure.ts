import { dispatch, getSession, together, useSlice, type SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { addFoes, findBoards, putOnTable } from '@/features/board';
import type { Adventure, Ruleset, Scene } from '@/rules/types';

/** Where the table is in a ready adventure. Only the game master's device knows it. */
export interface Running {
  id: string;
  scene: string;
  done: string[];
  /** The board that was put on the table for a scene, by the id of the scene. */
  boards?: Record<string, string>;
}

const KEY = 'adventure';

const isRunning = (value: unknown): value is Running => typeof value === 'object' && value !== null && typeof (value as Running).id === 'string' && typeof (value as Running).scene === 'string';

export function useRunning(): Running | null {
  const value = useSlice('gm')?.extra[KEY];
  return isRunning(value) ? value : null;
}

const save = (running: Running | null) => dispatch({ type: 'gm/extra', payload: { key: KEY, value: running } });

/** Where every adventure begins. */
export const firstStep = (adventure: Adventure): Running => ({ id: adventure.id, scene: adventure.scenes[0]?.id ?? '', done: [] });

export const startAdventure = (adventure: Adventure) => void save(firstStep(adventure));

export const stopAdventure = () => void save(null);

/** Goes to another scene. The one before it counts as played. */
export function goToScene(running: Running, scene: string) {
  if (scene === running.scene) return;
  void save({ ...running, scene, done: [...new Set([...running.done, running.scene])].filter((id) => id !== scene) });
}

/**
 * Puts a fitting board on the table for a scene, with its foes where only the game master sees them. The second time
 * it brings back the same board, as it was left.
 */
export async function setTheScene(running: Running, scene: Scene, ruleset: Ruleset, heroes: number): Promise<string | null> {
  const encounter = sliceOf(getSession()!, 'encounter');
  const before = running.boards?.[scene.id];
  if (before && encounter.scenes[before]) {
    await dispatch({ type: 'encounter/showScene', payload: { id: before } });
    return encounter.scenes[before].name;
  }
  const [best] = await findBoards(ruleset.meta.id, scene.boardTags, 1);
  if (!best) return null;
  await together(async () => {
    const id = await putOnTable(best.make(), { ruleset });
    if (!id) return;
    if (scene.foes.length) await placeFoes(scene, ruleset, heroes);
    await save({ ...running, boards: { ...running.boards, [scene.id]: id } });
  });
  return best.name;
}

/** Everyone who stands in the way in this scene, hidden from the players at first. */
export const placeFoes = (scene: Scene, ruleset: Ruleset, heroes: number) =>
  addFoes(
    scene.foes.map((foe) => ({ entity: foe.entity, count: foeCount(foe, heroes) })),
    { hidden: true, ruleset },
  );

export const adventureOf = (ruleset: Ruleset, running: Running | null) => ruleset.adventures?.find((one) => one.id === running?.id);

/** How many of a foe a scene wants for this party. */
export function foeCount(foe: Scene['foes'][number], heroes: number): number {
  return Math.max(1, foe.count + (foe.perHero ? Math.round(heroes / foe.perHero) : 0));
}

export const heroCount = (session: SessionState) => Object.keys(sliceOf(session, 'characters')).length;

export const SCENE_KIND: Record<Scene['kind'], string> = { talk: 'Talk', explore: 'Explore', puzzle: 'Puzzle', fight: 'Fight', rest: 'Rest', ending: 'Ending' };
