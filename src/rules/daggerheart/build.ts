import type { Choices, DiceGroup, RuleOption } from '../types';
import { clamp, dataOf, lookup, numberOf, picked, picks, recordOf, textOf, type Lookup } from '../shared/creation';
import { TRAITS } from './play';

/** A number that an option changes: "+1 to Evasion", "+Proficiency to both thresholds". */
export interface Bonus {
  /** 'evasion' 'armor' 'thresholds' 'major' 'severe' 'hp' 'stress' 'hope' 'proficiency' 'attack' 'damage'
   * 'physical-damage' 'magic-damage' 'spellcast' 'action' 'experience', or a trait id. */
  to: string;
  value: number;
  /** Multiply by this: 'level' 'tier' 'proficiency' 'spellcast' 'armor', or a trait id. */
  per?: string;
  half?: boolean;
  when?: 'armored' | 'unarmored' | 'no-weapon';
  /** Only while this many cards of the domain are in the loadout. */
  domain?: { id: string; count: number };
  /** Only for weapons with this range or a shorter one. */
  within?: string;
}

/** A question an option asks when you take it: "Choose your element". */
export interface Ask {
  id: string;
  kind: 'pick' | 'text' | 'number';
  label: string;
  help?: string;
  collection?: string;
  options?: string[];
  min?: number;
  max?: number;
  start?: number;
  optional?: boolean;
  suggestions?: string[];
  /** Applied for every option that is picked. For Experiences, `to` is "experience". */
  bonus?: Bonus;
  /** The bonus is this instead when only one option is picked: +2 to two Experiences, or +3 to one. */
  alone?: number;
  /** Only on ancestries: the feature it belongs to. A mixed ancestry has one feature of each. */
  feature?: 0 | 1;
}

/** An attack that is not a weapon: claws, breath, a spell. */
export interface OwnAttack {
  id: string;
  name: string;
  /** A trait id, 'spellcast', or 'ask:<id>' for a trait the player chose. */
  trait: string;
  range: string;
  dice: number[];
  bonus?: number;
  type: 'physical' | 'magic' | 'either';
  /** How many of each die: a number, 'proficiency', 'tier' or 'spellcast'. */
  count: number | string;
  when?: 'no-weapon';
  difficulty?: number;
  text?: string;
  /** Only on subclasses: 1 foundation, 2 specialization, 3 mastery. */
  stage?: number;
  /** Only on ancestries: which of the two features it is. */
  feature?: 0 | 1;
}

/** A roll that a card or a feature asks for: with a trait, or just dice for damage and healing. */
export interface CardRoll {
  name: string;
  /** A trait id or 'spellcast'. */
  trait?: string;
  difficulty?: number;
  attack?: boolean;
  reaction?: boolean;
  dice?: number[];
  /** How many of each die: a number, 'proficiency', 'tier' or 'spellcast'. */
  count?: number | string;
  bonus?: number;
  /** 'physical', 'magic', 'healing' or what else the dice are for. */
  type?: string;
}

export interface Unarmored {
  score: number;
  trait: string;
  thresholds: [number, number][];
}

export interface LevelUp {
  level: number;
  tier: number;
  chosen: string[];
  /** What can be taken at this level, with how many slots are left. */
  open: Map<string, number>;
  traitChoices: string[];
}

export interface Build {
  level: number;
  tier: number;
  cls?: RuleOption;
  sub?: RuleOption;
  /** 1 foundation, 2 specialization, 3 mastery. */
  stage: number;
  ancestry?: RuleOption;
  mixed: boolean;
  first?: RuleOption;
  second?: RuleOption;
  community?: RuleOption;
  transformation?: RuleOption;
  multi?: { level: number; cls?: RuleOption; domain?: string; sub?: RuleOption };
  ups: LevelUp[];
  traitBase: Record<string, number>;
  /** Each entry is the highest card level that this card slot may hold. */
  cardCaps: number[];
  cards: RuleOption[];
  loadout: RuleOption[];
  /** How many cards can be ready at once. */
  loadoutSize: number;
  primary?: RuleOption;
  secondary?: RuleOption;
  armor?: RuleOption;
  experiences: { id: string; name: string; value: number }[];
  domains: string[];
  bonuses: { source: string; bonus: Bonus }[];
  counts: Record<string, number>;
}

