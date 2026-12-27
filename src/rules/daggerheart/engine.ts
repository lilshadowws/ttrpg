import type {
  AssignField,
  Choices,
  CreationStep,
  DamageHit,
  DamageResult,
  DamageTarget,
  DerivedSheet,
  EncounterRating,
  Entity,
  Feature,
  Field,
  PickField,
  Problem,
  RestChoice,
  RollSpec,
  RuleOption,
  Ruleset,
  RulesetData,
  TextField,
  Vital,
} from '../types';
import { autoFill, checkSteps, dataOf, ids, lookup, numberOf, picked, picks, textOf, type Lookup } from '../shared/creation';
import { group, respec, signed, spec } from '../shared/roll';
import { built } from '../shared/ruleset';
import {
  askId,
  asksOf,
  bonusTo,
  cardsFit,
  damageDice,
  numbersOf,
  RANGE_ORDER,
  readBuild,
  tierOf,
  times,
  traitLabel,
  type Ask,
  type Build,
  type CardRoll,
  type Numbers,
  type OwnAttack,
} from './build';
import { EXPERIENCE_IDEAS, TRAIT_ORDER } from './names';
import { GEAR_BASICS, TRAITS } from './play';
import { GAME, interpret, traitRoll, withEdge } from './rolls';

const TRAIT_VALUES = [2, 1, 1, 0, 0, -1];

const pick = (id: string, label: string, collection: string, options: string[], rest: Partial<PickField> = {}): PickField => ({
  kind: 'pick',
  id,
  label,
  collection,
  options,
  min: 1,
  max: 1,
  layout: 'cards',
  ...rest,
});

const text = (id: string, label: string, rest: Partial<TextField> = {}): TextField => ({ kind: 'text', id, label, ...rest });

const WEAPON_COLLECTIONS = 'weapons';

/** `without` leaves out the questions of one ancestry feature. */
function askFields(option: RuleOption | undefined, without?: 0 | 1): Field[] {
  if (!option) return [];
  const asks = asksOf(option).filter((ask) => without === undefined || ask.feature !== without);
  return asks.map((ask: Ask): Field => {
    const base = { id: askId(option, ask), label: ask.label, ...(ask.help ? { help: ask.help } : {}), ...(ask.optional ? { optional: true } : {}) };
    if (ask.kind === 'text') return { ...base, kind: 'text', ...(ask.suggestions ? { suggestions: ask.suggestions } : {}) };
    if (ask.kind === 'number') return { ...base, kind: 'number', min: ask.min ?? 1, max: ask.max ?? 12, start: ask.start ?? ask.min ?? 1 };
    return {
      ...base,
      kind: 'pick',
      collection: ask.collection ?? 'traits',
      options: ask.options ?? [],
      min: ask.min ?? 1,
      max: ask.max ?? 1,
      layout: 'chips',
    };
  });
}

/* --------------------------------------------------------------------- creation */

function suggestedTraits(build: Build): Record<string, number> {
  const base = TRAIT_ORDER[build.cls?.id ?? ''] ?? TRAITS.map((trait) => trait.id);
  const spellcast = dataOf<string | undefined>(build.sub, 'spellcast', undefined);
  const order = spellcast && base[0] !== spellcast ? [spellcast, ...base.filter((id) => id !== spellcast)] : base;
  return Object.fromEntries(order.map((id, index) => [id, TRAIT_VALUES[index]]));
}

function bestTraits(build: Build): string[] {
  return TRAITS.map((trait) => trait.id).sort((a, b) => build.traitBase[b] - build.traitBase[a]);
}

function weaponChoices(look: Lookup, build: Build, slot: 'primary' | 'secondary'): RuleOption[] {
  const spellcaster = Boolean(dataOf(build.sub, 'spellcast', '') || dataOf(build.multi?.sub, 'spellcast', ''));
  return look
    .all(WEAPON_COLLECTIONS)
    .filter(
      (weapon) =>
        dataOf(weapon, 'slot', 'primary') === slot &&
        dataOf(weapon, 'tier', 1) <= build.tier &&
        (spellcaster || dataOf(weapon, 'type', 'physical') !== 'magic'),
    );
}

function suggestWeapons(look: Lookup, weapons: RuleOption[], build: Build): string[] {
  const best = bestTraits(build);
  const spellcast = dataOf<string | undefined>(build.sub, 'spellcast', undefined);
  const score = (weapon: RuleOption) => {
    const trait = dataOf(weapon, 'trait', 'strength');
    const place = best.indexOf(trait === 'spellcast' ? (spellcast ?? best[5]) : trait);
    return dataOf(weapon, 'tier', 1) * 10 - place * 4 + dataOf(weapon, 'die', 6) / 4 + (weapon.features?.length ? 0.5 : 0);
  };
  void look;
  return [...weapons].sort((a, b) => score(b) - score(a)).slice(0, 4).map((weapon) => weapon.id);
}

function suggestArmor(armors: RuleOption[], build: Build): string[] {
  const newest = Math.max(1, ...armors.map((armor) => dataOf(armor, 'tier', 1)));
  const evasion = dataOf(build.cls, 'evasion', 10);
  const penalty = (armor: RuleOption) =>
    dataOf<{ to: string; value: number }[]>(armor, 'bonuses', []).reduce((sum, bonus) => sum + (bonus.to === 'evasion' ? bonus.value : 0), 0);
  return armors
    .filter((armor) => dataOf(armor, 'tier', 1) === newest)
    .sort((a, b) =>
      // Heroes who are easy to hit want thick armor, nimble ones want to stay nimble.
      evasion <= 10 ? dataOf(b, 'major', 0) - dataOf(a, 'major', 0) : penalty(b) - penalty(a) || dataOf(b, 'major', 0) - dataOf(a, 'major', 0),
    )
    .filter((armor) => penalty(armor) >= -1)
    .slice(0, 3)
    .map((armor) => armor.id);
}

