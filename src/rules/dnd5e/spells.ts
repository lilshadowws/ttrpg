import type { Choices, Field, PickField, RollSpec, RuleOption } from '../types';
import { dataOf, picked, picks } from '../shared/creation';
import { type Ability, abilityName, d20Roll, diceRoll, type Part } from './core';
import { at, type Hero } from './hero';
import { words } from './make';

/** Which spells a hero may choose, which ones come by themselves, and the rolls that belong to them. */

export interface KnownSpell {
  id: string;
  ability: Ability;
  /** Where it comes from, when it is not simply one of the class. */
  from?: string;
}

const levelOf = (spell: RuleOption) => dataOf(spell, 'l', 0);
const MENTAL: Ability[] = ['int', 'wis', 'cha'];
export const bestMental = (hero: Hero): Ability => MENTAL.reduce((best, id) => (hero.scores[id] > hero.scores[best] ? id : best), hero.casting && MENTAL.includes(hero.casting.ability) ? hero.casting.ability : 'int');

/** The spells of one or more class lists, between two levels, sorted by level and name as the data is. */
export function listOf(hero: Pick<Hero, 'look'>, lists: string[], from: number, to: number, also?: (spell: RuleOption) => boolean): string[] {
  return hero.look
    .all('spells')
    .filter((spell) => {
      const level = levelOf(spell);
      return level >= from && level <= to && dataOf<string[]>(spell, 'c', []).some((list) => lists.includes(list)) && (!also || also(spell));
    })
    .map((spell) => spell.id);
}

const idOf = (name: string) => name.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const numberIn = (text: string) => Number(text.match(/\d+/)?.[0] ?? 0);

/** Reads "|3|Bless, Cure Wounds|" out of the text of a feature. */
function spellTable(text: string, heading?: string): [level: number, id: string][] {
  const from = heading ? text.indexOf(heading) : 0;
  if (from < 0) return [];
  const rows: [number, string][] = [];
  for (const line of text.slice(from).split('\n').slice(heading ? 1 : 0)) {
    if (/^(\*\*|Table)/.test(line) && rows.length) break;
    const match = line.match(/^\|\s*(\d+)[a-z]*\s*\|([^|]+)\|/);
    if (match) for (const name of match[2].split(',')) rows.push([numberIn(match[1]), idOf(name.trim())]);
  }
  return rows;
}

/** The bargain with the patron: an invocation in the newer rules, a choice of its own in the older ones. */
export const hasPact = (hero: Hero, id: string) => hero.cls?.id === 'warlock' && (hero.year === '2024' ? picks(hero.choices, 'invocations').includes(id) : hero.has('warlock-pact-boon') && picked(hero.choices, 'pact') === id);

/** Spells that a patron adds to the list of the warlock in the 2014 rules. */
function expanded(hero: Hero): string[] {
  const feature = hero.features.find((entry) => entry.id.endsWith('-expanded-spell-list'));
  return feature ? spellTable(feature.text).filter(([level]) => level <= hero.reach).map(([, id]) => id).filter((id) => hero.look.get('spells', id)) : [];
}

