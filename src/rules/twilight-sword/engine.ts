import type {
  Choices,
  CreationStep,
  DamageHit,
  DamageResult,
  DamageTarget,
  DerivedSheet,
  EncounterRating,
  Entity,
  EntityAction,
  Feature,
  Field,
  Problem,
  RestChoice,
  RollSpec,
  RuleOption,
  Ruleset,
  RulesetData,
  Vital,
} from '../types';
import { autoFill, checkSteps, clamp, dataOf, ids, lookup, numberOf, picked, picks, recordOf, textOf, type Lookup } from '../shared/creation';
import { readHint } from '../shared/bestiary';
import { average, group, parseDice, respec } from '../shared/roll';
import { built } from '../shared/ruleset';
import type { Bonus, FeatData, FeatRoll } from './feats';
import { foeVitals } from './foes';
import { KEYWORDS, REACH, type ArmourData, type KitData, type WeaponData } from './gear';
import { MAGIC_KINDS, type MagicKind, type SpellData } from './magic';
import { ABILITIES, abilityLabel, dice, GAME, interpret, test, withEdge } from './rolls';

const START_NUMBERS = [5, 6, 6, 7, 7, 8, 8, 9];
/** Everything starts at 5, and 16 points on top make 56. */
const SHARE = { budget: 16, min: 5, max: 10, start: 5 };
const KINDS = Object.keys(MAGIC_KINDS) as MagicKind[];
const GOOD_FIRST: Record<MagicKind, string[]> = {
  arcane: ['spark', 'frost-path', 'hook-of-air', 'stone-step', 'bottled-thunder', 'glimmer'],
  blessing: ['kind-light', 'sun-spear', 'wake-up', 'shelter', 'guiding-star'],
  song: ['sour-note', 'brave-hearts', 'lullaby', 'round', 'dance-of-stones'],
};

const lines = (text: string) => text.split(/\n+/).map((line) => line.trim()).filter(Boolean);

/* ------------------------------------------------------------- reading choices */

interface Build {
  level: number;
  kin?: RuleOption;
  way?: RuleOption;
  feats: RuleOption[];
  ownFeats: string[];
  weapons: RuleOption[];
  armour?: RuleOption;
  shield?: RuleOption;
  items: RuleOption[];
  extras: RuleOption[];
  zin: number;
  spells: Record<MagicKind, number>;
}

const featData = (feat: RuleOption): Partial<FeatData> => (feat.data ?? {}) as Partial<FeatData>;
const asks = (build: Build, what: FeatData['ask']) => build.feats.some((feat) => featData(feat).ask === what);

function readBuild(look: Lookup, choices: Choices): Build {
  const level = clamp(Math.round(numberOf(choices, 'level', 1)), 1, 10);
  const way = look.get('ways', picked(choices, 'way'));
  const kin = look.get('kin', picked(choices, 'kin'));
  const ownFeats = lines(textOf(choices, 'own-feats'));
  const feats = look.many('feats', [...new Set(picks(choices, 'feats'))]);
  const kitId = picked(choices, 'kit');
  const kit = kitId === 'own' ? undefined : (look.get('kits', kitId)?.data as KitData | undefined);
  const spells = { arcane: 0, blessing: 0, song: 0 };
  for (const option of [way, kin, ...feats]) {
    const more = dataOf<Partial<Record<MagicKind, number>>>(option, 'spells', {});
    for (const kind of KINDS) spells[kind] += more[kind] ?? 0;
  }
  return {
    level,
    kin,
    way,
    feats,
    ownFeats,
    weapons: look.many('weapons', kit ? kit.weapons : kitId === 'own' ? picks(choices, 'weapons') : []),
    armour: look.get('armour', kit ? kit.armour : picked(choices, 'armour')),
    shield: look.get('shields', kit ? kit.shield : picked(choices, 'shield')),
    items: look.many('items', kit ? kit.items : picks(choices, 'items')),
    extras: look.many('consumables', kit ? kit.extras : picks(choices, 'extras')),
    zin: numberOf(choices, 'zin', 10 + dataOf(way, 'zin', 0)),
    spells,
  };
}

/* ---------------------------------------------------------------------- creator */