function stepsFor(look: Lookup, choices: Choices): CreationStep[] {
  const build = readBuild(look, choices);
  const { cls, sub, level, tier } = build;
  const hasNumbers = cls === undefined || dataOf<number | undefined>(cls, 'evasion', undefined) !== undefined;
  const steps: CreationStep[] = [];

  /* class */
  const classFields: Field[] = [pick('class', 'Class', 'classes', ids(look.all('classes')))];
  if (cls) {
    const subs = look.all('subclasses').filter((option) => option.parent === cls.id);
    classFields.push(pick('subclass', 'Subclass', 'subclasses', ids(subs), { help: 'Every class has two paths. You get the first card of yours now and better ones later.' }));
    classFields.push(...askFields(cls), ...askFields(sub));
    if (!hasNumbers) {
      classFields.push(
        { kind: 'number', id: 'own-evasion', label: 'Starting Evasion', help: 'It is printed on the sheet of your class.', min: 5, max: 20, start: 10 },
        { kind: 'number', id: 'own-hp', label: 'Starting Hit Points', help: 'It is printed on the sheet of your class.', min: 3, max: 12, start: 6 },
      );
    }
  }
  classFields.push({ kind: 'number', id: 'level', label: 'Level', help: 'New heroes begin at level 1.', min: 1, max: 10, start: 1 });
  steps.push({
    id: 'class',
    title: 'Choose a class',
    help: 'Your class is what you do best. It decides your health, how hard you are to hit and which cards you can learn.',
    fields: classFields,
  });

  /* heritage */
  const peoples = look.all('ancestries');
  const pure = peoples.filter((option) => !option.tags.includes('mixed'));
  const heritage: Field[] = [pick('ancestry', 'Ancestry', 'ancestries', ids(peoples), { help: 'Your people. It shapes how you look and gives you two features.' })];
  if (build.mixed) {
    heritage.push(
      pick('ancestry-first', 'First feature from', 'ancestries', ids(pure), { layout: 'list' }),
      pick('ancestry-second', 'Second feature from', 'ancestries', ids(pure.filter((option) => option.id !== build.first?.id)), { layout: 'list' }),
    );
  }
  if (build.mixed) heritage.push(...askFields(build.first, 1), ...askFields(build.second, 0));
  else heritage.push(...askFields(build.first));
  heritage.push(pick('community', 'Community', 'communities', ids(look.all('communities')), { help: 'Where you grew up. It gives you one feature.' }));
  heritage.push(...askFields(build.community));
  heritage.push(
    pick('transformation', 'Transformation', 'transformations', ids(look.all('transformations')), {
      min: 0,
      optional: true,
      layout: 'list',
      help: 'Vampire, werewolf and the like. It has a price as well as a gift, so ask your Game Master first.',
    }),
  );
  heritage.push(...askFields(build.transformation));
  steps.push({ id: 'heritage', title: 'Where you come from', help: 'Choose your people and the place that shaped you. Any mix works with any class.', fields: heritage });

  /* traits */
  const traits: AssignField = {
    kind: 'assign',
    id: 'traits',
    label: 'Traits',
    slots: TRAITS.map(({ id, label, help }) => ({ id, label, help })),
    values: TRAIT_VALUES,
    suggested: suggestedTraits(build),
  };
  steps.push({
    id: 'traits',
    title: 'What you are good at',
    help: 'Put each number on one trait. Give the +2 to the trait you will roll most: the one for your weapon or your spells.',
    fields: [traits],
  });

  /* gear */
  const gear: Field[] = [];
  const primaries = weaponChoices(look, build, 'primary');
  if (primaries.length) {
    gear.push(
      pick('primary', 'Main weapon', WEAPON_COLLECTIONS, ids(primaries), {
        layout: 'list',
        suggested: suggestWeapons(look, primaries, build),
        help: 'Look for one that uses your best trait.',
        ...(dataOf(cls, 'fightsWithoutWeapon', false) ? { min: 0, optional: true } : {}),
      }),
    );
    const anyHands = dataOf(cls, 'ignoresBurden', false);
    if (build.primary && (dataOf(build.primary, 'hands', 1) === 1 || anyHands)) {
      const seconds = weaponChoices(look, build, 'secondary');
      gear.push(
        pick('secondary', 'Second weapon or shield', WEAPON_COLLECTIONS, ids(seconds), {
          layout: 'list',
          min: 0,
          optional: true,
          suggested: suggestWeapons(look, seconds, build),
          help: 'You have a hand free. A second blade adds damage, a shield adds armor.',
        }),
      );
    }
  } else {
    gear.push(
      text('own-weapon', 'Weapon', { optional: true, placeholder: 'What do you fight with?' }),
      pick('own-weapon-trait', 'Trait of the weapon', 'traits', ids(look.all('traits')), { layout: 'chips' }),
      pick('own-weapon-range', 'Range', 'ranges', ids(look.all('ranges')), { layout: 'chips', suggested: ['melee'] }),
      pick('own-weapon-die', 'Damage die', 'dice', ids(look.all('dice')), { layout: 'chips', suggested: ['d8'] }),
      { kind: 'number', id: 'own-weapon-bonus', label: 'Damage bonus', min: 0, max: 30, start: 0 },
      pick('own-weapon-type', 'Damage type', 'damage-types', ids(look.all('damage-types')), { layout: 'chips', suggested: ['physical'] }),
    );
  }
  const armors = look.all('armor').filter((armor) => dataOf(armor, 'tier', 1) <= tier);
  if (armors.length) {
    gear.push(
      pick('armor', 'Armor', 'armor', ids(armors), {
        layout: 'list',
        min: 0,
        optional: true,
        suggested: suggestArmor(armors, build),
        help: 'Heavier armor takes more, but makes you easier to hit.',
      }),
    );
  } else {
    gear.push(
      text('own-armor', 'Armor', { optional: true, placeholder: 'Leather coat, chain shirt, robes…' }),
      { kind: 'number', id: 'own-armor-score', label: 'Armor Score', help: 'How many Armor Slots it gives you.', min: 0, max: 12, start: 3 },
      { kind: 'number', id: 'own-major', label: 'Major threshold of the armor', help: 'The first of the two numbers. Your level is added for you.', min: 0, max: 60, start: 6 },
      { kind: 'number', id: 'own-severe', label: 'Severe threshold of the armor', help: 'The second of the two numbers.', min: 0, max: 99, start: 13 },
    );
  }
  const potions = look.all('consumables').filter((option) => option.tags.includes('starting'));
  if (potions.length) gear.push(pick('potion', 'Potion', 'consumables', ids(potions), { layout: 'chips', help: 'Everyone starts with one of these.' }));
  const keepsakes = look.all('class-items').filter((option) => option.parent === cls?.id);
  if (keepsakes.length) gear.push(pick('class-item', 'Something personal', 'class-items', ids(keepsakes), { layout: 'chips', help: 'It has no rules, but it always has a story.' }));
  gear.push(text('extras', 'Anything else', { optional: true, placeholder: 'Whatever your Game Master agrees to' }));
  steps.push({
    id: 'gear',
    title: 'Pack your things',
    help: 'Torch, rope, food for the road and a little gold are already in your bag.',
    fields: gear,
  });

  /* background */
  const background = dataOf<string[]>(cls, 'background', []);
  steps.push({
    id: 'background',
    title: 'Your story so far',
    help: 'Answer what you like. Nothing here changes your numbers, but your Game Master will love it.',
    optional: true,
    fields: background.length
      ? background.map((question, index) => text(`background-${index + 1}`, question, { multiline: true, optional: true }))
      : [
          text('background-1', 'Why did you leave home?', { multiline: true, optional: true }),
          text('background-2', 'Who taught you what you can do?', { multiline: true, optional: true }),
          text('background-3', 'What do you never talk about?', { multiline: true, optional: true }),
        ],
  });

  /* experiences */
  steps.push({
    id: 'experiences',
    title: 'What you have lived through',
    help: 'Write two short lines about your past. When one fits, you spend a Hope and add its bonus to your roll. Be specific: "Always Lucky" fits everything, so it fits nothing.',
    fields: [
      text('experience-1', 'First Experience', { suggestions: EXPERIENCE_IDEAS, placeholder: 'Grew Up on a Fishing Boat' }),
      text('experience-2', 'Second Experience', { suggestions: [...EXPERIENCE_IDEAS].reverse(), placeholder: 'Never Lost a Card Game' }),
    ],
  });

  /* level-ups */
  for (const up of build.ups) {
    const at = up.level;
    const id = (name: string) => `level-${at}-${name}`;
    const fields: Field[] = [];
    if (at === 2 || at === 5 || at === 8) {
      const number = at === 2 ? 3 : at === 5 ? 4 : 5;
      fields.push(text(`experience-${number}`, 'A new Experience', { suggestions: EXPERIENCE_IDEAS, help: 'What have you learned on your adventures?' }));
    }
    const cost = (option: string) => dataOf(look.get('advancements', option), 'cost', 1);
    const big = up.chosen.some((option) => cost(option) === 2);
    const small = up.chosen.length > 0 && !big;
    fields.push(
      pick(id('advancements'), 'Two improvements', 'advancements', [...up.open.keys()].filter((option) => !small || cost(option) === 1), {
        min: big ? 1 : 2,
        max: big ? 1 : 2,
        repeat: true,
        limits: Object.fromEntries(up.open),
        layout: 'list',
        help: 'Choose two. Some may be taken twice. More Proficiency or a second class uses up both.',
        suggested: suggestAdvancements(up.open, at),
      }),
    );
    const times = up.chosen.filter((option) => option === 'traits').length;
    if (times) {
      fields.push(
        pick(id('traits'), 'Traits to raise', 'traits', up.traitChoices, {
          min: Math.min(times * 2, up.traitChoices.length),
          max: Math.min(times * 2, up.traitChoices.length),
          layout: 'chips',
          suggested: bestTraits(build).filter((trait) => up.traitChoices.includes(trait)).slice(0, times * 2),
        }),
      );
    }
    if (up.chosen.includes('experience')) {
      const count = 2 + (at >= 2 ? 1 : 0) + (at >= 5 ? 1 : 0) + (at >= 8 ? 1 : 0);
      fields.push(pick(id('experiences'), 'Experiences to sharpen', 'experience-slots', ids(look.all('experience-slots')).slice(0, count), { min: 2, max: 2, layout: 'chips' }));
    }
    if (up.chosen.includes('multiclass')) {
      const others = look.all('classes').filter((option) => option.id !== cls?.id);
      const other = look.get('classes', picked(choices, 'multiclass-class'));
      fields.push(pick('multiclass-class', 'Second class', 'classes', ids(others)));
      if (other) {
        fields.push(
          pick('multiclass-domain', 'Domain from it', 'domains', dataOf<string[]>(other, 'domains', []), { layout: 'chips' }),
          pick('multiclass-subclass', 'Subclass from it', 'subclasses', ids(look.all('subclasses').filter((option) => option.parent === other.id))),
        );
      }
    }
    steps.push({
      id: `level-${at}`,
      title: `Level ${at}`,
      help:
        at === 2 || at === 5 || at === 8
          ? 'You reach a new tier: your Proficiency goes up, you get a new Experience, and you can use better weapons and armor.'
          : 'Your damage thresholds go up by 1 on their own. You also get one more domain card.',
      fields,
    });
  }

  /* domain cards */
  const cards = look.all('domain-cards');
  const cardFields: Field[] = [];
  if (cards.length) {
    const own = new Set(build.domains);
    const half = Math.ceil(level / 2);
    const allowed = cards.filter((card) => {
      const domain = dataOf(card, 'domain', '');
      const cardLevel = dataOf(card, 'level', 1);
      if (own.has(domain)) return cardLevel <= level;
      return domain === build.multi?.domain && cardLevel <= half;
    });
    const count = build.cardCaps.length;
    cardFields.push(
      pick('domain-cards', 'Domain cards', 'domain-cards', ids(allowed), {
        min: count,
        max: count,
        suggested: suggestCards(allowed, build),
        help: count === 2 ? 'Choose two from your two domains, in any mix.' : `Choose ${count}: two at level 1, then one for every level and every extra card.`,
      }),
    );
    const ready = build.cards.filter((card) => !dataOf(card, 'vaulted', false));
    const room = build.loadoutSize;
    if (ready.length > room) {
      cardFields.push(
        pick('loadout', 'Your loadout', 'domain-cards', ids(ready), {
          min: room,
          max: room,
          help: `You can have ${room === 5 ? 'five' : room} cards ready. The others wait in your vault, and you can swap them whenever you rest.`,
          suggested: ids([...ready].sort((a, b) => dataOf(b, 'level', 1) - dataOf(a, 'level', 1)).slice(0, room)),
        }),
      );
    }
    for (const card of build.cards) cardFields.push(...askFields(card));
  } else {
    cardFields.push(text('own-cards', 'Your domain cards', { multiline: true, optional: true, placeholder: 'Write down the names and what they do' }));
    cardFields.push(text('own-features', 'Your features', { multiline: true, optional: true, placeholder: 'From your class, subclass, ancestry and community' }));
  }
  steps.push({
    id: 'cards',
    title: 'Learn your first powers',
    help: 'Each card is something you can do that others can’t. Take one for fighting and one for everything else, and you will always have something to try.',
    fields: cardFields,
  });

  /* stances and companion come with two of the subclasses */
  if (dataOf(sub, 'stances', false) && look.all('stances').length) {
    const known = look.all('stances').filter((stance) => dataOf(stance, 'tier', 1) <= tier);
    steps.push({
      id: 'stances',
      title: 'Fighting stances',
      help: 'You know two stances at the start and learn one more with every level. You can hold one at a time.',
      fields: [pick('stances', 'Stances', 'stances', ids(known), { min: Math.min(level + 1, known.length), max: Math.min(level + 1, known.length) })],
    });
  }
  if (dataOf(sub, 'companion', false)) {
    const count = Math.max(0, level - 1 + (build.stage >= 2 ? 1 : 0) + (build.stage >= 3 ? 2 : 0));
    const fields: Field[] = [
      text('companion-name', 'Name', { suggestions: ['Bramble', 'Ash', 'Pip', 'Old Tooth', 'Juniper', 'Comet'] }),
      text('companion-kind', 'What kind of animal?', { suggestions: ['Wolf', 'Hawk', 'Badger', 'Lynx', 'Giant toad', 'Mountain goat'] }),
      text('companion-attack', 'How does it attack?', { suggestions: ['Bite', 'Talons', 'Horns', 'A running tackle'] }),
      text('companion-experience-1', 'First thing it is good at', { suggestions: ['Finds Any Trail', 'Loud and Scary', 'Steals Small Things'] }),
      text('companion-experience-2', 'Second thing it is good at', { suggestions: ['Never Leaves My Side', 'Sees in the Dark', 'Good with Children'] }),
    ];
    if (count && look.all('companion-upgrades').length) {
      const training = look.all('companion-upgrades');
      fields.push(
        pick('companion-upgrades', 'What it has learned', 'companion-upgrades', ids(training), {
          min: count,
          max: count,
          repeat: true,
          limits: Object.fromEntries(training.map((option) => [option.id, dataOf(option, 'times', 1)])),
          layout: 'list',
        }),
      );
    }
    steps.push({ id: 'companion', title: 'Your companion', help: 'An animal friend that travels and fights with you. It grows whenever you gain a level.', fields });
  }

  /* connections */
  const connections = dataOf<string[]>(cls, 'connections', []);
  steps.push({
    id: 'connections',
    title: 'How you know each other',
    help: 'Do this together. Ask another player one of these questions and write down what they say.',
    optional: true,
    fields: connections.length
      ? connections.map((question, index) => text(`connection-${index + 1}`, question, { multiline: true, optional: true }))
      : [
          text('connection-1', 'What did we go through together?', { multiline: true, optional: true }),
          text('connection-2', 'Why do you trust me, or why not?', { multiline: true, optional: true }),
        ],
  });
  return steps;
}

