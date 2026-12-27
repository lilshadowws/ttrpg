import type { CreationStep, Field, PickField, RuleOption } from '../types';
import { dataOf, ids, picked, picks } from '../shared/creation';
import { spec, group } from '../shared/roll';
import { ABILITIES, type Ability, ABILITY_IDS, abilityName, POINT_COST, SKILLS, STANDARD_ARRAY } from './core';
import { at, boostOf, featLevels, type Hero, trainedWith } from './hero';
import { INVOCATIONS } from './effects-2024';
import { LINEAGE_LABEL } from './people-2024';
import { spellFields } from './spells';
import { readItems } from './make';

/** The questions for a new hero in the 2024 rules, in the order of the book: class, origin, abilities, the rest. */

type Rest = Partial<PickField>;
export function choose(id: string, label: string, collection: string, options: string[], count: number, rest: Rest = {}): PickField {
  const suggested = rest.repeat ? rest.suggested : rest.suggested && [...new Set(rest.suggested)];
  return {
    kind: 'pick', id, label, collection, options, min: Math.min(count, rest.repeat ? count : options.length), max: count, layout: options.length > 8 ? 'list' : 'cards',
    ...rest,
    ...(suggested ? { suggested } : {}),
  };
}

const ORIGIN_FEATS = ['alert', 'magic-initiate', 'savage-attacker', 'skilled'];
const SKILL_IDS = SKILLS.map((skill) => skill.id);
const INITIATE_LISTS = ['cleric', 'druid', 'wizard'];

/** The ability points that a feat gives. */
export function boostField(hero: Hero, slot: string): Field | undefined {
  const feat = hero.feats.find((entry) => entry.slot === slot);
  const boost = feat && boostOf(hero.year, feat.id);
  if (!boost) return undefined;
  // What the abilities are before this feat, so that nothing goes over the top.
  const before = abilitiesBefore(hero, slot);
  const room = (id: Ability) => Math.max(0, boost.cap - before[id]);
  const options = boost.from.filter((id) => room(id) > 0);
  const wanted = [...(hero.rules?.primary ?? []), 'con' as Ability, 'dex' as Ability].filter((id, index, all) => options.includes(id) && all.indexOf(id) === index);
  const suggested: string[] = [];
  for (const id of wanted) while (suggested.length < boost.count && suggested.filter((entry) => entry === id).length < Math.min(room(id), 2)) suggested.push(id);
  return choose(`boost-${slot}`, boost.count === 2 ? 'Two ability points' : 'One ability point', 'abilities', options, boost.count, {
    layout: 'chips',
    help: boost.count === 2 ? `Both on one ability, or one each on two. No higher than ${boost.cap}.` : `No higher than ${boost.cap}.`,
    ...(boost.count === 2 ? { repeat: true, limits: Object.fromEntries(options.map((id) => [id, Math.min(2, room(id))])) } : {}),
    suggested,
  });
}

/** What a feat asks for: abilities, skills, or the spells of a list. */
function featFields(hero: Hero, slot: string): Field[] {
  const feat = hero.feats.find((entry) => entry.slot === slot);
  if (!feat) return [];
  const fields: Field[] = [];
  const boost = boostField(hero, slot);
  if (boost) fields.push(boost);
  if (feat.id === 'skilled') {
    const elsewhere = new Set(Object.keys(hero.skills));
    const mine = picks(hero.choices, `skilled-${slot}`);
    const options = SKILL_IDS.filter((id) => !elsewhere.has(id) || mine.includes(id));
    fields.push(choose(`skilled-${slot}`, 'Three more skills', 'skills', options, 3, { layout: 'chips', help: 'The feat “Skilled”. Would you rather have a tool? Write it into your notes.', suggested: ['perception', 'stealth', 'insight', 'athletics'].filter((id) => options.includes(id)) }));
  }
  if (feat.id === 'magic-initiate' && !(slot === 'background' && dataOf(hero.past, 'list', ''))) {
    const taken = hero.feats.filter((entry) => entry.id === 'magic-initiate' && entry.slot !== slot).map((entry) => (entry.slot === 'background' && dataOf(hero.past, 'list', '')) || picked(hero.choices, `initiate-${entry.slot}`));
    const lists = INITIATE_LISTS.filter((id) => !taken.includes(id));
    fields.push(choose(`initiate-${slot}`, 'Whose magic?', 'classes', lists, 1, { help: 'Magic Initiate: two cantrips and a level 1 spell from this list. You choose them with the other spells.' }));
  }
  return fields;
}

