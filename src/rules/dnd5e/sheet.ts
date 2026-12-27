import type { DerivedSheet, DiceGroup, Feature, RollSpec, RuleOption, Vital } from '../types';
import { dataOf, numberOf, picked, picks } from '../shared/creation';
import { signed } from '../shared/roll';
import { ABILITIES, type Ability, abilityName, capital, d20Roll, diceRoll, type Part, SKILLS } from './core';
import { armorWords, weaponWords } from './catalog';
import type { Effects } from './effects-2024';
import { MARTIAL_DIE, MONK_SPEED } from './effects-2024';
import { at, type Hero, trainedWith } from './hero';
import { readItems } from './make';
import { boltsOf, cantripDice, castingParts, hasPact, knownSpells, spellCount, spellDc, spellRolls } from './spells';

/** Works out every number of a hero. Both editions share it, and say in `Edition` where they differ. */
export interface Edition {
  effects: Effects;
  /** Features that begin later than their list says. */
  traitLevel: Record<string, number>;
  /** What each weapon trick does, by its id. */
  trick: (id: string) => string;
}

const part = (label: string, value: number): Part => ({ label, value });

/* ------------------------------------------------------------------------------------------ equipment */

export interface Owned {
  weapons: RuleOption[];
  armor: RuleOption[];
  inventory: { id?: string; name: string; quantity: number; note?: string }[];
  gold: number;
}

export function belongings(hero: Hero): Owned {
  const { look, choices } = hero;
  const owned: Owned = { weapons: [], armor: [], inventory: [], gold: 0 };
  const add = (id: string, quantity = 1, note?: string) => {
    const weapon = look.get('weapons', id) ?? look.get('magic-weapons', id);
    const armor = look.get('armor', id) ?? look.get('magic-armor', id);
    const option = weapon ?? armor ?? look.get('gear', id) ?? look.get('magic-items', id);
    if (!option) return;
    if (weapon && !owned.weapons.includes(weapon)) owned.weapons.push(weapon);
    if (armor && !owned.armor.includes(armor)) owned.armor.push(armor);
    const known = owned.inventory.find((entry) => entry.id === id);
    if (known) known.quantity += quantity;
    else owned.inventory.push({ id, name: option.name, quantity, ...(note ? { note } : {}) });
    for (const [inside, count] of dataOf<[string, number][]>(option, 'contents', [])) {
      const thing = look.get('gear', inside);
      if (!thing) continue;
      const same = owned.inventory.find((entry) => entry.id === inside);
      if (same) same.quantity += count * quantity;
      else owned.inventory.push({ id: inside, name: thing.name, quantity: count * quantity, note: option.name });
    }
  };
  const kit = look.get('kits', picked(choices, 'kit'));
  if (kit && (!kit.parent || kit.parent === hero.cls?.id)) {
    for (const [id, count] of readItems(dataOf(kit, 'items', ''))) add(id, count);
    owned.gold += dataOf(kit, 'gold', 0);
  }
  if (hero.past) {
    if (picked(choices, 'background-kit') === 'background-gold') owned.gold += dataOf(hero.past, 'otherGold', 0);
    else {
      for (const [id, count] of readItems(dataOf(hero.past, 'items', ''))) add(id, count);
      owned.gold += dataOf(hero.past, 'gold', 0);
    }
  }
  for (const field of ['weapons', 'armor', 'gear', 'magic-weapons', 'magic-armor', 'magic-items']) for (const id of picks(choices, field)) add(id, 1, field.startsWith('magic') ? 'Magic' : undefined);
  if (owned.gold) owned.inventory.push({ id: 'gold', name: 'Gold pieces', quantity: owned.gold });
  return owned;
}

/* ---------------------------------------------------------------------------------------- armor class */

/** Magic items that always count: Armor Class and saving throws. */
const PROTECTION: Record<string, { ac?: number; saves?: number; bare?: boolean }> = {
  'ring-of-protection': { ac: 1, saves: 1 },
  'cloak-of-protection': { ac: 1, saves: 1 },
  'bracers-of-defense': { ac: 2, bare: true },
  'ioun-stone-of-protection': { ac: 1 },
};

const styles = (hero: Hero) => [...picks(hero.choices, 'style'), ...picks(hero.choices, 'style-2')];

