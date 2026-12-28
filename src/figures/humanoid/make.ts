import { sculpt, type SculptData } from '../sculpt';
import { loadBody } from './real/data';
import { type Fur, growFur } from './real/fur';
import { growStrands, isStrandy, type Strands } from './real/strands';
import { type Detail, humanoidRecipe, type Recipe } from './recipe';
import type { HumanoidLook } from './types';

export interface Built {
  data: SculptData;
  rest: Omit<Recipe, 'input'>;
  /** Hair, brows and beard as strands, on real heads. */
  strands?: Strands;
  /** Fur on furry skin and pelts. */
  fur?: Fur;
  /** Scales or feathers, for figures seen from close by. */
  plates?: Fur;
}

/** Makes everything that takes long. Runs in the worker, or here when there is none. */
export async function make(look: HumanoidLook, detail: Detail, solid: boolean): Promise<Built> {
  const body = await loadBody().catch(() => undefined);
  const strandy = body !== undefined && !solid && isStrandy(look);
  const { input, ...rest } = humanoidRecipe(look, detail, body, strandy, solid);
  const data = sculpt(input);
  const strands = strandy && !rest.covered ? growStrands(look, rest.frame, data, detail === 'preview') : undefined;
  const fur = solid ? undefined : growFur(data, rest.frame, look, detail === 'preview');
  // On the board scales and feathers are drawn by the skin itself.
  const coat = look.skin.texture === 'scales' || look.skin.texture === 'feathers' ? look.skin.texture : undefined;
  const plates = solid || !coat || detail !== 'preview' ? undefined : growFur(data, rest.frame, look, true, coat);
  return { data, rest, ...(strands ? { strands } : {}), ...(fur ? { fur } : {}), ...(plates ? { plates } : {}) };
}