function steps(look: Lookup, choices: Choices): CreationStep[] {
  const build = readBuild(look, choices);
  const wayId = build.way?.id;
  const secondWay = asks(build, 'way') ? picked(choices, 'second-way') : undefined;
  const mine = look.all('feats').filter((feat) => ['any', wayId, secondWay].includes(dataOf(feat, 'way', 'any')));
  const wanted = Math.max(0, build.level - build.ownFeats.length);
  const suggested = dataOf<Record<string, number> | undefined>(build.way, 'abilities', undefined);
  const slots = ABILITIES.map(({ id, label, help }) => ({ id, label, help }));

  const featFields: Field[] = [
    {
      kind: 'pick',
      id: 'feats',
      label: wanted === 1 ? 'Your feat' : 'Your feats',
      help: wanted === 0 ? 'You wrote all of your feats down yourself.' : 'Take one that you want to use every evening.',
      collection: 'feats',
      options: ids(mine),
      min: Math.min(wanted, mine.length),
      max: wanted,
      layout: 'cards',
      suggested: ids(mine.filter((feat) => dataOf(feat, 'way', 'any') === wayId)),
    },
  ];
  if (asks(build, 'ability')) {
    featFields.push({ kind: 'pick', id: 'practice', label: 'What did you practise?', collection: 'abilities', options: ABILITIES.map((ability) => ability.id), min: 1, max: 1, layout: 'chips' });
  }
  if (asks(build, 'way')) {
    featFields.push({ kind: 'pick', id: 'second-way', label: 'Your second Way', help: 'You can take its feats from now on.', collection: 'ways', options: ids(look.all('ways')).filter((id) => id !== wayId), min: 1, max: 1, layout: 'chips' });
  }
  if (asks(build, 'animal')) {
    featFields.push(
      { kind: 'pick', id: 'animal', label: 'Who comes with you?', collection: 'animals', options: ids(look.all('animals')), min: 1, max: 1, layout: 'cards' },
      { kind: 'text', id: 'animal-name', label: 'What is it called?', optional: true, placeholder: 'Biscuit', suggestions: ['Biscuit', 'Captain', 'Pebble', 'Mrs. Whiskers', 'Turnip', 'Thunder'] },
    );
  }
  if (asks(build, 'magic')) {
    const known = new Set(KINDS.flatMap((kind) => picks(choices, `spells-${kind}`)));
    featFields.push({ kind: 'pick', id: 'small-magic', label: 'Your spell', collection: 'spells', options: ids(look.all('spells')).filter((id) => !known.has(id)), min: 1, max: 1, layout: 'list', suggested: ['spark', 'kind-light', 'glimmer'] });
  }
  featFields.push({
    kind: 'text',
    id: 'own-feats',
    label: 'Feats from your book',
    help: 'One in each line: the name, a colon, and what it does in a few words. Each one counts as one of your feats.',
    placeholder: 'Name: what it does',
    multiline: true,
    optional: true,
  });

  const magic: Field[] = KINDS.filter((kind) => build.spells[kind] > 0).map((kind) => {
    const all = look.all('spells').filter((spell) => dataOf(spell, 'kind', 'arcane') === kind);
    const own = kind === mainMagic(build) ? lines(textOf(choices, 'own-spells')).length : 0;
    const count = Math.max(0, Math.min(all.length, build.spells[kind] - own));
    return { kind: 'pick', id: `spells-${kind}`, label: MAGIC_KINDS[kind].label, help: MAGIC_KINDS[kind].help, collection: 'spells', options: ids(all), min: count, max: count, layout: 'cards', suggested: GOOD_FIRST[kind].slice(0, Math.max(count, 5)) };
  });
  if (magic.length) {
    magic.push({ kind: 'text', id: 'own-spells', label: 'From your book', help: 'One in each line: the name, a colon, and what it does. Each one counts as one that you know.', placeholder: 'Name: what it does', multiline: true, optional: true });
  }

  const kits = look.all('kits').filter((kit) => dataOf(kit, 'way', 'any') === wayId);
  const casts = KINDS.some((kind) => build.spells[kind] > 0);
  const quiet = kits.filter((kit) => dataOf(kit, 'armour', 'clothes') === 'clothes' && !dataOf(kit, 'shield', ''));
  const gear: Field[] = [
    { kind: 'pick', id: 'kit', label: 'What you take with you', collection: 'kits', options: [...ids(kits), 'own'], min: 1, max: 1, layout: 'cards', suggested: ids(casts && quiet.length ? quiet : kits) },
  ];
  if (picked(choices, 'kit') === 'own') {
    const sold = (collection: string) => ids(look.all(collection).filter((option) => !option.tags.includes('treasure')));
    gear.push(
      { kind: 'pick', id: 'weapons', label: 'Weapons', help: 'One for close up and one for far away is a good start.', collection: 'weapons', options: sold('weapons'), min: 1, max: 3, layout: 'list' },
      { kind: 'pick', id: 'armour', label: 'What you wear', help: 'Heavy armour protects you well and rattles. In armour you can’t cast.', collection: 'armour', options: sold('armour'), min: 1, max: 1, layout: 'list', suggested: ['clothes'] },
      { kind: 'pick', id: 'shield', label: 'Shield', collection: 'shields', options: sold('shields'), min: 0, max: 1, layout: 'list', optional: true },
      { kind: 'pick', id: 'items', label: 'Useful things', help: 'Up to four.', collection: 'items', options: sold('items'), min: 0, max: 4, layout: 'list', optional: true },
      { kind: 'pick', id: 'extras', label: 'Things to use up', help: 'Up to three.', collection: 'consumables', options: sold('consumables'), min: 0, max: 3, repeat: true, layout: 'list', optional: true },
    );
  }
  gear.push({ kind: 'number', id: 'zin', label: 'Zin', help: `Your money. Roll 3d6${dataOf(build.way, 'zin', 0) ? ` and add ${dataOf(build.way, 'zin', 0)}` : ''}, or take ${10 + dataOf(build.way, 'zin', 0)}.`, min: 0, max: 9999, start: 10 + dataOf(build.way, 'zin', 0) });

  return [
    {
      id: 'kin',
      title: 'Who are your people?',
      help: 'Your Kin decides how you look, and it gives you one or two small gifts. There is no wrong choice.',
      fields: [{ kind: 'pick', id: 'kin', label: 'Kin', collection: 'kin', options: ids(look.all('kin')), min: 1, max: 1, layout: 'cards' }],
    },
    {
      id: 'way',
      title: 'Which Way do you walk?',
      help: 'Your Way is what you are good at. If you have never played before, take Blade, Wild or Shield.',
      fields: [
        { kind: 'pick', id: 'way', label: 'Way', collection: 'ways', options: ids(look.all('ways')), min: 1, max: 1, layout: 'cards' },
        { kind: 'number', id: 'level', label: 'Feats', help: 'New champions have 1. You get another one for every 4 Hope that you earn.', min: 1, max: 10, start: 1 },
      ],
    },
    {
      id: 'abilities',
      title: 'What are you good at?',
      help: 'You roll a d12 and want to stay at your number or below, so high numbers are good. An 8 works two times out of three.',
      fields: [
        {
          kind: 'assign',
          id: 'abilities',
          label: 'Abilities',
          help: 'Put each number on one ability. Vitality also gives you Hearts, and Strength gives you room in your bag.',
          slots,
          values: START_NUMBERS,
          ...(suggested ? { suggested } : {}),
          methods: [{ id: 'share', label: 'Share out 56 points', points: SHARE }],
        },
      ],
    },
    { id: 'feats', title: 'What can only you do?', help: 'Feats are your special moves. Some are always on, some cost Stamina.', fields: featFields },
    ...(magic.length ? [{ id: 'magic', title: 'Which magic do you know?', help: 'Each one is free once between two rests. After that it costs 1 Stamina.', fields: magic }] : []),
    { id: 'gear', title: 'What is in your bag?', help: 'Take one of the ready sets, or choose everything yourself.', fields: gear },
    {
      id: 'story',
      title: 'Why are you on the road?',
      help: 'One sentence is enough. The best stories come while you play.',
      fields: [
        { kind: 'pick', id: 'origin', label: 'Origin', collection: 'origins', options: ids(look.all('origins')), min: 1, max: 1, layout: 'chips' },
        {
          kind: 'text',
          id: 'goal',
          label: 'What do you want?',
          optional: true,
          placeholder: 'To light the lamp in my village again',
          suggestions: [
            'To light the lamp in my village again',
            'To find out who I was',
            'To see the sea, just once',
            'To bring back what I stole',
            'To be in one of the songs',
            'To find my brother, who went north',
            'To taste every soup in the world',
            'To prove that the old map is right',
          ],
        },
        { kind: 'text', id: 'bond', label: 'Whom in the group do you know?', optional: true, placeholder: 'We grew up in the same street' },
      ],
    },
  ];
}