/** Sound first choices: what helps every hero, in an order that spends the slots sensibly. */
function suggestAdvancements(open: Map<string, number>, level: number): string[] {
  const wish: Record<number, string[]> = {
    2: ['traits', 'hp'],
    3: ['traits', 'card'],
    4: ['evasion', 'stress'],
    5: ['subclass', 'traits'],
    6: ['proficiency'],
    7: ['traits', 'hp'],
    8: ['subclass', 'traits'],
    9: ['proficiency'],
    10: ['traits', 'evasion'],
  };
  const list = (wish[level] ?? []).filter((id) => open.has(id));
  if (list.length && (list.length === 2 || list[0] === 'proficiency')) return list;
  return [...open.keys()].filter((id) => id !== 'multiclass' && id !== 'proficiency').slice(0, 2);
}

/** As many cards as the hero may have, each as high as its slot allows, and mixed over both domains. */
function suggestCards(allowed: RuleOption[], build: Build): string[] {
  const taken: RuleOption[] = [];
  const caps = [...build.cardCaps].sort((a, b) => a - b);
  for (const [index, cap] of caps.entries()) {
    const domain = build.domains[index % 2];
    const free = allowed.filter((card) => !taken.includes(card) && dataOf(card, 'level', 1) <= cap && !dataOf(card, 'vaulted', false));
    const best = (list: RuleOption[]) =>
      [...list].sort((a, b) => dataOf(b, 'level', 1) - dataOf(a, 'level', 1) || Number(dataOf(b, 'beginner', false)) - Number(dataOf(a, 'beginner', false)))[0];
    const card = best(free.filter((entry) => dataOf(entry, 'domain', '') === domain)) ?? best(free);
    if (card) taken.push(card);
  }
  return ids(taken);
}

