import type { Choices, CreationStep, DerivedSheet, Feature, PickField, Problem, RollSpec, RuleOption, RulesetData } from '../types';
import { checkSteps, clamp, dataOf, ids, lookup, type Lookup, numberOf, picked, picks, recordOf, textOf } from '../shared/creation';
import { group, signed, spec } from '../shared/roll';
import { attackBonus, type Basic, bestSaves, experience, slotsAt, thiefSkills, turning } from './classes';
import type { WeaponData } from './gear';
import { ABILITIES, type AbilityId, abilityRoll, abilityTarget, attackRoll, bonusOf, chanceRoll, damageRoll, GAME, percentRoll, SAVES, saveRoll } from './rolls';
import { spellRolls } from './spells';

/** Making a hero, and working out the sheet. */

const pick = (id: string, label: string, collection: string, options: string[], max: number, rest: Partial<PickField> = {}): PickField => ({ kind: 'pick', id, label, collection, options, min: max, max, layout: 'list', ...rest });
const levelOf = (choices: Choices) => clamp(Math.round(numberOf(choices, 'level', 1)), 1, 20);
const START_GOLD = 105;

interface Hero {
  race?: RuleOption;
  cls?: RuleOption;
  level: number;
  kinds: Basic[];
  caster?: Basic;
  slots: number[];
}
function heroOf(look: Lookup, choices: Choices): Hero {
  const race = look.get('races', picked(choices, 'race'));
  const cls = look.get('classes', picked(choices, 'class'));
  const level = levelOf(choices);
  const kinds = dataOf<Basic[]>(cls, 'kinds', []);
  const caster = kinds.find((kind) => kind === 'cleric' || kind === 'magic-user');
  return { race, cls, level, kinds, caster, slots: caster ? slotsAt(caster, level) : [0, 0, 0, 0, 0, 0] };
}

/** What this class and this people may use. Nobody chosen yet: everything. */
function weaponsFor(look: Lookup, { race, cls }: Hero): string[] {
  const allowed = dataOf<string[] | undefined>(cls, 'weapons', undefined);
  const banned = dataOf<string[]>(race, 'banned', []);
  return look.all('weapons').filter((weapon) => (!allowed || allowed.includes(weapon.id)) && !banned.includes(weapon.id) && !(dataOf(race, 'small', false) && dataOf(weapon, 'size', 'S') === 'L')).map(({ id }) => id);
}
const armorFor = (look: Lookup, { cls }: Hero) => dataOf<string[]>(cls, 'armor', ids(look.all('armor')));

const spellsOf = (look: Lookup, caster: Basic, level: number) => ids(look.all('spells').filter((spell) => dataOf(spell, caster, 0) === level));

const EASY: Record<string, string[]> = {
  'magic-user-1': ['sleep', 'magic-missile', 'charm-person', 'shield', 'light', 'detect-magic', 'floating-disc'],
  'magic-user-2': ['web', 'invisibility', 'mirror-image', 'knock', 'levitate'],
  'magic-user-3': ['fireball', 'lightning-bolt', 'fly', 'haste', 'dispel-magic'],
  'cleric-1': ['cure-light-wounds', 'light', 'protection-from-evil', 'detect-magic', 'remove-fear'],
  'cleric-2': ['hold-person', 'bless', 'silence-15-radius', 'find-traps', 'spiritual-hammer'],
  'cleric-3': ['cure-disease', 'striking', 'remove-curse', 'speak-with-dead'],
};

