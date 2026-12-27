import type { Choices, CreationStep, DerivedSheet, Feature, PickField, Problem, RuleOption, RulesetData } from '../types';
import { checkSteps, clamp, dataOf, ids, lookup, type Lookup, numberOf, picked, picks, recordOf, textOf } from '../shared/creation';
import { group, spec } from '../shared/roll';
import { HOUND } from './foes';
import type { GearData } from './gear';
import { TRAIT_KINDS } from './people';
import { ABILITIES, damage, GAME, saveRoll } from './rolls';

/** Making a hero, and working out the sheet. */

const SLOTS = 10;
/** So many small things share one slot. The rules leave the number to the Warden. */
const BUNDLE = 3;

const pick = (id: string, label: string, collection: string, options: string[], max: number, rest: Partial<PickField> = {}): PickField => ({ kind: 'pick', id, label, collection, options, min: max, max, layout: 'list', ...rest });

const gearOf = (look: Lookup, kind: string, sold = true) => look.all('gear').filter((item) => item.facets.kind === kind && (!sold || dataOf(item, 'cost', 0) > 0));

interface Pack {
  items: string[];
  books: number;
  bookChoice?: string[];
  relics: string[];
  own: boolean;
  hound: boolean;
}
function packOf(look: Lookup, choices: Choices): Pack | undefined {
  const option = look.get('packages', picked(choices, 'package'));
  return option && { items: dataOf<string[]>(option, 'items', []), books: dataOf(option, 'books', 0), bookChoice: dataOf<string[] | undefined>(option, 'bookChoice', undefined), relics: dataOf<string[]>(option, 'relics', []), own: dataOf(option, 'own', false), hound: dataOf(option, 'hound', false) };
}

