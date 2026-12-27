import type { Choices, CreationStep, DerivedSheet, Feature, Field, PickField, Problem, RollSpec, RuleOption, RulesetData } from '../types';
import { checkSteps, clamp, dataOf, ids, lookup, type Lookup, numberOf, picked, picks, recordOf, textOf } from '../shared/creation';
import type { GearData } from './gear';
import { ALWAYS, type Choice, FIELDS, lookFields, type Move, moveId, type PlainClass, plainOf, SET_FIELDS } from './people';
import { damageRoll, GAME, modifierOf, moveRoll, type StatId, statOf, STATS } from './rolls';
import { spellDice } from './spells';

/** Making a hero, and working out the sheet. */

const STANDARD = [16, 15, 13, 12, 9, 8];
const pick = (id: string, label: string, collection: string, options: string[], max: number, rest: Partial<PickField> = {}): PickField => ({ kind: 'pick', id, label, collection, options, min: max, max, layout: 'list', ...rest });
const levelOf = (choices: Choices) => clamp(Math.round(numberOf(choices, 'level', 1)), 1, 10);
type Caster = 'cleric' | 'wizard';
const casterOf = (cls: string | undefined): Caster | undefined => (cls === 'cleric' || cls === 'wizard' ? cls : undefined);

const spellsUpTo = (look: Lookup, who: Caster, from: number, to: number) => ids(look.all('spells').filter((spell) => dataOf(spell, 'who', '') === who && dataOf(spell, 'level', 0) >= from && dataOf(spell, 'level', 0) <= to));
const levelsOf = (look: Lookup, list: string[]) => list.reduce((sum, id) => sum + dataOf(look.get('spells', id), 'level', 0), 0);
const rankOf = (look: Lookup, cls: string | undefined) => dataOf<StatId[]>(look.get('classes', cls), 'rank', STATS.map(({ id }) => id));
const learned = (choices: Choices) => [...picks(choices, 'moves'), ...picks(choices, 'moves-high')];

/** Which spells may be prepared: all prayers up to the level, or what is in the book. */
function open(look: Lookup, choices: Choices): string[] {
  const caster = casterOf(picked(choices, 'class'));
  if (!caster) return [];
  const crossed = picks(choices, 'other-spell');
  return caster === 'cleric' ? [...spellsUpTo(look, 'cleric', 1, levelOf(choices)), ...crossed] : [...picks(choices, 'book'), ...crossed];
}
export function spellLimit(choices: Choices): number {
  const easier = learned(choices).filter((id) => ['cleric-chosen-one', 'cleric-anointed', 'wizard-prodigy', 'wizard-master'].includes(id)).length;
  return levelOf(choices) + 1 + easier;
}

/** What to raise when you rise: the most important stat first, but never past 18. */
function raises(scores: Record<string, number>, rank: StatId[], points: number): Record<string, number> {
  const result: Record<string, number> = Object.fromEntries(STATS.map(({ id }) => [id, 0]));
  for (let left = points; left > 0; left--) {
    const next = rank.find((id) => (scores[id] ?? 10) + result[id] < 18);
    if (!next) break;
    result[next] += 1;
  }
  return result;
}

/** Moves that can be taken now: the right level, not taken before, and what they need is there. */
function movesFor(look: Lookup, plain: PlainClass, high: boolean, known: string[]): string[] {
  const have = new Set([...plain.moves.map(({ id }) => moveId(plain.id, id)), ...known]);
  return plain.advanced.filter((move) => (high || !move.high) && [move.replaces, move.requires].every((need) => !need || have.has(moveId(plain.id, need)))).map(({ id }) => moveId(plain.id, id)).filter((id) => look.get('moves', id));
}

const EASY: Record<string, string[]> = {
  bard: ['healing-song', 'vicious-cacophony', 'eldritch-tones'], cleric: ['first-aid', 'invigorate', 'empower'], druid: ['hunters-brother', 'red-of-tooth-and-claw', 'barkskin'], fighter: ['merciless', 'iron-hide', 'heirloom'],
  paladin: ['divine-favor', 'staunch-defender', 'smite'], ranger: ['half-elven', 'follow-me', 'familiar-prey'], thief: ['cheap-shot', 'cautious', 'underdog'], wizard: ['arcane-ward', 'empowered-magic', 'expanded-spellbook'],
};

