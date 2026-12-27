/**
 * Reads designs that come from outside: a code someone sent, the look that travels with an online roll, or a record
 * saved by an older version. Whatever is missing or wrong falls back to something sensible.
 */
import { cutsFor, type CutId } from '../geometry/shapes';
import { isHex } from './color';
import { isIcon } from './icons';
import {
  AIRS,
  FLOORS,
  FONTS,
  FRAMES,
  LANDINGS,
  MATERIALS,
  MOODS,
  NUMERALS,
  ORNAMENTS,
  PATTERNS,
  RIMS,
  TRAY_SHAPES,
  type DiceCollection,
  type DieDesign,
  type EmblemMark,
  type FaceMark,
  type TrayDesign,
} from './types';

export const DEFAULT_DIE: DieDesign = {
  material: 'resin',
  pattern: 'swirl',
  colors: ['#8a2b22', '#d9822b', '#ffe3a1'],
  patternSize: 0.6,
  clarity: 0.25,
  polish: 0.85,
  glow: 0,
  edge: 0.16,
  size: 1,
  font: 'cinzel',
  numerals: 'digits',
  ink: '#fff4d9',
  inkStyle: 'paint',
  inkDepth: 0.55,
  outline: null,
  printSize: 1,
  frame: 'none',
  frameColor: '#e9c46a',
  trim: null,
  faces: {},
  landing: 'none',
  trail: false,
};

export const DEFAULT_TRAY: TrayDesign = {
  shape: 'octagon',
  size: 1,
  floor: 'felt',
  floorColor: '#5b1f2e',
  floorAccent: '#2a0f1a',
  shine: 0.4,
  emblem: { kind: 'icon', icon: 'dragon' },
  emblemColor: '#e2b04a',
  emblemSize: 0.8,
  emblemStyle: 'gold',
  emblemRing: 'runes',
  rim: 'wood',
  rimColor: '#6a3a1c',
  rimHeight: 0.35,
  rimWidth: 0.5,
  trim: '#e2b04a',
  ornament: 'corners',
  ornamentColor: '#e2b04a',
  mood: 'hearth',
  shafts: 0.5,
  air: 'dust',
  bounce: 0.5,
};

type Loose = Record<string, unknown>;
const loose = (value: unknown): Loose => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Loose) : {});
const num = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value * 1000) / 1000)) : fallback;
const oneOf = <T extends string>(value: unknown, options: Record<T, unknown>, fallback: T): T =>
  typeof value === 'string' && Object.hasOwn(options, value) ? (value as T) : fallback;
const color = (value: unknown, fallback: string): string => (isHex(value) ? value.toLowerCase() : fallback);
const colorOrNone = (value: unknown, fallback: string | null): string | null => (value === null ? null : isHex(value) ? value.toLowerCase() : fallback);

export function cleanMark(value: unknown): FaceMark | null {
  const mark = loose(value);
  if (mark.kind === 'icon' && typeof mark.icon === 'string' && isIcon(mark.icon)) return { kind: 'icon', icon: mark.icon };
  if (mark.kind === 'text' && typeof mark.text === 'string' && mark.text.trim()) return { kind: 'text', text: mark.text.trim().slice(0, 40) };
  if (mark.kind === 'image' && typeof mark.asset === 'string' && mark.asset.length < 200) return { kind: 'image', asset: mark.asset };
  return null;
}

const cleanFaces = (value: unknown): DieDesign['faces'] => {
  const out: DieDesign['faces'] = {};
  for (const [die, faces] of Object.entries(loose(value)).slice(0, 16)) {
    const marks: Record<string, FaceMark> = {};
    for (const [face, mark] of Object.entries(loose(faces)).slice(0, 130)) {
      const clean = cleanMark(mark);
      if (clean && /^(\d{1,4}|max|min)$/.test(face)) marks[face] = clean;
    }
    if (/^(\d{1,4}|any)$/.test(die) && Object.keys(marks).length) out[die] = marks;
  }
  return out;
};