function check(look: Lookup, choices: Choices): Problem[] {
  const steps = stepsFor(look, choices);
  const problems = checkSteps(steps, choices, look);
  const build = readBuild(look, choices);
  if (build.cards.length && !cardsFit(build.cards, build)) {
    problems.push({
      stepId: 'cards',
      fieldId: 'domain-cards',
      severity: 'error',
      message: 'Too many high cards. The card you gain with a level can only be of that level or lower.',
    });
  }
  const hands = dataOf(build.primary, 'hands', 1) + (build.secondary ? dataOf(build.secondary, 'hands', 1) : 0);
  if (build.primary && hands > 2 && !dataOf(build.cls, 'ignoresBurden', false)) {
    problems.push({ stepId: 'gear', fieldId: 'secondary', severity: 'error', message: 'You only have two hands. Choose a one-handed main weapon or leave out the second.' });
  }
  if (look.all('armor').length && !build.armor && !build.loadout.some((card) => dataOf(card, 'unarmored', undefined))) {
    problems.push({ stepId: 'gear', fieldId: 'armor', severity: 'warning', message: 'You wear no armor. Even light armor helps a lot.' });
  }
  return problems;
}

/* ------------------------------------------------------------------------ sheet */

const COLORS = { hp: '#d64545', stress: '#8a6fd1', hope: '#f2b134', armor: '#6b8fb3', other: '#3fa66b' };

function vitalsOf(look: Lookup, build: Build, numbers: Numbers, choices: Choices): Vital[] {
  const training = dataOf(build.sub, 'companion', false) ? picks(choices, 'companion-upgrades') : [];
  const trained = (id: string) => training.filter((entry) => entry === id).length;
  const hope = Math.min(12, numbers.hope + trained('light-in-the-dark'));
  const vitals: Vital[] = [
    { id: 'hp', label: 'Hit Points', max: numbers.hp, start: 0, style: 'damage', display: 'pips', color: COLORS.hp, help: 'Mark them when you are hurt. When the last one is marked, you make a death move.' },
    { id: 'stress', label: 'Stress', max: numbers.stress, start: 0, style: 'damage', display: 'pips', color: COLORS.stress, help: 'Mark it to use powers or when something shakes you. When all are marked, you are Vulnerable.' },
    { id: 'hope', label: 'Hope', max: hope, start: Math.min(2, hope), style: 'pool', display: 'pips', color: COLORS.hope, help: 'Spend it to help friends, use Experiences and power your best moves.' },
    { id: 'armor', label: 'Armor Slots', max: numbers.armor, start: 0, style: 'damage', display: 'pips', color: COLORS.armor, help: 'Mark one when you are hit to make the damage one step lighter.' },
  ];
  for (const option of [build.cls, build.sub, build.multi?.cls, build.transformation]) {
    for (const extra of dataOf<{ id: string; label: string; max: number | string; start: number; help: string; recovers?: string }[]>(option, 'vitals', [])) {
      const max = Math.max(0, times(extra.max, build, numbers));
      if (max > 0) vitals.push({ id: extra.id, label: extra.label, max, start: Math.min(extra.start, max), style: 'pool', display: 'pips', color: COLORS.other, help: extra.help, ...(extra.recovers ? { recovers: extra.recovers.toLowerCase() } : {}) });
    }
  }
  if (dataOf(build.sub, 'companion', false)) {
    vitals.push({ id: 'companion-stress', label: 'Companion Stress', max: 3 + trained('resilient'), start: 0, style: 'damage', display: 'pips', color: COLORS.stress, help: 'Your companion marks one whenever it would take damage. At the last one it leaves the scene until your next long rest.' });
  }
  void look;
  return vitals;
}