export function abilitiesBefore(hero: Hero, slot: string): Record<Ability, number> {
  const scores = { ...hero.start };
  for (const feat of hero.feats) {
    if (feat.slot === slot) break;
    const boost = boostOf(hero.year, feat.id);
    for (const id of picks(hero.choices, `boost-${feat.slot}`).slice(0, boost?.count ?? 0)) if (ABILITY_IDS.includes(id as Ability)) scores[id as Ability] = Math.min(boost?.cap ?? 20, scores[id as Ability] + 1);
  }
  return scores;
}

/** Feats this hero may take at this level. */
function eligible(hero: Hero, slot: string, level: number): string[] {
  const before = abilitiesBefore(hero, slot);
  const others = new Set(hero.feats.filter((feat) => feat.slot !== slot).map((feat) => feat.id));
  return hero.look
    .all('feats')
    .filter((feat) => {
      const kind = dataOf(feat, 'kind', 'general');
      if (kind === 'fighting-style' || (kind === 'epic-boon' && level < 19)) return false;
      if (others.has(feat.id) && !dataOf(feat, 'again', false)) return false;
      if (feat.id === 'grappler') return before.str >= 13 || before.dex >= 13;
      return true;
    })
    .map((feat) => feat.id);
}

const suggestedFeats = (hero: Hero, level: number, options: string[]): string[] => {
  const list = level >= 19 ? (hero.casting?.kind === 'full' ? ['boon-of-spell-recall', 'boon-of-fate'] : ['boon-of-combat-prowess', 'boon-of-irresistible-offense']) : ['ability-score-improvement'];
  return list.filter((id) => options.includes(id)).slice(0, 1);
};

/** Things from the starting equipment that can be used as weapons, armor and so on. */
export function ownedItems(hero: Hero): [id: string, count: number][] {
  // Before the equipment is chosen, the first ready set of the class is a good guess.
  const kit = hero.look.get('kits', picked(hero.choices, 'kit')) ?? hero.look.all('kits').find((entry) => entry.parent === hero.cls?.id);
  const mine = kit?.parent === hero.cls?.id || !kit?.parent ? kit : undefined;
  const past = picked(hero.choices, 'background-kit') === 'background-gold' ? '' : dataOf(hero.past, 'items', '');
  return [...readItems(dataOf(mine, 'items', '')), ...readItems(past)];
}

function subclassFields(hero: Hero): Field[] {
  const { rules, cls, level, look, choices } = hero;
  if (!rules || !cls || level < rules.subclassAt) return [];
  const options = look.all('subclasses').filter((entry) => entry.parent === cls.id).map((entry) => entry.id);
  const fields: Field[] = [choose('subclass', rules.subclassName, 'subclasses', options, 1, { help: 'Your class branches out here.' })];
  const from = (group: string) => look.all('class-options').filter((entry) => entry.parent === hero.sub?.id && entry.tags.includes(group)).map((entry) => entry.id);
  if (hero.sub?.id === 'college-of-lore') {
    const mine = picks(choices, 'skills-sub');
    fields.push(choose('skills-sub', 'Three more skills', 'skills', SKILL_IDS.filter((id) => !hero.skills[id] || mine.includes(id)), 3, { layout: 'chips', help: 'Bonus Proficiencies of the College of Lore.', suggested: ['arcana', 'history', 'insight', 'perception', 'investigation'].filter((id) => !hero.skills[id] || mine.includes(id)) }));
  }
  if (hero.sub?.id === 'circle-of-the-land') fields.push(choose('land', 'Your land today', 'class-options', from('land'), 1, { help: 'It decides which spells you have on top of the others.', again: 'long rest' }));
  if (hero.has('draconic-sorcery-elemental-affinity')) fields.push(choose('affinity', 'Your element', 'class-options', from('affinity'), 1, { help: 'Elemental Affinity.', suggested: ['affinity-fire'] }));
  return fields;
}