export function steps(look: Lookup, choices: Choices): CreationStep[] {
  const cls = picked(choices, 'class');
  const plain = plainOf(cls);
  const level = levelOf(choices);
  const caster = casterOf(cls);
  const race = picked(choices, 'race');
  const rank = rankOf(look, cls);
  const animal = look.get('choices', picked(choices, 'animal-kind'));
  const count = (field: Choice) => (field.field === 'animal-strengths' ? dataOf(animal, 'ferocity', 2) : field.field === 'animal-training' ? dataOf(animal, 'cunning', 1) : field.field === 'animal-weakness' ? dataOf(animal, 'instinct', 1) : field.count);
  const own = FIELDS.filter((field) => field.cls === cls);
  const books = 2 + level;
  const result: CreationStep[] = [
    {
      id: 'who',
      title: 'Who are you?',
      help: 'Each class is in the group only once. What your people give you depends on the class.',
      fields: [
        { kind: 'number', id: 'level', label: 'Level', help: 'A new hero begins at level 1.', min: 1, max: 10, start: 1 },
        pick('class', 'Class', 'classes', ids(look.all('classes')), 1, { layout: 'cards' }),
        pick('race', 'People', 'races', plain ? plain.races.map(({ id }) => id) : ids(look.all('races')), 1, { layout: 'cards' }),
      ],
    },
    {
      id: 'stats',
      title: 'What are you good at?',
      help: 'Put the highest number where your class needs it. The small number behind it is what you add to the dice.',
      fields: [
        { kind: 'assign', id: 'stats', label: 'Your stats', slots: STATS.map(({ id, label, help }) => ({ id, label, help })), values: STANDARD, suggested: Object.fromEntries(rank.map((id, index) => [id, STANDARD[index]])) },
        ...(level > 1
          ? [{ kind: 'points' as const, id: 'raises', label: 'What you have learned since', help: 'One point for each level. No stat goes above 18.', slots: STATS.map(({ id, label, help }) => ({ id, label, help })), rule: { budget: level - 1, min: 0, max: level - 1, start: 0 }, suggested: raises(recordOf(choices, 'stats'), rank, level - 1) }]
          : []),
      ],
    },
  ];
  if (!plain) return result;
  const elf = cls === 'fighter' && race === 'elf';
  if (own.length || elf) {
    result.push({
      id: 'special',
      title: { bard: 'What is your art?', cleric: 'Whom do you serve?', druid: 'Where do you come from?', fighter: 'What do you fight with?', ranger: 'Who goes with you?' }[plain.id] ?? 'What makes you special?',
      help: { bard: 'It doesn’t change many numbers, but it tells everybody who you are.', cleric: 'You make up the god. Give it a name, and decide what it cares about.', druid: 'Your land gives you your shapes.', fighter: 'This weapon is yours. Build it.', ranger: 'Your animal always acts the way you want.' }[plain.id] ?? '',
      fields: [
        ...(cls === 'cleric' ? [{ kind: 'text' as const, id: 'god', label: 'Name of your god', optional: true, suggestions: ['Orla of the Long Night', 'The Lantern Mother', 'Old Hask', 'Venn, Who Waits', 'The Seventh Son'] }] : []),
        ...(cls === 'ranger' ? [{ kind: 'text' as const, id: 'animal-name', label: 'Name of your animal', optional: true, suggestions: ['Bramble', 'Ash', 'Whistle', 'Old Tom', 'Fang', 'Pepper'] }] : []),
        ...own.map((field): Field => pick(field.field, field.label, 'choices', field.options, count(field), { help: field.help || undefined, layout: field.options.length > 7 ? 'chips' : 'list' })),
        ...(elf ? [pick('elf-weapon', 'Which weapon do your people love?', 'gear', ids(look.all('gear').filter((item) => item.facets.kind === 'Weapon')), 1, { help: 'You can use DEX instead of STR with it.' })] : []),
      ],
    });
  }
  if (cls === 'thief') result.push({ id: 'special', title: 'Which poison do you know?', help: 'You begin with three uses, it is never dangerous for you, and you can brew more of it.', fields: [pick('poison', 'Your poison', 'gear', ids(look.all('gear').filter((item) => item.facets.kind === 'Poison')), 1)] });
  if (level > 1) {
    const lowCount = Math.min(level, 5) - 1;
    const low = movesFor(look, plain, false, picks(choices, 'moves'));
    const easy = (EASY[plain.id] ?? []).map((id) => moveId(plain.id, id));
    result.push({
      id: 'moves',
      title: 'What have you learned?',
      help: 'One move for each level after the first.',
      fields: [
        pick('moves', 'Moves from level 2 to 5', 'moves', low, lowCount, { suggested: easy.filter((id) => low.includes(id)) }),
        ...(level > 5 ? [pick('moves-high', 'Moves from level 6 on', 'moves', movesFor(look, plain, true, learned(choices)).filter((id) => !picks(choices, 'moves').includes(id)), level - 5)] : []),
      ],
    });
  }
  if (caster) {
    const other: Caster = caster === 'cleric' ? 'wizard' : 'cleric';
    const crossing = race === 'human' ? [pick('other-spell', `One spell of a ${other === 'cleric' ? 'Cleric' : 'Wizard'}`, 'spells', spellsUpTo(look, other, 0, level), 1, { help: 'Humans know a little about everything. You cast it like your own.' })] : [];
    const options = open(look, choices);
    result.push({
      id: 'spells',
      title: caster === 'cleric' ? 'What do you pray for?' : 'What is in your book?',
      help: 'Your small spells are always there. The levels of the others together can’t be more than your own level and 1.',
      fields: [
        ...(caster === 'wizard' ? [pick('book', 'Spells in your book', 'spells', spellsUpTo(look, 'wizard', 1, level), books, { suggested: ['wizard-magic-missile', 'wizard-charm-person', 'wizard-invisibility', 'wizard-detect-magic', 'wizard-telepathy', 'wizard-alarm'].filter(() => level === 1), help: `${books} spells: three at the beginning, and one more with each level.` })] : []),
        ...crossing,
        pick('prepared', 'Ready for today', 'spells', options, options.length, { min: 0, again: 'long rest', help: `Together up to ${spellLimit(choices)} levels. You choose again whenever you have an hour of quiet.` }),
      ],
    });
  }
  result.push(
    {
      id: 'gear',
      title: 'What do you carry?',
      help: 'Everything you don’t choose here comes with your class.',
      fields: [
        ...SET_FIELDS.filter((field) => field.cls === cls).map((field): Field => pick(field.field, field.label, 'sets', field.options, field.count)),
        pick('found', 'What you found or bought since', 'gear', ids(look.all('gear')), 30, { min: 0, optional: true, repeat: true }),
        { kind: 'number', id: 'coins', label: 'Coins now', optional: true, help: '0 means what you began with.', min: 0, max: 999999, start: 0 },
        { kind: 'text', id: 'things', label: 'Other things you carry', optional: true, multiline: true, placeholder: 'One in each line' },
      ],
    },
    {
      id: 'person',
      title: 'What do people see?',
      help: 'One word for each. This is all you need to describe your hero.',
      fields: lookFields(plain).map((field): Field => pick(field.id, field.label, 'looks', field.options, 1, { layout: 'chips' })),
    },
    {
      id: 'heart',
      title: 'What do you believe in?',
      help: 'When you act like this, you learn from it and rise in level. Fill the bonds together with the others: they say why you travel as a group.',
      fields: [
        pick('alignment', 'Alignment', 'alignments', plain.alignments.map(({ id }) => moveId(plain.id, id)), 1),
        pick('bonds', 'Bonds', 'bonds', plain.bonds.map((_, index) => `${plain.id}-bond-${index + 1}`), plain.bonds.length, { min: 1, help: 'At least one. The gap is for the name of another hero.' }),
        ...picks(choices, 'bonds').filter((id) => look.get('bonds', id)).map((id, index): Field => ({ kind: 'text', id: `with-${id}`, label: `Who is it? Bond ${index + 1}`, optional: true, placeholder: 'Name of a hero', help: look.get('bonds', id)?.name })),
      ],
    },
  );
  return result;
}

