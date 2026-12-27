import type { Choices, Feature, GameId, RuleOption } from '../types';
import { clamp, dataOf, type Lookup, numberOf, picked, picks, recordOf } from '../shared/creation';
import { type Ability, ABILITY_IDS, modifierOf, proficiencyAt, SKILLS } from './core';
import type { Casting, ClassRules } from './make';

/** Everything the choices say about a hero, worked out once and used by the steps and by the sheet. */
export interface Hero {
  year: '2024' | '2014';
  gameId: GameId;
  look: Lookup;
  choices: Choices;
  level: number;
  cls?: RuleOption;
  rules?: ClassRules;
  sub?: RuleOption;
  species?: RuleOption;
  lineage?: RuleOption;
  past?: RuleOption;
  /** Before feats and items, with what the background or the people add. */
  start: Record<Ability, number>;
  scores: Record<Ability, number>;
  mods: Record<Ability, number>;
  /** Proficiency Bonus. */
  bonus: number;
  feats: { slot: string; id: string; level: number }[];
  /** Features of class and subclass up to this level. */
  features: Feature[];
  has: (feature: string) => boolean;
  /** 0 untrained, 1 proficient, 2 Expertise. */
  skills: Record<string, number>;
  /** Skills that come with the background, the species or a feature, without a choice in the class list. */
  givenSkills: Set<string>;
  saves: Set<string>;
  tools: string[];
  armor: Set<string>;
  weapons: string[];
  /** Spell slots by level, first level first. */
  slots: number[];
  pact?: { count: number; level: number };
  /** The highest level of spell that can be cast. 0 without spells. */
  reach: number;
  casting?: Casting;
  /** The kind of damage that a sorcerer with dragon blood does best. */
  element?: string;
}

/** Slots of a full caster by level. */
const SLOTS = [
  [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1],
];
const PACT = [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4];

const list = <T>(value: unknown, fallback: T[]): T[] => (Array.isArray(value) ? (value as T[]) : fallback);

/** A class out of a content pack may leave out nearly everything. */
export function rulesOf(option: RuleOption | undefined): ClassRules | undefined {
  if (!option) return undefined;
  const data = option.data ?? {};
  const skills = (data.skills ?? {}) as Partial<ClassRules['skills']>;
  const ability = (value: unknown): value is Ability => ABILITY_IDS.includes(value as Ability);
  const saves = list<Ability>(data.saves, ['str', 'con']).filter(ability);
  const casting = data.casting as Casting | undefined;
  return {
    id: option.id,
    name: option.name,
    summary: option.summary,
    beginner: { difficulty: 2, playstyle: '', tip: '' },
    hitDie: clamp(dataOf(option, 'hitDie', 8), 4, 20),
    saves: [saves[0] ?? 'str', saves[1] ?? 'con'],
    primary: list<Ability>(data.primary, ['str']).filter(ability),
    skills: { choose: skills.choose ?? 2, from: skills.from ?? 'any', suggested: list(skills.suggested, []) },
    armor: list(data.armor, ['light']),
    weapons: list(data.weapons, ['simple']),
    tools: list(data.tools, []),
    ...(data.toolChoice ? { toolChoice: data.toolChoice as ClassRules['toolChoice'] } : {}),
    array: list(data.array, [15, 14, 13, 12, 10, 8]),
    subclassAt: dataOf(option, 'subclassAt', 3),
    subclassName: dataOf(option, 'subclassName', 'Subclass'),
    feats: list(data.feats, [4, 8, 12, 16]),
    ...(typeof data.boon === 'number' ? { boon: data.boon } : {}),
    expertise: list(data.expertise, []),
    masteries: list(data.masteries, []),
    styles: list(data.styles, []),
    ...(casting && ability(casting.ability) ? { casting } : {}),
    kits: list(data.kits, []),
  };
}

/** Feats that raise an ability, and which ones may be raised. */
export const FEAT_BOOSTS: Record<string, { count: number; from: Ability[]; cap: number }> = {
  'ability-score-improvement': { count: 2, from: ABILITY_IDS, cap: 20 },
  grappler: { count: 1, from: ['str', 'dex'], cap: 20 },
  'boon-of-combat-prowess': { count: 1, from: ABILITY_IDS, cap: 30 },
  'boon-of-dimensional-travel': { count: 1, from: ABILITY_IDS, cap: 30 },
  'boon-of-fate': { count: 1, from: ABILITY_IDS, cap: 30 },
  'boon-of-irresistible-offense': { count: 1, from: ['str', 'dex'], cap: 30 },
  'boon-of-spell-recall': { count: 1, from: ['int', 'wis', 'cha'], cap: 30 },
  'boon-of-the-night-spirit': { count: 1, from: ABILITY_IDS, cap: 30 },
  'boon-of-truesight': { count: 1, from: ABILITY_IDS, cap: 30 },
};