/** Spells that need no choice: from the subclass, the people, a feature or an invocation. */
export function givenSpells(hero: Hero): KnownSpell[] {
  const found: KnownSpell[] = [];
  const add = (id: string, ability: Ability, from: string) => {
    if (hero.look.get('spells', id) && !found.some((spell) => spell.id === id)) found.push({ id, ability, from });
  };
  const own = hero.casting?.ability ?? bestMental(hero);
  for (const feature of hero.sub?.features ?? []) {
    if ((feature.level ?? 1) > hero.level || !/Spells$/.test(feature.name)) continue;
    const land = picked(hero.choices, 'land');
    const heading = hero.sub?.id === 'circle-of-the-land' ? hero.look.get('class-options', land)?.name : undefined;
    if (hero.sub?.id === 'circle-of-the-land' && !heading) continue;
    for (const [level, id] of spellTable(feature.text, heading)) if (level <= hero.level) add(id, own, hero.sub?.name ?? '');
  }
  if (hero.year === '2024') {
    if (hero.has('druid-druidic')) add('speak-with-animals', own, 'Druidic');
    if (hero.has('ranger-favored-enemy')) add('hunters-mark', own, 'Favored Enemy');
    if (hero.has('paladin-paladins-smite')) add('divine-smite', own, 'Paladin’s Smite');
    if (hero.has('paladin-faithful-steed')) add('find-steed', own, 'Faithful Steed');
    if (hero.has('warlock-contact-patron')) add('contact-other-plane', own, 'Contact Patron');
    if (hero.has('bard-words-of-creation')) for (const id of ['power-word-heal', 'power-word-kill']) add(id, own, 'Words of Creation');
  }
  if (hero.year === '2014' && hasPact(hero, 'pact-of-the-chain')) add('find-familiar', own, 'Pact of the Chain');
  if (hero.has('warlock-eldritch-invocations')) for (const id of picks(hero.choices, 'invocations')) {
    const spell = hero.look.get('invocations', id)?.data?.spell;
    if (typeof spell === 'string') add(spell, own, hero.look.get('invocations', id)?.name ?? '');
  }
  for (const from of [hero.species, hero.lineage]) {
    const ability = dataOf<Ability | undefined>(from, 'spellAbility', undefined) ?? bestMental(hero);
    for (const [level, id] of dataOf<[number, string][]>(from, 'spells', [])) if (level <= hero.level) add(id, ability, from?.name ?? '');
  }
  return found;
}

/** Fields whose spells belong to somebody else's list, and the ability they are cast with. */
function extraFields(hero: Hero): { field: string; ability: Ability; from: string }[] {
  const own = hero.casting?.ability ?? bestMental(hero);
  return [
    ...hero.feats.filter((feat) => feat.id === 'magic-initiate').flatMap(({ slot }) => ['cantrips', 'spell'].map((kind) => ({ field: `initiate-${slot}-${kind}`, ability: bestMental(hero), from: 'Magic Initiate' }))),
    { field: 'style-cantrips', ability: own, from: hero.cls?.id === 'paladin' ? 'Blessed Warrior' : 'Druidic Warrior' },
    { field: 'discoveries', ability: own, from: 'Magical Discoveries' },
    { field: 'secrets', ability: own, from: 'Magical Secrets' },
    { field: 'tome-cantrips', ability: own, from: 'Pact of the Tome' },
    { field: 'tome-rituals', ability: own, from: 'Pact of the Tome' },
    { field: 'people-cantrip', ability: 'int', from: hero.lineage?.name ?? hero.species?.name ?? '' },
    { field: 'sub-cantrip', ability: own, from: hero.sub?.name ?? '' },
    ...[6, 7, 8, 9].map((level) => ({ field: `arcanum-${level}`, ability: own, from: 'Mystic Arcanum' })),
  ];
}

/** Every spell on the sheet: chosen ones first, each only once. */
export function knownSpells(hero: Hero): KnownSpell[] {
  const all: KnownSpell[] = [];
  const add = (spell: KnownSpell) => {
    if (hero.look.get('spells', spell.id) && !all.some((entry) => entry.id === spell.id)) all.push(spell);
  };
  const own = hero.casting?.ability;
  const shown = new Set(spellFields(hero).map((field) => field.id));
  if (own) for (const field of ['cantrips', 'spells']) if (shown.has(field)) for (const id of picks(hero.choices, field)) add({ id, ability: own });
  for (const spell of givenSpells(hero)) add(spell);
  for (const { field, ability, from } of extraFields(hero)) if (shown.has(field)) for (const id of picks(hero.choices, field)) add({ id, ability, from });
  return all;
}

const suggest = (text: string | undefined, options: string[]) => {
  const allowed = new Set(options);
  return words(text ?? '').filter((id) => allowed.has(id));
};

function pick(id: string, label: string, options: string[], count: number, rest: Partial<PickField> = {}): PickField {
  return { kind: 'pick', id, label, collection: 'spells', options, min: Math.min(count, options.length), max: count, layout: 'list', ...rest };
}

const INITIATE: Record<string, string> = { cleric: 'sacred-flame guidance light bless cure-wounds', druid: 'produce-flame druidcraft guidance entangle cure-wounds', wizard: 'fire-bolt mage-hand light mage-armor find-familiar shield' };