export const tierOf = (level: number): number => (level >= 8 ? 4 : level >= 5 ? 3 : level >= 2 ? 2 : 1);
export const traitLabel = (id: string): string => TRAITS.find((trait) => trait.id === id)?.label ?? id;
export const LOADOUT = 5;
export const RANGE_ORDER = ['melee', 'very-close', 'close', 'far', 'very-far'];

export const experienceCount = (level: number): number => 2 + (level >= 2 ? 1 : 0) + (level >= 5 ? 1 : 0) + (level >= 8 ? 1 : 0);

export const askId = (option: RuleOption, ask: Ask): string => `${option.id}--${ask.id}`;
export const asksOf = (option: RuleOption | undefined): Ask[] => dataOf<Ask[]>(option, 'asks', []);

/** Which card level this takes, seen from the main class: cards of a second class count about double. */
function effectiveLevel(card: RuleOption, build: Pick<Build, 'multi' | 'domains'>): number {
  const level = dataOf(card, 'level', 1);
  const domain = dataOf(card, 'domain', '');
  if (build.multi?.domain === domain && !build.domains.includes(domain)) {
    return Math.max(level * 2 - 1, build.multi.level);
  }
  return level;
}

/** True when every card can have come from one of the slots that the levels gave. */
export function cardsFit(cards: readonly RuleOption[], build: Pick<Build, 'multi' | 'domains' | 'cardCaps'>): boolean {
  const need = cards.map((card) => effectiveLevel(card, build)).sort((a, b) => b - a);
  const caps = [...build.cardCaps].sort((a, b) => b - a);
  return need.every((level, index) => caps[index] !== undefined && level <= caps[index]);
}

function openAdvancements(look: Lookup, cls: RuleOption | undefined, at: number, state: { used: Record<string, number>; stage: number; multi: boolean }) {
  const tier = tierOf(at);
  const open = new Map<string, number>();
  for (const option of look.all('advancements')) {
    const only = dataOf<string | undefined>(option, 'class', undefined);
    if (only && cls?.id !== only) continue;
    const tiers = Math.max(0, tier - dataOf(option, 'from', 2) + 1);
    let left = tiers * dataOf(option, 'slots', 1) - (state.used[option.id] ?? 0);
    // In each tier you either deepen your subclass or take a second class.
    if (option.id === 'subclass') left = Math.min(3 - state.stage, tiers - (state.used.subclass ?? 0) - (state.multi ? 1 : 0));
    if (option.id === 'multiclass') left = !state.multi && tiers - (state.used.subclass ?? 0) > 0 ? 1 : 0;
    if (left > 0) open.set(option.id, left);
  }
  return open;
}