function armorClass(hero: Hero, owned: Owned): { value: number; detail: string; worn?: RuleOption } {
  const { mods } = hero;
  const trained = (option: RuleOption) => hero.armor.has(dataOf(option, 'weight', 'light'));
  const shields = owned.armor.filter((option) => dataOf(option, 'weight', '') === 'shield' && trained(option)).sort((a, b) => dataOf(b, 'ac', 0) - dataOf(a, 'ac', 0));
  const shield = shields[0];
  const items = picks(hero.choices, 'magic-items').map((id) => PROTECTION[id]).filter((entry) => entry !== undefined);
  const always = items.filter((entry) => !entry.bare).reduce((sum, entry) => sum + (entry.ac ?? 0), 0);
  const bareBonus = items.filter((entry) => entry.bare).reduce((sum, entry) => sum + (entry.ac ?? 0), 0);

  interface Way { value: number; detail: string; worn?: RuleOption; shield: boolean }
  const ways: Way[] = [{ value: 10 + mods.dex + bareBonus * (shield ? 0 : 1), detail: `10, Dexterity ${signed(mods.dex)}`, shield: true }];
  const add = (value: number, detail: string, withShield = true, worn?: RuleOption) => ways.push({ value, detail, shield: withShield, ...(worn ? { worn } : {}) });
  if (hero.has('barbarian-unarmored-defense')) add(10 + mods.dex + mods.con, `10, Dexterity ${signed(mods.dex)}, Constitution ${signed(mods.con)}`);
  if (hero.has('monk-unarmored-defense')) add(10 + mods.dex + mods.wis + bareBonus, `10, Dexterity ${signed(mods.dex)}, Wisdom ${signed(mods.wis)}`, false);
  if (hero.has('draconic-sorcery-draconic-resilience')) add(10 + mods.dex + mods.cha, `10, Dexterity ${signed(mods.dex)}, Charisma ${signed(mods.cha)}`);
  if (hero.has('draconic-bloodline-draconic-resilience')) add(13 + mods.dex, `13, Dexterity ${signed(mods.dex)}`);
  for (const option of owned.armor) {
    const weight = dataOf(option, 'weight', 'light');
    if (weight === 'shield' || !trained(option)) continue;
    const dex = weight === 'light' ? mods.dex : weight === 'medium' ? Math.min(2, mods.dex) : 0;
    const style = styles(hero).includes('defense') ? 1 : 0;
    add(dataOf(option, 'ac', 10) + dex + style, `${option.name} ${dataOf(option, 'ac', 10)}${dex ? `, Dexterity ${signed(dex)}` : ''}${style ? ', Defense +1' : ''}`, true, option);
  }
  const total = (way: Way) => way.value + (way.shield && shield ? dataOf(shield, 'ac', 2) : 0);
  const best = ways.reduce((a, b) => (total(b) > total(a) ? b : a));
  const withShield = best.shield && shield;
  return {
    value: total(best) + always,
    detail: `${best.detail}${withShield ? `, ${shield.name.toLowerCase()} +${dataOf(shield, 'ac', 2)}` : ''}${always ? `, magic +${always}` : ''}`,
    ...(best.worn ? { worn: best.worn } : {}),
  };
}

/* ------------------------------------------------------------------------------------------- attacks */

const RANGED_WORDS = (range: number[]) => (range.length > 1 ? `${range[0]} feet, up to ${range[1]} with Disadvantage` : `${range[0] ?? 5} feet`);