/** How many spells of the class are chosen: fixed by the table, or by level and ability in the older rules. */
export function spellCount(hero: Hero): number {
  const { casting } = hero;
  if (!casting || !hero.reach) return 0;
  if (casting.prepares) return Math.max(1, hero.mods[casting.ability] + (casting.prepares === 'level' ? hero.level : Math.floor(hero.level / 2)));
  // In the older rules the Magical Secrets of a bard are part of the spells known.
  return at(casting.spells, hero.level) - (hero.year === '2014' && hero.has('bard-magical-secrets') ? secretsAt(hero.level) : 0);
}

const secretsAt = (level: number) => (level >= 18 ? 6 : level >= 14 ? 4 : level >= 10 ? 2 : 0);

export const highestSlot = (hero: Hero) => hero.reach;

/** The fields of the spell step. */
export function spellFields(hero: Hero): Field[] {
  const { casting, cls, level, choices, year } = hero;
  const fields: Field[] = [];
  const given = new Set(givenSpells(hero).map((spell) => spell.id));
  const free = (options: string[]) => options.filter((id) => !given.has(id));

  if (casting && cls) {
    const lists = [cls.id];
    const order = picked(choices, 'order');
    const cantrips = at(casting.cantrips, level) + (order === 'thaumaturge' || order === 'magician' ? 1 : 0);
    if (cantrips) {
      const options = free(listOf(hero, lists, 0, 0));
      fields.push(pick('cantrips', 'Cantrips', options, cantrips, { help: 'Small spells that you can cast as often as you like.', suggested: suggest(casting.suggested.cantrips, options) }));
    }
    if (hero.reach) {
      const wide = year === '2024' && hero.has('bard-magical-secrets') ? [...lists, 'cleric', 'druid', 'wizard'] : lists;
      const listed = listOf(hero, wide, 1, hero.reach);
      const options = free([...listed, ...expanded(hero).filter((id) => !listed.includes(id))]);
      const suggested = suggest(casting.suggested.spells, options);
      if (casting.book) {
        const size = 6 + 2 * (level - 1);
        fields.push(pick('spellbook', 'Your spellbook', options, size, { help: 'Everything you have copied so far. You can prepare any of it, and find more on scrolls.', suggested }));
        const savant = year === '2024' && hero.sub?.id === 'evoker' ? Math.max(0, hero.reach) : 0;
        if (savant) {
          const more = free(listOf(hero, lists, 1, hero.reach, (spell) => dataOf(spell, 's', '') === 'evocation')).filter((id) => !picks(choices, 'spellbook').includes(id));
          fields.push(pick('savant', 'Evocation spells on top', more, savant, { help: 'Evocation Savant: your school gives you two evocation spells, and one more with each new level of spells.' }));
        }
        const book = [...picks(choices, 'spellbook'), ...picks(choices, 'savant')].filter((id, index, all) => all.indexOf(id) === index && options.includes(id));
        fields.push(pick('spells', 'Prepared today', book, spellCount(hero), { help: 'The ones you can cast until your next long rest.', suggested: suggest(casting.suggested.spells, book), again: 'long rest' }));
      } else {
        fields.push(
          pick('spells', casting.word === 'Known' ? 'Spells you know' : 'Prepared spells', options, spellCount(hero), {
            help: casting.word === 'Known' ? 'With each new level you may trade one of them for another.' : `You can cast these.${cls.id === 'bard' || cls.id === 'sorcerer' || cls.id === 'warlock' ? ' With each new level you may trade one of them for another.' : ' After a long rest you may choose differently.'}`,
            suggested,
            ...(casting.word === 'Prepared' && ['cleric', 'druid', 'paladin', 'ranger'].includes(cls.id) ? { again: 'long rest' as const } : {}),
          }),
        );
      }
    }
    if (casting.kind === 'pact' && hero.has('warlock-mystic-arcanum')) {
      for (const [from, spellLevel] of [[11, 6], [13, 7], [15, 8], [17, 9]]) {
        if (level < from) continue;
        const options = free(listOf(hero, lists, spellLevel, spellLevel));
        fields.push(pick(`arcanum-${spellLevel}`, `Mystic Arcanum, level ${spellLevel}`, options, 1, { help: 'You can cast it once a day, without a slot.', suggested: suggest(casting.suggested.spells, options).slice(0, 2) }));
      }
    }
    if (hero.has('college-of-lore-magical-discoveries')) {
      const options = free(listOf(hero, ['cleric', 'druid', 'wizard'], 0, hero.reach));
      fields.push(pick('discoveries', 'Magical Discoveries', options, 2, { help: 'Two spells from the clerics, druids or wizards.', suggested: suggest('spirit-guardians fireball', options) }));
    }
    if (hero.has('college-of-lore-additional-magical-secrets') || (year === '2014' && hero.has('bard-magical-secrets'))) {
      const count = secretsAt(level) + (hero.has('college-of-lore-additional-magical-secrets') ? 2 : 0);
      const options = free(listOf(hero, ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'], 0, hero.reach)).filter((id) => ![...picks(choices, 'cantrips'), ...picks(choices, 'spells')].includes(id));
      if (count) fields.push(pick('secrets', 'Magical Secrets', options, count, { help: 'Spells from any class.', suggested: suggest('fireball counterspell spirit-guardians find-steed haste revivify', options) }));
    }
  }
  if (picked(choices, 'style') === 'blessed-warrior' || picked(choices, 'style') === 'druidic-warrior') {
    const list = picked(choices, 'style') === 'blessed-warrior' ? 'cleric' : 'druid';
    const options = free(listOf(hero, [list], 0, 0));
    fields.push(pick('style-cantrips', `Two ${list} cantrips`, options, 2, { suggested: suggest(INITIATE[list], options) }));
  }
  if (hasPact(hero, 'pact-of-the-tome')) {
    const every = ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'];
    const chosen = picks(choices, 'cantrips');
    const options = free(listOf(hero, every, 0, 0)).filter((id) => !chosen.includes(id));
    fields.push(pick('tome-cantrips', 'Cantrips in your Book of Shadows', options, 3, { help: 'From any class.', suggested: suggest('guidance light mending', options), ...(year === '2024' ? { again: 'rest' as const } : {}) }));
    if (year === '2024' || picks(choices, 'invocations').includes('book-of-ancient-secrets')) {
      const rituals = free(listOf(hero, every, 1, 1, (spell) => dataOf(spell, 'rit', false)));
      fields.push(pick('tome-rituals', 'Rituals in your Book of Shadows', rituals, 2, { help: 'Level 1 spells with the ritual tag, from any class.', suggested: suggest('find-familiar detect-magic', rituals), ...(year === '2024' ? { again: 'rest' as const } : {}) }));
    }
  }
  if (dataOf(hero.lineage, 'cantripFrom', '')) {
    const options = free(listOf(hero, [dataOf(hero.lineage, 'cantripFrom', '')], 0, 0));
    fields.push(pick('people-cantrip', `A cantrip from your people`, options, 1, { help: 'You cast it with Intelligence.', suggested: suggest(INITIATE.wizard, options) }));
  }
  if (dataOf(hero.sub, 'cantripFrom', '')) {
    const options = free(listOf(hero, [dataOf(hero.sub, 'cantripFrom', '')], 0, 0)).filter((id) => !picks(choices, 'cantrips').includes(id));
    fields.push(pick('sub-cantrip', 'One more cantrip', options, 1, { suggested: suggest(INITIATE.druid, options) }));
  }
  for (const { slot, id } of hero.feats) {
    if (id !== 'magic-initiate') continue;
    const list = initiateList(hero, slot);
    if (!list) continue;
    const where = slot === 'background' ? ', from your background' : '';
    const cantrips = free(listOf(hero, [list], 0, 0)).filter((option) => !picks(choices, 'cantrips').includes(option));
    fields.push(pick(`initiate-${slot}-cantrips`, `Two ${list} cantrips${where}`, cantrips, 2, { help: 'Magic Initiate: as often as you like.', suggested: suggest(INITIATE[list], cantrips) }));
    const spells = free(listOf(hero, [list], 1, 1)).filter((option) => !picks(choices, 'spells').includes(option));
    fields.push(pick(`initiate-${slot}-spell`, `A level 1 ${list} spell${where}`, spells, 1, { help: 'Magic Initiate: once a day for free, and with any slot you have.', suggested: suggest(INITIATE[list], spells) }));
  }
  return fields;
}

/** Whose spells Magic Initiate gives: fixed by the background, or chosen. */
export function initiateList(hero: Hero, slot: string): string | undefined {
  const fixed = slot === 'background' ? dataOf(hero.past, 'list', '') : '';
  return fixed || picked(hero.choices, `initiate-${slot}`);
}

/* ------------------------------------------------------------------------------------------ rolls */

export const castingParts = (hero: Hero, ability: Ability): Part[] => [
  { label: abilityName(ability), value: hero.mods[ability] },
  { label: 'Proficiency', value: hero.bonus },
];
export const spellDc = (hero: Hero, ability: Ability) => 8 + hero.bonus + hero.mods[ability];
export const spellAttack = (hero: Hero, ability: Ability, name: string): RollSpec => d20Roll(hero.gameId, 'attack', name, castingParts(hero, ability));

/** What a cantrip does at this level. */
export function cantripDice(spell: RuleOption, level: number): string {
  const up = dataOf<Record<string, string>>(spell, 'up', {});
  let dice = dataOf(spell, 'dr', '');
  for (const step of [5, 11, 17]) if (level >= step && up[`p${step}`]) dice = up[`p${step}`];
  return dice;
}

/** How many bolts Eldritch Blast throws. */
export function boltsOf(spell: RuleOption, level: number): number {
  const more = dataOf<Record<string, number>>(spell, 'nu', {});
  let count = dataOf(spell, 'nr', 0);
  for (const step of [5, 11, 17]) if (level >= step && more[`p${step}`]) count = more[`p${step}`];
  // The older data leaves this to the text.
  if (spell.id === 'eldritch-blast') count = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
  return count;
}

export function spellDamage(hero: Hero, spell: RuleOption, ability: Ability, dice: string, label: string): RollSpec {
  const types = dataOf<string[]>(spell, 'dt', []);
  const cantrip = levelOf(spell) === 0;
  const parts: Part[] = [];
  if (dataOf(spell, 'mod', false)) parts.push({ label: abilityName(ability), value: hero.mods[ability] });
  if (cantrip && spell.id === 'eldritch-blast' && picks(hero.choices, 'invocations').includes('agonizing-blast')) parts.push({ label: 'Agonizing Blast', value: hero.mods.cha });
  if (cantrip && types.length && ability === 'wis' && (picked(hero.choices, 'strikes') ?? '').endsWith('potent-spellcasting')) parts.push({ label: 'Potent Spellcasting', value: hero.mods.wis });
  if (hero.element && types.includes(hero.element) && ability === hero.casting?.ability) parts.push({ label: 'Elemental Affinity', value: hero.mods.cha });
  if ((hero.has('evoker-empowered-evocation') || hero.has('school-of-evocation-empowered-evocation')) && types.length && dataOf(spell, 's', '') === 'evocation') parts.push({ label: 'Empowered Evocation', value: hero.mods.int });
  // Bless and Guidance roll a die too, but it hurts nobody.
  const kind = dataOf(spell, 'heal', false) ? 'heal' : types.length ? 'damage' : 'bonus';
  return diceRoll(hero.gameId, kind, label, dice, parts, types[0]);
}

/** The buttons of a spell: the attack, the damage or healing, and the same with the higher slots this hero has. */
export function spellRolls(hero: Hero, spell: RuleOption, ability: Ability): RollSpec[] {
  const level = levelOf(spell);
  const rolls: RollSpec[] = [];
  if (dataOf(spell, 'atk', false)) rolls.push(spellAttack(hero, ability, spell.name));
  const dice = level === 0 ? cantripDice(spell, hero.level) : dataOf(spell, 'dr', '');
  if (!/\d+d\d+/.test(dice)) return rolls;
  const bolts = boltsOf(spell, hero.level);
  rolls.push(spellDamage(hero, spell, ability, dice, bolts > 1 || dataOf(spell, 'nr', 0) > 1 ? `${spell.name}, each bolt` : spell.name));
  if (level > 0) {
    const up = dataOf<Record<string, string>>(spell, 'up', {});
    const highest = Math.max(hero.reach, 0);
    for (let slot = level + 1; slot <= highest && rolls.length < 5; slot++) {
      const more = up[`s${slot}`];
      if (more && /\d+d\d+/.test(more)) rolls.push(spellDamage(hero, spell, ability, more, `${spell.name}, level ${slot} slot`));
    }
  }
  return rolls;
}

export type { Choices };