export function masteryOptions(hero: Hero): string[] {
  const melee = hero.cls?.id === 'barbarian';
  return hero.look
    .all('weapons')
    .filter((weapon) => dataOf(weapon, 'mastery', '') && trainedWith(hero, weapon) && !(melee && dataOf(weapon, 'ranged', false)))
    .map((weapon) => weapon.id);
}

/** Expertise so far, by level. */
export const expertiseCount = (hero: Hero) =>
  (hero.rules?.expertise ?? []).filter(([level]) => level <= hero.level).reduce((sum, [, count]) => sum + count, 0);

function trainingFields(hero: Hero): Field[] {
  const { rules, cls, level, look, choices } = hero;
  if (!rules || !cls) return [];
  const fields: Field[] = [];
  const free = (id: string, field: string) => !hero.givenSkills.has(id) || picks(choices, field).includes(id);
  const list = rules.skills.from === 'any' ? SKILL_IDS : rules.skills.from;
  const options = list.filter((id) => !hero.givenSkills.has(id));
  fields.push(
    choose('skills', `Skills of the ${cls.name.toLowerCase()}`, 'skills', options, rules.skills.choose, {
      layout: 'chips',
      help: 'You add your Proficiency Bonus when you roll these.',
      suggested: rules.skills.suggested.filter((id) => options.includes(id)),
    }),
  );
  if (hero.has('barbarian-primal-knowledge')) {
    const more = list.filter((id) => !picks(choices, 'skills').includes(id) && free(id, 'skills-extra'));
    fields.push(choose('skills-extra', 'One more skill', 'skills', more, 1, { layout: 'chips', help: 'Primal Knowledge.' }));
  }
  if (rules.toolChoice) {
    const { choose: count, groups, label } = rules.toolChoice;
    const tools = look.all('gear').filter((thing) => groups.includes(dataOf(thing, 'group', ''))).map((thing) => thing.id);
    fields.push(choose('tools', label, 'gear', tools.filter((id) => !dataOf<string[]>(hero.past, 'tools', []).includes(id)), count, { suggested: ownedItems(hero).map(([id]) => id).filter((id) => tools.includes(id)) }));
  }
  const experts = expertiseCount(hero);
  if (experts) {
    const trained = SKILL_IDS.filter((id) => hero.skills[id] && !picks(choices, 'scholar').includes(id));
    fields.push(choose('expertise', 'Expertise', 'skills', trained, experts, { layout: 'chips', help: 'Double your Proficiency Bonus in these.', suggested: ['stealth', 'perception', 'persuasion', 'sleight-of-hand', 'survival', ...rules.skills.suggested].filter((id, index, all) => trained.includes(id) && all.indexOf(id) === index) }));
  }
  if (hero.has('wizard-scholar')) {
    const learned = ['arcana', 'history', 'investigation', 'medicine', 'nature', 'religion'].filter((id) => hero.skills[id]);
    fields.push(choose('scholar', 'Field of study', 'skills', learned, 1, { layout: 'chips', help: 'Scholar: double your Proficiency Bonus in one of these.', suggested: ['arcana'].filter((id) => learned.includes(id)) }));
  }
  const inClass = (group: string) => look.all('class-options').filter((entry) => entry.parent === cls.id && entry.tags.includes(group)).map((entry) => entry.id);
  const orders = inClass('order');
  if (orders.length && (hero.has('cleric-divine-order') || hero.has('druid-primal-order'))) fields.push(choose('order', cls.id === 'cleric' ? 'Divine Order' : 'Primal Order', 'class-options', orders, 1, { help: 'More fighting or more magic?', suggested: [orders[1]] }));
  const strikes = inClass('strikes');
  if (strikes.length && (hero.has('cleric-blessed-strikes') || hero.has('druid-elemental-fury'))) fields.push(choose('strikes', cls.id === 'cleric' ? 'Blessed Strikes' : 'Elemental Fury', 'class-options', strikes, 1, { help: 'Do you hit with a weapon or with cantrips?', suggested: [strikes[1]] }));

  const styles = look.all('styles').filter((style) => !style.parent || style.parent === cls.id).map((style) => style.id);
  const mayStyle = (rules.styles ?? []).filter((from) => from <= level).length;
  if (mayStyle) fields.push(choose('style', 'Fighting style', 'styles', styles, 1, { help: 'How do you like to fight?', suggested: [cls.id === 'ranger' ? 'archery' : 'defense'].filter((id) => styles.includes(id)) }));
  if (hero.has('champion-additional-fighting-style')) {
    const more = styles.filter((id) => id !== picked(choices, 'style'));
    fields.push(choose('style-2', 'Another fighting style', 'styles', more, 1, { suggested: ['great-weapon-fighting'].filter((id) => more.includes(id)) }));
  }

  const masteries = at(rules.masteries, level);
  if (masteries) {
    const weapons = masteryOptions(hero);
    const own = ownedItems(hero).map(([id]) => id).filter((id, index, all) => weapons.includes(id) && all.indexOf(id) === index);
    fields.push(choose('masteries', 'Weapon Mastery', 'weapons', weapons, masteries, { help: 'The kinds of weapons whose special trick you know. Start with the ones you carry.', suggested: own.slice(0, masteries), again: 'long rest' }));
  }
  if (hero.has('warlock-eldritch-invocations')) {
    const chosen = picks(choices, 'invocations');
    const allowed = look
      .all('invocations')
      .filter((entry) => {
        const needs = dataOf(entry, 'needs', '');
        return dataOf(entry, 'level', 1) <= level && (!needs || chosen.includes(needs));
      })
      .map((entry) => entry.id);
    const good = ['pact-of-the-tome', 'agonizing-blast', 'repelling-blast', 'devils-sight', 'eldritch-mind', 'armor-of-shadows', 'fiendish-vigor', 'mask-of-many-faces', 'one-with-shadows', 'misty-visions', 'witch-sight', 'visions-of-distant-realms', 'whispers-of-the-grave'];
    const count = at(INVOCATIONS, level);
    fields.push(choose('invocations', 'Eldritch Invocations', 'invocations', allowed, count, { help: 'Secrets from your patron. Some of them only show up once you have what they need.', suggested: good.filter((id) => allowed.includes(id)).slice(0, count) }));
    if (chosen.includes('lessons-of-the-first-ones')) {
      const feats = ORIGIN_FEATS.filter((id) => id === picked(choices, 'feat-lessons') || !hero.feats.some((feat) => feat.id === id && !dataOf(look.get('feats', id), 'again', false)));
      fields.push(choose('feat-lessons', 'The feat you were taught', 'feats', feats, 1), ...featFields(hero, 'lessons'));
    }
  }
  if (hero.has('sorcerer-metamagic')) {
    const all = ids(look.all('metamagic'));
    fields.push(choose('metamagic', 'Metamagic', 'metamagic', all, level >= 17 ? 6 : level >= 10 ? 4 : 2, { help: 'Ways to bend your spells, paid with Sorcery Points.', suggested: ['quickened-spell', 'twinned-spell', 'empowered-spell', 'careful-spell', 'subtle-spell', 'heightened-spell'].filter((id) => all.includes(id)).slice(0, level >= 17 ? 6 : level >= 10 ? 4 : 2) }));
  }
  return fields;
}