function attacks(hero: Hero, owned: Owned, edition: Edition): DerivedSheet['attacks'] {
  const { mods, bonus, level } = hero;
  const made: DerivedSheet['attacks'] = [];
  const chosen = styles(hero);
  const masteries = new Set(picks(hero.choices, 'masteries'));
  const critical = hero.has('champion-superior-critical') ? 18 : hero.has('champion-improved-critical') ? 19 : 20;
  const monk = hero.has('monk-martial-arts');
  const martialDie = hero.year === '2024' ? at(MARTIAL_DIE, level) : [4, 6, 8, 10][level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0];
  // The newer rules let a warlock fight with Charisma.
  const pact = hero.year === '2024' && hasPact(hero, 'pact-of-the-blade');

  for (const weapon of owned.weapons) {
    const properties = dataOf<string[]>(weapon, 'properties', []);
    const ranged = dataOf(weapon, 'ranged', false);
    const trained = trainedWith(hero, weapon);
    const monkWeapon = monk && !ranged && (!dataOf(weapon, 'martial', false) || properties.includes('light') || weapon.id === 'shortsword') && !properties.includes('heavy') && !properties.includes('two-handed');
    const options: Ability[] = ranged ? ['dex'] : properties.includes('finesse') || monkWeapon ? ['str', 'dex'] : ['str'];
    if (pact && !ranged) options.push('cha');
    const ability = options.reduce((best, id) => (mods[id] > mods[best] ? id : best));
    const magic = dataOf(weapon, 'bonus', 0);
    const hit = d20Roll(
      hero.gameId,
      'attack',
      weapon.name,
      [part(abilityName(ability), mods[ability]), ...(trained ? [part('Proficiency', bonus)] : []), part('Magic', magic), ...(ranged && chosen.includes('archery') ? [part('Archery', 2)] : [])],
      { critical },
    );
    const type = dataOf(weapon, 'type', '');
    const oneHand = !properties.includes('two-handed') && !ranged;
    const strike = (dice: string, label: string, bothHands: boolean): RollSpec | undefined => {
      if (!/\d+d\d+/.test(dice)) return undefined;
      const better = monkWeapon && /^1d(\d+)$/.test(dice) && Number(dice.slice(2)) < martialDie ? `1d${martialDie}` : dice;
      const sturdy: Partial<DiceGroup> = bothHands && !ranged && chosen.includes('great-weapon-fighting') ? (hero.year === '2024' ? { minimum: 3 } : { reroll: { below: 2, once: true } }) : {};
      return diceRoll(
        hero.gameId,
        'damage',
        label,
        better,
        [part(abilityName(ability), mods[ability]), part('Magic', magic), ...(oneHand && !bothHands && chosen.includes('dueling') ? [part('Dueling', 2)] : [])],
        type || undefined,
        sturdy,
      );
    };
    const mastery = dataOf(weapon, 'mastery', '');
    const range = dataOf<number[]>(weapon, 'range', []);
    const text = [
      properties.length ? `${properties.map((id) => capital(id)).join(', ')}.` : '',
      mastery && masteries.has(dataOf(weapon, 'base', weapon.id)) ? `**${capital(mastery)}.** ${edition.trick(mastery)}` : '',
      trained ? '' : 'You are not trained with it, so your Proficiency Bonus is missing.',
    ].filter(Boolean).join('\n\n');
    const damage = strike(dataOf(weapon, 'damage', ''), weapon.name, properties.includes('two-handed'));
    made.push({ id: weapon.id, name: weapon.name, attack: hit, ...(damage ? { damage } : {}), range: ranged || range.length ? `${ranged ? '' : `${properties.includes('reach') ? 10 : 5} feet, thrown `}${RANGED_WORDS(range)}` : `${properties.includes('reach') ? 10 : 5} feet`, text: damage ? text : [`${dataOf(weapon, 'damage', '') === '1' ? `${Math.max(1, 1 + mods[ability])} ${type} damage. ` : ''}${text}`].join('') });
    const two = strike(dataOf(weapon, 'two', ''), `${weapon.name} in both hands`, true);
    if (two) made.push({ id: `${weapon.id}-two-hands`, name: `${weapon.name}, both hands`, attack: { ...hit, label: `${weapon.name} in both hands` }, damage: two, range: `${properties.includes('reach') ? 10 : 5} feet`, text });
  }

  /* Bare hands */
  const fists: Ability = monk && mods.dex > mods.str ? 'dex' : 'str';
  const flat = Math.max(0, 1 + mods[fists]);
  made.push({
    id: 'unarmed-strike',
    name: 'Unarmed strike',
    attack: d20Roll(hero.gameId, 'attack', 'Unarmed strike', [part(abilityName(fists), mods[fists]), part('Proficiency', bonus)], { critical }),
    ...(monk ? { damage: diceRoll(hero.gameId, 'damage', 'Unarmed strike', `1d${martialDie}`, [part(abilityName(fists), mods[fists])], 'bludgeoning') } : {}),
    range: '5 feet',
    text: monk ? 'Fists, feet, elbows, your head.' : `${flat} bludgeoning damage. ${hero.year === '2024' ? `Or grab or push somebody instead: they need a Strength or Dexterity save, DC ${8 + mods.str + bonus}.` : 'To grab or push somebody, roll Athletics against their Athletics or Acrobatics.'}`,
  });

  /* Cantrips that hurt are the weapons of those who cast. */
  for (const { id, ability } of knownSpells(hero)) {
    const spell = hero.look.get('spells', id);
    if (!spell || dataOf(spell, 'l', 0) !== 0 || dataOf(spell, 'heal', false)) continue;
    const rolls = spellRolls(hero, spell, ability);
    const damage = rolls.find((roll) => roll.rollType === 'damage');
    if (!damage) continue;
    const save = dataOf(spell, 'sv', '');
    const attack = rolls.find((roll) => roll.rollType === 'attack');
    const bolts = boltsOf(spell, level);
    made.push({ id: `cantrip-${id}`, name: spell.name, ...(attack ? { attack } : {}), damage, range: dataOf(spell, 'r', ''), text: save && !attack ? `They need a ${abilityName(save)} save, DC ${spellDc(hero, ability)}.` : `${spell.summary.replace(/\d+d\d+/, cantripDice(spell, level))}${bolts > 1 ? ` You throw ${bolts} of them, each with its own roll.` : ''}` });
  }
  return made;
}