const mainMagic = (build: Build): MagicKind | undefined => KINDS.find((kind) => dataOf<Partial<Record<MagicKind, number>>>(build.way, 'spells', {})[kind]) ?? KINDS.find((kind) => build.spells[kind] > 0);

/* ------------------------------------------------------------------------ sheet */

interface Numbers {
  abilities: Record<string, number>;
  bonus: Required<Bonus>;
  armour: number;
  /** Disadvantage from what you wear. */
  loud: boolean;
  stiff: boolean;
  slots: number;
  used: number;
}

function numbersOf(look: Lookup, build: Build, choices: Choices): Numbers {
  const set = recordOf(choices, 'abilities');
  const abilities = Object.fromEntries(ABILITIES.map((ability) => [ability.id, set[ability.id] ?? 7]));
  const practice = asks(build, 'ability') ? picked(choices, 'practice') : undefined;
  if (practice && abilities[practice] !== undefined) abilities[practice] = Math.min(10, abilities[practice] + 1);
  const bonus: Required<Bonus> = { hearts: 0, stamina: 0, armour: 0, hide: 0, dodge: 0, parry: 0, slots: 0, stealth: 0, attack: 0, damage: 0 };
  for (const option of [build.kin, ...build.feats]) {
    for (const [key, value] of Object.entries(dataOf<Bonus>(option, 'bonus', {}))) bonus[key as keyof Bonus] += value ?? 0;
  }
  const worn = (build.armour?.data ?? {}) as Partial<ArmourData>;
  const piece = worn.armour ?? 0;
  const armour = clamp(piece + (piece ? 0 : bonus.hide) + (build.shield ? bonus.armour : 0), 0, 3);
  const slotsOf = (option: RuleOption | undefined) => dataOf(option, 'slots', option ? 1 : 0);
  const carried = [...build.weapons, build.armour, build.shield, ...build.items].reduce((sum, option) => sum + slotsOf(option), 0);
  void look;
  return {
    abilities,
    bonus,
    armour,
    loud: worn.weight === 'medium' || worn.weight === 'heavy' || dataOf(build.shield, 'loud', false),
    stiff: worn.weight === 'heavy',
    slots: abilities.strength * 2 + bonus.slots,
    used: carried + Math.ceil(build.extras.length / 3),
  };
}

function edgeFor(numbers: Numbers, ability: string): number {
  return (numbers.loud && ability === 'stealth') || (numbers.stiff && ability === 'agility') ? -1 : 0;
}

function featRoll(numbers: Numbers, roll: FeatRoll): RollSpec {
  if (roll.test) return test(roll.label, abilityLabel(roll.test), numbers.abilities[roll.test] ?? 7, { edge: roll.edge });
  return dice(roll.label, parseDice(roll.dice, roll.heal ? 'heal' : 'damage').dice, { rollType: roll.heal ? 'heal' : 'damage', ...(roll.type ? { type: roll.type } : {}) });
}