function scoresOf(choices: Choices): Record<StatId, number> {
  const base = recordOf(choices, 'stats');
  const more = levelOf(choices) > 1 ? recordOf(choices, 'raises') : {};
  return Object.fromEntries(STATS.map(({ id }) => [id, clamp(Math.round(base[id] ?? 10) + Math.max(0, Math.round(more[id] ?? 0)), 1, 18)])) as Record<StatId, number>;
}

export function check(data: RulesetData, choices: Choices): Problem[] {
  const look = lookup(data.collections);
  const problems = checkSteps(steps(look, choices), choices, look);
  const base = recordOf(choices, 'stats');
  const more = levelOf(choices) > 1 ? recordOf(choices, 'raises') : {};
  for (const { id, label } of STATS) if ((base[id] ?? 0) + (more[id] ?? 0) > 18) problems.push({ stepId: 'stats', fieldId: 'raises', severity: 'error', message: `${label} can’t go above 18.` });
  if (casterOf(picked(choices, 'class'))) {
    const used = levelsOf(look, picks(choices, 'prepared'));
    const limit = spellLimit(choices);
    if (used > limit) problems.push({ stepId: 'spells', fieldId: 'prepared', severity: 'error', message: `These spells have ${used} levels together, and you can prepare ${limit}.` });
    else if (!used) problems.push({ stepId: 'spells', fieldId: 'prepared', severity: 'warning', message: 'You have not prepared a spell for today.' });
  }
  return problems;
}

