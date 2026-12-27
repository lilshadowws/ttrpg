import type { CreationStep, Field } from '../types';
import { dataOf, ids, picked, picks } from '../shared/creation';
import { type Ability, ABILITY_IDS, SKILLS } from './core';
import { stylesFor } from './choices-2014';
import { INVOCATIONS_2014, METAMAGIC_2014 } from './effects-2014';
import { at, featLevels, type Hero } from './hero';
import { BRANCH_LABEL } from './people-2014';
import { spellFields } from './spells';
import { abilitiesBefore, abilityField, boostField, choose, equipmentFields, expertiseCount, levelField, ownedItems, step, storyFields } from './steps-2024';

/** The questions for a new hero in the 2014 rules. The ids are the same as in the newer edition wherever the question is. */

const SKILL_IDS = SKILLS.map((skill) => skill.id);

function peopleFields(hero: Hero): Field[] {
  const { look, species, choices } = hero;
  const fields: Field[] = [choose('species', 'People', 'species', ids(look.all('species')), 1, { layout: 'cards', help: 'It makes you better at some abilities, and it shapes your figure.', suggested: fittingPeople(hero) })];
  if (!species) return fields;
  const lines = look.all('lineages').filter((entry) => entry.parent === species.id).map((entry) => entry.id);
  if (lines.length) {
    const [label, help] = BRANCH_LABEL[species.id] ?? ['Subrace', 'Where your family comes from.'];
    fields.push(choose('lineage', label, 'lineages', lines, 1, { help, layout: 'cards' }));
  }
  const boosts = dataOf(species, 'boosts', 0);
  if (boosts) {
    const free = ABILITY_IDS.filter((id) => !dataOf<Record<string, number>>(species, 'bonus', {})[id]);
    const best = [...(hero.rules?.primary ?? []), 'con' as Ability, 'dex' as Ability].filter((id) => free.includes(id));
    fields.push(choose('boosts', `One point on ${boosts === 2 ? 'two' : boosts} abilities`, 'abilities', free, boosts, { layout: 'chips', suggested: best.slice(0, boosts).length ? [...new Set(best)].slice(0, boosts) : [] }));
  }
  const skills = dataOf(species, 'skillChoice', 0);
  if (skills) {
    const mine = picks(choices, 'skills-species');
    fields.push(choose('skills-species', `${skills === 2 ? 'Two skills' : 'A skill'} of your choice`, 'skills', SKILL_IDS.filter((id) => !hero.skills[id] || mine.includes(id)), skills, { layout: 'chips', suggested: ['perception', 'insight', 'persuasion'].filter((id) => !hero.skills[id] || mine.includes(id)) }));
  }
  const tools = dataOf<string[]>(species, 'toolChoice', []);
  if (tools.length) fields.push(choose('tool-species', 'A craft you grew up with', 'gear', tools, 1, { layout: 'chips' }));
  return fields;
}

/** Peoples who are better at what the class needs. */
function fittingPeople(hero: Hero): string[] {
  const [first] = hero.rules?.primary ?? [];
  if (!first) return [];
  return ids(hero.look.all('species').filter((entry) => dataOf<Record<string, number>>(entry, 'bonus', {})[first] || hero.look.all('lineages').some((line) => line.parent === entry.id && dataOf<Record<string, number>>(line, 'bonus', {})[first])));
}

function backgroundFields(hero: Hero): Field[] {
  const { look, past, choices } = hero;
  const fields: Field[] = [choose('background', 'Background', 'backgrounds', ids(look.all('backgrounds')), 1, { layout: 'cards', help: 'What did you do before? It gives you two skills and opens some doors.' })];
  if (!past) return fields;
  if (dataOf(past, 'free', false)) {
    const mine = picks(choices, 'skills-background');
    fields.push(choose('skills-background', 'Two skills from your past', 'skills', SKILL_IDS.filter((id) => !hero.skills[id] || mine.includes(id)), 2, { layout: 'chips' }));
  }
  const group = dataOf(past, 'toolGroup', '');
  if (group) fields.push(choose('tool-background', group === 'Gaming sets' ? 'The game you play' : 'The instrument you play', 'gear', look.all('gear').filter((thing) => dataOf(thing, 'group', '') === group).map((thing) => thing.id), 1, { layout: 'chips' }));
  return fields;
}

