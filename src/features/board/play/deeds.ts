/** What a figure can do on the board: its attacks, spells with an area, and saves against those of others. */

import type { SessionState } from '@/core/session';
import type { DerivedSheet, Entity, EntityAction, RollSpec, Ruleset } from '@/rules/types';
import { characterOf } from '../encounter/people';
import type { AreaShape, Id, Token } from '../model/types';
import { reachOfText } from './words';

export interface Deed {
  id: string;
  name: string;
  kind: EntityAction['kind'];
  text: string;
  attack?: RollSpec;
  damage: RollSpec[];
  save?: { trait: string; target: number };
  area?: { shape: AreaShape; cells: number; width?: number; anchored: boolean };
  /** How far it reaches, in feet. */
  reach?: number;
  /** Farthest with a penalty, in feet. */
  far?: number;
  /** As the sheet says it: "Very Close", "80/320". */
  range?: string;
  style: 'melee' | 'ranged' | 'magic';
  cost?: EntityAction['cost'];
  recharge?: string;
  number?: number;
}

const MAGIC = /fire|cold|lightning|thunder|acid|poison|necrotic|radiant|force|psychic|magic|arcane|holy|shadow/i;

function styleOf(reach: number | undefined, spec: RollSpec | undefined, name: string): Deed['style'] {
  if (/spell|bolt|ray|blast|magic|staff|wand|orb/i.test(name) || (spec?.damageType && MAGIC.test(spec.damageType) && (reach ?? 5) > 10)) return 'magic';
  return (reach ?? 5) > 10 ? 'ranged' : 'melee';
}

const SHAPES: Record<NonNullable<EntityAction['area']>['shape'], { shape: AreaShape; anchored: boolean; half?: boolean }> = {
  cone: { shape: 'cone', anchored: true },
  line: { shape: 'line', anchored: true },
  sphere: { shape: 'circle', anchored: false },
  cylinder: { shape: 'circle', anchored: false },
  emanation: { shape: 'circle', anchored: true },
  cube: { shape: 'square', anchored: false },
};

export function deedsOfEntity(entity: Entity, cellFeet = 5): Deed[] {
  return entity.actions.map((action) => {
    const reach = action.rangeFeet ?? action.reachFeet;
    const area = action.area && {
      shape: SHAPES[action.area.shape].shape,
      anchored: SHAPES[action.area.shape].anchored,
      cells: Math.max(1, Math.round(action.area.feet / cellFeet)),
      ...(action.area.shape === 'line' ? { width: 1 } : {}),
    };
    return {
      id: action.id,
      name: action.name,
      kind: action.kind,
      text: action.text,
      ...(action.attack ? { attack: action.attack } : {}),
      damage: action.damage ?? [],
      ...(action.save ? { save: action.save } : {}),
      ...(area ? { area } : {}),
      ...(reach ? { reach } : {}),
      style: styleOf(reach, action.damage?.[0], action.name),
      ...(action.cost ? { cost: action.cost } : {}),
      ...(action.recharge ? { recharge: action.recharge } : {}),
      ...(action.number !== undefined ? { number: action.number } : {}),
    };
  });
}

export function deedsOfSheet(sheet: DerivedSheet, ruleset: Ruleset): Deed[] {
  const { ranges } = ruleset.play.grid;
  return sheet.attacks.map((attack) => {
    const reach = reachOfText(attack.range, ranges);
    return {
      id: attack.id,
      name: attack.name,
      kind: 'action' as const,
      text: attack.text,
      ...(attack.attack ? { attack: attack.attack } : {}),
      damage: attack.damage ? [attack.damage] : [],
      ...(reach ? { reach: reach.normal, ...(reach.long ? { far: reach.long } : {}) } : {}),
      ...(attack.range ? { range: attack.range } : {}),
      style: styleOf(reach?.normal, attack.damage, attack.name),
    };
  });
}

/** The creature behind a figure: homebrew travels with it, everything else is looked up. */
export function entityOf(token: Token, ruleset: Ruleset): Entity | undefined {
  return token.entity ?? ruleset.entities.find((entity) => entity.id === token.entityId);
}

const sheets = new WeakMap<object, { ruleset: Ruleset; sheet: DerivedSheet }>();
/** The worked-out sheet of a character, kept as long as its choices stay the same. */
export function sheetOf(choices: Parameters<Ruleset['derive']>[0], ruleset: Ruleset): DerivedSheet {
  const known = sheets.get(choices);
  if (known?.ruleset === ruleset) return known.sheet;
  const sheet = ruleset.derive(choices);
  sheets.set(choices, { ruleset, sheet });
  return sheet;
}

