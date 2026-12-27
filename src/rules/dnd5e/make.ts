import type { RuleOption } from '../types';
import type { Ability } from './core';

/** What a class is, apart from the texts of its features. */
export interface ClassRules {
  id: string;
  name: string;
  summary: string;
  /** Difficulty for a beginner from 1 to 3, how it feels to play, and a tip. */
  beginner: { difficulty: 1 | 2 | 3; playstyle: string; tip: string };
  hitDie: number;
  saves: [Ability, Ability];
  /** The abilities that matter most, best first. */
  primary: Ability[];
  skills: { choose: number; from: string[] | 'any'; suggested: string[] };
  /** light, medium, heavy, shield */
  armor: string[];
  /** simple, martial, martial-light, martial-finesse, or the id of a weapon */
  weapons: string[];
  tools?: string[];
  toolChoice?: { choose: number; groups: string[]; label: string };
  /** The standard numbers 15, 14, 13, 12, 10 and 8, in the order STR DEX CON INT WIS CHA. */
  array: number[];
  subclassAt: number;
  subclassName: string;
  /** Levels with a better ability score or a feat. */
  feats: number[];
  boon?: number;
  /** Level, and how many skills get Expertise then. */
  expertise?: [level: number, count: number][];
  masteries?: number[];
  /** The levels with a fighting style. */
  styles?: number[];
  casting?: Casting;
  kits: Kit[];
}

export interface Casting {
  ability: Ability;
  /** full: slots of all nine levels. half: up to five. pact: few slots, always the highest, back after every rest. */
  kind: 'full' | 'half' | 'pact';
  cantrips?: number[];
  /** Fixed number of spells by level. */
  spells?: number[];
  /** 2014: as many as the level (or half of it) plus the ability. */
  prepares?: 'level' | 'half-level';
  /** Writes spells into a book and prepares some of them. */
  book?: boolean;
  /** What the list is called on the sheet. */
  word: 'Prepared' | 'Known';
  suggested: { cantrips: string; spells: string };
}

export interface Kit {
  id: string;
  name: string;
  /** "greataxe, handaxe*4, explorers-pack" */
  items: string;
  gold: number;
}

export const words = (text: string): string[] => text.split(/[\s,]+/).filter(Boolean);

/** "handaxe*4" is four of them. */
export function readItems(text: string): [id: string, quantity: number][] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [id, count] = part.split('*');
      return [id.trim(), Number(count ?? 1)];
    });
}

/** Writes a value for all 20 levels: steps({ 1: 2, 5: 3 }) is 2 until level 4 and 3 from level 5. */
export function steps(at: Record<number, number>): number[] {
  const list: number[] = [];
  let now = 0;
  for (let level = 1; level <= 20; level++) {
    now = at[level] ?? now;
    list.push(now);
  }
  return list;
}

export function plain(id: string, name: string, summary: string, rest: Partial<RuleOption> = {}): RuleOption {
  return { id, name, summary, source: 'app', tags: [], facets: {}, ...rest };
}