/* -------------------------------------------------------------------------------------------- vitals */

const COLORS = { hp: '#c0392b', temp: '#5b8fb9', dice: '#a9743c', good: '#4f9d69', bad: '#7a2c2c', slot: '#6b5bd2', focus: '#2f9c95', holy: '#d9a52a', star: '#e2b93b' };

function vitals(hero: Hero): Vital[] {
  const { level, rules, mods, slots, pact, year } = hero;
  const die = rules?.hitDie ?? 8;
  const rolled = Math.round(numberOf(hero.choices, 'hp-rolled', 0));
  const perLevel = dataOf(hero.species, 'hpPerLevel', 0) + dataOf(hero.lineage, 'hpPerLevel', 0) + (hero.has('draconic-sorcery-draconic-resilience') || hero.has('draconic-bloodline-draconic-resilience') ? 1 : 0);
  // Every level gives at least 1, even with a bad Constitution.
  const later = level < 2 ? 0 : rolled > 0 ? Math.max(level - 1, Math.min(rolled, die * (level - 1)) + mods.con * (level - 1)) : Math.max(1, die / 2 + 1 + mods.con) * (level - 1);
  const hp = Math.max(1, die + mods.con) + later + perLevel * level;
  const list: Vital[] = [
    { id: 'hp', label: 'Hit Points', max: hp, start: hp, style: 'pool', display: 'bar', color: COLORS.hp, help: 'How much you can take. At 0 you fall unconscious.', recovers: 'long rest' },
    { id: 'temp-hp', label: 'Temporary', max: 200, start: 0, style: 'pool', display: 'bar', color: COLORS.temp, help: 'Extra points from spells and features. They go first, they don’t add up, and a long rest ends them.', recovers: 'long rest' },
    { id: 'hit-dice', label: `Hit Dice (d${die})`, max: level, start: level, style: 'pool', display: 'pips', color: COLORS.dice, help: 'Spend them in a short rest to get Hit Points back.', ...(year === '2024' ? { recovers: 'long rest' as const } : {}) },
  ];
  slots.forEach((count, index) => list.push({ id: `slots-${index + 1}`, label: `Level ${index + 1} slots`, max: count, start: count, style: 'pool', display: 'pips', color: COLORS.slot, help: `Casting a level ${index + 1} spell uses one up. A higher slot often makes the spell stronger.`, recovers: 'long rest' }));
  if (pact) list.push({ id: 'pact', label: `Pact slots (level ${pact.level})`, max: pact.count, start: pact.count, style: 'pool', display: 'pips', color: COLORS.slot, help: `Few, but all of level ${pact.level}, and back after every rest.`, recovers: 'rest' });
  if (hero.has('monk-monks-focus') || hero.has('monk-ki')) list.push({ id: 'focus', label: year === '2024' ? 'Focus Points' : 'Ki points', max: level, start: level, style: 'pool', display: 'pips', color: COLORS.focus, help: 'They pay for your special moves.', recovers: 'rest' });
  if (hero.has('sorcerer-font-of-magic')) list.push({ id: 'sorcery-points', label: 'Sorcery Points', max: level, start: level, style: 'pool', display: 'pips', color: COLORS.focus, help: 'They bend spells, or turn into spell slots.', recovers: 'long rest' });
  if (hero.has('paladin-lay-on-hands')) list.push({ id: 'lay-on-hands', label: 'Lay On Hands', max: level * 5, start: level * 5, style: 'pool', display: 'bar', color: COLORS.holy, help: 'Healing in your hands: as much of it as you like at a time. 5 points cure poison.', recovers: 'long rest' });
  list.push(
    { id: 'inspiration', label: year === '2024' ? 'Heroic Inspiration' : 'Inspiration', max: 1, start: hero.species?.id === 'human' && year === '2024' ? 1 : 0, style: 'pool', display: 'pips', color: COLORS.star, help: year === '2024' ? 'Spend it to roll any die again. You must use the new number.' : 'Spend it for Advantage on a roll.', ...(hero.species?.id === 'human' && year === '2024' ? { recovers: 'long rest' as const } : {}) },
    { id: 'death-successes', label: 'Death saves passed', max: 3, start: 0, style: 'damage', display: 'pips', color: COLORS.good, help: 'Three and you are stable. Cleared when you get Hit Points back.', recovers: 'long rest' },
    { id: 'death-failures', label: 'Death saves failed', max: 3, start: 0, style: 'damage', display: 'pips', color: COLORS.bad, help: 'Three and the story of this hero ends.', recovers: 'long rest' },
  );
  return list;
}