function trainingFields(hero: Hero): Field[] {
  const { rules, cls, level, look, choices } = hero;
  if (!rules || !cls) return [];
  const fields: Field[] = [];
  const list = rules.skills.from === 'any' ? SKILL_IDS : rules.skills.from;
  const options = list.filter((id) => !hero.givenSkills.has(id));
  fields.push(choose('skills', `Skills of the ${cls.name.toLowerCase()}`, 'skills', options, rules.skills.choose, { layout: 'chips', help: 'You add your Proficiency Bonus when you roll these.', suggested: rules.skills.suggested.filter((id) => options.includes(id)) }));
  if (rules.toolChoice) {
    const { choose: count, groups, label } = rules.toolChoice;
    const taken = new Set([...dataOf<string[]>(hero.past, 'tools', []), ...picks(choices, 'tool-background')]);
    const tools = look.all('gear').filter((thing) => groups.includes(dataOf(thing, 'group', '')) && !taken.has(thing.id)).map((thing) => thing.id);
    fields.push(choose('tools', label, 'gear', tools, count, { suggested: ownedItems(hero).map(([id]) => id).filter((id) => tools.includes(id)) }));
  }
  const inClass = (group: string, parent = cls.id) => look.all('class-options').filter((entry) => entry.parent === parent && entry.tags.includes(group)).map((entry) => entry.id);
  if (hero.has('ranger-favored-enemy')) {
    fields.push(choose('favored-enemy', 'Favored enemies', 'class-options', inClass('favored-enemy'), level >= 14 ? 3 : level >= 6 ? 2 : 1, { help: 'You track them easily and know a lot about them.', suggested: ['foe-undead', 'foe-beasts', 'foe-monstrosities'].slice(0, level >= 14 ? 3 : level >= 6 ? 2 : 1) }));
    fields.push(choose('terrain', 'Where you are at home', 'class-options', inClass('terrain'), level >= 10 ? 3 : level >= 6 ? 2 : 1, { help: 'You never get lost there, and you find food for everybody.', suggested: ['terrain-forest', 'terrain-mountain', 'terrain-swamp'].slice(0, level >= 10 ? 3 : level >= 6 ? 2 : 1) }));
  }
  const styles = stylesFor(cls.id);
  if ((rules.styles ?? []).some((from) => from <= level)) fields.push(choose('style', 'Fighting style', 'styles', styles, 1, { help: 'How do you like to fight?', suggested: [cls.id === 'ranger' ? 'archery' : 'defense'] }));
  if (hero.has('warlock-pact-boon')) fields.push(choose('pact', 'Pact Boon', 'class-options', inClass('pact'), 1, { help: 'A gift from your patron: a weapon, a companion or a book.', suggested: ['pact-of-the-tome'] }));
  if (hero.has('warlock-eldritch-invocations')) {
    const pact = picked(choices, 'pact');
    const allowed = look.all('invocations').filter((entry) => dataOf(entry, 'level', 2) <= level && (!dataOf(entry, 'needs', '') || dataOf(entry, 'needs', '') === pact)).map((entry) => entry.id);
    const count = at(INVOCATIONS_2014, level);
    const good = ['agonizing-blast', 'repelling-blast', 'devils-sight', 'armor-of-shadows', 'mask-of-many-faces', 'misty-visions', 'fiendish-vigor', 'eldritch-sight', 'witch-sight', 'whispers-of-the-grave'];
    fields.push(choose('invocations', 'Eldritch Invocations', 'invocations', allowed, count, { help: 'Secrets from your patron. Some of them only show up with the right pact or level.', suggested: good.filter((id) => allowed.includes(id)).slice(0, count) }));
  }
  if (hero.has('sorcerer-metamagic')) {
    const count = at(METAMAGIC_2014, level);
    fields.push(choose('metamagic', 'Metamagic', 'metamagic', ids(look.all('metamagic')), count, { help: 'Ways to bend your spells, paid with sorcery points.', suggested: ['quickened-spell', 'twinned-spell', 'empowered-spell', 'careful-spell'].slice(0, count) }));
  }
  const experts = expertiseCount(hero);
  if (experts) {
    const trained = SKILL_IDS.filter((id) => hero.skills[id]);
    fields.push(choose('expertise', 'Expertise', 'skills', trained, experts, { layout: 'chips', help: 'Double your Proficiency Bonus in these.', suggested: ['stealth', 'perception', 'persuasion', 'sleight-of-hand', ...rules.skills.suggested].filter((id) => trained.includes(id)) }));
  }
  return fields;
}

const HUNTER: [level: number, id: string, group: string, label: string, good: string][] = [
  [3, 'prey', 'hunters-prey', 'Hunter’s Prey', 'colossus-slayer'],
  [7, 'tactics', 'defensive-tactics', 'Defensive Tactics', 'multiattack-defense'],
  [11, 'multiattack', 'multiattack', 'Multiattack', 'volley'],
  [15, 'superior-defense', 'superior-hunters-defense', 'Superior Hunter’s Defense', 'uncanny-dodge'],
];
export const HUNTER_FIELDS = HUNTER.map(([, id]) => id);

