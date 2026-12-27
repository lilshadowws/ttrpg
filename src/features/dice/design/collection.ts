/** Which design each die of a throw gets. */
import type { RolledDie } from '@/core/dice/types';
import { dieShape, outcomesFor } from '../geometry/shapes';
import type { DieModel } from '../render/diceField';
import type { CollectionLook } from './clean';
import { brightness, contrast, fromHsl, hslOf, mix } from './color';
import type { DieDesign } from './types';

/** The dark twin of a design: turned to the other side of the colour wheel, with bright numbers. */
export function fearTwin(design: DieDesign): DieDesign {
  const turn = (hex: string, light: number, by = 0.42) => {
    const c = hslOf(hex);
    return fromHsl({ h: c.h + by, s: Math.min(1, c.s * 0.9 + 0.12), l: light });
  };
  const main = hslOf(design.colors[0]).l;
  const dark = main > 0.24;
  const colors: DieDesign['colors'] = dark
    ? [turn(design.colors[0], 0.1), turn(design.colors[1], 0.24), turn(design.colors[2], 0.62)]
    : [turn(design.colors[0], 0.82), turn(design.colors[1], 0.66), turn(design.colors[2], 0.35)];
  const ink = dark ? mix(turn(design.colors[2], 0.86), '#ffffff', 0.4) : '#1c1024';
  return { ...design, colors, ink, frameColor: dark ? colors[2] : design.frameColor, outline: design.outline ? (dark ? '#0a0610' : '#ffffff') : null };
}

/** The same dice in the colour of help or of trouble. */
function tinted(design: DieDesign, towards: string): DieDesign {
  const colors = design.colors.map((c, i) => mix(c, towards, [0.72, 0.5, 0.25][i])) as DieDesign['colors'];
  const ink = contrast(design.ink, colors[0]) >= 3 ? design.ink : brightness(colors[0]) > 0.3 ? '#14100c' : '#ffffff';
  return { ...design, colors, ink };
}

/** The design of one die: the look of the collection, then what is different for its size, then for the part it plays. */
export function designFor(look: CollectionLook, sides: number, role?: string): DieDesign {
  const size = look.slots[`d${sides}`];
  let design: DieDesign = size ? { ...look.design, ...size } : look.design;
  if (!role) return design;
  const part = look.slots[role];
  if (part) return { ...design, ...part };
  if (role === 'fear') design = fearTwin(design);
  else if (role === 'advantage' && look.slots.hope === undefined) design = tinted(design, '#2f9e63');
  else if (role === 'disadvantage') design = tinted(design, '#8d1f2a');
  return design;
}

/** One die as it lies on the tray. Several rolled dice can share it: the two halves of a percentile roll. */
export interface TrayDie {
  model: DieModel;
  /** What it lands on, 1 to the number of sides. */
  natural: number;
  /** The rolled dice it stands for. */
  dice: RolledDie[];
}

const modelCache = new WeakMap<CollectionLook, Map<string, DieModel>>();

function model(look: CollectionLook, sides: number, kind: DieModel['kind'], role?: string, faces?: readonly string[]): DieModel {
  let known = modelCache.get(look);
  if (!known) modelCache.set(look, (known = new Map()));
  const key = `${sides}|${kind}|${role ?? ''}|${faces?.join('\u0001') ?? ''}`;
  let found = known.get(key);
  if (!found) {
    // A Fate die is a cube with every sign on two faces, which is also how a d3 is made.
    const shape = dieShape(Math.max(2, sides), look.cuts[String(sides)]);
    found = { shape, kind, design: designFor(look, sides, role), ...(faces ? { faces } : {}) };
    known.set(key, found);
  }
  return found;
}

export function trayDie(look: CollectionLook, die: RolledDie): TrayDie {
  const kind = die.role === 'tens' ? 'tens' : die.role === 'ones' ? 'ones' : die.faces ? 'faces' : isFate(die) ? 'fate' : 'number';
  const role = die.role === 'tens' ? 'tens' : die.role;
  const natural = Math.min(die.sides, Math.max(1, die.natural ?? die.value));
  const made = model(look, die.sides, kind, role, die.faces);
  if (made.shape.outcomes.some((o) => o.value === natural)) return { model: made, natural, dice: [die] };
  // A rare size, such as d137, is a ball that does not have room for every number. The nearest one is printed over.
  const near = made.shape.outcomes[outcomesFor(made.shape, natural)[0]].value;
  const faces = Array.from({ length: die.sides }, (_, i) => String(i + 1 === near ? natural : i + 1));
  return { model: model(look, die.sides, 'faces', role, faces), natural: near, dice: [die] };
}

const isFate = (die: RolledDie) => die.sides === 3 && die.natural !== undefined && die.value === die.natural - 2;

/** The dice of a roll as bodies on the tray. */
export function trayDice(look: CollectionLook, dice: readonly RolledDie[]): TrayDie[] {
  const out: TrayDie[] = [];
  for (let i = 0; i < dice.length; i++) {
    const die = dice[i];
    const next = dice[i + 1];
    if (look.percentile === 'ball' && die.role === 'tens' && next?.role === 'ones') {
      const value = die.value + next.value;
      out.push({ model: model(look, 100, 'number'), natural: value === 0 ? 100 : value, dice: [die, next] });
      i++;
    } else out.push(trayDie(look, die));
  }
  return out;
}

/** A small tray of samples: one die of each size, for previews. */
export function sampleDice(look: CollectionLook, sizes: readonly number[] = [4, 6, 8, 10, 12, 20]): TrayDie[] {
  return sizes.map((sides) => ({ model: model(look, sides, 'number'), natural: sides, dice: [] }));
}