export function readBuild(look: Lookup, choices: Choices): Build {
  const level = clamp(Math.round(numberOf(choices, 'level', 1)), 1, 10);
  const cls = look.get('classes', picked(choices, 'class'));
  const chosenSub = look.get('subclasses', picked(choices, 'subclass'));
  const sub = chosenSub && chosenSub.parent === cls?.id ? chosenSub : undefined;
  const ancestry = look.get('ancestries', picked(choices, 'ancestry'));
  const mixed = ancestry?.tags.includes('mixed') ?? false;
  const first = mixed ? look.get('ancestries', picked(choices, 'ancestry-first')) : ancestry;
  const second = mixed ? look.get('ancestries', picked(choices, 'ancestry-second')) : ancestry;

  const used: Record<string, number> = {};
  const marked = new Set<string>();
  const ups: LevelUp[] = [];
  const cardCaps = [1, 1];
  const extraCards = dataOf<number[]>(sub, 'extraCards', []);
  if (extraCards[0]) cardCaps.push(...Array<number>(extraCards[0]).fill(1));
  let stage = 1;
  let multi: Build['multi'];
  const experienceBonus: Record<string, number> = {};
  const traitBase: Record<string, number> = {};
  const assigned = recordOf(choices, 'traits');
  for (const trait of TRAITS) traitBase[trait.id] = assigned[trait.id] ?? 0;

  for (let at = 2; at <= level; at++) {
    if (at === 5 || at === 8) marked.clear();
    const open = openAdvancements(look, cls, at, { used, stage, multi: Boolean(multi) });
    const chosen = picks(choices, `level-${at}-advancements`).filter((id) => open.has(id));
    const traitChoices = TRAITS.map((trait) => trait.id).filter((id) => !marked.has(id));
    ups.push({ level: at, tier: tierOf(at), chosen, open, traitChoices });
    cardCaps.push(at);
    for (const id of chosen) {
      used[id] = (used[id] ?? 0) + 1;
      if (id === 'card') cardCaps.push(at);
      if (id === 'subclass') {
        stage = Math.min(3, stage + 1);
        if (extraCards[stage - 1]) cardCaps.push(...Array<number>(extraCards[stage - 1]).fill(at));
      }
      if (id === 'multiclass') {
        const otherSub = look.get('subclasses', picked(choices, 'multiclass-subclass'));
        multi = {
          level: at,
          cls: look.get('classes', picked(choices, 'multiclass-class')),
          domain: picked(choices, 'multiclass-domain'),
          ...(otherSub ? { sub: otherSub } : {}),
        };
      }
    }
    if (chosen.includes('traits')) {
      for (const id of picks(choices, `level-${at}-traits`)) {
        if (!traitChoices.includes(id)) continue;
        traitBase[id] += 1;
        marked.add(id);
      }
    }
    if (chosen.includes('experience')) {
      for (const id of picks(choices, `level-${at}-experiences`)) experienceBonus[id] = (experienceBonus[id] ?? 0) + 1;
    }
  }

  const domains = dataOf<string[]>(cls, 'domains', []);
  const cards = look.many('domain-cards', picks(choices, 'domain-cards'));
  const ready = picks(choices, 'loadout');
  const chosenLoadout = cards.filter((card) => ready.includes(card.id));
  const active = cards.filter((card) => !dataOf(card, 'vaulted', false));
  const armor = look.get('armor', picked(choices, 'armor'));
  const loadoutSize = LOADOUT + dataOf(armor, 'loadout', 0);
  const loadout = active.length <= loadoutSize ? active : (chosenLoadout.length ? chosenLoadout : active).slice(0, loadoutSize);

  const primary = look.get('weapons', picked(choices, 'primary'));
  const secondary = look.get('weapons', picked(choices, 'secondary'));
  const community = look.get('communities', picked(choices, 'community'));
  const transformation = look.get('transformations', picked(choices, 'transformation'));

  const bonuses: Build['bonuses'] = [];
  const add = (option: RuleOption | undefined, list: Bonus[] | undefined, source = option?.name ?? '') => {
    for (const bonus of list ?? []) bonuses.push({ source, bonus });
  };
  const addOption = (option: RuleOption | undefined, asks = asksOf(option)) => {
    add(option, dataOf<Bonus[]>(option, 'bonuses', []));
    if (!option) return;
    for (const ask of asks) {
      const answers = picks(choices, askId(option, ask));
      for (const id of answers) {
        if (ask.bonus?.to === 'experience') experienceBonus[id] = (experienceBonus[id] ?? 0) + (answers.length === 1 && ask.alone ? ask.alone : ask.bonus.value);
        else if (ask.bonus) add(option, [ask.bonus]);
        add(option, dataOf<Bonus[]>(look.get(ask.collection ?? '', id), 'bonuses', []));
      }
    }
  };
  addOption(cls);
  if (sub) {
    addOption(sub);
    const stages = dataOf<Bonus[][]>(sub, 'stageBonuses', []);
    for (let index = 0; index < stage; index++) add(sub, stages[index]);
  }
  if (multi?.sub) add(multi.sub, dataOf<Bonus[][]>(multi.sub, 'stageBonuses', [])[0]);
  // Ancestry features count one by one, because a mixed ancestry takes the first of one and the second of another.
  const featureBonuses = (option: RuleOption | undefined) => dataOf<Bonus[][]>(option, 'featureBonuses', []);
  add(first, featureBonuses(first)[0]);
  add(second, featureBonuses(second)[1]);
  if (mixed) {
    addOption(first, asksOf(first).filter((ask) => ask.feature !== 1));
    addOption(second, asksOf(second).filter((ask) => ask.feature !== 0));
  } else {
    addOption(first);
  }
  addOption(community);
  addOption(transformation);
  for (const card of loadout) addOption(card);
  for (const card of cards) if (dataOf(card, 'vaulted', false)) addOption(card);
  addOption(armor);
  add(primary, dataOf<Bonus[]>(primary, 'bonuses', []));
  add(secondary, dataOf<Bonus[]>(secondary, 'bonuses', []));

  const experiences = Array.from({ length: experienceCount(level) }, (_, index) => {
    const id = `experience-${index + 1}`;
    return { id, name: textOf(choices, id), value: 2 + (experienceBonus[id] ?? 0) };
  });

  return {
    level,
    tier: tierOf(level),
    cls,
    sub,
    stage,
    ancestry,
    mixed,
    first,
    second,
    community,
    transformation,
    ...(multi ? { multi } : {}),
    ups,
    traitBase,
    cardCaps,
    cards,
    loadout,
    loadoutSize,
    primary,
    secondary,
    armor,
    experiences,
    domains,
    bonuses,
    counts: used,
  };
}

