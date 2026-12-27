import { describe, expect, it } from 'vitest';
import { loadRuleset, validatePack, withPacks } from '..';
import type { Choices, DamageTarget, Entity, RolledDie } from '../types';
import { ELEMENTS } from './engine';
import { test as makeTest, withEdge } from './rolls';

const rules = await loadRuleset('twilight-sword');
const die = (value: number): RolledDie[] => [{ sides: 12, value, role: 'main' }];
const foe = (id: string): Entity => rules.entities.find((entity) => entity.id === id)!;
const targetOf = (entity: Entity): DamageTarget => ({
  vitals: Object.fromEntries(entity.vitals.map((vital) => [vital.id, vital.start])),
  max: Object.fromEntries(entity.vitals.map((vital) => [vital.id, vital.max])),
  stats: Object.fromEntries(entity.stats.map((stat) => [stat.id, stat.value])),
});
const base: Choices = {
  kin: ['kedi'],
  way: ['blade'],
  level: 1,
  abilities: { strength: 9, agility: 8, vitality: 8, perception: 6, will: 7, knowledge: 5, charisma: 7, stealth: 6 },
  feats: ['reading-the-blow'],
  kit: ['blade-knight'],
  zin: 10,
  origin: ['stranger'],
};

describe('tests with one d12', () => {
  const climb = makeTest('Climb', 'Agility', 8);
  it('works on the ability or lower', () => {
    expect(rules.interpret(climb, die(8)).tone).toBe('success');
    expect(rules.interpret(climb, die(9)).tone).toBe('failure');
  });
  it('has a perfect 1 and a terrible 12, whatever the ability', () => {
    expect(rules.interpret(makeTest('Hopeless', 'Will', 0), die(1)).tone).toBe('critical');
    expect(rules.interpret(makeTest('Certain', 'Will', 13), die(12)).tone).toBe('fumble');
  });
  it('moves the target with a bonus, not the die', () => {
    const helped = { ...climb, modifier: 1 };
    expect(rules.interpret(helped, die(9))).toMatchObject({ tone: 'success', total: 9 });
  });
  it('keeps the lower of two dice with advantage, and one of each cancels out', () => {
    const better = withEdge(climb, 1);
    expect(better.dice[0]).toMatchObject({ count: 2, keep: { mode: 'lowest', count: 1 } });
    expect(better.notation).toBe('2d12kl1');
    expect(withEdge(better, -1).dice[0]).toEqual(climb.dice[0]);
    expect(withEdge(better, 3)).toEqual(better);
  });
});

describe('a champion', () => {
  it('has the right numbers', () => {
    const sheet = rules.derive(base);
    expect(rules.check(base)).toEqual([]);
    expect(sheet.headline).toBe('Kedi on the Way of Blade');
    const vital = (id: string) => sheet.vitals.find((entry) => entry.id === id)!.max;
    const stat = (id: string) => sheet.stats.find((entry) => entry.id === id)!.value;
    expect([vital('hearts'), vital('stamina')]).toEqual([18, 3]);
    // Agility 8 and quick paws. Strength 9, a round shield and the feat.
    expect([stat('soak'), stat('dodge'), stat('parry'), stat('slots')]).toEqual(['2', '9', '11', '7 of 18']);
    // The long sword is accurate, and the chain shirt rattles.
    expect(sheet.attacks[0].attack?.target).toEqual({ label: 'Strength', value: 10 });
    expect(sheet.traits.find((trait) => trait.id === 'stealth')!.roll.dice[0].keep?.mode).toBe('highest');
    expect(sheet.size).toBe('small');
  });

  it('asks for what a feat needs', () => {
    const fields = (choices: Choices) => rules.steps(choices).flatMap((step) => step.fields.map((field) => field.id));
    expect(fields({ ...base, feats: ['second-way'] })).toContain('second-way');
    expect(fields({ ...base, feats: ['practice'] })).toContain('practice');
    const wild: Choices = { ...base, way: ['wild'], feats: ['animal-friend'], animal: ['owl'], 'animal-name': 'Biscuit' };
    expect(rules.derive(wild).companions?.[0]).toMatchObject({ name: 'Biscuit', speeds: { fly: 25 } });
    expect(rules.derive({ ...base, feats: ['practice'], practice: ['will'] }).traits.find((trait) => trait.id === 'will')!.score).toBe(8);
  });

  it('counts feats from the book of the player', () => {
    const mine: Choices = { ...base, level: 2, 'own-feats': 'Owl strike: Attack from above with advantage.' };
    expect(rules.check(mine)).toEqual([]);
    expect(rules.derive(mine).features.at(-1)).toMatchObject({ name: 'Owl strike', text: 'Attack from above with advantage.' });
  });

  it('is told that armour gets in the way of magic', () => {
    const mage: Choices = { ...base, way: ['light'], feats: ['oath'], 'spells-blessing': ['kind-light', 'wake-up', 'shelter'], kit: ['light-warden'] };
    expect(rules.check(mage).map((problem) => problem.severity)).toEqual(['warning']);
    const [blessings] = rules.derive(mage).powers;
    expect(blessings.rolls!['kind-light'].map((roll) => roll.rollType)).toEqual(['cast', 'heal']);
  });
});