function attacksOf(build: Build, numbers: Numbers): DerivedSheet['attacks'] {
  const { abilities, bonus } = numbers;
  const claws = build.feats.some((feat) => feat.id === 'claws');
  const light = abilities.agility >= abilities.strength ? 'agility' : 'strength';
  const list: DerivedSheet['attacks'] = build.weapons.map((weapon) => {
    const data = weapon.data as unknown as WeaponData;
    const has = (word: string) => data.keywords?.includes(word);
    const ability = data.range === 'close' || has('finesse') ? (has('finesse') ? light : 'strength') : 'perception';
    const target = (abilities[ability] ?? 7) + (has('accurate') ? 1 : 0) + bonus.attack;
    return {
      id: weapon.id,
      name: weapon.name,
      range: REACH[data.range] ?? '',
      attack: test(weapon.name, abilityLabel(ability), target, { rollType: 'attack', edge: edgeFor(numbers, ability) }),
      damage: dice(`${weapon.name}, damage`, [group(1, data.die, 'damage')], { type: data.type ?? 'physical', bonus: [{ label: 'Bonus', value: bonus.damage }] }),
      text: [
        has('accurate') ? `Your ${abilityLabel(ability)} counts as 1 higher.` : '',
        has('thrown') ? `${KEYWORDS.thrown} Roll Perception for that.` : '',
        has('two-handed') ? 'Two hands.' : '',
      ].filter(Boolean).join(' '),
    };
  });
  list.push({
    id: 'unarmed',
    name: claws ? 'Claws' : 'Bare hands',
    range: REACH.close,
    attack: test(claws ? 'Claws' : 'Bare hands', abilityLabel(claws ? light : 'strength'), abilities[claws ? light : 'strength'], { rollType: 'attack', edge: claws ? edgeFor(numbers, light) : 0 }),
    damage: dice(claws ? 'Claws, damage' : 'Bare hands, damage', [group(1, claws ? 6 : 2, 'damage')], { type: 'physical' }),
    text: claws ? 'Your own.' : 'A push, a kick or a very stern slap.',
  });
  return list;
}

const readLine = (line: string, index: number, id: string): Feature => {
  const at = line.indexOf(':');
  return { id: `${id}-${index + 1}`, name: at > 0 ? line.slice(0, at).trim() : line, text: at > 0 ? line.slice(at + 1).trim() : '', source: 'From your book' };
};

function animalOf(look: Lookup, build: Build, choices: Choices): Entity | undefined {
  const animal = asks(build, 'animal') ? look.get('animals', picked(choices, 'animal')) : undefined;
  if (!animal) return undefined;
  const hearts = dataOf(animal, 'hearts', 6);
  const attack = dataOf(animal, 'attack', 'Bite');
  const model = readHint(dataOf(animal, 'hint', 'quadruped|2|#8a6a48,#efe4cc,#1c1a1a|fur|'));
  return {
    id: `friend-${animal.id}`,
    gameId: GAME,
    name: textOf(choices, 'animal-name') || animal.name,
    summary: animal.summary,
    category: 'Animal',
    size: 'small',
    squares: 1,
    challenge: { label: 'Threat', value: 1, text: '1' },
    tags: ['friend', 'animal'],
    source: animal.source,
    model,
    vitals: foeVitals(hearts, 1),
    stats: [{ id: 'soak', label: 'Armour', value: '0' }],
    traits: [],
    speedFeet: 25,
    ...(dataOf(animal, 'fly', false) ? { speeds: { fly: 25 } } : dataOf(animal, 'swim', false) ? { speeds: { swim: 25 } } : {}),
    actions: [
      { id: `${animal.id}-attack`, name: attack, kind: 'action', text: 'It hits when you roll your Charisma or lower.', damage: [dice(`${attack}, damage`, [group(1, dataOf(animal, 'die', 4), 'damage')], { type: 'physical' })], reachFeet: 5 },
      { id: `${animal.id}-help`, name: 'What it is good at', kind: 'action', text: animal.text ?? '' },
    ],
    homebrew: true,
  };
}

function restMoves(): Record<string, RestChoice> {
  return {
    short: {
      pick: 1,
      moves: [
        { id: 'breath', label: 'Catch your breath', help: '1d12 Hearts and 2 Stamina.', gives: [{ vital: 'hearts', amount: dice('Catch your breath', [group(1, 12, 'heal')], { rollType: 'heal' }) }, { vital: 'stamina', amount: 2 }] },
        { id: 'sleep', label: 'Lie down', help: '2d12 Hearts.', gives: [{ vital: 'hearts', amount: dice('Lie down', [group(2, 12, 'heal')], { rollType: 'heal' }) }] },
        { id: 'stretch', label: 'Stretch your legs', help: '4 Stamina.', gives: [{ vital: 'stamina', amount: 4 }] },
        { id: 'cure', label: 'Shake it off', help: 'One bad status ends.', gives: [] },
      ],
    },
  };
}