/** In the 2014 rules a feat gives points only when it is the points. */
export const boostOf = (year: Hero['year'], feat: string) => (year === '2014' && feat !== 'ability-score-improvement' ? undefined : FEAT_BOOSTS[feat]);

/** Levels at which this class gets a feat, up to the level of the hero. */
export const featLevels = (rules: ClassRules | undefined, level: number): number[] =>
  [...(rules?.feats ?? []), ...(rules?.boon ? [rules.boon] : [])].filter((at) => at <= level).sort((a, b) => a - b);

/** Items that set an ability to a number, or add to one. */
const ITEM_SCORES: Record<string, [ability: Ability, value: number]> = {
  'amulet-of-health': ['con', 19],
  'gauntlets-of-ogre-power': ['str', 19],
  'headband-of-intellect': ['int', 19],
};

const ability = (id: string): Ability | undefined => ABILITY_IDS.find((entry) => entry === id);

export function readHero(year: Hero['year'], gameId: GameId, look: Lookup, choices: Choices): Hero {
  const level = clamp(Math.round(numberOf(choices, 'level', 1)), 1, 20);
  const cls = look.get('classes', picked(choices, 'class'));
  const rules = rulesOf(cls);
  const wanted = look.get('subclasses', picked(choices, 'subclass'));
  const sub = rules && wanted?.parent === cls?.id && level >= rules.subclassAt ? wanted : undefined;
  const species = look.get('species', picked(choices, 'species'));
  const line = look.get('lineages', picked(choices, 'lineage'));
  const lineage = line && line.parent === species?.id ? line : undefined;
  const past = look.get('backgrounds', picked(choices, 'background'));

  /* Abilities */
  const assigned = recordOf(choices, 'abilities');
  const start = Object.fromEntries(ABILITY_IDS.map((id) => [id, clamp(Math.round(assigned[id] ?? 10), 1, 20)])) as Record<Ability, number>;
  const raise = (id: string, by: number, cap: number) => {
    const known = ability(id);
    if (known && start[known] < cap) start[known] = Math.min(cap, start[known] + by);
  };
  if (year === '2024') {
    const allowed = new Set(dataOf<string[]>(past, 'abilities', []));
    for (const id of picks(choices, 'boosts').slice(0, 3)) if (allowed.has(id)) raise(id, 1, 20);
  } else {
    for (const from of [species, lineage]) for (const [id, by] of Object.entries(dataOf<Record<string, number>>(from, 'bonus', {}))) raise(id, by, 20);
    for (const id of picks(choices, 'boosts').slice(0, dataOf(species, 'boosts', 0))) raise(id, 1, 20);
  }

  const feats: Hero['feats'] = [];
  const granted = dataOf(past, 'feat', '');
  if (granted) feats.push({ slot: 'background', id: granted, level: 1 });
  else if (dataOf(past, 'free', false) && year === '2024') for (const id of picks(choices, 'feat-background').slice(0, 1)) feats.push({ slot: 'background', id, level: 1 });
  if (year === '2024' && species?.id === 'human') for (const id of picks(choices, 'feat-species').slice(0, 1)) feats.push({ slot: 'species', id, level: 1 });
  for (const at of featLevels(rules, level)) for (const id of picks(choices, `feat-${at}`).slice(0, 1)) feats.push({ slot: `feat-${at}`, id, level: at });
  if (cls?.id === 'warlock' && picks(choices, 'invocations').includes('lessons-of-the-first-ones')) for (const id of picks(choices, 'feat-lessons').slice(0, 1)) feats.push({ slot: 'lessons', id, level: 2 });

  const scores = { ...start };
  for (const { slot, id } of feats) {
    const boost = boostOf(year, id);
    if (!boost) continue;
    for (const pick of picks(choices, `boost-${slot}`).slice(0, boost.count)) {
      const known = ability(pick);
      if (known && boost.from.includes(known)) scores[known] = Math.min(Math.max(boost.cap, scores[known]), scores[known] + 1);
    }
  }
  const features = [...(cls?.features ?? []), ...(sub?.features ?? [])].filter((feature) => (feature.level ?? 1) <= level);
  const known = new Set(features.map((feature) => feature.id));
  const has = (feature: string) => known.has(feature);
  const lift = (ids: Ability[], by: number, cap: number) => ids.forEach((id) => (scores[id] = Math.max(scores[id], Math.min(cap, scores[id] + by))));
  if (has('barbarian-primal-champion')) lift(['str', 'con'], 4, year === '2024' ? 25 : 24);
  if (has('monk-body-and-mind')) lift(['dex', 'wis'], 4, 25);
  for (const id of picks(choices, 'magic-items')) {
    const item = ITEM_SCORES[id];
    if (item) scores[item[0]] = Math.max(scores[item[0]], item[1]);
  }
  const mods = Object.fromEntries(ABILITY_IDS.map((id) => [id, modifierOf(scores[id])])) as Record<Ability, number>;

  /* Skills */
  const all = new Set(SKILLS.map((skill) => skill.id));
  const givenSkills = new Set<string>([...dataOf<string[]>(past, 'skills', []), ...dataOf<string[]>(species, 'skills', [])]);
  for (const field of ['skills-background', 'skills-species', 'skills-extra', 'skills-sub']) for (const id of picks(choices, field)) givenSkills.add(id);
  if (has('warlock-eldritch-invocations')) for (const id of picks(choices, 'invocations')) for (const skill of dataOf<string[]>(look.get('invocations', id), 'skills', [])) givenSkills.add(skill);
  for (const { slot, id } of feats) if (id === 'skilled') for (const skill of picks(choices, `skilled-${slot}`).slice(0, 3)) givenSkills.add(skill);
  for (const id of [...givenSkills]) if (!all.has(id)) givenSkills.delete(id);
  const skills: Record<string, number> = {};
  for (const id of givenSkills) skills[id] = 1;
  for (const id of picks(choices, 'skills').slice(0, rules?.skills.choose ?? 0)) if (all.has(id)) skills[id] = 1;
  for (const field of ['expertise', 'scholar']) for (const id of picks(choices, field)) if (skills[id]) skills[id] = 2;

  /* Training */
  const armor = new Set(rules?.armor ?? []);
  const weapons = [...(rules?.weapons ?? [])];
  const order = picked(choices, 'order');
  if (order === 'protector') { armor.add('heavy'); weapons.push('martial'); }
  if (order === 'warden') { armor.add('medium'); weapons.push('martial'); }
  for (const id of dataOf<string[]>(sub, 'armor', [])) armor.add(id);
  for (const id of [...dataOf<string[]>(species, 'weapons', []), ...dataOf<string[]>(lineage, 'weapons', []), ...dataOf<string[]>(sub, 'weapons', [])]) weapons.push(id);
  for (const id of [...dataOf<string[]>(species, 'armor', []), ...dataOf<string[]>(lineage, 'armor', [])]) armor.add(id);
  const tools = [...new Set([...(rules?.tools ?? []), ...dataOf<string[]>(past, 'tools', []), ...dataOf<string[]>(species, 'tools', []), ...dataOf<string[]>(lineage, 'tools', []), ...picks(choices, 'tools'), ...picks(choices, 'tool-background'), ...picks(choices, 'tool-species')])];
  const saves = new Set<string>(rules?.saves ?? []);
  if (has('monk-disciplined-survivor') || has('monk-diamond-soul')) ABILITY_IDS.forEach((id) => saves.add(id));
  if (has('rogue-slippery-mind')) { saves.add('wis'); if (year === '2024') saves.add('cha'); }

  /* Spells */
  const casting = rules?.casting;
  let slots: number[] = [];
  let pact: Hero['pact'];
  if (casting?.kind === 'full') slots = SLOTS[level - 1];
  else if (casting?.kind === 'half') slots = year === '2014' && level === 1 ? [] : SLOTS[Math.ceil(level / 2) - 1];
  else if (casting?.kind === 'pact') pact = { count: PACT[level - 1], level: Math.min(5, Math.ceil(level / 2)) };
  const reach = pact ? pact.level : slots.length;
  const element = has('draconic-sorcery-elemental-affinity')
    ? picked(choices, 'affinity')?.replace('affinity-', '')
    : has('draconic-bloodline-elemental-affinity')
      ? dataOf<string | undefined>(look.get('class-options', picked(choices, 'ancestor')), 'damageType', undefined)
      : undefined;

  return { year, gameId, look, choices, level, cls, rules, sub, species, lineage, past, start, scores, mods, bonus: proficiencyAt(level), feats, features, has, skills, givenSkills, saves, tools, armor, weapons, slots, pact, reach, casting, ...(element ? { element } : {}) };
}

/** May this hero use the weapon without a disadvantage? */
export function trainedWith(hero: Pick<Hero, 'weapons'>, weapon: RuleOption): boolean {
  const base = dataOf(weapon, 'base', weapon.id);
  const martial = dataOf(weapon, 'martial', false);
  const properties = dataOf<string[]>(weapon, 'properties', []);
  return hero.weapons.some(
    (entry) =>
      entry === base ||
      (entry === 'simple' && !martial) ||
      (entry === 'martial' && martial) ||
      (entry === 'martial-light' && martial && properties.includes('light')) ||
      (entry === 'martial-finesse' && martial && properties.includes('finesse')),
  );
}

/** The number for this level out of a list for all 20. */
export const at = (values: readonly number[] | undefined, level: number): number => values?.[level - 1] ?? 0;
