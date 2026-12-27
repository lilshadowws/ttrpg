/** What a figure can do on the board: its attacks, spells with an area, and saves against those of others. */

import type { SessionState } from '@/core/session';
import type { DerivedSheet, Entity, EntityAction, RollSpec, RollType, RuleOption, Ruleset } from '@/rules/types';
import { characterOf } from '../encounter/people';
import type { AreaShape, Token } from '../model/types';
import { reachOfText } from './words';

export interface Deed {
  id: string;
  name: string;
  kind: EntityAction['kind'];
  text: string;
  attack?: RollSpec;
  damage: RollSpec[];
  /** Gives health back instead of taking it. */
  heals?: boolean;
  /** Target 0: everybody has a number of their own to reach. */
  save?: { trait: string; target: number; half?: boolean };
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
  /** Level of the spell slot that it takes. */
  level?: number;
  /** Lasts as long as somebody keeps their mind on it. */
  concentration?: boolean;
}

const MAGIC = /fire|cold|lightning|thunder|acid|poison|necrotic|radiant|force|psychic|magic|arcane|holy|shadow/i;

function styleOf(reach: number | undefined, spec: RollSpec | undefined, name: string): Deed['style'] {
  if (/spell|bolt|ray|blast|magic|\bstaff\b|wand|orb/i.test(name) || (spec?.damageType && MAGIC.test(spec.damageType) && (reach ?? 5) > 10)) return 'magic';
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
      ...(action.damage?.length && action.damage.every(isHealing) ? { heals: true } : {}),
      ...(action.save ? { save: { ...action.save, half: /\bhalf\b/i.test(action.text) } } : {}),
      ...(area ? { area } : {}),
      ...(reach ? { reach } : {}),
      style: styleOf(reach, action.damage?.[0], action.name),
      ...(action.cost ? { cost: action.cost } : {}),
      ...(action.recharge ? { recharge: action.recharge } : {}),
      ...(action.number !== undefined ? { number: action.number } : {}),
    };
  });
}

const isHealing = (spec: RollSpec) => spec.rollType === 'heal' || /\bheal/i.test(spec.label);
const isHarm = (spec: RollSpec) => spec.rollType.includes('damage') || spec.damageType !== undefined;

const AREAS: Record<string, { shape: AreaShape; anchored: boolean }> = {
  sphere: { shape: 'circle', anchored: false },
  radius: { shape: 'circle', anchored: false },
  cylinder: { shape: 'circle', anchored: false },
  emanation: { shape: 'circle', anchored: true },
  cone: { shape: 'cone', anchored: true },
  cube: { shape: 'square', anchored: false },
  line: { shape: 'line', anchored: true },
};

/** Finds the shape in the words of a spell: "20-foot-radius Sphere", "a 60-foot Cone", "a Line 100 feet long and 5 feet wide". */
export function areaOfText(text: string, cellFeet = 5): Deed['area'] | undefined {
  const cells = (feet: string) => Math.max(1, Math.round(Number(feet) / cellFeet));
  const long = /line[^.]{0,20}?(\d+)[ -]f(?:ee|oo)t[ -]long(?:[^.]{0,20}?(\d+)[ -]f(?:ee|oo)t[ -]wide)?/i.exec(text) ?? /(\d+)[ -]f(?:ee|oo)t[ -]long(?:[^.]{0,20}?(\d+)[ -]f(?:ee|oo)t[ -]wide)?[^.]{0,8}line/i.exec(text);
  if (long) return { shape: 'line', cells: cells(long[1]), width: long[2] ? cells(long[2]) : 1, anchored: true };
  const found = /(\d+)[ -]f(?:ee|oo)?t[ -](?:radius[ -,]*(?:\d+[ -]f(?:ee|oo)?t[ -]high[ -,]*)?)?(sphere|cylinder|emanation|cone|cube|line|radius)/i.exec(text);
  if (!found) return undefined;
  const { shape, anchored } = AREAS[found[2].toLowerCase()];
  return { shape, cells: cells(found[1]), anchored, ...(shape === 'line' ? { width: 1 } : {}) };
}