/* ------------------------------------------------------------------------------------------ features */

function features(hero: Hero, edition: Edition): Feature[] {
  const { look, choices, level } = hero;
  const made: Feature[] = [];
  const add = (feature: Feature, source?: string) => {
    if (made.some((entry) => entry.id === feature.id)) return;
    const effect = edition.effects[feature.id]?.(hero) ?? {};
    made.push({
      ...feature,
      ...(source ? { source } : {}),
      text: effect.now ? `**For you:** ${effect.now}\n\n${feature.text}` : feature.text,
      ...(effect.uses ? { uses: effect.uses } : {}),
      ...(effect.roll ? { roll: effect.roll } : {}),
    });
  };
  const option = (collection: string, id: string | undefined, source: string) => {
    const found = look.get(collection, id);
    if (found) add({ id: `${collection}-${found.id}`, name: found.name, text: found.text ?? found.summary }, source);
  };
  for (const feature of hero.features) add(feature);
  option('class-options', picked(choices, 'order'), hero.cls?.name ?? '');
  option('class-options', hero.sub ? picked(choices, 'affinity') : undefined, hero.sub?.name ?? '');
  if (hero.year === '2014') {
    if (hero.has('warlock-pact-boon')) option('class-options', picked(choices, 'pact'), hero.cls?.name ?? '');
    if (hero.sub?.id === 'hunter') for (const field of ['prey', 'tactics', 'multiattack', 'superior-defense']) option('class-options', picked(choices, field), hero.sub.name);
  }
  for (const id of styles(hero)) option('styles', id, 'Fighting style');
  if (hero.has('warlock-eldritch-invocations')) for (const id of picks(choices, 'invocations')) option('invocations', id, 'Invocation');
  if (hero.has('sorcerer-metamagic')) for (const id of picks(choices, 'metamagic')) option('metamagic', id, 'Metamagic');
  for (const { id, slot } of hero.feats) if (id !== 'ability-score-improvement') option('feats', id, slot === 'background' ? (hero.past?.name ?? 'Background') : slot === 'species' ? (hero.species?.name ?? 'Species') : 'Feat');
  for (const from of [hero.species, hero.lineage]) for (const feature of from?.features ?? []) if ((edition.traitLevel[feature.id] ?? feature.level ?? 1) <= level) add(feature, hero.species?.name);
  for (const feature of hero.past?.features ?? []) add(feature, hero.past?.name);
  if (hero.lineage?.text && !hero.lineage.features?.length) add({ id: `lineage-${hero.lineage.id}`, name: hero.lineage.name, text: hero.lineage.text }, hero.species?.name);
  return made;
}

/* -------------------------------------------------------------------------------------------- powers */

