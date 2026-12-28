import { seeded } from '@/core/random';
import { clamp } from '../frame';
import type { HumanoidLook } from '../types';
import type { Weights } from './data';

/** 0 is a masculine body, 1 a feminine one. The creator's sliders for chest and hips decide. */
export function feminine(look: HumanoidLook): number {
  const { chest, hips, shoulders } = look.body;
  if (chest < 0.04) return clamp(0.12 + hips * 0.12);
  return clamp(0.62 + chest * 0.5 + hips * 0.12 - shoulders * 0.1);
}

/** Shapes that make one people differ from another, on top of what the sliders say. */
const PEOPLE: [test: RegExp, shapes: Weights][] = [
  [/elf|drow|fey|eladrin|aasimar|faerie/, { 'cheek-bones-incr': 0.55, 'head-triangular': 0.3, 'chin-width-decr': 0.35, 'eye-corner2-up': 0.5, 'nose-scale-horiz-decr': 0.4, 'nose-point-up': 0.2, 'cheek-inner-decr': 0.35 }],
  [/dwarf/, { 'head-square': 0.45, 'nose-scale-horiz-incr': 0.6, 'nose-volume-incr': 0.5, 'forehead-trans-forward': 0.35, 'chin-width-incr': 0.5, 'eyebrows-trans-down': 0.4, 'cheek-volume-incr': 0.3 }],
  [/orc/, { 'chin-prognathism-incr': 0.75, 'chin-width-incr': 0.7, 'nose-flaring-incr': 0.7, 'nose-scale-horiz-incr': 0.6, 'nose-point-up': 0.6, 'eyebrows-trans-down': 0.6, 'forehead-trans-backward': 0.6, 'forehead-nubian-decr': 0.5, 'head-square': 0.4, 'mouth-lowerlip-volume-incr': 0.4, 'mouth-scale-horiz-incr': 0.5 }],
  [/goblin|kobold/, { 'nose-scale-depth-incr': 0.8, 'nose-hump-incr': 0.5, 'nose-point-down': 0.6, 'chin-prominent-incr': 0.6, 'head-triangular': 0.6, 'eye-scale-incr': 0.6, 'mouth-scale-horiz-incr': 0.7, 'cheek-inner-decr': 0.5 }],
  [/gnome/, { 'nose-volume-incr': 0.7, 'nose-scale-horiz-incr': 0.4, 'eye-scale-incr': 0.35, 'cheek-volume-incr': 0.4, 'head-round': 0.4 }],
  [/halfling|hobbit/, { 'head-round': 0.5, 'cheek-volume-incr': 0.5, 'eye-scale-incr': 0.15, 'nose-point-up': 0.3 }],
  [/tiefling|infernis|devil/, { 'cheek-bones-incr': 0.6, 'chin-prominent-incr': 0.3, 'eyebrows-angle-up': 0.6, 'nose-greek-incr': 0.4, 'cheek-inner-decr': 0.4 }],
  [/giant|goliath|firbolg|ogre/, { 'head-rectangular': 0.5, 'chin-height-incr': 0.35, 'forehead-trans-forward': 0.3, 'nose-scale-vert-incr': 0.25 }],
];

/** Sliders with two ends: name of the shape, and its two endings. */
const ENDS = { size: ['-decr', '-incr'], up: ['-down', '-up'], out: ['-in', '-out'], front: ['-backward', '-forward'], curve: ['-concave', '-convex'] } as const;

/** What makes a face somebody's own. Every seed gives another person. */
const OWN: [name: string, ends: keyof typeof ENDS, much: number][] = [
  ['head-scale-horiz', 'size', 0.22], ['head-scale-vert', 'size', 0.2], ['head-scale-depth', 'size', 0.18],
  ['cheek-bones', 'size', 0.4], ['cheek-inner', 'size', 0.3], ['cheek-volume', 'size', 0.35],
  ['chin-height', 'size', 0.3], ['chin-width', 'size', 0.35], ['chin-prominent', 'size', 0.35], ['chin-cleft', 'size', 0.3], ['chin-jaw-drop', 'size', 0.25],
  ['eye-corner1', 'up', 0.3], ['eye-corner2', 'up', 0.35], ['eye-height1', 'size', 0.25], ['eye-height2', 'size', 0.25], ['eye-height3', 'size', 0.25], ['eye-trans', 'out', 0.25], ['eye-eyefold', 'up', 0.4], ['eye-scale', 'size', 0.18],
  ['eyebrows-trans', 'up', 0.3], ['eyebrows-angle', 'up', 0.3], ['forehead-scale-vert', 'size', 0.3], ['forehead-temple', 'size', 0.3],
  ['nose-base', 'up', 0.3], ['nose-curve', 'curve', 0.4], ['nose-hump', 'size', 0.4], ['nose-point', 'up', 0.35], ['nose-point-width', 'size', 0.4], ['nose-scale-depth', 'size', 0.25], ['nose-scale-horiz', 'size', 0.3], ['nose-scale-vert', 'size', 0.25], ['nose-width1', 'size', 0.35], ['nose-width2', 'size', 0.35], ['nose-width3', 'size', 0.35], ['nose-flaring', 'size', 0.3],
  ['mouth-cupidsbow', 'size', 0.4], ['mouth-lowerlip-volume', 'size', 0.35], ['mouth-upperlip-volume', 'size', 0.35], ['mouth-scale-horiz', 'size', 0.3], ['mouth-scale-vert', 'size', 0.2], ['mouth-trans', 'up', 0.25],
  ['ear-scale', 'size', 0.3], ['ear-lobe', 'size', 0.4],
];

