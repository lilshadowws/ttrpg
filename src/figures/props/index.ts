/** Every prop on a board, built from rules and a seed. One model serves all copies of the same kind and version. */

import { modelOf, type Kit, type Model } from './kit';
import { camp } from './camp';
import { containers } from './containers';
import { dungeon } from './dungeon';
import { furniture } from './furniture';
import { light } from './light';
import { magic, treasure } from './magic';
import { nature } from './nature';
import { nautical, remains, traps } from './perils';
import { graves, sacred } from './sacred';
import { structures } from './structures';
import { town } from './town';

export type { Flame, Kit, Model, Part } from './kit';
export { propMaterial, type PropMaterial } from './materials';

export interface PropModel {
  /** How many different ones there are. Default 1. */
  versions?: number;
  /** Darkens the foot up to this height. Default 0.4. */
  shadeTo?: number;
  draw: (k: Kit) => void;
}

const MODELS: Record<string, PropModel> = { ...nature, ...furniture, ...containers, ...light, ...town, ...dungeon, ...camp, ...structures, ...sacred, ...graves, ...magic, ...treasure, ...traps, ...nautical, ...remains };

const FALLBACK: PropModel = {
  draw: (k) => k.box('plank', 0.55, 0.5, 0.55, 0, 0, 0),
};

export const hasPropModel = (kind: string) => kind in MODELS;

/** Models look alike for the same kind, version and state, so they are made once. */
export function propModel(kind: string, seed: number, state?: string): { key: string; model: Model } {
  const def = MODELS[kind] ?? FALLBACK;
  const versions = def.versions ?? 1;
  const version = versions > 1 ? Math.abs(Math.floor(seed)) % versions : 0;
  const key = `prop|${kind}|${version}|${state ?? ''}`;
  return { key, model: modelOf(key, version * 131 + 7, def.draw, { state, shadeTo: def.shadeTo ?? 0.4 }) };
}