export function steps(look: Lookup, choices: Choices): CreationStep[] {
  const hero = heroOf(look, choices);
  const { race, cls, caster, slots } = hero;
  const raceId = race?.id;
  const own = picked(choices, 'kit') === 'own';
  const kits = look.all('kits').filter((kit) => (!cls || dataOf<string[]>(kit, 'classes', [cls.id]).includes(cls.id)) && (!raceId || dataOf<string[]>(kit, 'races', [raceId]).includes(raceId)));
  const suggested = [16, 14, 13, 11, 10, 8];
  const rank = dataOf<AbilityId[]>(cls, 'rank', ABILITIES.map(({ id }) => id));
  const books = caster === 'magic-user' ? slots.flatMap((count, index) => (count ? [index + 1] : [])) : [];
  const known = (spellLevel: number) => (caster === 'magic-user' ? [...(spellLevel === 1 ? ['read-magic'] : []), ...picks(choices, `book-${spellLevel}`)] : caster ? spellsOf(look, caster, spellLevel) : []);
  const easy = (spellLevel: number, options: string[]) => (EASY[`${caster}-${spellLevel}`] ?? []).filter((id) => options.includes(id));
  return [
    {
      id: 'who',
      title: 'Who are you?',
      help: 'Four peoples and four classes. That is all, and it is enough for thousands of heroes.',
      fields: [
        { kind: 'number', id: 'level', label: 'Level', help: 'A new hero begins at level 1.', min: 1, max: 20, start: 1 },
        pick('race', 'People', 'races', ids(look.all('races')), 1, { layout: 'cards' }),
        pick('class', 'Class', 'classes', dataOf<string[]>(race, 'classes', ids(look.all('classes'))), 1, { layout: 'cards' }),
      ],
    },
    {
      id: 'abilities',
      title: 'What are you good at?',
      help: '9 to 12 is ordinary. 13 and more gives you a bonus, 8 and less takes something away. Each class and most peoples need at least a 9 somewhere.',
      fields: [
        {
          kind: 'assign',
          id: 'abilities',
          label: 'Your abilities',
          help: 'By the rules: roll three d6 for each one, in this order, and then see what you can become. Fixed numbers are quicker.',
          slots: ABILITIES.map(({ id, label, help }) => ({ id, label, help })),
          values: suggested,
          suggested: Object.fromEntries(rank.map((id, index) => [id, suggested[index]])),
          methods: [
            { id: 'fixed', label: 'Fixed numbers', values: suggested },
            { id: 'roll', label: 'Roll the dice', roll: spec({ label: 'Ability', gameId: GAME, rollType: 'score', dice: [group(3, 6)] }) },
          ],
        },
        { kind: 'number', id: 'hp', label: 'Hit points you rolled', optional: true, help: `By the rules you roll a d${dieOf(hero)} for each level and add your Constitution. Leave the 0, and you get all of it at level 1 and a little more than half after that.`, min: 0, max: 200, start: 0 },
      ],
    },
    ...(books.length
      ? [{
          id: 'book',
          title: 'What is in your spellbook?',
          help: 'You can always read magic. Choose one more spell to begin with. Later you find new ones on scrolls, in other books, or with a teacher.',
          fields: books.map((spellLevel) => {
            const options = spellsOf(look, 'magic-user', spellLevel).filter((id) => id !== 'read-magic');
            return pick(`book-${spellLevel}`, `Level ${spellLevel} spells`, 'spells', options, options.length, { min: Math.min(options.length, spellLevel === 1 ? 1 : slots[spellLevel - 1]), suggested: easy(spellLevel, options) });
          }),
        }]
      : []),
    ...(slots.some(Boolean)
      ? [{
          id: 'spells',
          title: 'What do you prepare?',
          help: 'Each morning after a good night you choose the spells for the day. You can prepare the same one twice. Casting it uses it up.',
          fields: slots.flatMap((count, index) => {
            const options = known(index + 1);
            return count ? [pick(`prepared-${index + 1}`, `Level ${index + 1}`, 'spells', options, options.length ? count : 0, { repeat: true, again: 'long rest', suggested: easy(index + 1, options) })] : [];
          }),
        }]
      : []),
    {
      id: 'gear',
      title: 'What do you carry?',
      help: 'Take a ready set and keep 10 gold, or go shopping with everything you have.',
      fields: [
        pick('kit', 'Your gear', 'kits', ids(kits), 1, { layout: 'cards', suggested: ids(kits).filter((id) => id !== 'own') }),
        ...(own
          ? [
              { kind: 'number' as const, id: 'gold', label: 'Gold', help: 'By the rules: roll three d6 and multiply by 10.', min: 30, max: 180, start: START_GOLD },
              pick('weapons', 'Weapons', 'weapons', weaponsFor(look, hero), 6, { min: 0, optional: true, repeat: true, help: cls ? `What a ${cls.name} may use.` : undefined }),
              pick('armor', 'Armor', 'armor', armorFor(look, hero), 2, { min: 0, optional: true }),
              pick('bought', 'Everything else', 'gear', ids(look.all('gear')), 30, { min: 0, optional: true, repeat: true }),
            ]
          : []),
      ],
    },
    {
      id: 'later',
      title: 'What have you found?',
      help: 'Leave this alone for a new hero.',
      optional: true,
      fields: [
        pick('found-weapons', 'More weapons', 'weapons', weaponsFor(look, hero), 10, { min: 0, optional: true }),
        pick('found-armor', 'Better armor', 'armor', armorFor(look, hero), 2, { min: 0, optional: true }),
        { kind: 'number', id: 'weapon-bonus', label: 'Magic bonus of your weapons', optional: true, help: 'A sword +1 adds 1 to the attack and to the damage.', min: 0, max: 5, start: 0 },
        { kind: 'number', id: 'armor-bonus', label: 'Magic bonus of your armor', optional: true, help: 'Armor, shields and rings of protection together.', min: 0, max: 8, start: 0 },
        pick('magic', 'Magic things', 'magic-items', ids(look.all('magic-items')), 30, { min: 0, optional: true, repeat: true }),
        pick('found', 'Other gear', 'gear', ids(look.all('gear')), 30, { min: 0, optional: true, repeat: true }),
        { kind: 'number', id: 'purse', label: 'Gold in your purse now', optional: true, help: '0 means what is left from the beginning.', min: 0, max: 999999, start: 0 },
        { kind: 'text', id: 'things', label: 'Other things you carry', optional: true, multiline: true, placeholder: 'One in each line' },
      ],
    },
  ];
}