export function steps(look: Lookup, choices: Choices): CreationStep[] {
  const pack = packOf(look, choices);
  const own = pack?.own ?? false;
  const wantsBook = picked(choices, 'bonus') === 'a-spellbook';
  const books = own ? (wantsBook ? 1 : 0) : (pack?.books ?? 0);
  const extras = ['Expedition', 'Tool', 'Trinket'].flatMap((kind) => ids(gearOf(look, kind)));
  return [
    {
      id: 'who',
      title: 'Who were you before?',
      help: 'There are no classes. Your background says what you know and what people come to you for. The dice don’t care about it, but the Warden does.',
      fields: [
        pick('background', 'Background', 'backgrounds', ids(look.all('backgrounds')), 1, { layout: 'cards' }),
        { kind: 'number', id: 'age', label: 'Age', help: 'By the rules: two d20 and 10.', min: 12, max: 60, start: 31 },
      ],
    },
    {
      id: 'abilities',
      title: 'What are you good at?',
      help: 'You only have three abilities. When something is risky, you roll a d20 and need your ability or less. So high numbers are good, and 10 or 11 is what most people have.',
      fields: [
        {
          kind: 'assign',
          id: 'abilities',
          label: 'Your abilities',
          help: 'By the rules: roll three d6 for Strength, Dexterity and Willpower, in this order. Then you may swap two of them.',
          slots: ABILITIES.map(({ id, label, help }) => ({ id, label, help })),
          values: [13, 11, 8],
          methods: [
            { id: 'fixed', label: 'Fixed numbers', values: [13, 11, 8] },
            { id: 'roll', label: 'Roll the dice', roll: spec({ label: 'Ability', gameId: GAME, rollType: 'ability', dice: [group(3, 6)] }) },
          ],
        },
        { kind: 'number', id: 'hp', label: 'Hit Protection', help: 'By the rules: roll one d6. It is not your health. It is luck and quick feet, and a short rest brings it back.', min: 1, max: 6, start: 4 },
      ],
    },
    {
      id: 'gear',
      title: 'What do you carry?',
      help: 'In this game you are what you carry. Take a ready set, which comes close to a class in other games, or one thing from each list.',
      fields: [
        pick('package', 'Your gear', 'packages', ids(look.all('packages')), 1, { layout: 'cards', suggested: ids(look.all('packages')).filter((id) => id !== 'own') }),
        ...(own
          ? [
              pick('armor', 'Armor', 'gear', ids(gearOf(look, 'Armor')).filter((id) => ['brigandine', 'chainmail', 'plate'].includes(id)), 1, { min: 0, optional: true, help: 'By the rules, a d20 decides: 1 to 3 none, 4 to 14 Brigandine, 15 to 19 Chainmail, 20 Plate.' }),
              pick('shield', 'Helmet and shield', 'gear', ['helmet', 'shield'], 2, { min: 0, optional: true, help: 'By the rules: 1 to 13 nothing, 14 to 16 a helmet, 17 to 19 a shield, 20 both.' }),
              pick('weapon', 'Weapon', 'gear', ids(gearOf(look, 'Weapon')), 1, { suggested: ['sword', 'mace', 'axe', 'dagger', 'staff', 'cudgel', 'bow'], help: 'By the rules: 1 to 5 a dagger, cudgel or staff, 6 to 14 a sword, mace or axe, 15 to 19 a bow, crossbow or sling, 20 something for two hands.' }),
              pick('expedition', 'For the road', 'gear', ids(gearOf(look, 'Expedition')), 1),
              pick('tool', 'Tool', 'gear', ids(gearOf(look, 'Tool')), 1),
              pick('trinket', 'Trinket', 'gear', ids(gearOf(look, 'Trinket')), 1),
              pick('bonus', 'One more thing', 'bonus', ['a-spellbook', 'something-else'], 1, { layout: 'chips', help: 'By the rules, a d20 decides, and three times out of twenty it is a spellbook.' }),
              ...(picked(choices, 'bonus') === 'something-else' ? [pick('bonus-item', 'Something else', 'gear', [...extras, 'shield', 'helmet', 'dagger', 'sword', 'sling'], 1)] : []),
            ]
          : []),
        ...(books
          ? [
              pick('spellbooks', books === 1 ? 'Your spellbook' : 'Your spellbooks', 'spells', pack?.bookChoice ?? ids(look.all('spells')), books, {
                help: 'Each book holds one spell. Anyone can read it aloud, with both hands. It costs one Fatigue. By the rules, you roll for it.',
              }),
            ]
          : []),
      ],
    },
    {
      id: 'shop',
      title: 'What do you buy?',
      help: 'You also have food for three days and a torch. Spend your gold now or keep it.',
      optional: true,
      fields: [
        { kind: 'number', id: 'gold', label: 'Gold', help: 'By the rules: roll three d6.', min: 3, max: 18, start: 10 },
        pick('bought', 'Things you buy', 'gear', ids(look.all('gear').filter((item) => dataOf(item, 'cost', 0) > 0)), 12, { min: 0, optional: true, repeat: true, help: 'Each thing has a price. Anything that can’t be paid shows up as a mistake below.' }),
      ],
    },
    {
      id: 'person',
      title: 'What do people see?',
      help: 'One word for each. Roll a d10 for all of them or choose. They tell you how to play your hero, and they don’t change a single number.',
      fields: TRAIT_KINDS.map((kind) => pick(kind.id, kind.label, 'character-traits', ids(look.all('character-traits').filter((trait) => trait.facets.kind === kind.label)), 1, { layout: 'chips', help: kind.help })),
    },
    {
      id: 'later',
      title: 'What has changed since?',
      help: 'Leave this alone for a new hero. There are no levels in this game: heroes change through scars, spellbooks and what they find.',
      optional: true,
      fields: [
        { kind: 'number', id: 'hp-now', label: 'Hit Protection now', optional: true, help: 'Some scars raise it. 0 means that nothing has changed.', min: 0, max: 24, start: 0 },
        ...ABILITIES.map(({ id, label }) => ({ kind: 'number' as const, id: `${id}-now`, label: `${label} now`, optional: true, help: '0 means that nothing has changed.', min: 0, max: 18, start: 0 })),
        pick('found-books', 'Spellbooks you found', 'spells', ids(look.all('spells')), 9, { min: 0, optional: true }),
        pick('scrolls', 'Scrolls you found', 'spells', ids(look.all('spells')), 20, { min: 0, optional: true, repeat: true, help: 'Like a spellbook, but it takes no slot, costs no Fatigue, and is gone after one use.' }),
        pick('relics', 'Relics you found', 'relics', ids(look.all('relics')), 20, { min: 0, optional: true, repeat: true }),
        pick('found', 'Gear you found', 'gear', ids(look.all('gear')), 20, { min: 0, optional: true, repeat: true }),
        { kind: 'text', id: 'scars', label: 'Scars and other marks', optional: true, multiline: true, placeholder: 'A white line across the left hand. The owl did it.' },
        { kind: 'text', id: 'things', label: 'Other things you carry', optional: true, multiline: true, placeholder: 'One in each line', help: 'Each line takes one slot.' },
      ],
    },
  ];
}

