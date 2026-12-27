import type { ModelHint } from '@/rules/types';
import type { SculptInput, Texture } from '../sculpt';
import { centaur, hoofed, quadruped } from './beasts';
import { crab, insect, serpent, spider, worm } from './crawlers';
import { Model, type Motion, type Graft } from './model';
import { avian, dinosaur, dragon } from './reptiles';
import { aquatic, tentacled } from './sea';
import { construct, cube, elemental, ooze, orbs, plant, thing, tree } from './shapes';
import { type Brief, brief } from './words';

export interface Rest {
  motion: Motion;
  grafts: Graft[];
  /** Height and footprint in the units the model was sculpted in. */
  footprint: number;
  /** 1 divided by this is the height of the creature. */
  size: number;
}

const MAKE: Record<string, [(m: Model, b: Brief) => void, Texture]> = {
  quadruped: [quadruped, 'fur'],
  hoofed: [hoofed, 'fur'],
  centaur: [centaur, 'fur'],
  dragon: [dragon, 'scales'],
  dinosaur: [dinosaur, 'scales'],
  avian: [avian, 'feathers'],
  serpent: [serpent, 'scales'],
  worm: [worm, 'leather'],
  spider: [spider, 'fur'],
  crab: [crab, 'none'],
  insect: [insect, 'none'],
  aquatic: [aquatic, 'none'],
  tentacled: [tentacled, 'slime'],
  ooze: [ooze, 'slime'],
  cube: [cube, 'slime'],
  orb: [orbs, 'none'],
  plant: [plant, 'bark'],
  tree: [tree, 'bark'],
  elemental: [elemental, 'none'],
  construct: [construct, 'stone'],
  object: [thing, 'wood'],
};
export const sculpted = (archetype: string) => archetype in MAKE;

/** Shapes for every archetype that is not a person or a swarm. `cells` is how many grid cells make up its height. */
export function creatureRecipe(hint: ModelHint, id: string, cells: number, fine: boolean): { input: SculptInput; rest: Rest } {
  const [make, usual] = MAKE[hint.archetype] ?? MAKE.quadruped;
  const b = brief(hint, id, fine, usual);
  const m = new Model();
  make(m, b);
  // Fur and scales keep their size, so a dragon has finer scales for its bulk than a lizard.
  const size = Math.max(1.3, Math.min(3, 1.3 * (hint.heightFeet / 5) ** 0.5));
  // Long creatures get coarser cells, or a dragon would cost as much as a whole village.
  const lo = [0, 0, 0];
  const hi = [0, 0, 0];
  for (const { at } of m.bones) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], at[i]);
    hi[i] = Math.max(hi[i], at[i]);
  }
  const longest = Math.max(1, ...hi.map((v, i) => v - lo[i]));
  return { input: m.finish(size, (size * Math.max(1, longest / 1.45)) / cells), rest: { motion: m.motion, grafts: m.grafts, footprint: m.footprint || 0.4, size } };
}
