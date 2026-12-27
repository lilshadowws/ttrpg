import { seeded, seedFrom } from '@/core/random';
import type { ModelHint } from '@/rules/types';
import type { Look, Texture } from '../sculpt';

/** The words of a `ModelHint`, easy to ask for. See the list in `src/figures/creatures/README.md`. */
export class Words {
  readonly list: readonly string[];
  constructor(features: readonly string[]) {
    // "heads:lion goat dragon" and "heads:lion,goat,dragon" mean the same.
    const out: string[] = [];
    for (const f of features) {
      const parts = f.split(/\s+/).filter(Boolean);
      if (parts[0]?.startsWith('heads:') && parts.length > 1) out.push(parts.join(','));
      else out.push(...parts);
    }
    this.list = out;
  }
  has(...words: string[]): boolean {
    return words.some((w) => this.list.includes(w));
  }
  /** Has the word with or without a variant: `any('horns')` is true for `horns:ram`. */
  any(word: string): boolean {
    return this.list.some((w) => w === word || w.startsWith(`${word}:`));
  }
  /** The variants after the colon: `all('eyes')` gives `['glow', 'many']`. */
  all(word: string): string[] {
    return this.list.filter((w) => w.startsWith(`${word}:`)).map((w) => w.slice(word.length + 1));
  }
  /** The first variant, or the fallback. */
  pick(word: string, fallback = ''): string {
    return this.all(word)[0] ?? fallback;
  }
  number(word: string, fallback: number): number {
    for (const v of this.all(word)) if (/^\d+$/.test(v)) return Number(v);
    return fallback;
  }
}

/** Mixes two CSS hex colours. */
export function mix(a: string, b: string, t: number): string {
  const x = channels(a);
  const y = channels(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
export const lighter = (c: string, t: number) => mix(c, '#ffffff', t);
export const darker = (c: string, t: number) => mix(c, '#08060a', t);
function channels(hex: string): number[] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = Number.parseInt(h.slice(0, 6), 16);
  return Number.isNaN(n) ? [128, 128, 128] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function brightness(hex: string): number {
  const [r, g, b] = channels(hex);
  return (r * 0.3 + g * 0.59 + b * 0.11) / 255;
}

export interface Looks {
  skin: Look;
  belly: Look;
  accent: Look;
  /** Shines. */
  glow: Look;
  horn: Look;
  claw: Look;
  tooth: Look;
  mouth: Look;
  dark: Look;
  eye: Look;
  bone: Look;
  hair: Look;
  metal: Look;
}

export interface Brief {
  hint: ModelHint;
  words: Words;
  looks: Looks;
  /** 0 to 1, the same for the same creature. */
  random: () => number;
  fine: boolean;
}

const SURFACES: [string, Texture, number, number][] = [
  // word, texture, roughness, metalness
  ['stone', 'stone', 0.9, 0],
  ['metal', 'metal', 0.36, 0.85],
  ['bark', 'bark', 0.92, 0],
  ['straw', 'hair', 0.9, 0],
  ['scales', 'scales', 0.5, 0],
  ['plates', 'scales', 0.5, 0],
  ['shell', 'leather', 0.45, 0],
  ['shaggy', 'fur', 0.92, 0],
  ['fur', 'fur', 0.86, 0],
  ['feathers', 'feathers', 0.8, 0],
  ['wax', 'none', 0.35, 0],
  ['slime', 'slime', 0.14, 0],
  ['cloth', 'cloth', 0.9, 0],
  ['bone', 'none', 0.7, 0],
];

export function looksOf(hint: ModelHint, words: Words, usual: Texture = 'leather'): Looks {
  const { primary, secondary, accent } = hint.colors;
  const found = SURFACES.find(([w]) => words.has(w));
  const [tex, rough, metal] = found ? found.slice(1) as [Texture, number, number] : [usual, usual === 'slime' ? 0.14 : usual === 'stone' ? 0.9 : usual === 'fur' ? 0.86 : 0.62, 0];
  const main = words.has('shadow') ? darker(primary, 0.35) : primary;
  const skin: Look = { color: main, tex, rough, metal };
  const shiny = words.has('glow', 'eyes:glow', 'flames');
  const horn = mix(accent, '#d9ceb6', shiny ? 1 : 0.62);
  return {
    skin,
    belly: { color: secondary, tex: tex === 'fur' || tex === 'scales' || tex === 'feathers' ? tex : 'none', rough: Math.min(0.85, rough + 0.05), metal: metal * 0.8 },
    accent: { color: accent, rough: 0.45 },
    glow: { color: accent, rough: 0.4, glow: 1 },
    horn: { color: horn, rough: 0.42 },
    claw: { color: words.has('stone', 'metal', 'ice') ? darker(main, 0.45) : '#2b2522', rough: 0.35 },
    tooth: { color: '#f1ead6', rough: 0.3 },
    mouth: { color: words.has('flames', 'embers', 'magma') ? accent : '#6e2a2e', rough: 0.4, glow: words.has('flames', 'magma') ? 0.8 : 0 },
    dark: { color: '#17120f', rough: 0.6 },
    eye: { color: shiny || brightness(accent) > 0.32 ? accent : mix(accent, '#f0c040', 0.7), rough: 0.08, glow: shiny ? 1 : 0.12 },
    bone: { color: '#ded3ba', rough: 0.7 },
    hair: { color: secondary, tex: 'hair', rough: 0.75 },
    metal: { color: mix(secondary, '#9a9ca4', 0.5), tex: 'metal', rough: 0.36, metal: 0.85 },
  };
}

export function brief(hint: ModelHint, id: string, fine: boolean, usual?: Texture): Brief {
  const words = new Words(hint.features);
  return { hint, words, looks: looksOf(hint, words, usual), random: seeded(seedFrom(id)), fine };
}