/** "a-spellbook" and "something-else" for the bonus item. */
export const BONUS: RuleOption[] = [
  { id: 'a-spellbook', name: 'A spellbook', summary: 'One spell, chosen or rolled.', source: 'cairn', tags: [], facets: {} },
  { id: 'something-else', name: 'Something useful', summary: 'One more tool, trinket, weapon or thing for the road.', source: 'cairn', tags: [], facets: {} },
];

interface Load {
  items: { option: RuleOption; data: GearData; quantity: number }[];
  books: string[];
  scrolls: string[];
  relics: string[];
  things: string[];
  used: number;
  slots: number;
}

function load(look: Lookup, choices: Choices): Load {
  const pack = packOf(look, choices);
  const wanted = ['rations', 'torch', ...(pack?.items ?? []), ...(pack?.own ? ['armor', 'shield', 'weapon', 'expedition', 'tool', 'trinket', 'bonus-item'].flatMap((id) => (id === 'bonus-item' && picked(choices, 'bonus') !== 'something-else' ? [] : picks(choices, id))) : []), ...picks(choices, 'bought'), ...picks(choices, 'found')];
  const counts = new Map<string, number>();
  for (const id of wanted) counts.set(id, (counts.get(id) ?? 0) + 1);
  const items = [...counts].flatMap(([id, quantity]) => {
    const option = look.get('gear', id);
    return option ? [{ option, quantity, data: option.data as unknown as GearData }] : [];
  });
  const books = [...new Set([...(pack && (pack.books || picked(choices, 'bonus') === 'a-spellbook') ? picks(choices, 'spellbooks') : []), ...picks(choices, 'found-books')])].filter((id) => look.get('spells', id));
  const relics = [...(pack?.relics ?? []), ...picks(choices, 'relics')].filter((id) => look.get('relics', id));
  const things = textOf(choices, 'things').split('\n').map((line) => line.trim()).filter(Boolean);
  const small = items.reduce((sum, item) => sum + (item.data.small ? item.quantity : 0), 0) + look.many('relics', relics).filter((relic) => dataOf(relic, 'small', false)).length;
  const big = items.reduce((sum, item) => sum + (item.data.slots ?? 0) * item.quantity, 0) + look.many('relics', relics).reduce((sum, relic) => sum + dataOf(relic, 'slots', 0), 0);
  return {
    items,
    books,
    scrolls: picks(choices, 'scrolls').filter((id) => look.get('spells', id)),
    relics,
    things,
    used: big + Math.ceil(small / BUNDLE) + books.length + things.length,
    slots: SLOTS + items.reduce((sum, item) => sum + (item.data.extra ?? 0) * item.quantity, 0),
  };
}

const spent = (look: Lookup, choices: Choices) => picks(choices, 'bought').reduce((sum, id) => sum + dataOf(look.get('gear', id), 'cost', 0), 0);
const goldOf = (choices: Choices) => clamp(Math.round(numberOf(choices, 'gold', 10)), 3, 18);

export function check(data: RulesetData, choices: Choices): Problem[] {
  const look = lookup(data.collections);
  const problems = checkSteps(steps(look, choices), choices, look);
  const over = spent(look, choices) - goldOf(choices);
  if (over > 0) problems.push({ stepId: 'shop', fieldId: 'bought', severity: 'error', message: `You are ${over} gold short. Put something back.` });
  const { used, slots } = load(look, choices);
  if (used > slots) problems.push({ stepId: 'shop', fieldId: 'bought', severity: 'error', message: `That needs ${used} slots, and you have ${slots}. Leave something behind.` });
  else if (used === slots) problems.push({ stepId: 'shop', fieldId: 'bought', severity: 'warning', message: 'Every slot is full. With a full pack your Hit Protection is 0.' });
  return problems;
}