describe('foes', () => {
  it('have four or six numbered actions', () => {
    expect(rules.entities.length).toBeGreaterThan(60);
    for (const entity of rules.entities) {
      const numbers = entity.actions.filter((action) => action.number).map((action) => action.number);
      expect(numbers, entity.id).toEqual(entity.challenge.value > 2 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4]);
      expect(entity.actions.some((action) => action.damage?.length), entity.id).toBe(true);
      const most = Math.max(...entity.actions.map((action) => action.cost?.amount ?? 0));
      expect(entity.vitals.find((vital) => vital.id === 'stamina')!.max, entity.id).toBeGreaterThanOrEqual(most);
    }
  });

  it('take off their armour and feel their weakness', () => {
    const knight = targetOf(foe('thorn-knight'));
    expect(rules.takeDamage(knight, { amount: 5, type: 'physical' }).changes).toEqual([{ vital: 'hearts', delta: -4 }]);
    expect(rules.takeDamage(knight, { amount: 4, type: 'fire' }).changes).toEqual([{ vital: 'hearts', delta: -7 }]);
    const slime = targetOf(foe('dew-slime'));
    expect(rules.takeDamage(slime, { amount: 9, type: 'water' }).changes).toEqual([]);
    expect(rules.takeDamage(slime, { amount: 9, type: 'water', adjust: 'double' }).down).toBe(true);
  });

  it('get stronger in blue, red and black', () => {
    const slime = foe('dew-slime');
    const [blue, red, black] = ['blue', 'red', 'black'].map((id) => rules.applyVariant!(slime, id));
    const hearts = (entity: Entity) => entity.vitals[0].max;
    expect([hearts(blue), hearts(red), hearts(black)]).toEqual([8, 10, 10]);
    expect(black.turnsPerRound).toBe(2);
    expect(red.stats.find((stat) => stat.id === 'soak')!.value).toBe('1');
    expect(blue.actions[0].damage![0].notation).toBe('1d4+1');
    const party = [{ level: 1 }, { level: 1 }, { level: 1 }];
    const ratio = (entity: Entity) => rules.encounter!(party, [entity, entity, entity]).ratio;
    expect(ratio(slime)).toBeLessThan(ratio(blue));
    expect(ratio(blue)).toBeLessThan(ratio(red));
    expect(ratio(red)).toBeLessThan(ratio(black));
  });

  it('can be made of any element', () => {
    for (const [index, element] of ELEMENTS.entries()) {
      const entity = rules.applyVariant!(foe('thistle-hog'), element.id);
      const hit = (type: string) => Math.abs(rules.takeDamage(targetOf(entity), { amount: 4, type }).changes[0]?.delta ?? 0);
      expect(hit(element.id), element.id).toBe(0);
      expect(hit(ELEMENTS[(index + 7) % 8].id), `${ELEMENTS[(index + 7) % 8].id} against ${element.id}`).toBe(7);
      expect(hit(ELEMENTS[(index + 1) % 8].id)).toBe(2);
    }
    // What we know for sure about the circle.
    const beats = (winner: string, loser: string) => ELEMENTS.findIndex((entry) => entry.id === winner) === (ELEMENTS.findIndex((entry) => entry.id === loser) + 7) % 8;
    for (const [winner, loser] of [['fire', 'ice'], ['ice', 'wind'], ['thunder', 'water'], ['darkness', 'light']]) expect(beats(winner, loser), `${winner} beats ${loser}`).toBe(true);
  });
});

it('takes feats, foes and lists that somebody typed in from their book', () => {
  const { pack, errors } = validatePack({
    format: 'tabletop-content-pack',
    version: 1,
    name: 'From my book',
    gameId: 'twilight-sword',
    collections: { feats: [{ name: 'Second sun', text: 'Shine.', data: { way: 'light' } }], kin: [{ name: 'Moth folk', data: { bonus: { stamina: 1 } } }] },
    entities: [{ name: 'Grey baron', vitals: [{ id: 'hearts', label: 'Hearts', max: 20 }] }],
    tables: [{ name: 'Rumours', rows: ['The mill is empty.', 'The mill is not empty.', 'There is no mill.'] }],
    names: [{ label: 'Moth folk', first: ['Lull', 'Fade'] }],
  });
  expect(errors).toEqual([]);
  const more = withPacks(rules, [pack!]);
  const choices: Choices = { ...base, kin: ['moth-folk'], way: ['light'], feats: ['second-sun'], 'spells-blessing': ['kind-light', 'wake-up', 'shelter'], kit: ['light-pilgrim'] };
  expect(more.check(choices)).toEqual([]);
  expect(more.derive(choices).vitals.find((vital) => vital.id === 'stamina')!.max).toBe(4);
  expect(more.tables!.at(-1)).toMatchObject({ name: 'Rumours', roll: { notation: '1d3' } });
  expect(more.names!.at(-1)).toMatchObject({ id: 'moth-folk', first: ['Lull', 'Fade'] });
});