/* ------------------------------------------------------------------ the numbers */

export interface Numbers {
  traits: Record<string, number>;
  proficiency: number;
  spellcast?: string;
  evasion: number;
  armor: number;
  major: number;
  severe: number;
  hp: number;
  stress: number;
  hope: number;
  /** What adds to a number, for explaining it. */
  why: (to: string) => { label: string; value: number }[];
  /** Whether a bonus counts right now: armor on, enough cards of a domain, no weapon in hand. */
  applies: (bonus: Bonus) => boolean;
}

export function numbersOf(look: Lookup, build: Build, choices: Choices): Numbers {
  const { level, tier } = build;
  const armored = Boolean(build.armor);
  const noWeapon = !build.primary && !build.secondary;
  const spellcast = dataOf<string | undefined>(build.sub, 'spellcast', undefined) ?? dataOf<string | undefined>(build.multi?.sub, 'spellcast', undefined);
  const inLoadout = (domain: string) => build.loadout.filter((card) => dataOf(card, 'domain', '') === domain).length;
  const applies = (bonus: Bonus) =>
    (bonus.when !== 'armored' || armored) &&
    (bonus.when !== 'unarmored' || !armored) &&
    (bonus.when !== 'no-weapon' || noWeapon) &&
    (!bonus.domain || inLoadout(bonus.domain.id) >= bonus.domain.count);

  const traits = { ...build.traitBase };
  const why: Record<string, { label: string; value: number }[]> = {};
  const note = (to: string, label: string, value: number) => {
    if (value) (why[to] ??= []).push({ label, value });
  };
  for (const { source, bonus } of build.bonuses) {
    if (!(bonus.to in traits) || !applies(bonus)) continue;
    traits[bonus.to] += bonus.value;
    note(bonus.to, source, bonus.value);
  }

  let proficiency = 1 + (level >= 2 ? 1 : 0) + (level >= 5 ? 1 : 0) + (level >= 8 ? 1 : 0) + (build.counts.proficiency ?? 0);
  const amount = (bonus: Bonus): number => {
    const value = bonus.value * times(bonus.per, build, { traits, proficiency, ...(spellcast ? { spellcast } : {}) });
    return bonus.half ? Math.ceil(value / 2) : value;
  };
  const sum = (to: string): number =>
    build.bonuses.reduce((total, { source, bonus }) => {
      if (bonus.to !== to || !applies(bonus)) return total;
      const value = amount(bonus);
      note(to, source, value);
      return total + value;
    }, 0);

  proficiency += sum('proficiency');

  const own = (id: string, fallback: number) => numberOf(choices, id, fallback);
  const baseEvasion = dataOf(build.cls, 'evasion', own('own-evasion', 10));
  const baseHp = dataOf(build.cls, 'hp', own('own-hp', 6));
  note('evasion', build.cls?.name ?? 'Class', baseEvasion);
  note('hp', build.cls?.name ?? 'Class', baseHp);
  note('evasion', 'Level-ups', build.counts.evasion ?? 0);
  note('hp', 'Level-ups', build.counts.hp ?? 0);
  note('stress', 'Everyone', 6);
  note('stress', 'Level-ups', build.counts.stress ?? 0);

  // Armor: a set of armor, or a card that protects you without any, or nothing.
  const bare = build.loadout.map((card) => dataOf<Unarmored | undefined>(card, 'unarmored', undefined)).find((entry) => entry);
  let score = 0;
  let major = 0;
  let severe = level;
  if (build.armor) {
    score = dataOf(build.armor, 'score', 0);
    major = dataOf(build.armor, 'major', 0);
    severe = dataOf(build.armor, 'severe', 0);
    note('armor', build.armor.name, score);
    note('major', build.armor.name, major);
    note('severe', build.armor.name, severe);
  } else if (bare) {
    score = bare.score + (traits[bare.trait] ?? 0);
    [major, severe] = bare.thresholds[tier - 1] ?? [0, level];
    note('armor', 'Without armor', score);
    note('major', 'Without armor', major);
    note('severe', 'Without armor', severe);
  } else if (textOf(choices, 'own-armor') || numberOf(choices, 'own-armor-score', 0) > 0) {
    score = own('own-armor-score', 0);
    major = own('own-major', 0);
    severe = own('own-severe', level);
    note('armor', textOf(choices, 'own-armor') || 'Your armor', score);
    note('major', textOf(choices, 'own-armor') || 'Your armor', major);
    note('severe', textOf(choices, 'own-armor') || 'Your armor', severe);
  } else {
    note('severe', 'Without armor', level);
  }
  note('major', 'Level', level);
  note('severe', 'Level', level);
  const both = sum('thresholds');
  if (both) {
    for (const entry of why.thresholds ?? []) {
      note('major', entry.label, entry.value);
      note('severe', entry.label, entry.value);
    }
  }

  void look;
  return {
    traits,
    proficiency,
    ...(spellcast ? { spellcast } : {}),
    evasion: baseEvasion + (build.counts.evasion ?? 0) + sum('evasion'),
    armor: clamp(score + sum('armor'), 0, 12),
    major: Math.max(1, major + level + both + sum('major')),
    severe: Math.max(2, severe + level + both + sum('severe')),
    hp: clamp(baseHp + (build.counts.hp ?? 0) + sum('hp'), 1, 12),
    stress: clamp(6 + (build.counts.stress ?? 0) + sum('stress'), 1, 12),
    hope: clamp(6 + sum('hope'), 0, 12),
    why: (to) => why[to] ?? [],
    applies,
  };
}