function derive(data: RulesetData, choices: Choices): DerivedSheet {
  const look = lookup(data.collections);
  const build = readBuild(look, choices);
  const numbers = numbersOf(look, build, choices);
  const { abilities, bonus } = numbers;
  const hearts = Math.min(35, 10 + abilities.vitality + bonus.hearts);
  const stamina = 3 + bonus.stamina;
  const vitals: Vital[] = [
    { id: 'hearts', label: 'Hearts', max: hearts, start: hearts, style: 'pool', display: hearts > 20 ? 'bar' : 'pips', color: '#e5484d', help: 'How much you can take. At 0 you get a Wound and roll Will to stay awake.', recovers: 'long rest' },
    { id: 'stamina', label: 'Stamina', max: stamina, start: stamina, style: 'pool', display: 'pips', color: '#3fae5a', help: 'Your breath. Spend it on feats, on advantage and on casting a spell again.', recovers: 'long rest' },
    { id: 'boon', label: 'Boon', max: 1, start: 0, style: 'pool', display: 'pips', color: '#f2c14e', help: 'One perfect moment. Spend it to turn a roll into a 1, to save a friend or to get all your Stamina back.' },
    { id: 'hope', label: 'Hope', max: 4, start: 1, style: 'pool', display: 'pips', color: '#1fa79c', help: 'You get it for finished quests. When all four are full, take a new feat and begin again.' },
  ];

  const handheld = build.weapons.find((weapon) => dataOf(weapon, 'range', 'close') === 'close');
  const guard = Math.max(dataOf(build.shield, 'parry', 0), build.weapons.some((weapon) => dataOf<string[]>(weapon, 'keywords', []).includes('defensive')) ? 1 : 0);
  const parry = abilities.strength + bonus.parry + guard;
  const dodge = abilities.agility + bonus.dodge;
  const will = build.feats.some((feat) => (featData(feat).edge ?? {})['last-stand']) ? 1 : 0;
  const first = build.feats.some((feat) => (featData(feat).edge ?? {}).initiative);

  const features: Feature[] = [
    ...(build.kin?.features ?? []).map((feature) => ({ ...feature, source: build.kin!.name })),
    ...build.feats.map((feat): Feature => {
      const own = featData(feat);
      return {
        id: feat.id,
        name: feat.name,
        text: feat.text ?? feat.summary,
        source: look.get('ways', own.way)?.name ?? 'Feat',
        ...(own.uses ? { uses: own.uses } : {}),
        ...(own.roll ? { roll: featRoll(numbers, own.roll) } : {}),
      };
    }),
    ...build.ownFeats.map((line, index) => readLine(line, index, 'own-feat')),
    ...lines(textOf(choices, 'own-spells')).map((line, index) => readLine(line, index, 'own-spell')),
  ];

  const casting = Boolean(numbersArmoured(build));
  const powers = KINDS.flatMap((kind) => {
    const known = [...picks(choices, `spells-${kind}`), ...(asks(build, 'magic') ? picks(choices, 'small-magic') : [])];
    const spells = look.many('spells', [...new Set(known)]).filter((spell) => dataOf(spell, 'kind', 'arcane') === kind);
    if (!spells.length) return [];
    const { ability, label } = MAGIC_KINDS[kind];
    const rolls = Object.fromEntries(
      spells.map((spell) => {
        const own = (spell.data ?? {}) as unknown as SpellData;
        const cast = test(`Cast ${spell.name}`, abilityLabel(ability), abilities[ability], { rollType: 'cast' });
        const result = own.dice ? [dice(own.heal ? `${spell.name}, Hearts back` : `${spell.name}, damage`, parseDice(own.dice, own.heal ? 'heal' : 'damage').dice, { rollType: own.heal ? 'heal' : 'damage', ...(own.element && !own.heal ? { type: own.element } : {}) })] : [];
        return [spell.id, [cast, ...result]];
      }),
    );
    return [{ label, collection: 'spells', ids: ids(spells), rolls, note: `Each one is free once between two rests, then it costs 1 Stamina.${casting ? ' Take off your armour and your shield before you cast.' : ''}` }];
  });

  const animal = animalOf(look, build, choices);
  const count = new Map<string, { option: RuleOption; quantity: number }>();
  for (const option of [...build.weapons, ...(build.armour ? [build.armour] : []), ...(build.shield ? [build.shield] : []), ...build.items, ...build.extras]) {
    const known = count.get(option.id);
    if (known) known.quantity += 1;
    else count.set(option.id, { option, quantity: 1 });
  }

  return {
    gameId: GAME,
    level: build.level,
    headline: [build.kin?.name, build.way ? `on the Way of ${build.way.name}` : ''].filter(Boolean).join(' ') || 'Champion',
    traits: ABILITIES.map((ability) => {
      const value = abilities[ability.id];
      const extra = ability.id === 'stealth' ? bonus.stealth : 0;
      const edge = edgeFor(numbers, ability.id);
      return {
        id: ability.id,
        label: ability.label,
        short: ability.short,
        score: value,
        modifier: 0,
        shown: String(value),
        help: `${ability.help} Roll ${value + extra} or lower.${edge ? ' What you wear gives you disadvantage.' : ''}`,
        roll: test(ability.label, ability.label, value + extra, { edge }),
      };
    }),
    vitals,
    stats: [
      { id: 'soak', label: 'Armour', value: String(numbers.armour), help: 'Take this much off every hit. 3 is the most.', ...(build.armour ? { detail: build.armour.name } : {}) },
      { id: 'dodge', label: 'Dodge', value: String(dodge), help: 'Roll this or lower and an attack misses you.', ...(numbers.stiff ? { detail: 'Your armour gives you disadvantage.' } : {}) },
      { id: 'parry', label: 'Parry', value: handheld || build.shield ? String(parry) : '–', help: 'Roll this or lower and an attack bounces off. You need a weapon or a shield in your hand.' },
      { id: 'slots', label: 'Slots', value: `${numbers.used} of ${numbers.slots}`, help: 'Room for your things: twice your Strength.' },
      { id: 'move', label: 'Move', value: 'Near', help: 'One movement in every turn. On a grid that is up to 5 squares.' },
      ...(dataOf(build.kin, 'night', false) ? [{ id: 'darkvision', label: 'Night eyes', value: 'Yes', help: 'You see in the dark as well as by day.' }] : []),
    ],
    skillsLabel: 'When it gets dangerous',
    skillsHelp: 'Dodge and parry are reactions. You have one between two of your turns.',
    skills: [
      { id: 'dodge', label: 'Dodge', trait: 'agility', modifier: bonus.dodge, shown: String(dodge), trained: 1, roll: test('Dodge', 'Agility', dodge, { rollType: 'dodge', edge: edgeFor(numbers, 'agility') }) },
      ...(handheld || build.shield ? [{ id: 'parry', label: 'Parry', trait: 'strength', modifier: parry - abilities.strength, shown: String(parry), trained: 1 as const, roll: test('Parry', 'Strength', parry, { rollType: 'parry' }) }] : []),
      { id: 'stay-awake', label: 'Stay awake', trait: 'will', modifier: 0, shown: String(abilities.will), trained: 1, roll: test('Stay awake', 'Will', abilities.will, { rollType: 'last-stand', edge: will }) },
      { id: 'initiative', label: 'Go first', trait: '', modifier: 0, shown: first ? '2d12' : 'd12', trained: 1, roll: withEdge(dice('Who goes first', [group(1, 12, 'main')], { rollType: 'initiative' }), first ? 1 : 0) },
    ],
    attacks: attacksOf(build, numbers),
    features,
    powers,
    proficiencies: [
      { label: 'Way', values: [build.way?.name, asks(build, 'way') ? look.get('ways', picked(choices, 'second-way'))?.name : undefined].filter((name) => name !== undefined) },
      { label: 'Origin', values: look.many('origins', picks(choices, 'origin')).map((origin) => origin.name) },
    ].filter((entry) => entry.values.length),
    inventory: [
      ...[...count.values()].map(({ option, quantity }) => ({ id: option.id, name: option.name, quantity })),
      ...(build.zin ? [{ name: 'Zin', quantity: build.zin }] : []),
    ],
    speedFeet: 25,
    size: dataOf(build.kin, 'small', false) ? 'small' : 'medium',
    ...(animal ? { companions: [animal] } : {}),
    restMoves: restMoves(),
  };
}