/** Everyone picks two moves in a rest. After a short one they give back a few points, after a long one all of them. */
function restMovesOf(tier: number, companion: boolean): Record<string, RestChoice> {
  const some = (label: string) => spec({ label, gameId: GAME, rollType: 'rest', dice: [group(1, 4)], parts: [{ label: 'Tier', value: tier }] });
  const calm = (amount: 'all' | RollSpec) => [{ vital: 'stress', amount }, ...(companion ? [{ vital: 'companion-stress', amount: amount === 'all' ? ('all' as const) : ('same' as const) }] : [])];
  const prepare = { id: 'prepare', label: 'Get ready for what comes', help: 'Say how you prepare and gain a Hope. If friends do it together with you, everyone gains two.', gives: [{ vital: 'hope', amount: 1 }] };
  return {
    short: {
      pick: 2,
      repeat: true,
      moves: [
        { id: 'wounds', label: 'Patch up wounds', help: `Clear 1d4 + ${tier} Hit Points, yours or a friend’s.`, gives: [{ vital: 'hp', amount: some('Patch up wounds') }], friend: true },
        { id: 'stress', label: 'Calm down', help: `Clear 1d4 + ${tier} Stress.${companion ? ' Your companion clears as many.' : ''}`, gives: calm(some('Calm down')) },
        { id: 'armor', label: 'Mend your armor', help: `Clear 1d4 + ${tier} Armor Slots, yours or a friend’s.`, gives: [{ vital: 'armor', amount: some('Mend your armor') }], friend: true },
        prepare,
      ],
    },
    long: {
      pick: 2,
      repeat: true,
      moves: [
        { id: 'wounds', label: 'Treat every wound', help: 'Clear all Hit Points, yours or a friend’s.', gives: [{ vital: 'hp', amount: 'all' }], friend: true },
        { id: 'stress', label: 'Find some peace', help: `Clear all Stress.${companion ? ' Your companion clears all of its own.' : ''}`, gives: calm('all') },
        { id: 'armor', label: 'Repair your armor', help: 'Clear all Armor Slots, yours or a friend’s.', gives: [{ vital: 'armor', amount: 'all' }], friend: true },
        prepare,
        { id: 'project', label: 'Work on something big', help: 'Agree on a goal with your Game Master and count down towards it, a step each time you work on it.', gives: [] },
      ],
    },
  };
}

function featuresOf(build: Build, numbers: Numbers): Feature[] {
  const list: Feature[] = [];
  const add = (features: (Feature & { rolls?: CardRoll[] })[] | undefined, source: string) => {
    for (const { rolls, ...feature } of features ?? []) {
      const roll = rolls?.length ? cardRolls(build, numbers, rolls)[0] : undefined;
      list.push({ ...feature, source, ...(roll ? { roll } : {}) });
    }
  };
  add(build.cls?.features, build.cls?.name ?? '');
  if (build.sub) {
    const stages = ['Foundation', 'Specialization', 'Mastery'];
    const byStage = dataOf<string[][]>(build.sub, 'stages', []);
    for (let index = 0; index < build.stage; index++) {
      add(build.sub.features?.filter((feature) => byStage[index]?.includes(feature.id)), `${build.sub.name}, ${stages[index].toLowerCase()}`);
    }
  }
  add(build.first?.features?.slice(0, 1), build.first?.name ?? '');
  add(build.second?.features?.slice(1, 2), build.second?.name ?? '');
  add(build.community?.features, build.community?.name ?? '');
  add(build.transformation?.features, build.transformation?.name ?? '');
  if (build.multi) {
    add(build.multi.cls?.features?.filter((feature) => !feature.id.endsWith('/hope')), `${build.multi.cls?.name ?? ''}, second class`);
    const first = dataOf<string[][]>(build.multi.sub, 'stages', [])[0];
    add(build.multi.sub?.features?.filter((feature) => first?.includes(feature.id)), `${build.multi.sub?.name ?? ''}, foundation`);
  }
  for (const gear of [build.primary, build.secondary, build.armor]) add(gear?.features, gear?.name ?? '');
  return list;
}

const RANGE_LABEL: Record<string, string> = { melee: 'Melee', 'very-close': 'Very Close', close: 'Close', far: 'Far', 'very-far': 'Very Far' };

