import type { Character } from '@/core/types/character';
import type { RollSpec, Ruleset, Size, Vital } from '@/rules/types';
import { statsOf, vitalNow } from './sheet/state';

/** Something that goes up and down in a fight. */
export interface CombatantPool {
  /** The id under `character.sheet.vitals`. */
  id: string;
  label: string;
  /** The number as the sheet keeps it: marks where `marks` is true, points that are left otherwise. */
  value: number;
  max: number;
  marks: boolean;
  /** What is left before it runs out, whichever way the game counts. */
  left: number;
  color: string;
}

export interface CombatantAttack {
  id: string;
  name: string;
  /** Added to the roll to hit. */
  bonus?: number;
  /** Damage as words, "1d8+3". */
  dice?: string;
  range: string;
  text: string;
  /** For `requestSpec`. */
  attack?: RollSpec;
  damage?: RollSpec;
}

/** A hero in the few numbers that matter on the board. What a game does not have is left out. */
export interface CharacterCombatant {
  id: string;
  name: string;
  headline: string;
  hp?: CombatantPool;
  stress?: CombatantPool;
  hope?: CombatantPool;
  armor?: CombatantPool;
  /** What an attacker has to reach: Armor Class, Evasion, Defence. */
  defence?: { label: string; value: number };
  /** A hit of at least this much marks two or three Hit Points (Daggerheart). */
  thresholds?: { major: number; severe: number };
  /** Added to the roll for who goes first, where a game has one. */
  initiative?: number;
  speedFeet: number;
  size: Size;
  attacks: CombatantAttack[];
  /** Ids of `ruleset.conditions`. */
  conditions: string[];
}

const HP = /^(hp|hit-?points|hearts|health|harm|hit-protection)$/;
const DEFENCE = ['ac', 'armor-class', 'armour-class', 'evasion', 'defence', 'defense', 'dodge'];

function pool(character: Character, vital: Vital | undefined): CombatantPool | undefined {
  if (!vital || vital.max <= 0) return undefined;
  const value = vitalNow(character, vital);
  const marks = vital.style === 'damage';
  return { id: vital.id, label: vital.label, value, max: vital.max, marks, left: marks ? vital.max - value : value, color: vital.color };
}

/** What the board needs to know of a hero, for tokens, for the turn order and for encounters. */
export function characterToCombatant(character: Character, ruleset: Ruleset): CharacterCombatant {
  const sheet = ruleset.derive(character.choices);
  const stats = statsOf(sheet);
  const number = (id: string) => (stats[id] !== undefined && /-?\d/.test(stats[id]) ? Number(/[-−+]?\d+/.exec(stats[id])![0].replace('−', '-')) : undefined);
  const vital = (test: RegExp) => pool(character, sheet.vitals.find((one) => test.test(one.id)));
  const defence = DEFENCE.map((id) => sheet.stats.find((stat) => stat.id === id)).find((stat) => stat && number(stat.id) !== undefined);
  const [major, severe] = [number('major'), number('severe')];
  const parts = {
    hp: vital(HP),
    stress: vital(/^stress$/),
    hope: vital(/^hope$/),
    armor: vital(/^armou?r/),
    defence: defence && { label: defence.label, value: number(defence.id)! },
    thresholds: major !== undefined && severe !== undefined ? { major, severe } : undefined,
    initiative: number('initiative'),
  };
  return {
    id: character.id,
    name: character.name,
    headline: sheet.headline,
    ...(Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== undefined)) as Partial<typeof parts>),
    speedFeet: sheet.speedFeet,
    size: sheet.size,
    attacks: sheet.attacks.map(({ id, name, range, text, attack, damage }) => ({
      id,
      name,
      range,
      text,
      ...(attack ? { attack, bonus: attack.modifier } : {}),
      ...(damage ? { damage, dice: damage.notation } : {}),
    })),
    conditions: character.sheet.conditions.map(({ id }) => id),
  };
}