/** How many times a bonus counts: once, or for every level, tier, point of a trait. */
export function times(per: number | string | undefined, build: Build, numbers: Pick<Numbers, 'traits' | 'proficiency' | 'spellcast'>): number {
  if (per === undefined) return 1;
  if (typeof per === 'number') return per;
  if (per === 'level') return build.level;
  if (per === 'tier') return build.tier;
  if (per === 'proficiency') return numbers.proficiency;
  if (per === 'spellcast') return numbers.spellcast ? numbers.traits[numbers.spellcast] : 0;
  return numbers.traits[per] ?? 0;
}

/** Everything that adds to a kind of roll. `range` is the range of the weapon, if it is one. */
export function bonusTo(build: Build, numbers: Numbers, to: string, range?: string): { label: string; value: number }[] {
  const near = (within: string) => range !== undefined && RANGE_ORDER.indexOf(range) <= RANGE_ORDER.indexOf(within);
  return build.bonuses
    .filter(({ bonus }) => bonus.to === to && numbers.applies(bonus) && (!bonus.within || near(bonus.within)))
    .map(({ source, bonus }) => {
      const value = bonus.value * times(bonus.per, build, numbers);
      return { label: source, value: bonus.half ? Math.ceil(value / 2) : value };
    });
}

export function damageDice(sides: number[], count: number): DiceGroup[] {
  return sides.map((side) => ({ count, sides: side, role: 'damage' }));
}

export { lookup };