function attacksOf(look: Lookup, build: Build, numbers: Numbers, choices: Choices): DerivedSheet['attacks'] {
  const attacks: DerivedSheet['attacks'] = [];
  const resolve = (trait: string) => (trait === 'spellcast' ? (numbers.spellcast ?? '') : trait);
  const everywhere = [...bonusTo(build, numbers, 'attack'), ...bonusTo(build, numbers, 'action')];
  // Giants reach farther with everything that only works next to them.
  const longArms = dataOf(build.second, 'reach', false);
  const reach = (range: string) => RANGE_LABEL[range === 'melee' && longArms ? 'very-close' : range] ?? range;
  const typed = (type: string, range?: string) => [
    ...bonusTo(build, numbers, 'damage', range),
    ...(type === 'physical' ? bonusTo(build, numbers, 'physical-damage', range) : []),
    ...(type === 'magic' ? bonusTo(build, numbers, 'magic-damage', range) : []),
  ];

  const weapon = (option: RuleOption, slot: 'primary' | 'secondary') => {
    const trait = resolve(dataOf(option, 'trait', 'strength'));
    const type = dataOf(option, 'type', 'physical');
    const own = dataOf<{ to: string; value: number; per?: string }[]>(option, 'weaponBonuses', []);
    const value = (bonus: { value: number; per?: string }) => bonus.value * times(bonus.per, build, numbers);
    const toHit = own.filter((bonus) => bonus.to === 'attack').map((bonus) => ({ label: option.name, value: value(bonus) }));
    const toDamage = own.filter((bonus) => bonus.to === 'damage').map((bonus) => ({ label: option.name, value: value(bonus) }));
    // What you hold in the other hand can make the main weapon better, some of it only up close.
    const offhand = (to: string, range: string) =>
      slot === 'primary'
        ? dataOf<{ to: string; value: number; within?: string }[]>(build.secondary, 'primaryBonuses', [])
            .filter((bonus) => bonus.to === to && (!bonus.within || RANGE_ORDER.indexOf(range) <= RANGE_ORDER.indexOf(bonus.within)))
            .map((bonus) => ({ label: build.secondary?.name ?? '', value: bonus.value }))
        : [];
    const extraDie = dataOf(option, 'extraDie', false);
    const explode = dataOf(option, 'explode', false);
    const entry = (suffix: string, name: string, use: { trait: string; range: string; die: number; bonus: number }) => {
      const attackTrait = resolve(use.trait);
      attacks.push({
        id: `${option.id}${suffix}`,
        name,
        range: reach(use.range),
        attack: traitRoll(name, [{ label: traitLabel(attackTrait), value: numbers.traits[attackTrait] ?? 0 }, ...toHit, ...offhand('attack', use.range), ...everywhere], { rollType: 'attack' }),
        damage: spec({
          label: `${name}, damage`,
          gameId: GAME,
          rollType: 'damage',
          dice: damageDice([use.die], numbers.proficiency).map((dice) => ({
            ...dice,
            ...(extraDie ? { count: dice.count + 1, keep: { mode: 'highest' as const, count: dice.count } } : {}),
            ...(explode ? { explode: use.die } : {}),
          })),
          parts: [{ label: name, value: use.bonus }, ...toDamage, ...offhand('damage', use.range), ...typed(type, use.range)],
          damageType: type === 'either' ? 'physical or magic' : type,
        }),
        text: option.features?.map((feature) => `**${feature.name}:** ${feature.text}`).join('\n\n') ?? '',
      });
    };
    entry('', option.name, { trait, range: dataOf(option, 'range', 'melee'), die: dataOf(option, 'die', 6), bonus: dataOf(option, 'bonus', 0) });
    const other = dataOf<{ trait: string; range: string; die: number; bonus: number } | undefined>(option, 'versatile', undefined);
    if (other) entry('-other-grip', `${option.name} (other grip)`, other);
  };
  if (build.primary) weapon(build.primary, 'primary');
  if (build.secondary && dataOf(build.secondary, 'die', 0)) weapon(build.secondary, 'secondary');

  const own = (option: RuleOption, attack: OwnAttack) => {
    if (attack.when === 'no-weapon' && (build.primary || build.secondary)) return;
    const trait = attack.trait.startsWith('ask:') ? (picks(choices, `${option.id}--${attack.trait.slice(4)}`)[0] ?? 'strength') : resolve(attack.trait);
    const count = Math.max(0, times(attack.count, build, numbers));
    const spell = attack.trait === 'spellcast';
    attacks.push({
      id: attack.id,
      name: attack.name,
      range: reach(attack.range),
      attack: traitRoll(attack.name, [{ label: traitLabel(trait), value: numbers.traits[trait] ?? 0 }, ...(spell ? bonusTo(build, numbers, 'spellcast') : []), ...everywhere], {
        rollType: 'attack',
        ...(attack.difficulty ? { target: { label: 'Difficulty', value: attack.difficulty } } : {}),
      }),
      ...(count > 0
        ? {
            damage: spec({
              label: `${attack.name}, damage`,
              gameId: GAME,
              rollType: 'damage',
              dice: damageDice(attack.dice, count),
              parts: [{ label: attack.name, value: attack.bonus ?? 0 }, ...typed(attack.type, spell ? undefined : attack.range)],
              damageType: attack.type === 'either' ? 'physical or magic' : attack.type,
            }),
          }
        : {}),
      text: attack.text ?? '',
    });
  };
  const sources = [build.cls, build.sub, build.first, build.second !== build.first ? build.second : undefined, build.transformation, ...build.loadout];
  for (const option of sources) {
    if (!option) continue;
    for (const attack of dataOf<OwnAttack[]>(option, 'attacks', [])) {
      if (attack.stage && attack.stage > build.stage) continue;
      // A mixed ancestry only has the first feature of one and the second of the other.
      if (option === build.first && build.second !== build.first && attack.feature === 1) continue;
      if (option === build.second && build.second !== build.first && attack.feature === 0) continue;
      own(option, attack);
    }
  }

  const written = textOf(choices, 'own-weapon');
  if (!look.all(WEAPON_COLLECTIONS).length && picked(choices, 'own-weapon-trait')) {
    const trait = picked(choices, 'own-weapon-trait') ?? 'strength';
    const type = picked(choices, 'own-weapon-type') ?? 'physical';
    const name = written || 'Weapon';
    attacks.push({
      id: 'own-weapon',
      name,
      range: reach(picked(choices, 'own-weapon-range') ?? 'melee'),
      attack: traitRoll(name, [{ label: traitLabel(trait), value: numbers.traits[trait] ?? 0 }], { rollType: 'attack' }),
      damage: spec({
        label: `${name}, damage`,
        gameId: GAME,
        rollType: 'damage',
        dice: damageDice([dataOf(look.get('dice', picked(choices, 'own-weapon-die')), 'sides', 8)], numbers.proficiency),
        parts: [{ label: name, value: numberOf(choices, 'own-weapon-bonus', 0) }],
        damageType: type,
      }),
      text: '',
    });
  }

  const unarmed = numbers.traits.strength >= numbers.traits.finesse ? 'strength' : 'finesse';
  attacks.push({
    id: 'unarmed',
    name: 'Bare hands',
    range: reach('melee'),
    attack: traitRoll('Bare hands', [{ label: traitLabel(unarmed), value: numbers.traits[unarmed] }, ...everywhere], { rollType: 'attack' }),
    damage: spec({ label: 'Bare hands, damage', gameId: GAME, rollType: 'damage', dice: damageDice([4], numbers.proficiency), parts: typed('physical', 'melee'), damageType: 'physical' }),
    text: 'A punch, a kick or a headbutt. Use Strength or Finesse.',
  });
  return attacks;
}

/** The rolls that a card or a feature asks for, with the numbers of this hero. */
function cardRolls(build: Build, numbers: Numbers, asked: CardRoll[]): RollSpec[] {
  const always = bonusTo(build, numbers, 'action');
  return asked.flatMap((roll): RollSpec[] => {
    if (roll.dice) {
      const count = Math.max(0, times(roll.count, build, numbers));
      if (!count) return [];
      const damage = roll.type === 'physical' || roll.type === 'magic';
      const extra = damage ? [...bonusTo(build, numbers, 'damage'), ...bonusTo(build, numbers, `${roll.type}-damage`)] : [];
      return [
        spec({
          label: roll.name,
          gameId: GAME,
          rollType: 'damage',
          dice: damageDice(roll.dice, count),
          parts: [{ label: roll.name, value: roll.bonus ?? 0 }, ...extra],
          ...(roll.type ? { damageType: roll.type } : {}),
        }),
      ];
    }
    const trait = roll.trait === 'spellcast' ? numbers.spellcast : roll.trait;
    if (!trait) return [];
    const parts = [
      { label: traitLabel(trait), value: numbers.traits[trait] ?? 0 },
      ...(roll.trait === 'spellcast' ? bonusTo(build, numbers, 'spellcast') : []),
      ...(roll.attack ? bonusTo(build, numbers, 'attack') : []),
      ...always,
    ];
    return [
      traitRoll(roll.name, parts, {
        ...(roll.reaction ? { rollType: 'reaction' } : roll.attack ? { rollType: 'attack' } : {}),
        ...(roll.difficulty ? { target: { label: 'Difficulty', value: roll.difficulty } } : {}),
      }),
    ];
  });
}

/** `rolls` for a list of options: only the ones that ask for any. */
function rollsOf(build: Build, numbers: Numbers, options: RuleOption[], asked: (option: RuleOption) => CardRoll[]): Record<string, RollSpec[]> {
  return Object.fromEntries(options.map((option) => [option.id, cardRolls(build, numbers, asked(option))] as const).filter(([, rolls]) => rolls.length));
}

const ownRolls = (option: RuleOption) => dataOf<CardRoll[]>(option, 'rolls', []);

/** What a Druid rolls while in an animal form. */
function formRolls(form: RuleOption): CardRoll[] {
  const attack = dataOf<{ trait: string; die: number; bonus: number; type: string } | undefined>(form, 'attack', undefined);
  if (!attack) return [];
  return [
    { name: `${form.name}, attack`, trait: attack.trait, attack: true },
    { name: `${form.name}, damage`, dice: [attack.die], count: 'proficiency', bonus: attack.bonus, type: attack.type },
  ];
}