const pair = (one: string, other: string) => (one === other ? `Two ${one}s` : `${one} and ${other}`);
const nowOf = (choices: Choices, id: string, first: number, max: number) => clamp(Math.round(numberOf(choices, `${id}-now`, 0)) || first, 1, max);

export function derive(data: RulesetData, choices: Choices): DerivedSheet {
  const look = lookup(data.collections);
  const rolled = recordOf(choices, 'abilities');
  const scores = Object.fromEntries(ABILITIES.map(({ id }) => [id, nowOf(choices, id, clamp(Math.round(rolled[id] ?? 10), 3, 18), 18)]));
  const { items, books, scrolls, relics, things, used, slots } = load(look, choices);
  const full = used >= slots;
  const hp = nowOf(choices, 'hp', clamp(Math.round(numberOf(choices, 'hp', 4)), 1, 6), 24);
  const worn = Math.max(0, ...items.map((item) => item.data.armor ?? 0));
  const bonus = items.reduce((sum, item) => sum + (item.data.bonus ?? 0), 0);
  const armor = Math.min(3, worn + bonus);
  const background = look.get('backgrounds', picked(choices, 'background'));
  const pack = look.get('packages', picked(choices, 'package'));
  const age = clamp(Math.round(numberOf(choices, 'age', 31)), 12, 60);
  const weapons = items.filter((item) => item.data.sides);
  const oneHanded = weapons.filter((item) => item.data.slots < 2 && !item.data.far).flatMap((item) => Array<(typeof weapons)[number]>(Math.min(2, item.quantity)).fill(item)).sort((a, b) => (b.data.sides ?? 0) - (a.data.sides ?? 0));
  const [first, second] = oneHanded;
  const trait = (kind: string) => look.get('character-traits', picked(choices, kind))?.name;
  const words = (heading: string) => TRAIT_KINDS.filter((kind) => kind.group === heading).flatMap((kind) => (trait(kind.id) ? [`${kind.label}: ${trait(kind.id)!.toLowerCase()}`] : []));
  const marks = textOf(choices, 'scars').split('\n').map((line) => line.trim()).filter(Boolean);
  const features: Feature[] = [
    ...(background ? [{ id: 'background', name: background.name, text: background.summary, source: 'Background' }] : []),
    ...items.filter((item) => item.option.facets.kind === 'Special').map((item) => ({ id: item.option.id, name: item.option.name, text: item.option.summary, source: pack?.name ?? 'Gear', ...(item.option.id === 'holy-symbol' ? { uses: { max: 1, per: 'day' } } : {}) })),
    ...[...new Set(relics)].flatMap((id) => {
      const relic = look.get('relics', id);
      if (!relic) return [];
      const count = relics.filter((entry) => entry === id).length;
      return [{ id: `relic-${id}`, name: count > 1 ? `${relic.name} (${count})` : relic.name, text: relic.text ?? relic.summary, source: 'Relic', ...(relic.id === 'leycap' ? {} : { uses: { max: dataOf(relic, 'uses', 1) * count, per: 'recharge' } }) }];
    }),
    ...marks.map((line, index) => ({ id: `scar-${index + 1}`, name: 'Scar', text: line, source: 'Scars' })),
  ];
  const cast = (id: string) => saveRoll(`${look.get('spells', id)?.name ?? 'Spell'}, cast in danger`, 'WIL', scores.wil);
  return {
    gameId: GAME,
    level: 1,
    headline: [background?.name ?? 'Adventurer', `${age} years old`].join(', '),
    traits: ABILITIES.map(({ id, label, short, help }) => ({ id, label, short, score: scores[id], modifier: scores[id], shown: String(scores[id]), help: `${help} Roll a d20: ${scores[id]} or less, and you make it.`, roll: saveRoll(`${label} save`, short, scores[id]) })),
    vitals: [
      { id: 'hp', label: 'Hit Protection', max: hp, start: full ? 0 : hp, style: 'pool', display: hp > 12 ? 'bar' : 'pips', color: '#d64545', help: 'Luck and quick feet, not blood. A few minutes of rest and some water bring all of it back.', recovers: 'rest' },
      ...ABILITIES.map(({ id, label, short }) => ({ id, label: short, max: scores[id], start: scores[id], style: 'pool' as const, display: 'bar' as const, color: { str: '#c9853f', dex: '#4f8fe0', wil: '#8a6fd1' }[id], help: id === 'str' ? 'When your Hit Protection is gone, hits go here. Then roll a Strength save with what is left. At 0 you die.' : `At 0 you ${id === 'dex' ? 'can’t move' : 'lose your mind for a while'}. A week with a healer brings ${label} back.` })),
      { id: 'fatigue', label: 'Fatigue', max: Math.max(1, slots - used), start: 0, style: 'damage', display: 'pips', color: '#8a7a6a', help: 'Each one fills a slot. Spells, hunger and long marches cause it. With all slots full, your Hit Protection is 0. A night in a safe place takes all of it away.', recovers: 'long rest' },
    ],
    stats: [
      { id: 'armor', label: 'Armor', value: String(armor), detail: armor === 3 && worn + bonus > 3 ? 'Never more than 3.' : undefined, help: 'Comes off every hit.' },
      { id: 'slots', label: 'Slots', value: `${used} of ${slots}`, detail: full ? 'Full. Your Hit Protection is 0.' : `${slots - used} free`, help: `Most things take one slot, bulky ones two. ${BUNDLE} small things share one here.` },
      { id: 'gold', label: 'Gold', value: String(Math.max(0, goldOf(choices) - spent(look, choices))), help: 'One gold is 10 silver or 100 copper.' },
      { id: 'speed', label: 'Move', value: '40 ft', help: 'And one action. You can move a second time instead.' },
    ].map((stat) => Object.fromEntries(Object.entries(stat).filter(([, value]) => value !== undefined)) as (typeof stat)),
    skills: [],
    attacks: [
      ...weapons.map((item) => ({ id: item.option.id, name: item.option.name, range: item.data.far ? 'Far' : 'Close', damage: damage(item.option.name, [item.data.sides ?? 6]), text: item.data.slots === 2 ? 'Needs both hands. There is no roll to hit.' : 'There is no roll to hit.' })),
      ...(first && second ? [{ id: 'two-weapons', name: pair(first.option.name, second.option.name), range: 'Close', damage: damage(pair(first.option.name, second.option.name), [first.data.sides ?? 6, second.data.sides ?? 6]), text: 'Both at once. Roll both dice, and the higher one counts.' }] : []),
      { id: 'unarmed', name: 'Bare hands', range: 'Close', damage: damage('Bare hands', [4]), text: 'Always a d4.' },
    ],
    features,
    powers: [
      ...(books.length ? [{ label: 'Spellbooks', collection: 'spells', ids: books, note: 'Hold the book in both hands and read it aloud: it works, and you take one Fatigue. In danger, the Warden may ask for a Willpower save first.', rolls: Object.fromEntries(books.map((id) => [id, [cast(id)]])) }] : []),
      ...(scrolls.length ? [{ label: 'Scrolls', collection: 'spells', ids: [...new Set(scrolls)], note: 'No Fatigue, no slot, but each works only once.' }] : []),
    ],
    proficiencies: [
      { label: 'What people see', values: words('Looks') },
      { label: 'Who you are', values: words('Character') },
    ].filter((entry) => entry.values.length),
    inventory: [
      ...items.map((item) => ({ id: item.option.id, name: item.option.name, quantity: item.quantity, note: item.option.facets.slots === '2' ? 'Bulky' : item.data.small ? 'Small' : undefined })).map(({ note, ...item }) => (note ? { ...item, note } : item)),
      ...books.map((id) => ({ id: `book-${id}`, name: `Spellbook: ${look.get('spells', id)?.name}`, quantity: 1 })),
      ...[...new Set(relics)].map((id) => ({ id: `relic-${id}`, name: look.get('relics', id)?.name ?? id, quantity: relics.filter((entry) => entry === id).length })),
      ...things.map((name) => ({ name, quantity: 1 })),
    ],
    speedFeet: 40,
    size: 'medium',
    ...(dataOf(pack, 'hound', false) ? { companions: [HOUND] } : {}),
    restMoves: {
      week: {
        moves: [{ id: 'healer', label: 'Be looked after', help: 'A healer, clean sheets and soup. STR, DEX and WIL come back.', gives: ABILITIES.map(({ id }) => ({ vital: id, amount: 'all' as const })) }],
      },
    },
  };
}