function subclassFields(hero: Hero): Field[] {
  const { rules, cls, level, look, choices, sub } = hero;
  if (!rules || !cls || level < rules.subclassAt) return [];
  const fields: Field[] = [choose('subclass', rules.subclassName, 'subclasses', look.all('subclasses').filter((entry) => entry.parent === cls.id).map((entry) => entry.id), 1, { help: 'Your class branches out here.' })];
  const from = (group: string) => look.all('class-options').filter((entry) => entry.parent === sub?.id && entry.tags.includes(group)).map((entry) => entry.id);
  if (sub?.id === 'college-of-lore') {
    const mine = picks(choices, 'skills-sub');
    const options = SKILL_IDS.filter((id) => !hero.skills[id] || mine.includes(id));
    fields.push(choose('skills-sub', 'Three more skills', 'skills', options, 3, { layout: 'chips', suggested: ['arcana', 'history', 'insight', 'perception', 'investigation'].filter((id) => options.includes(id)) }));
  }
  if (sub?.id === 'circle-of-the-land') fields.push(choose('land', 'Your land', 'class-options', from('land'), 1, { help: 'Where you became a druid. It decides which spells you have on top of the others.' }));
  if (sub?.id === 'draconic-bloodline') fields.push(choose('ancestor', 'Your dragon', 'class-options', from('ancestor'), 1, { help: 'Which dragon is in your family?' }));
  if (hero.has('champion-additional-fighting-style')) fields.push(choose('style-2', 'Another fighting style', 'styles', stylesFor(cls.id).filter((id) => id !== picked(choices, 'style')), 1));
  if (sub?.id === 'hunter') for (const [needs, id, group, label, good] of HUNTER) if (level >= needs) fields.push(choose(id, label, 'class-options', from(group), 1, { suggested: [good] }));
  return fields;
}

export function steps2014(hero: Hero, names: string[]): CreationStep[] {
  const { look, rules, level } = hero;
  const steps: CreationStep[] = [
    step('class', 'Class', 'Choose what you want to be good at. Everything else follows from it.', [choose('class', 'Class', 'classes', ids(look.all('classes')), 1, { layout: 'cards' }), levelField()]),
    step('species', 'People', 'An elf, a dwarf, somebody with a dragon’s head?', peopleFields(hero)),
    step('background', 'Background', 'Everybody has a life before the first adventure.', backgroundFields(hero)),
    step('abilities', 'Abilities', 'Six numbers say what you are good at. The class puts its best numbers in place, and you can move them around. What your people adds comes on top.', [abilityField(hero)]),
    step('training', 'Training', 'What you learned in your class.', trainingFields(hero)),
  ];
  const sub = subclassFields(hero);
  if (sub.length) steps.push(step('subclass', rules?.subclassName ?? 'Subclass', 'From here on, two heroes of the same class are no longer alike.', sub));
  const feats = featLevels(rules, level);
  if (feats.length) {
    steps.push(
      step(
        'feats',
        'Better abilities',
        'Every few levels you get two ability points, or a feat instead. More of your main ability is never wrong.',
        feats.flatMap((from) => {
          const slot = `feat-${from}`;
          const taken = hero.feats.filter((feat) => feat.slot !== slot).map((feat) => feat.id);
          const options = look.all('feats').filter((feat) => (feat.id === 'grappler' ? abilitiesBefore(hero, slot).str >= 13 && !taken.includes('grappler') : dataOf(feat, 'again', false) || !taken.includes(feat.id))).map((feat) => feat.id);
          const boost = boostField(hero, slot);
          return [choose(slot, `Level ${from}`, 'feats', options, 1, { layout: 'list', suggested: ['ability-score-improvement'] }), ...(boost ? [boost] : [])];
        }),
      ),
    );
  }
  const spells = spellFields(hero);
  if (spells.length) steps.push(step('spells', 'Spells', 'Start with the ones that sound like fun.', spells));
  const languages = dataOf(hero.species, 'moreLanguages', 0) + dataOf(hero.lineage, 'moreLanguages', 0) + dataOf(hero.past, 'languages', 0);
  steps.push(
    step('equipment', 'Equipment', 'What do you carry?', equipmentFields(hero)),
    step('story', 'Story', 'Who are you? Everything but the name can wait.', storyFields(hero, languages, names)),
  );
  return steps;
}