/** Armour or a shield that gets in the way of casting. */
const numbersArmoured = (build: Build) => dataOf(build.armour, 'armour', 0) > 0 || Boolean(build.shield);

function check(look: Lookup, choices: Choices): Problem[] {
  const problems = checkSteps(steps(look, choices), choices, look);
  const build = readBuild(look, choices);
  const numbers = numbersOf(look, build, choices);
  const twoHands = build.weapons.length > 0 && build.weapons.every((weapon) => dataOf<string[]>(weapon, 'keywords', []).includes('two-handed'));
  if (twoHands && build.shield) {
    problems.push({ stepId: 'gear', fieldId: 'shield', severity: 'warning', message: 'All of your weapons need two hands, so the shield stays on your back.' });
  }
  if (KINDS.some((kind) => build.spells[kind] > 0) && numbersArmoured(build)) {
    problems.push({ stepId: 'gear', fieldId: 'kit', severity: 'warning', message: 'You have to take off your armour and your shield to cast.' });
  }
  if (numbers.used > numbers.slots) {
    problems.push({ stepId: 'gear', fieldId: 'kit', severity: 'warning', message: `You carry ${numbers.used - numbers.slots} slots too much. Leave something at home.` });
  }
  return problems;
}

/* ------------------------------------------------------------------ at the table */

const inList = (list: string | undefined, type: string | undefined) => Boolean(type && list?.toLowerCase().split(/[,;]\s*/).includes(type.toLowerCase()));

function takeDamage(target: DamageTarget, hit: DamageHit): DamageResult {
  const now = target.vitals.hearts ?? 0;
  const champion = 'boon' in target.max;
  const stats = target.stats ?? {};
  let factor = hit.adjust === 'half' ? 0.5 : hit.adjust === 'double' ? 2 : hit.adjust === 'none' ? 0 : 1;
  let why = '';
  if (!hit.adjust) {
    if (inList(stats.immunities, hit.type)) [factor, why] = [0, `${hit.type} does nothing to it. `];
    else if (inList(stats.vulnerabilities, hit.type)) [factor, why] = [2, `${hit.type} hurts it twice as much. `];
    else if (inList(stats.resistances, hit.type)) [factor, why] = [0.5, `${hit.type} hurts it only half as much. `];
  }
  const armour = Math.max(0, Number.parseInt(stats.soak ?? '0', 10) || 0);
  const before = Math.floor(Math.max(0, hit.amount) * factor);
  const amount = Math.max(0, before - armour);
  const left = Math.max(0, now - amount);
  const soaked = before - amount;
  why = why && why[0].toUpperCase() + why.slice(1);
  const detail = `${why}${soaked > 0 ? `Armour took ${soaked} off. ` : ''}`;
  if (!amount) return { changes: [], title: 'No Hearts lost', detail: detail.trim() || 'Nothing gets through.', down: false };
  if (champion && now === 0) return { changes: [], title: 'Hit while on 0 Hearts', detail: `${detail}Roll Will again to stay awake.`, down: true };
  const end = left > 0 ? `${left} left.` : champion ? 'That was the last one. Take a Wound and roll Will to stay awake.' : 'That was the last one.';
  return {
    changes: [{ vital: 'hearts', delta: left - now }],
    title: `Lose ${Math.min(amount, now)} Heart${Math.min(amount, now) === 1 ? '' : 's'}`,
    detail: `${detail}${end}`,
    down: left === 0,
  };
}