const dieOf = ({ race, cls }: Hero) => Math.min(dataOf(cls, 'die', 6), dataOf(race, 'die', 12));

interface Bag { weapons: string[]; armor: string[]; gear: string[]; gold: number }
function bagOf(look: Lookup, choices: Choices): Bag {
  const kit = look.get('kits', picked(choices, 'kit'));
  const own = kit?.id === 'own';
  const list = [...dataOf<string[]>(kit, 'items', []), ...(own ? ['weapons', 'armor', 'bought'].flatMap((id) => picks(choices, id)) : [])];
  const all = [...list, ...['found-weapons', 'found-armor', 'found'].flatMap((id) => picks(choices, id))];
  const of = (collection: string) => all.filter((id) => look.get(collection, id));
  const spent = own ? list.reduce((sum, id) => sum + dataOf(look.get('weapons', id) ?? look.get('armor', id) ?? look.get('gear', id), 'cost', 0), 0) : 0;
  const begin = own ? clamp(Math.round(numberOf(choices, 'gold', START_GOLD)), 30, 180) : 10;
  return { weapons: of('weapons'), armor: of('armor'), gear: of('gear'), gold: Math.round((begin - spent) * 10) / 10 };
}

const scoresOf = (choices: Choices) => {
  const given = recordOf(choices, 'abilities');
  return Object.fromEntries(ABILITIES.map(({ id }) => [id, clamp(Math.round(given[id] ?? 10), 3, 18)])) as Record<AbilityId, number>;
};

/** The least that people and class ask for. */
export function needs(race?: RuleOption, cls?: RuleOption): Partial<Record<AbilityId, number>> {
  return { ...dataOf<Partial<Record<AbilityId, number>>>(race, 'min', {}), ...Object.fromEntries(dataOf<AbilityId[]>(cls, 'prime', []).map((id) => [id, 9])) };
}
export const most = (race?: RuleOption) => dataOf<Partial<Record<AbilityId, number>>>(race, 'max', {});

export function check(data: RulesetData, choices: Choices): Problem[] {
  const look = lookup(data.collections);
  const problems = checkSteps(steps(look, choices), choices, look);
  const { race, cls } = heroOf(look, choices);
  const scores = scoresOf(choices);
  const name = (id: string) => ABILITIES.find((ability) => ability.id === id)?.label ?? id;
  const at = { stepId: 'abilities', fieldId: 'abilities', severity: 'error' as const };
  if (Object.keys(recordOf(choices, 'abilities')).length) {
    const who = [race?.name, cls?.name].filter(Boolean).join(' ');
    for (const [id, least] of Object.entries(needs(race, cls))) if (scores[id as AbilityId] < least) problems.push({ ...at, message: `A ${who} needs ${name(id)} ${least} or more.` });
    for (const [id, limit] of Object.entries(most(race))) if (scores[id as AbilityId] > limit) problems.push({ ...at, message: `A ${race?.name} can’t have more than ${limit} in ${name(id)}.` });
  }
  const { gold } = bagOf(look, choices);
  if (gold < 0) problems.push({ stepId: 'gear', fieldId: 'bought', severity: 'error', message: `You are ${-gold} gold short. Put something back.` });
  return problems;
}