function backgroundFields(hero: Hero): Field[] {
  const { look, past, choices, rules } = hero;
  const fields: Field[] = [choose('background', 'Background', 'backgrounds', ids(look.all('backgrounds')), 1, { layout: 'cards', help: 'What did you do before? It gives you a feat, two skills and three points for your abilities.', suggested: fittingPasts(hero) })];
  if (!past) return fields;
  const allowed = dataOf<Ability[]>(past, 'abilities', ABILITY_IDS);
  const best = [...(rules?.primary ?? []), ...ABILITY_IDS].filter((id, index, all) => allowed.includes(id) && all.indexOf(id) === index);
  fields.push(
    choose('boosts', 'Three ability points', 'abilities', allowed, 3, {
      layout: 'chips',
      repeat: true,
      limits: Object.fromEntries(allowed.map((id) => [id, 2])),
      help: 'Two on one ability and one on another, or one on each of three.',
      suggested: [best[0], best[0], best.find((id) => id === 'con' && id !== best[0]) ?? best[1]].filter(Boolean),
    }),
  );
  if (dataOf(past, 'free', false)) {
    fields.push(choose('feat-background', 'A feat from your past', 'feats', ORIGIN_FEATS, 1, { help: 'Something you were always good at.' }));
    const mine = picks(choices, 'skills-background');
    fields.push(choose('skills-background', 'Two skills from your past', 'skills', SKILL_IDS.filter((id) => !hero.skills[id] || mine.includes(id)), 2, { layout: 'chips' }));
  }
  fields.push(...featFields(hero, 'background'));
  const group = dataOf(past, 'toolGroup', '');
  if (group) fields.push(choose('tool-background', group === 'Gaming sets' ? 'The game you play' : 'The instrument you play', 'gear', look.all('gear').filter((thing) => dataOf(thing, 'group', '') === group).map((thing) => thing.id), 1, { layout: 'chips' }));
  return fields;
}