const statNumber = (foe: Entity, id: string) => Number.parseInt(foe.stats.find((stat) => stat.id === id)?.value ?? '0', 10) || 0;

/** Average damage of one turn against a group: each of the numbered actions is as likely as the others. */
function damageOfTurn(foe: Entity, heroes: number): number {
  const numbered = foe.actions.filter((action) => action.number !== undefined);
  const pool = numbered.length ? numbered : foe.actions.filter((action) => action.damage?.length);
  if (!pool.length) return 0;
  const people = (text: string) => (/everyone|to all/i.test(text) ? Math.max(1, heroes * 0.65) : /two people|two different|three people/i.test(text) ? Math.min(2, heroes) : 1);
  // Most champions wear a little armour.
  const each = (action: EntityAction) => Math.max(0, ...(action.damage ?? []).map((roll) => Math.max(0.5, average(roll.dice, roll.modifier) - 0.7))) * people(action.text);
  return pool.reduce((sum, action) => sum + each(action), 0) / pool.length;
}

/**
 * How a fight is likely to go: the champions take out the easiest foe first, and every foe that still stands
 * keeps hitting. The answer is how many Hearts that costs, compared to half of all the Hearts of the group.
 * The numbers were tuned against some thousand fights that a computer played with these rules.
 */
function encounter(party: { level: number }[], foes: Entity[]): EncounterRating {
  const heroes = Math.max(1, party.length);
  const hearts = party.reduce((sum, hero) => sum + 17.8 + (hero.level - 1) * 0.4, 0) || 17.8;
  const level = party.reduce((sum, hero) => sum + hero.level, 0) / heroes || 1;
  const swing = 4.7 + (level - 1) * 0.12;
  const perRound = (foe: Entity) => heroes * 0.76 * Math.max(0.9, swing - statNumber(foe, 'soak') * 0.93);
  const line = foes
    .map((foe) => {
      const life = foe.vitals.find((vital) => vital.id === 'hearts')?.max ?? foe.vitals[0]?.max ?? 8;
      return { rounds: Math.max(0.25, life / perRound(foe)), turns: foe.turnsPerRound ?? 1, hurt: damageOfTurn(foe, heroes) };
    })
    .sort((a, b) => a.rounds / (a.hurt * a.turns || 0.1) - b.rounds / (b.hurt * b.turns || 0.1));
  let clock = 0;
  let cost = 0;
  let turnsLeft = line.reduce((sum, foe) => sum + foe.turns, 0);
  for (const foe of line) {
    // Everyone can dodge or parry once in a round. What comes on top of that lands.
    const landing = turnsLeft <= heroes ? 0.4 + (0.1 * turnsLeft) / heroes : (0.5 * heroes + 0.95 * (turnsLeft - heroes)) / turnsLeft;
    clock += foe.rounds;
    cost += foe.hurt * foe.turns * clock * landing;
    turnsLeft -= foe.turns;
  }
  // When champions fall, the others have to do more, so hard fights get harder.
  cost *= 1 + 0.35 * Math.min(2, cost / hearts);
  const budget = hearts / 2;
  const ratio = cost / budget;
  const label = !foes.length ? 'Nobody here yet' : ratio <= 0.35 ? 'Easy' : ratio <= 0.8 ? 'A fair fight' : ratio <= 1.25 ? 'Hard' : ratio <= 2.4 ? 'Somebody will fall' : 'Too much without a trick';
  const share = cost >= hearts ? `more than all of its ${Math.round(hearts)} Hearts` : `about ${Math.max(1, Math.round(cost))} of its ${Math.round(hearts)} Hearts`;
  return {
    label,
    detail: foes.length ? `It costs the group ${share}, if nobody finds a weak spot. Our own estimate.` : 'Add some foes to see how hard it gets.',
    points: Math.round(cost),
    budget: Math.round(budget),
    ratio,
  };
}

/* --------------------------------------------------------------------- variants */

/** Each one beats the next, and the last one beats the first. */
export const ELEMENTS = [
  { id: 'fire', label: 'Fire', color: '#f0641e', second: '#ffc23a', features: ['flames', 'embers', 'glow'] },
  { id: 'ice', label: 'Ice', color: '#8fd0f0', second: '#ffffff', features: ['frost', 'crystals'] },
  { id: 'wind', label: 'Wind', color: '#bfe8dc', second: '#ffffff', features: ['mist', 'dust'] },
  { id: 'earth', label: 'Earth', color: '#8a6a3f', second: '#6f9a4a', features: ['moss', 'stone'] },
  { id: 'darkness', label: 'Darkness', color: '#2a2140', second: '#c05aff', features: ['shadow', 'smoke', 'eyes:glow'] },
  { id: 'light', label: 'Light', color: '#ffe9a0', second: '#ffffff', features: ['glow', 'sparkle'] },
  { id: 'thunder', label: 'Thunder', color: '#e8c81e', second: '#5a6ad8', features: ['lightning', 'glow'] },
  { id: 'water', label: 'Water', color: '#2f8fd8', second: '#bfe8ff', features: ['dripping', 'translucent'] },
];

interface Variant {
  id: string;
  label: string;
  help: string;
  color: string;
  hearts?: number;
  double?: boolean;
  damage?: number;
  armour?: number;
  threat?: number;
}