/** For ready heroes: fills the day with spells, the highest first. */
export function prepare(look: Lookup, choices: Choices, draw: (n: number) => number): string[] {
  const chosen: string[] = [];
  let left = spellLimit(choices);
  const options = [...open(look, choices)].filter((id) => dataOf(look.get('spells', id), 'level', 0) > 0);
  if (options.includes('cleric-cure-light-wounds')) { chosen.push('cleric-cure-light-wounds'); left -= 1; }
  while (left > 0) {
    const fitting = options.filter((id) => !chosen.includes(id) && dataOf(look.get('spells', id), 'level', 0) <= left);
    if (!fitting.length) break;
    const next = fitting[draw(fitting.length)];
    chosen.push(next);
    left -= dataOf(look.get('spells', next), 'level', 0);
  }
  return chosen;
}

/* ------------------------------------------------------------------------------- the sheet */

const RANGES: Record<string, string> = { hand: 'Hand', close: 'Close', reach: 'Reach', near: 'Near', far: 'Far' };
const wide = (ranges: string[]) => ranges.map((range) => RANGES[range] ?? range).join(', ');

interface Weapon { id: string; name: string; data: GearData; extra?: string }

export function derive(data: RulesetData, choices: Choices): DerivedSheet {
  const look = lookup(data.collections);
  const cls = look.get('classes', picked(choices, 'class'));
  const plain = plainOf(cls?.id);
  const race = look.get('races', picked(choices, 'race'));
  const level = levelOf(choices);
  const scores = scoresOf(choices);
  const mod = Object.fromEntries(STATS.map(({ id }) => [id, modifierOf(scores[id])])) as Record<StatId, number>;
  const part = (id: StatId) => [{ label: statOf(id)!.short, value: mod[id] }];
  const has = (id: string) => learned(choices).includes(id);
  const hp = (plain?.hp ?? 6) + scores.con;

  /* What is in the bag */
  const sets = SET_FIELDS.filter((field) => field.cls === cls?.id).flatMap((field) => look.many('sets', picks(choices, field.field).filter((id) => field.options.includes(id))));
  const poison = cls?.id === 'thief' ? picked(choices, 'poison') : undefined;
  const items = [...(ALWAYS[cls?.id ?? ''] ?? []), ...sets.flatMap((set) => dataOf<string[]>(set, 'items', [])), ...(poison ? [poison] : []), ...picks(choices, 'found')].filter((id) => look.get('gear', id));
  const quantity = (id: string) => items.filter((entry) => entry === id).length;
  const kinds = [...new Set(items)].map((id) => ({ option: look.get('gear', id)!, count: quantity(id), info: look.get('gear', id)!.data as unknown as GearData }));
  const things = textOf(choices, 'things').split('\n').map((line) => line.trim()).filter(Boolean);
  const coins = Math.round(numberOf(choices, 'coins', 0)) || sets.reduce((sum, set) => sum + dataOf(set, 'coins', 0), 0) + (cls?.id === 'thief' ? 10 : 0);

  /* The Fighter's own weapon */
  const weapons: Weapon[] = kinds.filter(({ info }) => info.ranges).map(({ option, info }) => ({ id: option.id, name: option.name, data: info }));
  let signature = 0;
  if (cls?.id === 'fighter') {
    const extras = new Set(picks(choices, 'weapon-extras').map((id) => id.replace('weapon-extras-', '')));
    const first = (picked(choices, 'weapon-range') ?? 'weapon-range-close').replace('weapon-range-', '');
    const order = ['hand', 'close', 'reach'];
    const place = order.indexOf(first);
    const ranges = extras.has('versatile') ? [first, order[place + 1] ?? order[place - 1]] : [first];
    signature = clamp(2 + (extras.has('hooks-and-spikes') ? 1 : 0) - (extras.has('well-crafted') ? 1 : 0), 0, 3);
    const adjective = look.get('choices', picked(choices, 'weapon-look'))?.name;
    const kind = look.get('choices', picked(choices, 'weapon-kind'))?.name ?? 'Weapon';
    weapons.unshift({
      id: 'signature-weapon', name: `${adjective ? `${adjective} ` : ''}${adjective ? kind.toLowerCase() : kind}`,
      data: { coins: 0, weight: signature, ranges, damage: (extras.has('hooks-and-spikes') ? 1 : 0) + (extras.has('serrated-edges') ? 1 : 0), ...(extras.has('sharp') ? { piercing: 2 } : {}), ...(extras.has('perfectly-weighted') ? { precise: true } : {}) },
      extra: ['Your signature weapon.', extras.has('huge') ? 'It knocks them back and makes a mess.' : '', extras.has('glowing') ? 'It shines when one kind of creature is near.' : ''].filter(Boolean).join(' '),
    });
  }

  /* Armor and load */
  const wornArmor = Math.max(0, ...kinds.map(({ info }) => info.armor ?? 0));
  const shield = kinds.some(({ info }) => info.bonus) ? 1 : 0;
  const prepared = casterOf(cls?.id) ? picks(choices, 'prepared').filter((id) => look.get('spells', id)) : [];
  const bare = !wornArmor && !shield;
  const gifts = (has('fighter-steel-hide') ? 2 : has('fighter-iron-hide') ? 1 : 0) + (has('thief-serious-underdog') ? 1 : 0) + (has('druid-barkskin') ? 1 : 0)
    + (prepared.length ? (has('wizard-arcane-armor') ? 4 : has('wizard-arcane-ward') ? 2 : 0) : 0) + (bare ? (has('cleric-divine-armor') ? 3 : has('cleric-divine-protection') ? 2 : 0) : 0);
  const armor = wornArmor + shield + gifts;
  const clumsy = !['fighter', 'paladin'].includes(cls?.id ?? '') && kinds.some(({ info }) => info.clumsy);
  const weight = kinds.reduce((sum, { info, count }) => sum + info.weight * count, 0) + signature + things.length + Math.floor(coins / 100);
  const load = (plain?.load ?? 9) + mod.str;

  /* Attacks */
  const die = plain?.die ?? 6;
  const shooting = race?.id === 'halfling' && cls?.id === 'thief' ? 2 : 0;
  const hurts = has('fighter-bloodthirsty') ? '1d8' : has('fighter-merciless') ? '1d4' : '';
  const hurt = (name: string, extra: { label: string; value: number }[]) => damageRoll(name, `1d${die}${hurts ? `+${hurts}` : ''}`, extra);
  const elfWeapon = race?.id === 'elf' && cls?.id === 'fighter' ? picked(choices, 'elf-weapon') : undefined;
  const attacks: DerivedSheet['attacks'] = weapons.flatMap(({ id, name, data: info, extra }) => {
    const close = (info.ranges ?? []).filter((range) => ['hand', 'close', 'reach'].includes(range));
    const far = (info.ranges ?? []).filter((range) => ['near', 'far'].includes(range));
    const stat: StatId = info.precise || elfWeapon === id ? (mod.dex >= mod.str ? 'dex' : 'str') : 'str';
    const notes = [extra, info.piercing ? `Goes through ${info.piercing} armor.` : ''].filter(Boolean).join(' ');
    const bonus = [{ label: name, value: info.damage ?? 0 }];
    return [
      ...(close.length ? [{ id, name, range: wide(close), attack: moveRoll(`Hack and slash, ${name.toLowerCase()}`, part(stat)), damage: hurt(name, bonus), text: `${notes} 10+: you hit and get away. 7 to 9: you hit, and they hit you.`.trim() }] : []),
      ...(far.length ? [{ id: close.length ? `${id}-far` : id, name: close.length ? `${name}, thrown` : name, range: wide(far), attack: moveRoll(`Volley, ${name.toLowerCase()}`, part('dex')), damage: hurt(name, [...bonus, { label: 'Halfling', value: shooting }]), text: `${notes} 10+: a clear shot. 7 to 9: you hit, but you get into danger, do 1d6 less, or use up ammunition.`.trim() }] : []),
    ];
  });
  attacks.push({ id: 'unarmed', name: 'Bare hands', range: 'Hand', attack: moveRoll('Hack and slash, bare hands', part('str')), damage: hurt('Bare hands', []), text: 'It works, but against a sword it is a bad idea.' });

  /* Moves */
  const plainMove = (option: RuleOption) => option.data as unknown as Move;
  const taken = look.many('moves', learned(choices));
  const gone = new Set(taken.flatMap((option) => { const { replaces } = plainMove(option); return replaces ? [moveId(option.parent!, replaces)] : []; }));
  const starting = plain ? look.many('moves', plain.moves.map(({ id }) => moveId(plain.id, id))) : [];
  const castParts = cls?.id === 'cleric' ? part('wis') : part('int');
  const rolled = (option: RuleOption): { roll?: RollSpec } => { const { stat } = plainMove(option); return stat ? { roll: moveRoll(option.name, part(stat)) } : {}; };
  const gift = plain?.races.find(({ id }) => id === race?.id);
  const alignment = look.get('alignments', picked(choices, 'alignment'));
  const own = FIELDS.filter((field) => field.cls === cls?.id && !field.field.startsWith('weapon') && !field.field.startsWith('animal')).flatMap((field) => look.many('choices', picks(choices, field.field)));
  const god = textOf(choices, 'god');
  const animal = look.get('choices', picked(choices, 'animal'));
  const nature = look.get('choices', picked(choices, 'animal-kind'));
  const listed = (field: string) => look.many('choices', picks(choices, field)).map(({ name }) => name.toLowerCase()).join(', ');
  const bonds = picks(choices, 'bonds').flatMap((id) => { const bond = look.get('bonds', id); return bond ? [{ id, line: bond.name.replace('…', textOf(choices, `with-${id}`) || '…') }] : []; });
  const features: Feature[] = [
    ...(gift && race ? [{ id: `race-${race.id}`, name: race.name, text: gift.t, source: 'People' }] : []),
    ...own.map((option) => ({ id: option.id, name: option.name, text: option.summary, source: god && option.id.startsWith('domain') ? god : cls!.name })),
    ...(cls?.id === 'ranger' && animal ? [{ id: 'companion', name: textOf(choices, 'animal-name') || animal.name, text: `Your ${animal.name.toLowerCase()}. Ferocity ${dataOf(nature, 'ferocity', 2)}, cunning ${dataOf(nature, 'cunning', 1)}, armor ${dataOf(nature, 'armor', 0)}, instinct ${dataOf(nature, 'instinct', 1)}.\n\n- **Good at:** ${listed('animal-strengths') || 'nothing yet'}\n- **Trained to:** fight people${listed('animal-training') ? `, ${listed('animal-training')}` : ''}\n- **Trouble:** ${listed('animal-weakness') || 'none yet'}\n\nWhen you two attack the same target, add ${dataOf(nature, 'ferocity', 2)} to the damage.`, source: 'Ranger' }] : []),
    ...[...starting, ...taken].filter(({ id }) => !gone.has(id)).map((option) => ({ id: option.id, name: option.name, text: option.text ?? option.summary, source: cls?.name ?? 'Class', ...rolled(option) })),
    ...(alignment ? [{ id: 'alignment', name: alignment.name, text: `${alignment.summary} If you did this at least once, mark 1 experience at the end of the evening.`, source: 'Alignment' }] : []),
    ...bonds.map(({ id, line }) => ({ id, name: 'Bond', text: line, source: 'Bonds' })),
    ...kinds.filter(({ info }) => (info.uses ?? 0) > 0 || info.ammo).map(({ option, info, count }) => ({ id: `uses-${option.id}`, name: option.name, text: option.summary, source: 'Gear', uses: { max: (info.uses ?? info.ammo ?? 1) * count, per: 'recharge' } })),
  ];

  /* The moves everybody has */
  const basic = look.all('moves').filter(({ tags }) => tags.includes('basic'));
  const defy = STATS.map(({ id, short }) => moveRoll(`Defy danger, ${short}`, part(id)));
  const rollsOf = (option: RuleOption): RollSpec[] => {
    if (option.id === 'defy-danger') return defy;
    if (option.id === 'last-breath') return [moveRoll('Last breath', [], 'last-breath')];
    if (option.id === 'undertake-a-perilous-journey') return [moveRoll('Perilous journey', part('wis'))];
    if (['aid-or-interfere', 'carouse', 'recruit'].includes(option.id)) return [moveRoll(option.name)];
    const { stat } = plainMove(option);
    return stat ? [moveRoll(option.name, part(stat))] : [];
  };
  const rollMap = (list: RuleOption[]) => Object.fromEntries(list.map((option) => [option.id, rollsOf(option)] as const).filter(([, list]) => list.length));
  const group = (kind: string) => basic.filter(({ facets }) => facets.kind === kind);
  const DEFY: Record<StatId, string> = { str: 'Power through', dex: 'Act fast', con: 'Endure', int: 'Think quickly', wis: 'Stay strong inside', cha: 'Use charm' };
  const skills: DerivedSheet['skills'] = [
    ...group('Basic').flatMap((option) => { const { stat } = plainMove(option); return stat ? [{ id: option.id, label: option.name, trait: stat, modifier: mod[stat], trained: 0 as const, roll: moveRoll(option.name, part(stat)) }] : []; }),
    ...STATS.map(({ id }, index) => ({ id: `defy-${id}`, label: DEFY[id], trait: id, modifier: mod[id], trained: 0 as const, group: 'Defy danger', roll: defy[index] })),
  ];

  /* Spells */
  const caster = casterOf(cls?.id);
  const crossed = caster && race?.id === 'human' ? picks(choices, 'other-spell') : [];
  const free = caster ? [...spellsUpTo(look, caster, 0, 0), ...crossed.filter((id) => dataOf(look.get('spells', id), 'level', 1) === 0), ...(caster === 'wizard' && race?.id === 'elf' ? ['wizard-detect-magic'] : []), ...(has('cleric-first-aid') ? ['cleric-cure-light-wounds'] : []), ...(caster === 'cleric' && race?.id === 'dwarf' ? ['cleric-words-of-the-unspeaking'] : [])] : [];
  const castRolls = (list: string[]) => Object.fromEntries(list.map((id) => { const option = look.get('spells', id); return [id, [moveRoll(`Cast ${option?.name ?? 'a spell'}`, castParts), ...spellDice(option)]]; }));
  const looks = plain ? lookFields(plain).flatMap((field) => look.many('looks', picks(choices, field.id)).map(({ name }) => name)) : [];

  return {
    gameId: GAME,
    level,
    headline: `Level ${level} ${[race?.name, cls?.name].filter(Boolean).join(' ') || 'Adventurer'}`,
    traits: STATS.map(({ id, label, short, help, debility }) => ({ id, label, short, score: scores[id], modifier: mod[id], help: `${help} When you are ${debility.toLowerCase()}, take 1 off.`, roll: moveRoll(label, part(id)) })),
    vitals: [
      { id: 'hp', label: 'Hit points', max: hp, start: hp, style: 'pool', display: 'bar', color: '#d64545', help: 'At 0 you take your last breath. A night of sleep brings back half of them, a day in safety all.', recovers: 'day' },
      { id: 'xp', label: 'Experience', max: level + 7, start: 0, style: 'damage', display: 'pips', color: '#d9a62e', help: level < 10 ? `Mark 1 with every roll of 6 or less, and at the end of the evening. With ${level + 7} and some quiet time you rise to level ${level + 1}.` : 'You are at the highest level. With a full row you can retire, take an apprentice or change your class.' },
    ],
    stats: [
      { id: 'armor', label: 'Armor', value: String(armor), ...(clumsy ? { detail: 'Clumsy: take 1 off when you have to move well.' } : {}), help: 'Comes off every hit.' },
      { id: 'damage', label: 'Damage', value: `d${die}`, help: 'Comes from your class, not from your weapon.' },
      { id: 'load', label: 'Load', value: `${weight} of ${load}`, ...(weight > load + 2 ? { detail: 'Far too much. Drop something.' } : weight > load ? { detail: 'Too much: take 1 off every roll.' } : {}), help: 'What you carry, and what you can carry.' },
      { id: 'coins', label: 'Coins', value: String(coins), help: '100 coins weigh 1.' },
      ...(caster ? [{ id: 'spells', label: 'Spells today', value: `${levelsOf(look, prepared)} of ${spellLimit(choices)}`, help: 'The levels of your prepared spells together.' }] : []),
    ],
    skills,
    skillsLabel: 'Moves',
    skillsHelp: 'Say what your hero does. If it fits one of these, roll 2d6 and add the number. 10 or more is good, 7 to 9 has a price, 6 or less is trouble.',
    attacks,
    features,
    powers: [
      ...(prepared.length ? [{ label: 'Prepared', collection: 'spells', ids: prepared, note: `Together ${levelsOf(look, prepared)} of ${spellLimit(choices)} levels.`, rolls: castRolls(prepared) }] : []),
      ...(free.length ? [{ label: caster === 'cleric' ? 'Rotes' : 'Cantrips', collection: 'spells', ids: [...new Set(free)], note: 'Always ready.', rolls: castRolls(free) }] : []),
      ...(caster === 'wizard' ? [{ label: 'Spellbook', collection: 'spells', ids: picks(choices, 'book').filter((id) => look.get('spells', id)), note: 'All the spells you can prepare.' }] : []).filter(({ ids: list }) => list.length),
      { label: 'Basic moves', collection: 'moves', ids: ids(group('Basic')), note: 'Everybody can do these.', rolls: rollMap(group('Basic')) },
      { label: 'Special moves', collection: 'moves', ids: ids(group('Special')), note: 'For travelling, camping and going to town.', rolls: rollMap(group('Special')) },
    ],
    proficiencies: looks.length ? [{ label: 'What people see', values: looks }] : [],
    inventory: [
      ...kinds.map(({ option, count, info }) => ({ id: option.id, name: option.name, quantity: count, ...(info.weight ? { note: `Weight ${info.weight}` } : {}) })),
      ...(cls?.id === 'bard' ? look.many('choices', picks(choices, 'instrument')).map(({ name }) => ({ name, quantity: 1 })) : []),
      ...things.map((name) => ({ name, quantity: 1 })),
    ],
    speedFeet: 30,
    size: race?.id === 'halfling' || race?.id === 'dwarf' ? 'small' : 'medium',
    restMoves: {
      camp: { moves: [{ id: 'sleep', label: 'Sleep', help: `Eat a ration, and get back half of your hit points: ${Math.floor(hp / 2)}.`, gives: [{ vital: 'hp', amount: Math.floor(hp / 2) }] }] },
    },
  };
}