function powers(hero: Hero): DerivedSheet['powers'] {
  const { look, casting, slots, pact } = hero;
  const known = knownSpells(hero);
  if (!known.length) return [];
  const groups: DerivedSheet['powers'] = [];
  const levelOf = (id: string) => dataOf(look.get('spells', id), 'l', 0);
  const rollsOf = (list: typeof known) => {
    const rolls: Record<string, RollSpec[]> = {};
    for (const { id, ability } of list) {
      const spell = look.get('spells', id);
      const made = spell ? spellRolls(hero, spell, ability) : [];
      if (made.length) rolls[id] = made;
    }
    return rolls;
  };
  for (let level = 0; level <= 9; level++) {
    const here = known.filter((spell) => levelOf(spell.id) === level);
    if (!here.length) continue;
    const extra = here.filter((spell) => spell.from).map((spell) => `${look.get('spells', spell.id)?.name} (${spell.from}${casting?.ability !== spell.ability ? `, ${abilityName(spell.ability)}` : ''})`);
    const how = level === 0 ? 'As often as you like.' : pact ? (level <= pact.level ? `Cast with your pact slots, as level ${pact.level}.` : 'Once a day.') : slots[level - 1] ? `${slots[level - 1]} ${slots[level - 1] === 1 ? 'slot' : 'slots'}.` : 'Once a day each.';
    const rolls = rollsOf(here);
    groups.push({
      label: level ? `Level ${level}` : 'Cantrips',
      collection: 'spells',
      ids: here.map((spell) => spell.id),
      note: [how, extra.length ? `Extra: ${extra.join(', ')}.` : ''].filter(Boolean).join(' '),
      ...(Object.keys(rolls).length ? { rolls } : {}),
    });
  }
  if (casting?.book) {
    const ready = new Set(known.map((spell) => spell.id));
    const rest = [...picks(hero.choices, 'spellbook'), ...picks(hero.choices, 'savant')].filter((id, index, all) => look.get('spells', id) && !ready.has(id) && all.indexOf(id) === index);
    if (rest.length) groups.push({ label: 'In your book, not prepared', collection: 'spells', ids: rest, note: 'You may cast the rituals among them straight from the book.', limit: spellCount(hero) });
  }
  return groups;
}

/* ------------------------------------------------------------------------------------------- the sheet */