/** Backgrounds that raise the main abilities of the class. */
function fittingPasts(hero: Hero): string[] {
  const [first, second] = hero.rules?.primary ?? [];
  if (!first) return [];
  const fits = hero.look.all('backgrounds').filter((past) => !dataOf(past, 'free', false) && dataOf<string[]>(past, 'abilities', []).includes(first));
  const both = fits.filter((past) => [second, 'con'].some((id) => id && id !== first && dataOf<string[]>(past, 'abilities', []).includes(id)));
  return ids(both.length ? both : fits);
}

function speciesFields(hero: Hero): Field[] {
  const { look, species, choices } = hero;
  const fields: Field[] = [choose('species', 'Species', 'species', ids(look.all('species')), 1, { layout: 'cards', help: 'This also shapes your figure.' })];
  if (!species) return fields;
  const lines = look.all('lineages').filter((entry) => entry.parent === species.id).map((entry) => entry.id);
  if (lines.length) {
    const [label, help] = LINEAGE_LABEL[species.id] ?? ['Lineage', 'Where your family comes from.'];
    fields.push(choose('lineage', label, 'lineages', lines, 1, { help, layout: 'cards' }));
  }
  const sizes = dataOf<string[]>(species, 'sizes', ['medium']);
  if (sizes.length > 1) fields.push(choose('size', 'Size', 'sizes', sizes, 1, { layout: 'chips', suggested: ['medium'] }));
  const from = species.id === 'human' ? SKILL_IDS : dataOf<string[]>(species, 'skillFrom', []);
  if (from.length) {
    const mine = picks(choices, 'skills-species');
    const options = from.filter((id) => !hero.skills[id] || mine.includes(id));
    fields.push(choose('skills-species', 'A skill that comes with it', 'skills', options.length ? options : from, 1, { layout: 'chips', suggested: ['perception'].filter((id) => options.includes(id)) }));
  }
  if (species.id === 'human') {
    const others = new Set(hero.feats.filter((feat) => feat.slot !== 'species').map((feat) => feat.id));
    const feats = ORIGIN_FEATS.filter((id) => !others.has(id) || dataOf(look.get('feats', id), 'again', false));
    fields.push(choose('feat-species', 'One more feat', 'feats', feats, 1, { help: 'Humans are versatile.', suggested: ['alert', 'skilled'].filter((id) => feats.includes(id)) }), ...featFields(hero, 'species'));
  }
  return fields;
}