export function cleanDie(value: unknown, base: DieDesign = DEFAULT_DIE): DieDesign {
  const d = loose(value);
  const colors = Array.isArray(d.colors) ? d.colors : [];
  return {
    material: oneOf(d.material, MATERIALS, base.material),
    pattern: oneOf(d.pattern, PATTERNS, base.pattern),
    colors: [color(colors[0], base.colors[0]), color(colors[1], base.colors[1]), color(colors[2], base.colors[2])],
    patternSize: num(d.patternSize, 0, 1, base.patternSize),
    clarity: num(d.clarity, 0, 1, base.clarity),
    polish: num(d.polish, 0, 1, base.polish),
    glow: num(d.glow, 0, 1, base.glow),
    edge: num(d.edge, 0, 1, base.edge),
    size: num(d.size, 0.8, 1.25, base.size),
    font: oneOf(d.font, FONTS, base.font),
    numerals: oneOf(d.numerals, NUMERALS, base.numerals),
    ink: color(d.ink, base.ink),
    inkStyle: oneOf(d.inkStyle, { paint: 1, metal: 1, glow: 1 }, base.inkStyle),
    inkDepth: num(d.inkDepth, 0, 1, base.inkDepth),
    outline: colorOrNone(d.outline, base.outline),
    printSize: num(d.printSize, 0.6, 1.3, base.printSize),
    frame: oneOf(d.frame, FRAMES, base.frame),
    frameColor: color(d.frameColor, base.frameColor),
    trim: colorOrNone(d.trim, base.trim),
    faces: d.faces === undefined ? base.faces : cleanFaces(d.faces),
    landing: oneOf(d.landing, LANDINGS, base.landing),
    trail: typeof d.trail === 'boolean' ? d.trail : base.trail,
  };
}

/** Only the fields that are there, checked. For the slots of a collection. */
export function cleanPartialDie(value: unknown): Partial<DieDesign> {
  const given = loose(value);
  const full = cleanDie(given) as unknown as Loose;
  return Object.fromEntries(Object.entries(full).filter(([key]) => given[key] !== undefined)) as Partial<DieDesign>;
}

export type CollectionLook = Pick<DiceCollection, 'design' | 'slots' | 'cuts' | 'percentile'>;

export function cleanLook(value: unknown): CollectionLook {
  const v = loose(value);
  const slots: CollectionLook['slots'] = {};
  for (const [slot, part] of Object.entries(loose(v.slots)).slice(0, 24)) {
    const clean = cleanPartialDie(part);
    if (/^[\w-]{1,24}$/.test(slot) && Object.keys(clean).length) slots[slot] = clean;
  }
  const cuts: CollectionLook['cuts'] = {};
  for (const [sides, cut] of Object.entries(loose(v.cuts)).slice(0, 24)) {
    if (/^\d{1,3}$/.test(sides) && cutsFor(Number(sides)).includes(cut as CutId)) cuts[sides] = cut as CutId;
  }
  return { design: cleanDie(v.design), slots, cuts, percentile: v.percentile === 'ball' ? 'ball' : 'pair' };
}

export function cleanTray(value: unknown): TrayDesign {
  const d = loose(value);
  const base = DEFAULT_TRAY;
  const emblem: EmblemMark = loose(d.emblem).kind === 'none' ? { kind: 'none' } : (cleanMark(d.emblem) ?? (d.emblem === undefined ? base.emblem : { kind: 'none' }));
  return {
    shape: oneOf(d.shape, TRAY_SHAPES, base.shape),
    size: num(d.size, 0.8, 1.4, base.size),
    floor: oneOf(d.floor, FLOORS, base.floor),
    floorColor: color(d.floorColor, base.floorColor),
    floorAccent: color(d.floorAccent, base.floorAccent),
    shine: num(d.shine, 0, 1, base.shine),
    emblem,
    emblemColor: color(d.emblemColor, base.emblemColor),
    emblemSize: num(d.emblemSize, 0.3, 1, base.emblemSize),
    emblemStyle: oneOf(d.emblemStyle, { print: 1, gold: 1, glow: 1, stitch: 1 }, base.emblemStyle),
    emblemRing: oneOf(d.emblemRing, { none: 1, line: 1, runes: 1, rays: 1 }, base.emblemRing),
    rim: oneOf(d.rim, RIMS, base.rim),
    rimColor: color(d.rimColor, base.rimColor),
    rimHeight: num(d.rimHeight, 0, 1, base.rimHeight),
    rimWidth: num(d.rimWidth, 0, 1, base.rimWidth),
    trim: colorOrNone(d.trim, base.trim),
    ornament: oneOf(d.ornament, ORNAMENTS, base.ornament),
    ornamentColor: color(d.ornamentColor, base.ornamentColor),
    mood: oneOf(d.mood, MOODS, base.mood),
    shafts: num(d.shafts, 0, 1, base.shafts),
    air: oneOf(d.air, AIRS, base.air),
    bounce: num(d.bounce, 0, 1, base.bounce),
  };
}