export function deedsOf(session: SessionState, token: Token, ruleset: Ruleset): Deed[] {
  const character = characterOf(session, token);
  if (character) return deedsOfSheet(sheetOf(character.character.choices, ruleset), ruleset);
  const entity = entityOf(token, ruleset);
  return entity ? deedsOfEntity(entity, ruleset.play.grid.feetPerSquare) : [];
}

/* ------------------------------------------------------------------- saves */

const words = (text: string) => text.toLowerCase().replace(/[^a-z ]/g, '').trim();

/** The roll a figure makes to get away from something. Null when its numbers are not known here. */
export function saveSpec(session: SessionState, token: Token, trait: string, target: number, ruleset: Ruleset): RollSpec | null {
  const wanted = words(trait);
  const matches = (entry: { id: string; label: string; short?: string }) => {
    const names = [entry.id, entry.label, entry.short ?? ''].map(words).filter(Boolean);
    return names.some((name) => name === wanted || (wanted.length > 2 && name.length > 2 && (name.startsWith(wanted) || wanted.startsWith(name))));
  };
  const type =
    ruleset.rollTypes.find((one) => one.id === 'save') ??
    ruleset.rollTypes.find((one) => one.id === 'reaction') ??
    ruleset.rollTypes.find((one) => one.compare === 'total-at-least') ??
    ruleset.rollTypes[0];
  const character = characterOf(session, token);
  if (character) {
    const sheet = sheetOf(character.character.choices, ruleset);
    // Fifth edition lists saves among the skills, with proficiency worked in.
    const special = sheet.skills.find((skill) => /save/i.test(`${skill.id} ${skill.label}`) && (matches({ id: skill.trait, label: skill.trait }) || words(skill.label).includes(wanted)));
    const known = special ?? sheet.traits.find(matches);
    if (!known) return null;
    const base = known.roll;
    return special || !type
      ? { ...base, label: `${token.name}, ${trait}`, target: { label: base.target?.label ?? 'Target', value: target } }
      : make(ruleset, type, `${token.name}, ${trait}`, known.modifier, trait, target);
  }
  const entity = entityOf(token, ruleset);
  if (!entity || !type) return null;
  const listed = entity.stats.find((stat) => /save|saving/i.test(`${stat.id} ${stat.label}`));
  const special = listed && new RegExp(`${wanted.slice(0, 3)}[a-z]*\\s*([+−-]\\s*\\d+)`, 'i').exec(listed.value);
  const own = entity.traits.find(matches);
  const modifier = special ? Number(special[1].replace('−', '-').replace(/\s/g, '')) : (own?.modifier ?? 0);
  return make(ruleset, type, `${token.name}, ${trait}`, modifier, trait, target);
}

function make(ruleset: Ruleset, type: Ruleset['rollTypes'][number], label: string, modifier: number, trait: string, target: number): RollSpec {
  const dice = type.dice.map((group) => `${group.count}d${group.sides}`).join('+');
  return {
    label,
    gameId: ruleset.meta.id,
    rollType: type.id,
    dice: type.dice,
    modifier,
    ...(modifier ? { parts: [{ label: trait, value: modifier }] } : {}),
    target: { label: type.targetLabel ?? 'Target', value: target },
    notation: `${dice}${modifier ? (modifier > 0 ? `+${modifier}` : modifier) : ''}`,
  };
}

/** Every trait a save can be made with in this game, for the picker. */
export function traitsOf(session: SessionState, tokens: Iterable<Token>, ruleset: Ruleset): string[] {
  for (const token of tokens) {
    const character = characterOf(session, token);
    if (character) return sheetOf(character.character.choices, ruleset).traits.map((trait) => trait.label);
  }
  return ruleset.entities.find((entity) => entity.traits.length)?.traits.map((trait) => trait.label) ?? [];
}

/** The deed a finished roll belongs to, found by its label. */
export function deedOfRoll(deeds: readonly Deed[], label: string | undefined, notation?: string): { deed: Deed; part: 'attack' | 'damage' } | null {
  if (!label) return null;
  const attack = deeds.find((deed) => deed.attack?.label === label && (!notation || deed.attack.notation === notation)) ?? deeds.find((deed) => deed.attack?.label === label);
  if (attack) return { deed: attack, part: 'attack' };
  const damage = deeds.find((deed) => deed.damage.some((spec) => spec.label === label));
  return damage ? { deed: damage, part: 'damage' } : null;
}

export type { Id };