const EYES: Record<HumanoidLook['face']['eyes'], Weights> = {
  round: { 'eye-height2-incr': 0.45, 'eye-height1-incr': 0.25 },
  almond: { 'eye-corner2-up': 0.35 },
  soft: { 'eye-corner2-down': 0.25, 'eye-height2-incr': 0.15 },
  narrow: { 'eye-height1-decr': 0.4, 'eye-height2-decr': 0.5, 'eye-height3-decr': 0.4 },
  sleepy: { 'eye-eyefold-down': 0.7, 'x-eyeBlink': 0.16 },
  fierce: { 'eye-corner2-up': 0.55, 'eyebrows-angle-up': 0.5, 'x-eyeSquint': 0.35 },
  oval: { 'eye-height1-incr': 0.3, 'eye-height3-incr': 0.3 },
  button: { 'eye-scale-decr': 0.35, 'eye-height2-incr': 0.4 },
};
const MOUTHS: Record<HumanoidLook['face']['mouth'], Weights> = {
  neutral: {},
  smile: { 'x-mouthSmile': 0.42, 'x-cheekSquint': 0.25 },
  smirk: { 'x-mouthSmileLeft': 0.6 },
  grin: { 'x-mouthSmile': 0.75, 'x-cheekSquint': 0.5, 'x-mouthUpperUp': 0.28, 'x-mouthLowerDown': 0.15 },
  frown: { 'x-mouthFrown': 0.5, 'x-browDown': 0.25 },
  cat: { 'mouth-angles-up': 0.7, 'x-mouthPucker': 0.1 },
  open: { 'x-jawOpen': 0.22 },
};
const BROWS: Partial<Record<HumanoidLook['face']['brows'], Weights>> = {
  arched: { 'x-browOuterUp': 0.35 },
  angry: { 'x-browDown': 0.6 },
};

/** How much of each shape a look asks for. */
export function weightsOf(look: HumanoidLook): Weights {
  const w: Weights = {};
  const add = (name: string, much: number) => {
    if (much) w[name] = (w[name] ?? 0) + much;
  };
  const both = (name: string, much: number, ends: keyof typeof ENDS = 'size') => add(name + ENDS[ends][much < 0 ? 0 : 1], Math.abs(much));
  const all = (list: Weights | undefined, much = 1) => {
    for (const [name, k] of Object.entries(list ?? {})) add(name, k * much);
  };
  const { body: b, head: h, face } = look;
  const rnd = seeded(look.seed * 7 + 5);

  const fem = feminine(look);
  const old = clamp(face.age) * 0.92;
  const build = clamp(0.5 + b.build * 0.42 + b.belly * 0.32);
  const muscle = clamp(0.36 + b.muscle * 0.72);
  // Three sculpted heads are mixed in the person's own way.
  const mix = [rnd() ** 2.2 + 0.05, rnd() ** 2.2 + 0.05, rnd() ** 1.6 + 0.05];
  const sum = mix[0]! + mix[1]! + mix[2]!;
  const three = (v: number, low: string, mid: string, high: string): [string, number][] => (v < 0.5 ? [[low, 1 - v * 2], [mid, v * 2]] : [[mid, 2 - v * 2], [high, v * 2 - 1]]);
  for (const [sex, s] of [['female', fem], ['male', 1 - fem]] as const) {
    for (const [age, a] of [['young', 1 - old], ['old', old]] as const) {
      ['african', 'asian', 'caucasian'].forEach((race, i) => add(`${race}-${sex}-${age}`, (s * a * mix[i]!) / sum));
      for (const [m, x] of three(muscle, 'min', 'average', 'max')) for (const [k, y] of three(build, 'min', 'average', 'max')) add(`${sex}-${age}-${m}muscle-${k}weight`, s * a * x * y);
    }
  }
  for (const [name, ends, much] of OWN) both(name, (rnd() + rnd() + rnd() - 1.5) * 1.3 * much, ends);
  for (const [test, shapes] of PEOPLE) if (test.test(look.species)) all(shapes);

  both('chin-width', h.jaw * 0.8);
  both('chin-bones', h.jaw * 0.5);
  both('chin-prominent', h.chin * 0.6);
  both('chin-height', h.chin * 0.5);
  both('cheek-volume', h.cheeks * 0.7);
  both('cheek-bones', h.cheeks * 0.4);
  both('forehead-trans', h.brow * 0.5, 'front');
  both('eyebrows-trans', -h.brow * 0.35, 'up');
  both('nose-volume', h.nose * 0.6);
  both('nose-scale-depth', h.nose * 0.4);
  both('nose-scale-vert', h.nose * 0.35);
  both('eye-scale', clamp(face.eyeSize, -1, 1) * 0.55);
  if (['pointed', 'long', 'huge'].includes(h.ears)) add('ear-shape-pointed', 1);
  both('ear-scale', h.earSize * 0.6);
  add('stomach-pregnant-incr', b.belly * 0.55);
  add('torso-muscle-pectoral-incr', b.muscle * 0.35 * (1 - fem));
  add('torso-vshape-incr', clamp(b.shoulders, 0, 1) * 0.4);
  all(EYES[face.eyes]);
  all(MOUTHS[face.mouth]);
  all(BROWS[face.brows]);
  add('mouth-laugh-lines-in', face.age * 0.5);
  return w;
}

/** Underwear is linen, or the colour of the loincloth where that is all the figure wears. */
export const linenOf = (look: HumanoidLook) => (look.outfit.style === 'none' ? look.outfit.primary : '#d9cfbd');