/** What the others roll against a spell, from its data or its words. */
function saveOfPower(option: RuleOption, text: string, sheet: DerivedSheet): Deed['save'] {
  const half = /\bhalf\b/i.test(text);
  const trait = option.data?.sv;
  const target = Number(sheet.stats.find((stat) => stat.id === 'spell-dc')?.value);
  if (typeof trait === 'string' && trait && target) return { trait, target, ...(half ? { half } : {}) };
  // "a saving throw vs. Spells allowed for half damage": the number to reach is on the sheet of whoever rolls.
  const named = /sav(?:e|ing throws?) vs\.? (death ray|poison|magic wands|wands|paralysis|petrif|dragon breath|spells)/i.exec(text);
  return named ? { trait: named[1].toLowerCase(), target: 0, ...(half ? { half } : {}) } : undefined;
}

const TIMES: [RegExp, Deed['kind']][] = [
  [/bonus/i, 'bonus'],
  [/reaction/i, 'reaction'],
];

/** Spells, cards and songs that come with rolls, a save or a shape on the board. */
function powersOf(sheet: DerivedSheet, ruleset: Ruleset): Deed[] {
  const { ranges, feetPerSquare } = ruleset.play.grid;
  const out: Deed[] = [];
  for (const group of sheet.powers) {
    const options = ruleset.collections[group.collection] ?? [];
    for (const id of group.ids) {
      const rolls = group.rolls?.[id] ?? [];
      const option = options.find((one) => one.id === id);
      if (!option) continue;
      const text = option.text ?? option.summary;
      const attack = rolls.find((spec) => !isHarm(spec) && !isHealing(spec));
      const damage = rolls.filter((spec) => isHarm(spec) || isHealing(spec));
      const said = option.facets.range ?? option.data?.range;
      const reach = reachOfText(typeof said === 'string' ? said : typeof said === 'number' ? `${said} ft` : text.slice(0, 160), ranges);
      const save = saveOfPower(option, text, sheet);
      const shaped = areaOfText(text, feetPerSquare);
      if (!rolls.length && !(shaped && (save || option.facets.time))) continue;
      const own = typeof said === 'string' && /^self\b/i.test(said);
      const area = shaped && (own || /originating from you/i.test(text)) ? { ...shaped, anchored: true } : shaped;
      const time = String(option.facets.time ?? '');
      const level = Number(option.data?.l ?? 0);
      out.push({
        id: `${group.collection}/${id}`,
        name: option.name,
        kind: TIMES.find(([pattern]) => pattern.test(time))?.[1] ?? 'action',
        text,
        ...(attack ? { attack } : {}),
        ...(save && !attack ? { save } : {}),
        ...(level > 0 ? { level } : {}),
        ...(option.facets.concentration === true ? { concentration: true } : {}),
        damage,
        ...(damage.length && damage.every(isHealing) ? { heals: true } : {}),
        ...(area ? { area } : {}),
        ...(reach ? { reach: reach.normal, ...(reach.long ? { far: reach.long } : {}) } : {}),
        style: 'magic',
      });
    }
  }
  return out;
}

