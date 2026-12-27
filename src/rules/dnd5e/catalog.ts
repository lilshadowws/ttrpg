import type { CollectionDef, Feature, RuleOption } from '../types';
import { ABILITIES, abilityName, capital, SKILLS } from './core';
import { type ClassRules, plain, readItems } from './make';
import { armorOption, gearOption, type PlainPage, type PlainThing, weaponOption } from './options';

/** Puts classes, equipment and small choices of one edition into lists that the app can show. */

export interface PlainClass {
  id: string;
  n: string;
  of?: string;
  f: { id: string; n: string; l: number[]; t: string }[];
}
export interface PlainFeat {
  id: string;
  n: string;
  k: string;
  min?: number;
  again?: boolean;
  t: string;
}

const SOURCE = 'srd';
const DIFFICULTY = ['', 'Easy to start with', 'Some choices', 'Many choices'];
const ARMOR: Record<string, string> = { light: 'light armor', medium: 'medium armor', heavy: 'heavy armor', shield: 'shields' };
const WEAPONS: Record<string, string> = { simple: 'simple weapons', martial: 'martial weapons', 'martial-light': 'martial weapons that are light', 'martial-finesse': 'martial weapons with finesse or light' };

export const armorWords = (ids: Iterable<string>) => [...ids].map((id) => ARMOR[id] ?? id);
export const weaponWords = (ids: readonly string[], nameOf: (id: string) => string) => ids.map((id) => WEAPONS[id] ?? nameOf(id));

/** Headings in the rules that only say "you choose something here". The app asks the question itself. */
const EMPTY = /^(Ability Score Improvement|Epic Boon|.* Subclass|Subclass Feature|Primal Path|Bard College|Divine Domain|Druid Circle|Martial Archetype|Monastic Tradition|Sacred Oath|Ranger Archetype|Roguish Archetype|Sorcerous Origin|Otherworldly Patron|Arcane Tradition)$/;

function featuresOf(row: PlainClass | undefined): Feature[] {
  return (row?.f ?? []).filter((entry) => !EMPTY.test(entry.n)).map((entry) => ({ id: entry.id, name: entry.n, text: entry.t, level: entry.l[0] ?? 1, source: row?.n }));
}

export function classOptions(rules: ClassRules[], rows: PlainClass[], thingName: (id: string) => string): RuleOption[] {
  return rules.map(({ id, name, summary, beginner, ...data }) => {
    const features = featuresOf(rows.find((row) => row.id === id));
    const armor = armorWords(data.armor);
    const weapons = weaponWords(data.weapons, thingName);
    return plain(id, name, summary, {
      source: SOURCE,
      text: [
        summary,
        `**How it plays:** ${beginner.playstyle}`,
        `**Hit Die:** d${data.hitDie}\\\n**Best at:** ${data.primary.map(abilityName).join(', ')}\\\n**Saving throws:** ${data.saves.map(abilityName).join(', ')}\\\n**Armor:** ${armor.length ? armor.join(', ') : 'none'}\\\n**Weapons:** ${weapons.join(', ')}`,
        ...(data.casting ? [`**Magic:** casts with ${abilityName(data.casting.ability)}.`] : []),
        `**Tip:** ${beginner.tip}`,
        ...features.filter((feature) => feature.level === 1).map((feature) => `**${feature.name}.** ${feature.text}`),
      ].join('\n\n'),
      tags: [...(beginner.difficulty === 1 ? ['beginner'] : []), ...(data.casting ? ['magic'] : [])],
      facets: { difficulty: DIFFICULTY[beginner.difficulty], ability: data.primary.map(abilityName), magic: Boolean(data.casting), hitDie: data.hitDie },
      features,
      beginner,
      data: { ...data },
    });
  });
}