export function abilityField(hero: Hero): Field {
  const array = hero.rules?.array;
  return {
    kind: 'assign',
    id: 'abilities',
    label: 'Your abilities',
    help: hero.rules ? `For a ${hero.rules.name.toLowerCase()}, ${hero.rules.primary.map(abilityName).join(' and ')} matter most.` : 'Put each number on one ability.',
    slots: ABILITIES.map(({ id, label, help }) => ({ id, label, help })),
    values: STANDARD_ARRAY,
    ...(array ? { suggested: Object.fromEntries(ABILITY_IDS.map((id, index) => [id, array[index]])) } : {}),
    methods: [
      { id: 'array', label: 'Fixed numbers', values: STANDARD_ARRAY },
      { id: 'roll', label: 'Roll the dice', roll: spec({ label: 'Ability score', gameId: hero.gameId, rollType: 'stats', dice: [group(4, 6, 'main', { keep: { mode: 'highest', count: 3 } })] }) },
      { id: 'buy', label: 'Buy with 27 points', points: { budget: 27, min: 8, max: 15, start: 8, cost: POINT_COST } },
    ],
  };
}

const extraPick = (hero: Hero, id: string, label: string, collection: string, help: string): PickField =>
  choose(id, label, collection, ids(hero.look.all(collection)), 99, { min: 0, optional: true, layout: 'list', help });

/** A set with a weapon that this hero never learned to use is no good advice. */
const usable = (hero: Hero, kit: RuleOption) => readItems(dataOf(kit, 'items', '')).every(([id]) => {
  const weapon = hero.look.get('weapons', id);
  return !weapon || trainedWith(hero, weapon);
});

export function equipmentFields(hero: Hero): Field[] {
  const { cls, past, look } = hero;
  const fields: Field[] = [];
  if (cls) {
    const kits = look.all('kits').filter((kit) => kit.parent === cls.id);
    fields.push(choose('kit', 'What you start with', 'kits', ids(kits), 1, { layout: 'cards', help: 'Take a ready set. With gold only, choose your things below.', suggested: ids(kits.filter((kit) => dataOf(kit, 'items', '') && usable(hero, kit))) }));
  }
  if (past && dataOf(past, 'otherGold', 0)) fields.push(choose('background-kit', 'From your past', 'kits', ['background-things', 'background-gold'], 1, { layout: 'cards', suggested: ['background-things'] }));
  fields.push(
    extraPick(hero, 'weapons', 'More weapons', 'weapons', 'Bought, found or inherited.'),
    extraPick(hero, 'armor', 'More armor', 'armor', 'Your sheet uses the best one that you can wear.'),
    extraPick(hero, 'gear', 'More gear', 'gear', 'Rope is never wrong.'),
    extraPick(hero, 'magic-weapons', 'Magic weapons', 'magic-weapons', 'Only with your Dungeon Master.'),
    extraPick(hero, 'magic-armor', 'Magic armor', 'magic-armor', 'Only with your Dungeon Master.'),
    extraPick(hero, 'magic-items', 'Magic items', 'magic-items', 'Only with your Dungeon Master.'),
  );
  return fields;
}