export function deedsOfSheet(sheet: DerivedSheet, ruleset: Ruleset): Deed[] {
  const { ranges } = ruleset.play.grid;
  const powers = powersOf(sheet, ruleset);
  const attacks = sheet.attacks.map((attack): Deed => {
    const reach = reachOfText(attack.range, ranges);
    // Small spells stand among the weapons, but what they fill and what stops them is told with the spell.
    const { area, save } = powers.find((power) => power.name === attack.name) ?? {};
    return {
      ...(area ? { area } : {}),
      ...(save ? { save } : {}),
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
  const known = new Set(attacks.map((deed) => deed.name));
  return [...attacks, ...powers.filter((deed) => !known.has(deed.name))];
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
export function saveSpec(session: SessionState, token: Token, save: { trait: string; target: number; label?: string; rollType?: string }, ruleset: Ruleset): RollSpec | null {
  const { trait, target } = save;
  const wanted = words(trait);
  const matches = (entry: { id: string; label: string; short?: string }) => {
    const names = [entry.id, entry.label, entry.short ?? ''].map(words).filter(Boolean);
    return names.some((name) => name === wanted || (wanted.length > 2 && name.length > 2 && (name.startsWith(wanted) || wanted.startsWith(name))));
  };
  const type =
    ruleset.rollTypes.find((one) => one.id === save.rollType) ??
    ruleset.rollTypes.find((one) => one.id === 'save') ??
    ruleset.rollTypes.find((one) => one.id === 'reaction') ??
    ruleset.rollTypes.find((one) => one.compare === 'total-at-least') ??
    ruleset.rollTypes[0];
  const label = `${token.name}, ${save.label ?? trait}`;
  const character = characterOf(session, token);
  if (character) {
    const sheet = sheetOf(character.character.choices, ruleset);
    const own = sheet.traits.find(matches);
    // Where you roll under your own trait, nobody else sets a target.
    if (type?.compare === 'at-most') return own ? { ...own.roll, label, rollType: type.id } : null;
    // Fifth edition lists saves among the skills, with proficiency worked in.
    const special = sheet.skills.find((skill) => /save/i.test(`${skill.id} ${skill.label}`) && (matches({ id: skill.trait, label: skill.trait }) || words(skill.label).includes(wanted)));
    if (special) return target ? { ...special.roll, label, target: { label: special.roll.target?.label ?? 'Target', value: target } } : { ...special.roll, label };
    return own && type && target ? make(ruleset, type, label, own.modifier, trait, target) : null;
  }
  const entity = entityOf(token, ruleset);
  if (!entity || !type || type.compare === 'at-most') return null;
  const listed = entity.stats.find((stat) => /save|saving/i.test(`${stat.id} ${stat.label}`));
  if (!target) {
    const number = listed?.detail && new RegExp(`\\b${wanted.slice(0, 6)}[a-z ]*?(\\d+)`, 'i').exec(listed.detail);
    return number ? make(ruleset, type, label, 0, trait, Number(number[1])) : null;
  }
  const special = listed && new RegExp(`${wanted.slice(0, 3)}[a-z]*\\s*([+−-]\\s*\\d+)`, 'i').exec(listed.value);
  const own = entity.traits.find(matches);
  const modifier = special ? Number(special[1].replace('−', '-').replace(/\s/g, '')) : (own?.modifier ?? 0);
  return make(ruleset, type, label, modifier, trait, target);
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

/* ------------------------------------------------------------------- rolls */

export function rollTypeOf(spec: RollSpec, ruleset: Ruleset): RollType | undefined {
  return ruleset.rollTypes.find((type) => type.id === spec.rollType);
}

/**
 * An attack against somebody in particular. Stat blocks can carry a stand-in number to beat, so it is taken out
 * and the real one put in where it is known. Games where you roll under your own trait keep their number.
 */
export function against(spec: RollSpec, defence: { label: string; value: number } | undefined, ruleset: Ruleset): RollSpec {
  if (rollTypeOf(spec, ruleset)?.compare === 'at-most') return spec;
  const { target: _standIn, ...plain } = spec;
  return defence ? { ...plain, target: defence } : plain;
}

/** What a critical hit does to a damage roll. */
export function critical(spec: RollSpec, gameId: string): RollSpec {
  const label = `${spec.label} (critical)`;
  if (gameId === 'daggerheart') {
    // The highest the dice could show comes on top.
    const bonus = spec.dice.reduce((sum, die) => sum + (die.sign === -1 ? 0 : (die.keep?.count ?? die.count) * die.sides), 0);
    const parts = [...(spec.parts ?? (spec.modifier ? [{ label: 'Bonus', value: spec.modifier }] : [])), { label: 'Critical', value: bonus }];
    return { ...spec, label, modifier: spec.modifier + bonus, parts, notation: `${spec.notation}+${bonus}` };
  }
  if (gameId === 'twilight-sword') return spec;
  const dice = spec.dice.map((die) => ({ ...die, count: die.count * 2 }));
  const notation = `${dice.map((die) => `${die.count}d${die.sides}`).join('+')}${spec.modifier ? (spec.modifier > 0 ? `+${spec.modifier}` : spec.modifier) : ''}`;
  return { ...spec, label, dice, notation };
}