export function deriveSheet(hero: Hero, edition: Edition): DerivedSheet {
  const { look, level, mods, scores, bonus, choices, year, gameId } = hero;
  const owned = belongings(hero);
  const ac = armorClass(hero, owned);
  const items = picks(choices, 'magic-items').map((id) => PROTECTION[id]).filter((entry) => entry !== undefined);
  const saveBonus = items.reduce((sum, entry) => sum + (entry.saves ?? 0), 0);
  const aura = hero.has('paladin-aura-of-protection') ? Math.max(1, mods.cha) : 0;
  const lucky: Partial<DiceGroup> = hero.species?.id === 'halfling' ? { reroll: { below: 1, once: true } } : {};
  const steady = hero.has('rogue-reliable-talent') ? 10 : 0;
  const half = hero.has('bard-jack-of-all-trades') ? Math.floor(bonus / 2) : 0;
  const athlete = year === '2014' && hero.has('champion-remarkable-athlete') ? Math.ceil(bonus / 2) : 0;
  const order = picked(choices, 'order');

  const skills: DerivedSheet['skills'] = SKILLS.map((skill) => {
    const rank = hero.skills[skill.id] ?? 0;
    const small = !rank && half ? half : !rank && athlete && ['str', 'dex', 'con'].includes(skill.ability) ? athlete : 0;
    const wise = (order === 'thaumaturge' && ['arcana', 'religion'].includes(skill.id)) || (order === 'magician' && ['arcana', 'nature'].includes(skill.id)) ? Math.max(1, mods.wis) : 0;
    const parts = [part(abilityName(skill.ability), mods[skill.ability]), part(rank === 2 ? 'Expertise' : 'Proficiency', rank * bonus), part(half && small ? 'Jack of All Trades' : 'Remarkable Athlete', small), part('Wisdom', wise)];
    return {
      id: skill.id,
      label: skill.label,
      trait: skill.ability,
      modifier: parts.reduce((sum, entry) => sum + entry.value, 0),
      trained: rank === 2 ? 2 : rank === 1 ? 1 : small ? 0.5 : 0,
      roll: d20Roll(gameId, 'check', skill.label, parts, { die: { ...lucky, ...(rank && steady ? { minimum: steady } : {}) } }),
    };
  });
  for (const ability of ABILITIES) {
    const trained = hero.saves.has(ability.id);
    const parts = [part(ability.label, mods[ability.id]), part('Proficiency', trained ? bonus : 0), part('Aura of Protection', aura), part('Magic', saveBonus)];
    skills.push({
      id: `save-${ability.id}`,
      label: `${ability.label} save`,
      trait: ability.id,
      modifier: parts.reduce((sum, entry) => sum + entry.value, 0),
      trained: trained ? 1 : 0,
      group: 'Saving throws',
      roll: d20Roll(gameId, 'save', `${ability.label} save`, parts, { die: lucky }),
    });
  }

  /* Speed */
  const heavy = ac.worn && dataOf(ac.worn, 'strength', 0) > scores.str && !(year === '2014' && hero.species?.id === 'dwarf');
  const wornWeight = dataOf(ac.worn, 'weight', '');
  const hasShield = owned.armor.some((option) => dataOf(option, 'weight', '') === 'shield' && hero.armor.has('shield'));
  const speed =
    dataOf(hero.lineage, 'speed', dataOf(hero.species, 'speed', 30)) +
    (hero.has('barbarian-fast-movement') && wornWeight !== 'heavy' ? 10 : 0) +
    (hero.has('monk-unarmored-movement') && !ac.worn && !hasShield ? at(MONK_SPEED, level) : 0) +
    (hero.has('ranger-roving') && wornWeight !== 'heavy' ? 10 : 0) -
    (heavy ? 10 : 0);

  const alert = hero.feats.some((feat) => feat.id === 'alert');
  const initiative = [part('Dexterity', mods.dex), part('Alert', alert ? bonus : 0), part('Jack of All Trades', year === '2014' ? half : 0), part('Remarkable Athlete', half ? 0 : athlete)];
  const start = initiative.reduce((sum, entry) => sum + entry.value, 0);
  const perception = skills.find((skill) => skill.id === 'perception')?.modifier ?? 0;
  const darkvision = Math.max(dataOf(hero.species, 'darkvision', 0), dataOf(hero.lineage, 'darkvision', 0));
  const resist = [
    ...new Set([
      ...dataOf<string[]>(hero.species, 'resist', []),
      ...dataOf<string[]>(hero.lineage, 'resist', []),
      ...(year === '2024' && hero.element ? [hero.element] : []),
    ]),
  ].filter(Boolean);
  const veteran = year === '2014' && hero.cls?.id === 'fighter';
  const secrets = hasPact(hero, 'pact-of-the-blade') ? picks(choices, 'invocations') : [];
  const blade = secrets.includes('devouring-blade') ? 3 : secrets.includes('thirsting-blade') ? 2 : 1;
  const swings = blade > 1 ? blade : hero.has('fighter-three-extra-attacks') || (veteran && level >= 20) ? 4 : hero.has('fighter-two-extra-attacks') || (veteran && level >= 11) ? 3 : hero.features.some((feature) => /-extra-attack$/.test(feature.id)) ? 2 : 1;
  const sizeId = picked(choices, 'size') ?? dataOf<string[]>(hero.species, 'sizes', ['medium'])[0];
  const size = sizeId === 'small' ? 'small' : 'medium';

  const stats: DerivedSheet['stats'] = [
    { id: 'ac', label: 'Armor Class', value: String(ac.value), detail: ac.detail, help: 'An attack against you must reach this number.' },
    { id: 'initiative', label: 'Initiative', value: signed(start), detail: 'Roll it when a fight begins.', help: 'Who acts first. The highest number begins.' },
    { id: 'speed', label: 'Speed', value: `${speed} ft`, ...(heavy ? { detail: 'Your armor is too heavy for you: 10 feet less.' } : {}), help: 'How far you can move on your turn. One square is 5 feet.' },
    { id: 'proficiency', label: 'Proficiency Bonus', value: signed(bonus), help: 'You add it to everything that you are trained in.' },
    { id: 'passive-perception', label: 'Passive Perception', value: String(10 + perception), help: 'What you notice without looking for it.' },
  ];
  const own = hero.casting && knownSpells(hero).length ? hero.casting.ability : undefined;
  if (own) {
    stats.push(
      { id: 'spell-dc', label: 'Spell save DC', value: String(spellDc(hero, own)), detail: `With ${abilityName(own)}.`, help: 'Whoever resists your spell must roll this number.' },
      { id: 'spell-attack', label: 'Spell attack', value: signed(castingParts(hero, own).reduce((sum, entry) => sum + entry.value, 0)), detail: `With ${abilityName(own)}.`, help: 'Add it to a d20 when a spell says “spell attack”.' },
    );
  }
  if (swings > 1) stats.push({ id: 'attacks', label: 'Attacks', value: String(swings), ...(blade > 1 ? { detail: 'With your pact weapon.' } : {}), help: 'So many attacks with each Attack action.' });
  if (darkvision) stats.push({ id: 'darkvision', label: 'Darkvision', value: `${darkvision} ft`, help: 'You see in the dark as if it were dim light, without colors.' });
  if (resist.length) stats.push({ id: 'resistances', label: 'Resistances', value: resist.map(capital).join(', '), help: 'You take half damage from these.' });

  const conSave = skills.find((skill) => skill.id === 'save-con');
  const hitDie = diceRoll(gameId, 'hit-die', 'Hit Die', `1d${hero.rules?.hitDie ?? 8}`, [part('Constitution', mods.con)]);
  const languages = ['Common', ...look.many('languages', picks(choices, 'languages')).map((entry) => entry.name), ...(hero.has('druid-druidic') ? ['Druidic'] : []), ...(hero.has('rogue-thieves-cant') ? ['Thieves’ Cant'] : []), ...dataOf<string[]>(hero.species, 'languages', [])];
  const nameOf = (id: string) => (look.get('weapons', id) ?? look.get('gear', id))?.name ?? id;
  const saved = conSave ? [{ id: 'concentration', label: 'Concentration', value: signed(conSave.modifier), help: 'Roll this when you are hurt while you hold a spell. The DC is 10 or half the damage.' }] : [];
  if (own) stats.push(...saved);

  return {
    gameId,
    level,
    headline: `Level ${level} ${[hero.lineage && year === '2014' && hero.species?.id !== 'dragonborn' ? hero.lineage.name : hero.species?.name, hero.cls?.name ?? 'adventurer'].filter(Boolean).join(' ')}${hero.sub ? ` (${hero.sub.name})` : ''}`,
    traits: ABILITIES.map((ability) => ({
      id: ability.id,
      label: ability.label,
      short: ability.short,
      score: scores[ability.id],
      modifier: mods[ability.id],
      help: ability.help,
      roll: d20Roll(
        gameId,
        'check',
        `${ability.label} check`,
        [part(ability.label, mods[ability.id]), part('Jack of All Trades', year === '2014' ? half : 0), part('Remarkable Athlete', !half && ['str', 'dex', 'con'].includes(ability.id) ? athlete : 0)],
        { die: lucky },
      ),
    })),
    vitals: vitals(hero),
    stats,
    skills,
    skillsLabel: 'Skills and saving throws',
    skillsHelp: 'A filled mark means that you are trained and add your Proficiency Bonus.',
    attacks: attacks(hero, owned, edition),
    features: features(hero, edition),
    powers: powers(hero),
    proficiencies: [
      { label: 'Armor', values: armorWords(hero.armor).map(capital) },
      { label: 'Weapons', values: [...new Set(weaponWords(hero.weapons, nameOf).map(capital))] },
      { label: 'Tools', values: hero.tools.map((id) => nameOf(id)) },
      { label: 'Languages', values: [...new Set(languages)] },
    ].filter((entry) => entry.values.length),
    inventory: owned.inventory,
    speedFeet: speed,
    size,
    restMoves: restMoves(hero, hitDie),
  };
}