function companionOf(look: Lookup, build: Build, numbers: Numbers, choices: Choices): Entity | null {
  if (!dataOf(build.sub, 'companion', false)) return null;
  const upgrades = picks(choices, 'companion-upgrades');
  const times = (id: string) => upgrades.filter((entry) => entry === id).length;
  const name = textOf(choices, 'companion-name') || 'Companion';
  const kind = textOf(choices, 'companion-kind') || 'Animal companion';
  const attack = textOf(choices, 'companion-attack') || 'Attack';
  const sides = [6, 8, 10, 12, 12][Math.min(4, times('vicious'))];
  const trait = numbers.spellcast ?? 'agility';
  void look;
  return {
    id: 'companion',
    gameId: GAME,
    name,
    summary: kind,
    category: 'Companion',
    size: 'medium',
    squares: 1,
    challenge: { label: 'Level', value: build.level, text: String(build.level) },
    tags: ['companion'],
    source: 'app',
    model: { archetype: 'quadruped', colors: { primary: '#8a6b4a', secondary: '#d8c3a0', accent: '#f2b134' }, features: ['fur', 'tail', 'fangs'], heightFeet: 3 },
    vitals: [{ id: 'stress', label: 'Stress', max: 3 + times('resilient'), start: 0, style: 'damage', display: 'pips', color: COLORS.stress, help: 'It marks one whenever it would take damage.' }],
    stats: [
      { id: 'difficulty', label: 'Evasion', value: String(10 + 2 * times('aware')) },
      { id: 'experience-1', label: textOf(choices, 'companion-experience-1') || 'First Experience', value: signed(2) },
      { id: 'experience-2', label: textOf(choices, 'companion-experience-2') || 'Second Experience', value: signed(2) },
    ],
    traits: [],
    speedFeet: 30,
    actions: [
      {
        id: 'companion-attack',
        name: attack,
        kind: 'action',
        text: 'You give the command with a Spellcast Roll. On a hit it uses your Proficiency and its own die.',
        attack: traitRoll(`${name}: ${attack}`, [{ label: traitLabel(trait), value: numbers.traits[trait] ?? 0 }], { rollType: 'attack' }),
        damage: [spec({ label: `${name}: ${attack}, damage`, gameId: GAME, rollType: 'damage', dice: damageDice([sides], numbers.proficiency), parts: [], damageType: 'physical' })],
        reachFeet: 5,
      },
    ],
  };
}

function derive(look: Lookup, choices: Choices): DerivedSheet {
  const build = readBuild(look, choices);
  const numbers = numbersOf(look, build, choices);
  const { level, tier, cls } = build;
  const people = build.mixed && build.first && build.second ? `${build.first.name}-${build.second.name}` : (build.ancestry?.name ?? '');
  const why = (to: string) =>
    numbers
      .why(to)
      .map((entry) => `${entry.label} ${signed(entry.value)}`)
      .join(', ');
  const companion = companionOf(look, build, numbers, choices);
  const forms = dataOf(cls, 'beastform', false) ? look.all('beastforms').filter((form) => dataOf(form, 'tier', 1) <= tier) : [];
  const stances = look.many('stances', picks(choices, 'stances'));
  const potion = look.get('consumables', picked(choices, 'potion'));
  const keepsake = look.get('class-items', picked(choices, 'class-item'));
  const ready = new Set(ids(build.loadout));
  const vault = build.cards.filter((card) => !ready.has(card.id));
  const ownNotes = [
    ...(textOf(choices, 'own-cards') ? [{ id: 'own-cards', name: 'Domain cards', text: textOf(choices, 'own-cards'), source: 'Your notes' }] : []),
    ...(textOf(choices, 'own-features') ? [{ id: 'own-features', name: 'Features', text: textOf(choices, 'own-features'), source: 'Your notes' }] : []),
  ];

  return {
    gameId: GAME,
    level,
    headline: ['Level', level, people, cls?.name].filter(Boolean).join(' '),
    traits: TRAITS.map((trait) => ({
      id: trait.id,
      label: trait.label,
      short: trait.short,
      modifier: numbers.traits[trait.id],
      help: trait.help,
      roll: traitRoll(trait.label, [{ label: trait.label, value: numbers.traits[trait.id] }, ...bonusTo(build, numbers, 'action')]),
    })),
    vitals: vitalsOf(look, build, numbers, choices),
    stats: [
      { id: 'evasion', label: 'Evasion', value: String(numbers.evasion), detail: why('evasion'), help: 'Enemies must roll this number or higher to hit you.' },
      { id: 'major', label: 'Major', value: String(numbers.major), detail: why('major'), help: 'Damage of this much or more costs 2 Hit Points. Below it, a hit costs 1.' },
      { id: 'severe', label: 'Severe', value: String(numbers.severe), detail: why('severe'), help: 'Damage of this much or more costs 3 Hit Points.' },
      { id: 'armor', label: 'Armor Score', value: String(numbers.armor), detail: why('armor'), help: 'How many Armor Slots you have.' },
      { id: 'proficiency', label: 'Proficiency', value: String(numbers.proficiency), help: 'How many damage dice you roll with your weapons.' },
      ...(numbers.spellcast
        ? [{ id: 'spellcast', label: 'Spellcast', value: `${traitLabel(numbers.spellcast)} ${signed(numbers.traits[numbers.spellcast])}`, help: 'The trait you add when a card asks for a Spellcast Roll.' }]
        : []),
    ],
    skillsLabel: 'Experiences',
    skillsHelp: 'Spend a Hope to add this bonus to a roll it fits.',
    skills: build.experiences.map((experience, index) => ({
      id: experience.id,
      label: experience.name || `Experience ${index + 1}`,
      trait: '',
      modifier: experience.value,
      trained: 1 as const,
      roll: traitRoll(experience.name || `Experience ${index + 1}`, [{ label: 'Experience', value: experience.value }]),
    })),
    attacks: attacksOf(look, build, numbers, choices),
    features: [...featuresOf(build, numbers), ...ownNotes],
    powers: [
      ...(build.loadout.length ? [{ label: 'Loadout', collection: 'domain-cards', ids: ids(build.loadout), limit: build.loadoutSize, rolls: rollsOf(build, numbers, build.loadout, ownRolls), note: 'Ready to use.' }] : []),
      ...(vault.length ? [{ label: 'Vault', collection: 'domain-cards', ids: ids(vault), note: 'Swap in when you rest, or pay the recall cost in Stress.' }] : []),
      ...(stances.length ? [{ label: 'Stances', collection: 'stances', ids: ids(stances), note: 'Spend a Focus to take one.' }] : []),
      ...(forms.length ? [{ label: 'Animal forms', collection: 'beastforms', ids: ids(forms), rolls: rollsOf(build, numbers, forms, formRolls), note: 'Mark a Stress to change shape.' }] : []),
    ],
    proficiencies: [
      { label: 'Domains', values: [...build.domains, ...(build.multi?.domain ? [build.multi.domain] : [])].map((id) => look.get('domains', id)?.name ?? id) },
      { label: 'Tier', values: [String(tier)] },
    ],
    inventory: [
      ...[build.primary, build.secondary].filter((item) => item !== undefined).map((item) => ({ id: item.id, name: item.name, quantity: 1 })),
      ...(build.armor ? [{ id: build.armor.id, name: build.armor.name, quantity: 1 }] : []),
      ...(potion ? [{ id: potion.id, name: potion.name, quantity: 1 }] : []),
      ...(keepsake ? [{ id: keepsake.id, name: keepsake.name, quantity: 1 }] : []),
      ...GEAR_BASICS,
      { name: 'Handful of gold', quantity: 1 },
      ...(textOf(choices, 'extras') ? [{ name: textOf(choices, 'extras'), quantity: 1 }] : []),
    ],
    speedFeet: 30,
    size: build.first && ['halfling', 'goblin', 'gnome', 'faerie'].includes(build.first.id) ? 'small' : 'medium',
    ...(companion ? { companions: [companion] } : {}),
    restMoves: restMovesOf(tier, Boolean(companion)),
  };
}