const COLOURS: Variant[] = [
  { id: 'blue', label: 'Blue', help: 'A bit stronger: 3 more Hearts and 1 more damage.', color: '#3f7fd8', hearts: 3, damage: 1 },
  { id: 'red', label: 'Red', help: 'Clearly stronger: 5 more Hearts, 1 more damage and 1 more Armour.', color: '#d8453a', hearts: 5, damage: 1, armour: 1 },
  { id: 'black', label: 'Black', help: 'A nightmare: twice the Hearts, one more turn, 2 more damage, 1 more Armour, and it dodges.', color: '#2b2833', double: true, damage: 2, armour: 1, threat: 1 },
];

export const VARIANTS: NonNullable<Ruleset['variants']> = [
  ...COLOURS.map(({ id, label, help, color }) => ({ id, label, help, color })),
  ...ELEMENTS.map(({ id, label, color }, index) => ({
    id,
    label,
    color,
    help: `Made of ${label.toLowerCase()}: ${label.toLowerCase()} does nothing to it, ${ELEMENTS[(index + 7) % 8].label.toLowerCase()} hurts it twice as much, and ${ELEMENTS[(index + 1) % 8].label.toLowerCase()} only half as much.`,
  })),
  { id: 'twilight', label: 'Twilight', color: '#b86ad8', help: 'Between day and night. Its attacks count as twilight, and nothing protects from that.' },
];

const setStat = (stats: Entity['stats'], id: string, label: string, value: string) =>
  stats.some((stat) => stat.id === id) ? stats.map((stat) => (stat.id === id ? { ...stat, value } : stat)) : [...stats, { id, label, value }];

function harder(action: EntityAction, more: number, type?: string): EntityAction {
  if (!action.damage?.length) return action;
  return {
    ...action,
    damage: action.damage.map((roll) =>
      respec(roll, { modifier: roll.modifier + more, ...(more ? { parts: [...(roll.parts ?? []), { label: 'Stronger', value: more }] } : {}), ...(type ? { damageType: type } : {}) }),
    ),
  };
}

export function applyVariant(entity: Entity, variantId: string): Entity {
  const variant = VARIANTS.find((entry) => entry.id === variantId);
  if (!variant) return entity;
  const base = { ...entity, id: `${entity.id}--${variantId}`, name: `${entity.name} (${variant.label.toLowerCase()})`, homebrew: true, tags: [...entity.tags, variantId] };
  const colour = COLOURS.find((entry) => entry.id === variantId);
  if (colour) {
    const threat = entity.challenge.value + (colour.threat ?? 0);
    const armour = Math.min(4, statNumber(entity, 'soak') + (colour.armour ?? 0));
    const stats = setStat(setStat(entity.stats, 'soak', 'Armour', String(armour)), 'threat', 'Threat', String(threat)).map((stat) =>
      stat.id === 'threat' && threat > 1 ? { ...stat, detail: `It has ${threat} turns in every round.` } : stat,
    );
    return {
      ...base,
      model: { ...entity.model, colors: { ...entity.model.colors, primary: colour.color } },
      challenge: { ...entity.challenge, value: threat, text: String(threat) },
      vitals: entity.vitals.map((vital) => {
        if (vital.id !== 'hearts') return vital;
        const max = colour.double ? vital.max * 2 : vital.max + (colour.hearts ?? 0);
        return { ...vital, max, start: max, display: max > 20 ? ('bar' as const) : vital.display };
      }),
      stats,
      actions: [
        ...entity.actions.map((action) => harder(action, colour.damage ?? 0)),
        ...(colour.id === 'black' ? [{ id: `${entity.id}-guard`, name: 'It sees you coming', kind: 'reaction' as const, text: 'Once in a round, when an attack would hit it, roll a d12. On 8 or lower it dodges or parries.' }] : []),
      ],
      ...(threat > 1 ? { turnsPerRound: threat } : {}),
    };
  }
  const at = ELEMENTS.findIndex((element) => element.id === variantId);
  const element = ELEMENTS[at];
  if (!element) {
    return { ...base, model: { ...entity.model, colors: { ...entity.model.colors, accent: variant.color! }, features: [...entity.model.features, 'glow', 'sparkle'] }, actions: entity.actions.map((action) => harder(action, 0, 'twilight')) };
  }
  let { stats } = entity;
  stats = setStat(stats, 'immunities', 'Not hurt by', element.label);
  stats = setStat(stats, 'resistances', 'Half damage', ELEMENTS[(at + 1) % 8].label);
  stats = setStat(stats, 'vulnerabilities', 'Double damage', ELEMENTS[(at + 7) % 8].label);
  return {
    ...base,
    model: { ...entity.model, colors: { primary: element.color, secondary: element.second, accent: entity.model.colors.accent }, features: [...new Set([...entity.model.features, ...element.features])] },
    stats,
    actions: entity.actions.map((action) => harder(action, 0, element.id)),
  };
}

/* ---------------------------------------------------------------------- ruleset */

export const createTwilightSword = built((data: RulesetData): Ruleset => {
  const look = lookup(data.collections);
  return {
    ...data,
    steps: (choices) => steps(look, choices),
    check: (choices) => check(look, choices),
    derive: (choices) => derive(data, choices),
    quickBuild: (pick, fixed = {}) => autoFill((choices) => steps(look, choices), pick, { level: 1, ...fixed }),
    interpret,
    withEdge,
    takeDamage,
    encounter,
    variants: VARIANTS,
    applyVariant,
  };
});