export function subclassOptions(rows: PlainClass[], about: Record<string, [summary: string, data?: Record<string, unknown>]>, classes: ClassRules[]): RuleOption[] {
  return rows
    .filter((row) => row.of)
    .map((row) => {
      const [summary, data] = about[row.id] ?? [`A path for the ${row.of}.`];
      const features = featuresOf(row);
      const owner = classes.find((entry) => entry.id === row.of);
      return plain(row.id, row.n, summary, {
        source: SOURCE,
        parent: row.of,
        text: [summary, ...features.map((feature) => `**${feature.name}** *(level ${feature.level})*\\\n${feature.text}`)].join('\n\n'),
        facets: { class: owner?.name ?? '' },
        features,
        ...(data ? { data } : {}),
      });
    });
}

const FEAT_KIND: Record<string, string> = { origin: 'Origin', general: 'General', 'epic-boon': 'Epic Boon', 'fighting-style': 'Fighting style' };

export function featOptions(rows: PlainFeat[], about: Record<string, string>): RuleOption[] {
  return rows.map((row) =>
    plain(row.id, row.n, about[row.id] ?? row.t.split(/(?<=\.)\s/)[0], {
      source: SOURCE,
      text: `*${FEAT_KIND[row.k] ?? 'Feat'}${row.min ? `, from level ${row.min}` : ''}${row.again ? ', may be taken again' : ''}*\n\n${row.t}`,
      tags: [row.k],
      facets: { kind: FEAT_KIND[row.k] ?? 'Feat', level: row.min ?? 1 },
      data: { kind: row.k, again: Boolean(row.again) },
    }),
  );
}

/** Weapons, armor and everything else, plus the same with a bit of magic in it. */
export function equipmentOf(things: PlainThing[]) {
  const weapons = things.filter((thing) => thing.k === 'weapon');
  const armor = things.filter((thing) => thing.k === 'armor');
  const plus = [1, 2, 3];
  return {
    weapons: weapons.map((thing) => weaponOption(thing, SOURCE)),
    armor: armor.map((thing) => armorOption(thing, SOURCE)),
    gear: things.filter((thing) => thing.k !== 'weapon' && thing.k !== 'armor').map((thing) => gearOption(thing, SOURCE)),
    'magic-weapons': plus.flatMap((bonus) => weapons.filter((thing) => thing.dmg && thing.dmg !== '0').map((thing) => weaponOption(thing, SOURCE, bonus))),
    'magic-armor': plus.flatMap((bonus) => armor.map((thing) => armorOption(thing, SOURCE, bonus))),
  };
}

export function kitOptions(classes: ClassRules[], thingName: (id: string) => string): RuleOption[] {
  return classes.flatMap((entry) =>
    entry.kits.map((kit) => {
      const things = readItems(kit.items).map(([id, count]) => `${count > 1 ? `${count} × ` : ''}${thingName(id)}`);
      return plain(kit.id, kit.name, things.length ? `${things.join(', ')}${kit.gold ? ` and ${kit.gold} gold` : ''}.` : `${kit.gold} gold pieces to go shopping with.`, {
        source: SOURCE,
        parent: entry.id,
        data: { items: kit.items, gold: kit.gold },
      });
    }),
  );
}

export const SKILL_OPTIONS: RuleOption[] = SKILLS.map((skill) => plain(skill.id, skill.label, skill.help, { facets: { ability: abilityName(skill.ability) } }));
export const ABILITY_OPTIONS: RuleOption[] = ABILITIES.map((ability) => plain(ability.id, ability.label, ability.help));
export const SIZES: RuleOption[] = [plain('small', 'Small', 'About as tall as a child of eight.'), plain('medium', 'Medium', 'As tall as people usually are.')];

export const pageOf = (pages: readonly PlainPage[]) => new Map(pages.map((page) => [page.id, page]));

const choice = (key: string, label: string) => ({ key, label, type: 'choice' as const });
const number = (key: string, label: string) => ({ key, label, type: 'number' as const });
const toggle = (key: string, label: string) => ({ key, label, type: 'toggle' as const });