/* ------------------------------------------------------------------ at the table */

function takeDamage(target: DamageTarget, hit: DamageHit): DamageResult {
  const factor = hit.adjust === 'half' ? 0.5 : hit.adjust === 'double' ? 2 : hit.adjust === 'none' ? 0 : 1;
  const amount = Math.ceil(hit.amount * factor);
  const number = (id: string) => {
    const value = Number.parseInt(target.stats?.[id] ?? '', 10);
    return Number.isFinite(value) ? value : undefined;
  };
  const marked = target.vitals.hp ?? 0;
  const max = target.max.hp ?? 1;
  if (amount <= 0) return { changes: [], title: 'No damage', detail: 'Nothing gets through.', down: false };
  const major = number('major');
  const severe = number('severe');
  const step = severe !== undefined && amount >= severe ? 3 : major !== undefined && amount >= major ? 2 : 1;
  const words = ['', 'Minor', 'Major', 'Severe'];
  const slots = Math.min(Math.max(0, hit.armor ?? 0), step);
  const marks = step - slots;
  const down = marked + marks >= max;
  const points = `${marks} Hit Point${marks === 1 ? '' : 's'}`;
  return {
    changes: [...(marks ? [{ vital: 'hp', delta: Math.min(marks, max - marked) }] : []), ...(slots ? [{ vital: 'armor', delta: slots }] : [])],
    title: marks ? `${words[step]} damage: mark ${points}` : 'The armor takes all of it',
    detail:
      (slots ? `${slots} Armor Slot${slots === 1 ? '' : 's'} softened the blow. ` : '') +
      (down ? 'That was the last Hit Point.' : major !== undefined ? `${amount} damage against thresholds of ${major} and ${severe}.` : ''),
    down,
  };
}

const POINTS: Record<string, number> = { social: 1, support: 1, horde: 2, ranged: 2, skulk: 2, standard: 2, leader: 3, bruiser: 4, solo: 5 };

function encounter(party: { level: number }[], foes: Entity[]): EncounterRating {
  const heroes = Math.max(1, party.length);
  const partyTier = party.length ? Math.max(...party.map((hero) => tierOf(hero.level))) : 1;
  const role = (foe: Entity) => (foe.role ?? foe.category).toLowerCase();
  const minions = foes.filter((foe) => role(foe).startsWith('minion')).length;
  const others = foes.filter((foe) => !role(foe).startsWith('minion'));
  const points = Math.ceil(minions / heroes) + others.reduce((sum, foe) => sum + (POINTS[role(foe).split(/[ (]/)[0]] ?? 2), 0);
  let budget = heroes * 3 + 2;
  const notes: string[] = [];
  const solos = others.filter((foe) => role(foe).startsWith('solo')).length;
  if (solos >= 2) {
    budget -= 2;
    notes.push('two or more solo enemies: −2');
  }
  if (foes.some((foe) => foe.challenge.value < partyTier)) {
    budget += 1;
    notes.push('an enemy of a lower tier: +1');
  }
  if (foes.length && !others.some((foe) => /^(bruiser|horde|leader|solo)/.test(role(foe)))) {
    budget += 1;
    notes.push('no heavy hitter: +1');
  }
  const ratio = points / budget;
  const label = !foes.length ? 'Nobody here yet' : ratio <= 0.6 ? 'Easy' : ratio <= 0.9 ? 'A little easy' : ratio <= 1.1 ? 'A fair fight' : ratio <= 1.35 ? 'Hard' : 'Very dangerous';
  const tooStrong = foes.filter((foe) => foe.challenge.value > partyTier).length;
  return {
    label,
    points,
    budget,
    ratio,
    detail: `${points} of ${budget} battle points for ${heroes} ${heroes === 1 ? 'hero' : 'heroes'}${notes.length ? ` (${notes.join(', ')})` : ''}.${tooStrong ? ` ${tooStrong} of the enemies ${tooStrong === 1 ? 'is' : 'are'} above the tier of the party.` : ''}`,
  };
}

/** Our own way to bring an enemy to another tier: every number moves the same distance per tier. */
function applyVariant(entity: Entity, variantId: string): Entity {
  const wanted = Number(variantId.replace('tier-', ''));
  const now = entity.challenge.value;
  const steps = wanted - now;
  if (!wanted || !steps) return entity;
  const scale = 1.5 ** steps;
  const shift = (value: string, by: (n: number) => number) => (/^-?\d+$/.test(value.replace('−', '-')) ? String(by(Number(value.replace('−', '-')))) : value);
  return {
    ...entity,
    id: `${entity.id}--${variantId}`,
    summary: entity.summary,
    challenge: { ...entity.challenge, value: wanted, text: String(wanted) },
    stats: entity.stats.map((stat) => {
      if (stat.id === 'difficulty') return { ...stat, value: shift(stat.value, (n) => n + 3 * steps) };
      if (stat.id === 'major' || stat.id === 'severe') return { ...stat, value: shift(stat.value, (n) => Math.max(1, Math.round(n * scale))) };
      if (stat.id === 'attack') return { ...stat, value: shift(stat.value.replace('+', ''), (n) => n + steps).replace(/^(\d)/, '+$1') };
      return stat;
    }),
    actions: entity.actions.map((action) => ({
      ...action,
      ...(action.attack ? { attack: respec(action.attack, { modifier: action.attack.modifier + steps, parts: [{ label: 'Attack', value: action.attack.modifier + steps }] }) } : {}),
      ...(action.damage
        ? {
            damage: action.damage.map((damage) =>
              respec(damage, {
                dice: damage.dice.map((dice, index) => (index === 0 ? { ...dice, count: Math.max(1, dice.count + steps) } : dice)),
                modifier: Math.max(0, damage.modifier + 2 * steps),
                parts: [{ label: 'Bonus', value: Math.max(0, damage.modifier + 2 * steps) }],
              }),
            ),
          }
        : {}),
    })),
  };
}

export const createDaggerheart = built((data: RulesetData): Ruleset => {
  const look = lookup(data.collections);
  const steps = (choices: Choices) => stepsFor(look, choices);
  return {
    ...data,
    steps,
    check: (choices) => check(look, choices),
    derive: (choices) => derive(look, choices),
    quickBuild: (random, fixed = {}) => autoFill(steps, random, { level: 1, ...fixed }),
    interpret,
    withEdge,
    takeDamage,
    encounter,
    variants: [1, 2, 3, 4].map((tier) => ({ id: `tier-${tier}`, label: `Tier ${tier}`, help: `Bring its numbers to tier ${tier}, for heroes of level ${['1', '2 to 4', '5 to 7', '8 to 10'][tier - 1]}.` })),
    applyVariant,
  };
});

export { group };