export function storyFields(hero: Hero, languages: number, names: string[]): Field[] {
  const { look, rules, level } = hero;
  const speak = look.all('languages').filter((language) => language.id !== 'common').map((language) => language.id);
  const usual = look.all('languages').filter((language) => language.id !== 'common' && !dataOf(language, 'rare', false) && !language.facets.rare).map((language) => language.id);
  return [
    { kind: 'text', id: 'name', label: 'Name', help: 'Something your friends can remember.', suggestions: names.length ? names : ['Robin', 'Ash', 'Wren', 'Sasha', 'Kit', 'Rowan'] },
    choose('languages', 'Languages besides Common', 'languages', speak, languages, { layout: 'chips', suggested: usual }),
    choose('alignment', 'Alignment', 'alignments', ids(look.all('alignments')), 1, { min: 0, optional: true, layout: 'chips', help: 'What you care about, very roughly. You can leave it out.' }),
    { kind: 'text', id: 'appearance', label: 'What do people notice first?', optional: true, placeholder: 'A scar, a laugh, a hat that is much too large' },
    { kind: 'text', id: 'personality', label: 'How do you behave?', optional: true, placeholder: 'Polite to strangers, rude to friends' },
    { kind: 'text', id: 'goal', label: 'What do you want?', optional: true, placeholder: 'Find the person who burned down the mill' },
    { kind: 'text', id: 'story', label: 'Your story', optional: true, multiline: true, placeholder: 'Three sentences are plenty.' },
    ...(level > 1
      ? [{ kind: 'number' as const, id: 'hp-rolled', label: 'Rolled Hit Points', optional: true, help: `Did you roll your Hit Points? Enter what your ${level - 1} dice after level 1 showed together. Leave it at 0 for the fixed number.`, min: 0, max: (level - 1) * (rules?.hitDie ?? 8), start: 0 }]
      : []),
  ];
}

export const step = (id: string, title: string, help: string, fields: Field[], optional = false): CreationStep => ({ id, title, help, fields, ...(optional ? { optional: true } : {}) });

export function levelField(): Field {
  return { kind: 'number', id: 'level', label: 'Level', help: 'New heroes begin at level 1. Level 3 is good if somebody at the table knows the game.', min: 1, max: 20, start: 1 };
}

export function steps2024(hero: Hero, names: string[]): CreationStep[] {
  const { look, rules, level } = hero;
  const steps: CreationStep[] = [
    step('class', 'Class', 'Choose what you want to be good at. Everything else follows from it.', [
      choose('class', 'Class', 'classes', ids(look.all('classes')), 1, { layout: 'cards' }),
      levelField(),
    ]),
    step('background', 'Background', 'Everybody has a life before the first adventure.', backgroundFields(hero)),
    step('species', 'Species', 'An elf, a dwarf, somebody with a dragon’s head?', speciesFields(hero)),
    step('abilities', 'Abilities', 'Six numbers say what you are good at. The class puts its best numbers in place, and you can move them around.', [abilityField(hero)]),
    step('training', 'Training', 'What you learned in your class.', trainingFields(hero)),
  ];
  const sub = subclassFields(hero);
  if (sub.length) steps.push(step('subclass', rules?.subclassName ?? 'Subclass', 'From here on, two heroes of the same class are no longer alike.', sub));
  const feats = featLevels(rules, level);
  if (feats.length) {
    steps.push(
      step(
        'feats',
        'Feats',
        'You get better at what you do. More of your main ability is never wrong.',
        feats.flatMap((from) => {
          const slot = `feat-${from}`;
          const options = eligible(hero, slot, from);
          return [choose(slot, `Level ${from}`, 'feats', options, 1, { layout: 'list', suggested: suggestedFeats(hero, from, options) }), ...featFields(hero, slot)];
        }),
      ),
    );
  }
  const spells = spellFields(hero);
  if (spells.length) steps.push(step('spells', 'Spells', 'Start with the ones that sound like fun. You can change them later.', spells));
  steps.push(
    step('equipment', 'Equipment', 'What do you carry?', equipmentFields(hero)),
    step('story', 'Story', 'Who are you? Everything but the name can wait.', storyFields(hero, 2 + (hero.has('rogue-thieves-cant') ? 1 : 0) + (hero.has('ranger-deft-explorer') ? 2 : 0), names)),
  );
  return steps;
}