/** How much each Strength carries: lightly loaded, and at all. */
const LOADS: [score: number, light: number, heavy: number, smallLight: number, smallHeavy: number][] = [[3, 25, 60, 20, 40], [5, 35, 90, 30, 60], [8, 50, 120, 40, 80], [12, 60, 150, 50, 100], [15, 65, 165, 55, 110], [17, 70, 180, 60, 120], [18, 80, 195, 65, 130]];

const THIEF = ['Open Locks', 'Remove Traps', 'Pick Pockets', 'Move Silently', 'Climb Walls', 'Hide', 'Listen'];
const UNDEAD = ['Skeleton', 'Zombie', 'Ghoul', 'Wight', 'Wraith', 'Mummy', 'Spectre', 'Vampire', 'Ghost'];
const COLORS = ['#6f8fe0', '#7f7fe0', '#8f6fe0', '#a35fd0', '#b955b0', '#c94f8a'];

export function derive(data: RulesetData, choices: Choices): DerivedSheet {
  const look = lookup(data.collections);
  const hero = heroOf(look, choices);
  const { race, cls, level, kinds, caster, slots } = hero;
  const scores = scoresOf(choices);
  const bonus = Object.fromEntries(ABILITIES.map(({ id }) => [id, bonusOf(scores[id])])) as Record<AbilityId, number>;
  const small = dataOf(race, 'small', false);
  const die = dieOf(hero);
  const dice = Math.min(9, level);
  const hp = Math.round(numberOf(choices, 'hp', 0)) > 0
    ? clamp(Math.round(numberOf(choices, 'hp', 0)), 1, 200)
    : Math.max(1, die + bonus.con) + (dice - 1) * Math.max(1, die / 2 + 1 + bonus.con) + (level - dice) * dataOf(cls, 'late', 1);
  const bag = bagOf(look, choices);
  const things = textOf(choices, 'things').split('\n').map((line) => line.trim()).filter(Boolean);
  const magic = picks(choices, 'magic').filter((id) => look.get('magic-items', id));

  /* Armor and load */
  const worn = look.many('armor', bag.armor);
  const suit = worn.filter((item) => item.id !== 'shield').sort((a, b) => dataOf(b, 'ac', 11) - dataOf(a, 'ac', 11))[0];
  const shield = worn.some((item) => item.id === 'shield');
  const armorBonus = clamp(Math.round(numberOf(choices, 'armor-bonus', 0)), 0, 8);
  const ac = dataOf(suit, 'ac', 11) + bonus.dex + (shield ? 1 : 0) + armorBonus;
  const weigh = (option: RuleOption | undefined) => dataOf(option, 'weight', 0);
  const weight = Math.round(worn.reduce((sum, item) => sum + weigh(item) * (small ? 0.25 : 1), 0) + [...look.many('weapons', bag.weapons), ...bag.gear.map((id) => look.get('gear', id))].reduce((sum, item) => sum + weigh(item), 0));
  const [, lightMan, heavyMan, lightSmall, heavySmall] = LOADS.find(([limit]) => scores.str <= limit) ?? LOADS[6];
  const [light, heavy] = small ? [lightSmall, heavySmall] : [lightMan, heavyMan];
  const loaded = weight > light;
  const speed = Math.max(10, (suit ? (suit.id === 'leather-armor' ? 30 : 20) : 40) - (loaded ? 10 : 0));

  /* Attacks */
  const ab = attackBonus(kinds.length ? kinds : ['thief'], level);
  const plus = clamp(Math.round(numberOf(choices, 'weapon-bonus', 0)), 0, 5);
  const base = [{ label: 'Attack bonus', value: ab }, { label: 'Magic', value: plus }];
  const melee = [...base, { label: 'STR', value: bonus.str }];
  const ranged = [...base, { label: 'DEX', value: bonus.dex }, { label: 'Halfling', value: small ? 1 : 0 }];
  const hurts = [{ label: 'STR', value: bonus.str }, { label: 'Magic', value: plus }];
  const attacks: DerivedSheet['attacks'] = [...new Set(bag.weapons)].flatMap((id) => {
    const weapon = look.get('weapons', id);
    if (!weapon) return [];
    const info = weapon.data as unknown as WeaponData;
    const both = Boolean(info.two) || (small && info.size !== 'S');
    const far = info.range ? `${info.range.join(' / ')} ft` : '';
    if (info.shoots) return [{ id, name: weapon.name, range: far, attack: attackRoll(weapon.name, ranged), damage: damageRoll(weapon.name, info.dice, [{ label: 'Magic', value: plus }]), text: `Close shots add 1, far ones take off 2. With a foe right next to you, take off 5.${both ? ' Needs both hands.' : ''}` }];
    const swing = both && info.dice2 ? info.dice2 : info.dice;
    return [
      { id, name: weapon.name, range: 'Close', attack: attackRoll(weapon.name, melee), damage: damageRoll(weapon.name, swing, hurts), text: both ? 'Needs both hands, so no shield.' : 'Held in one hand.' },
      ...(info.dice2 && !both ? [{ id: `${id}-both`, name: `${weapon.name}, both hands`, range: 'Close', attack: attackRoll(weapon.name, melee), damage: damageRoll(weapon.name, info.dice2, hurts), text: 'Without a shield.' }] : []),
      ...(info.range ? [{ id: `${id}-thrown`, name: `${weapon.name}, thrown`, range: far, attack: attackRoll(weapon.name, ranged), damage: damageRoll(weapon.name, info.dice, hurts), text: 'Close throws add 1, far ones take off 2.' }] : []),
    ];
  });
  attacks.push({ id: 'unarmed', name: 'Bare hands', range: 'Close', attack: attackRoll('Bare hands', melee.filter(({ label }) => label !== 'Magic')), damage: damageRoll('Bare hands', '1d4', [{ label: 'STR', value: bonus.str }]), text: 'Knocks somebody out instead of killing them.' });

  /* Saves and the small dice of the dungeon */
  const better = dataOf<number[]>(race, 'saves', [0, 0, 0, 0, 0]);
  const saves = bestSaves(kinds.length ? kinds : ['fighter'], level);
  const doors = clamp(1 + bonus.str, 0, 6);
  const secret = (scores.int >= 15 ? 2 : 1) + (race?.id === 'elf' ? 1 : 0);
  const explore = (id: string, label: string, trait: AbilityId, upTo: number) => ({ id, label, trait, modifier: upTo, shown: upTo ? `${upTo} in 6` : 'No', trained: (upTo > 1 ? 1 : 0) as 0 | 1, roll: chanceRoll(label, upTo) });
  const skills: DerivedSheet['skills'] = [
    ...(kinds.includes('thief') ? THIEF.map((label, index) => ({ id: label.toLowerCase().replace(/ /g, '-'), label, trait: 'dex', modifier: thiefSkills(level)[index], shown: `${thiefSkills(level)[index]}%`, trained: 1 as const, group: 'Thief abilities', roll: percentRoll(label, thiefSkills(level)[index]) })) : []),
    explore('force-door', 'Force a stuck door', 'str', doors),
    explore('hear', 'Hear noises', 'wis', 1),
    explore('secret-doors', 'Find secret doors', 'int', secret),
    explore('find-traps', 'Find traps', 'int', 1),
    ...(race?.id === 'dwarf' ? [explore('stonework', 'Notice strange stone', 'int', 2)] : []),
    ...SAVES.map(({ id, label }, index) => {
      const parts = [{ label: race?.name ?? 'People', value: better[index] }];
      return { id: `save-${id}`, label, trait: 'con', modifier: better[index], shown: `${Math.max(2, saves[index] - better[index])}+`, trained: (better[index] ? 1 : 0) as 0 | 1, group: 'Saving throws', roll: saveRoll(label, saves[index], parts) };
    }),
  ];

  /* What makes this hero special */
  const features: Feature[] = [];
  if (kinds.includes('cleric')) {
    const row = turning(level);
    const lines = row.flatMap((entry, index) => (entry === 'No' ? [] : [`${UNDEAD[index]} ${entry === 'T' ? 'always' : entry === 'D' ? `always, and ${level}d8 damage` : entry}`]));
    features.push({ id: 'turn-undead', name: 'Turn undead', text: `Hold up your holy symbol and roll a d20. You need at least: ${lines.join(', ')}.\n\nIf it works, roll 2d6: that many Hit Dice of them run, the weakest first. As long as it works, you can try again in the next round.`, source: 'Cleric', roll: spec({ label: 'Turn undead', gameId: GAME, rollType: 'turn', dice: [group(1, 20)] }) });
  }
  if (kinds.includes('thief')) features.push({ id: 'sneak-attack', name: 'Sneak attack', text: 'From behind, in close combat, and when the target doesn’t know you are there: add 4 to the attack and double the damage. Usually only once in each fight for the same target.', source: 'Thief' });
  if (caster === 'magic-user') features.push({ id: 'spellbook', name: 'Spellbook', text: `You prepare spells from it every morning.${kinds.length > 1 ? ` You can cast in ${kinds.includes('fighter') ? 'any armor' : 'leather armor'}.` : ' You can’t cast in armor.'}`, source: 'Magic-User' });
  if (dataOf(race, 'dark', false)) features.push({ id: 'dark-sight', name: 'Dark sight', text: 'You see 60 ft in complete darkness, without colors.', source: race!.name });
  if (race?.id === 'human') features.push({ id: 'quick', name: 'Quick to learn', text: 'You get 10 percent more experience than the others.', source: 'Human' });
  if (race?.id === 'elf') features.push({ id: 'elf-senses', name: 'Keen senses', text: 'You notice a secret door with a 1 on a d6 just by looking around. You are surprised one time in six less often. The touch of a ghoul doesn’t paralyze you.', source: 'Elf' });
  if (race?.id === 'dwarf') features.push({ id: 'stone', name: 'Born under the mountain', text: 'You notice slopes, new walls, moving stone and stone traps with 1 or 2 on a d6. It takes about ten minutes.', source: 'Dwarf' });
  if (small) {
    features.push({ id: 'hard-to-hit', name: 'Hard to hit', text: `In close combat against foes larger than a Human, your Armor Class is ${ac + 2}.`, source: 'Halfling' });
    features.push({ id: 'unseen', name: 'Unseen', text: 'When you stand still outdoors, you are found only 10 times out of 100. Indoors it is 30.', source: 'Halfling', roll: percentRoll('Somebody notices you', 30) });
  }

  const next = level < 20 ? experience(kinds.length ? kinds : ['fighter'], level + 1) : 0;
  const prepared = slots.map((count, index) => (count ? picks(choices, `prepared-${index + 1}`).filter((id) => look.get('spells', id)) : []));
  const book = caster === 'magic-user' ? ['read-magic', ...slots.flatMap((count, index) => (count ? picks(choices, `book-${index + 1}`) : []))].filter((id) => look.get('spells', id)) : [];
  const rollsFor = (list: string[]) => Object.fromEntries(list.flatMap((id): [string, RollSpec[]][] => { const rolls = spellRolls(id, level); return rolls.length ? [[id, rolls]] : []; }));
  const twice = (list: string[]) => [...new Set(list)].filter((id) => list.filter((entry) => entry === id).length > 1).map((id) => `${look.get('spells', id)?.name} ${list.filter((entry) => entry === id).length} times`);
  const counted = (list: string[], collection: string) => [...new Set(list)].map((id) => ({ id, name: look.get(collection, id)?.name ?? id, quantity: list.filter((entry) => entry === id).length }));
  const purse = Math.round(numberOf(choices, 'purse', 0)) || Math.max(0, bag.gold);

  return {
    gameId: GAME,
    level,
    headline: `Level ${level} ${[race?.name, cls?.name].filter(Boolean).join(' ') || 'Adventurer'}`,
    traits: ABILITIES.map(({ id, label, short, help }) => ({ id, label, short, score: scores[id], modifier: bonus[id], help: `${help} For an ability roll, add this to a d20. You need ${abilityTarget(level)}.`, roll: abilityRoll(id, bonus[id], level) })),
    vitals: [
      { id: 'hp', label: 'Hit points', max: Math.round(hp), start: Math.round(hp), style: 'pool', display: hp > 12 ? 'bar' : 'pips', color: '#d64545', help: 'At 0 you die. Sleep gives back one each day, a Cleric gives back more.' },
      ...slots.flatMap((count, index) => (count ? [{ id: `slots-${index + 1}`, label: `Level ${index + 1} spells`, max: count, start: count, style: 'pool' as const, display: 'pips' as const, color: COLORS[index], help: 'Each spell you cast uses one up. After a good night you prepare new ones.', recovers: 'long rest' }] : [])),
    ],
    stats: [
      { id: 'ac', label: 'Armor Class', value: String(ac), detail: [suit?.name ?? 'No armor', shield ? 'shield' : '', bonus.dex ? `DEX ${signed(bonus.dex)}` : ''].filter(Boolean).join(', '), help: 'An attack against you must reach this number.' },
      { id: 'attack', label: 'Attack bonus', value: signed(ab), help: 'From your class and level. Your weapons already have it in them.' },
      { id: 'initiative', label: 'Initiative', value: signed(bonus.dex + (small ? 1 : 0)), help: 'Roll a d6 and add this, new in every round. High numbers go first.' },
      { id: 'speed', label: 'Move', value: `${speed} ft`, ...(weight > heavy ? { detail: 'Far too much to carry.' } : loaded ? { detail: 'Slowed by your load.' } : {}), help: 'In each round. Armor and a heavy load make it less.' },
      { id: 'load', label: 'Load', value: `${weight} lb`, detail: `Up to ${light} lb you walk freely, more than ${heavy} lb you can’t carry.`, help: 'Everything you carry. Treasure is heavy too: ten coins weigh half a pound.' },
      { id: 'xp', label: 'Next level', value: next ? `${next.toLocaleString('en-US')} XP` : 'Highest level', help: 'Experience comes from beaten foes, and in many groups from treasure as well.' },
      { id: 'gold', label: 'Gold', value: String(purse), help: 'One gold is 10 silver or 100 copper.' },
    ],
    skills,
    skillsLabel: 'Exploring',
    skillsHelp: 'Roll a d6. Low is good: with “2 in 6” it works on a 1 or a 2.',
    attacks,
    features,
    powers: [
      ...prepared.flatMap((list, index) => (list.length ? [{ label: `Prepared, level ${index + 1}`, collection: 'spells', ids: [...new Set(list)], note: twice(list).join(', ') || undefined, limit: slots[index], rolls: rollsFor(list) }] : [])).map(({ note, ...rest }) => (note ? { ...rest, note } : rest)),
      ...(book.length ? [{ label: 'Spellbook', collection: 'spells', ids: [...new Set(book)], note: 'All the spells you can prepare.' }] : []),
    ],
    proficiencies: [
      { label: 'Weapons', values: dataOf<string[] | undefined>(cls, 'weapons', undefined) ? look.many('weapons', weaponsFor(look, hero)).map(({ name }) => name) : small ? ['Small', 'Medium with both hands'] : ['All that your people can use'] },
      { label: 'Armor', values: look.many('armor', armorFor(look, hero)).map(({ name }) => name) },
    ].map((entry) => (entry.values.length ? entry : { ...entry, values: ['None'] })),
    inventory: [
      ...counted(bag.weapons, 'weapons'), ...counted(bag.armor, 'armor'), ...counted(bag.gear, 'gear'),
      ...counted(magic, 'magic-items').map((item) => ({ ...item, note: 'Magic' })),
      ...things.map((name) => ({ name, quantity: 1 })),
    ],
    speedFeet: speed,
    size: small || race?.id === 'dwarf' ? 'small' : 'medium',
    restMoves: {
      night: { moves: [{ id: 'sleep', label: 'Sleep', help: 'One hit point comes back.', gives: [{ vital: 'hp', amount: 1 }] }] },
      day: { moves: [{ id: 'bed', label: 'Stay in bed', help: 'Two hit points come back.', gives: [{ vital: 'hp', amount: 2 }] }] },
    },
  };
}