function restMoves(hero: Hero, hitDie: RollSpec): DerivedSheet['restMoves'] {
  const spend = {
    repeat: true,
    moves: [{ id: 'hit-die', label: 'Spend a Hit Die', help: 'Roll it, add your Constitution, and get that many Hit Points back. As often as you have dice.', gives: [{ vital: 'hp', amount: hitDie }], cost: { vital: 'hit-dice', amount: 1 } }],
  };
  if (hero.year === '2024') return { short: spend };
  return { short: spend, long: { pick: 1, moves: [{ id: 'hit-dice-back', label: 'Get Hit Dice back', help: 'Half of all your Hit Dice, at least one.', gives: [{ vital: 'hit-dice', amount: Math.max(1, Math.floor(hero.level / 2)) }] }] } };
}

/** Things that are allowed but cost something, so the creator mentions them. */
export function remarks(hero: Hero): string[] {
  const owned = belongings(hero);
  const notes: string[] = [];
  for (const option of owned.armor) {
    const weight = dataOf(option, 'weight', 'light');
    if (!hero.armor.has(weight)) notes.push(`You are not trained with ${option.name}, so your Armor Class leaves it out.`);
    else if (dataOf(option, 'strength', 0) > hero.scores.str) notes.push(`${option.name} needs Strength ${dataOf(option, 'strength', 0)}. Without it you are 10 feet slower.`);
  }
  return notes;
}