export const COLLECTION: Record<string, CollectionDef> = Object.fromEntries(
  (
    [
      { id: 'classes', label: 'Classes', singular: 'Class', help: 'What you do in a fight, and mostly outside of it too.', facets: [choice('difficulty', 'For beginners'), choice('ability', 'Main ability'), toggle('magic', 'Casts spells')] },
      { id: 'subclasses', label: 'Subclasses', singular: 'Subclass', help: 'The path your class takes later on.', facets: [choice('class', 'Class')] },
      { id: 'species', label: 'Species', singular: 'Species', help: 'What you are, and what comes with it.', facets: [choice('size', 'Size'), toggle('darkvision', 'Sees in the dark')] },
      { id: 'lineages', label: 'Lineages', singular: 'Lineage', help: 'Branches of a species.', facets: [] },
      { id: 'backgrounds', label: 'Backgrounds', singular: 'Background', help: 'What you did before you became an adventurer.', facets: [choice('feat', 'Feat'), choice('skills', 'Skills')] },
      { id: 'feats', label: 'Feats', singular: 'Feat', help: 'Something special that you learned.', facets: [choice('kind', 'Kind'), number('level', 'From level')] },
      { id: 'spells', label: 'Spells', singular: 'Spell', help: 'Every spell in the free rules.', facets: [number('level', 'Level'), choice('classes', 'Class'), choice('school', 'School'), choice('time', 'Casting time'), choice('damage', 'Damage'), choice('save', 'Saving throw'), toggle('concentration', 'Concentration'), toggle('ritual', 'Ritual')] },
      { id: 'weapons', label: 'Weapons', singular: 'Weapon', help: 'Simple ones for everybody, martial ones for fighters.', facets: [choice('kind', 'Kind'), choice('damage', 'Damage'), choice('properties', 'Properties'), choice('mastery', 'Mastery'), number('price', 'Price in gold')] },
      { id: 'armor', label: 'Armor and shields', singular: 'Armor', help: 'The higher your Armor Class, the harder you are to hit.', facets: [choice('kind', 'Kind'), number('ac', 'Armor Class'), toggle('quiet', 'Quiet'), number('price', 'Price in gold')] },
      { id: 'gear', label: 'Gear and tools', singular: 'Thing', help: 'Rope, torches, packs, tools, horses.', facets: [choice('kind', 'Kind'), number('price', 'Price in gold')] },
      { id: 'magic-items', label: 'Magic items', singular: 'Magic item', help: 'Treasure to find, not to buy.', facets: [choice('rarity', 'Rarity'), choice('kind', 'Kind'), toggle('attunement', 'Needs attunement')] },
      { id: 'magic-weapons', label: 'Magic weapons +1 to +3', singular: 'Magic weapon', help: 'Any weapon can be a bit better than it looks.', facets: [number('bonus', 'Bonus'), choice('kind', 'Kind')] },
      { id: 'magic-armor', label: 'Magic armor +1 to +3', singular: 'Magic armor', help: 'Armor and shields that protect more than they should.', facets: [number('bonus', 'Bonus'), choice('kind', 'Kind')] },
      { id: 'invocations', label: 'Eldritch Invocations', singular: 'Invocation', help: 'Secrets that a warlock learns.', facets: [number('level', 'From level')] },
      { id: 'metamagic', label: 'Metamagic', singular: 'Metamagic', help: 'Ways for a sorcerer to bend a spell.', facets: [number('cost', 'Sorcery Points')] },
      { id: 'styles', label: 'Fighting styles', singular: 'Fighting style', help: 'How you like to fight.', facets: [] },
      { id: 'languages', label: 'Languages', singular: 'Language', help: 'What you speak and read.', facets: [toggle('rare', 'Rare')] },
      { id: 'properties', label: 'Weapon words', singular: 'Weapon word', help: 'What the words on a weapon mean.', facets: [choice('kind', 'Kind')] },
      { id: 'rules', label: 'Rules to look up', singular: 'Rule', help: 'Short explanations, from Attack to Vision.', facets: [choice('topic', 'Topic')] },
    ] as CollectionDef[]
  ).map((def) => [def.id, def]),
);

export const propertyOptions = (rows: PlainPage[]): RuleOption[] =>
  rows.map((row) => plain(row.id, row.n, row.t.split(/(?<=\.)\s/)[0], { source: SOURCE, text: row.t, facets: { kind: capital(row.k ?? 'property') } }));
