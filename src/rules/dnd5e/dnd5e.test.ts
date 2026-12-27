import { describe, expect, it } from 'vitest';
import { seeded } from '@/core/random';
import { loadRuleset } from '..';
import type { Choices, RolledDie, Ruleset } from '../types';
import { d20Roll } from './core';
import { EFFECTS_2014 } from './effects-2014';
import { EFFECTS_2024 } from './effects-2024';

const picker = (seed: number) => {
  const random = seeded(seed);
  return (n: number) => Math.floor(random() * n);
};
const errors = (rules: Ruleset, choices: Choices) => rules.check(choices).filter((problem) => problem.severity !== 'warning');
const vital = (rules: Ruleset, choices: Choices, id: string) => rules.derive(choices).vitals.find((entry) => entry.id === id)?.max;
const stat = (rules: Ruleset, choices: Choices, id: string) => rules.derive(choices).stats.find((entry) => entry.id === id)?.value;
const attack = (rules: Ruleset, choices: Choices, id: string) => {
  const found = rules.derive(choices).attacks.find((entry) => entry.id === id);
  return `${found?.attack?.notation ?? '-'} ${found?.damage?.notation ?? '-'}`;
};
const die = (value: number, sides = 20): RolledDie => ({ sides, value, role: 'main' });

const FIGHTER: Choices = {
  class: ['fighter'], level: 1, background: ['soldier'], boosts: ['str', 'str', 'con'], species: ['human'], size: ['medium'],
  abilities: { str: 15, dex: 14, con: 13, int: 8, wis: 10, cha: 12 }, skills: ['perception', 'survival'], kit: ['fighter-a'], style: ['great-weapon-fighting'],
  masteries: ['greatsword', 'flail', 'javelin'],
};

describe.each([['dnd5e-2024', EFFECTS_2024], ['dnd5e-2014', EFFECTS_2014]] as const)('%s', (gameId, effects) => {
  const load = () => loadRuleset(gameId);

  it('knows every feature that has numbers of its own', async () => {
    const rules = await load();
    const known = new Set(['classes', 'subclasses', 'species', 'lineages'].flatMap((collection) => rules.collections[collection].flatMap((option) => option.features ?? []).map((feature) => feature.id)));
    expect(Object.keys(effects).filter((id) => !known.has(id))).toEqual([]);
  });

  it('starts every class with things that exist', async () => {
    const rules = await load();
    const known = new Set(['weapons', 'armor', 'gear'].flatMap((collection) => rules.collections[collection].map((option) => option.id)));
    const items = [...rules.collections.kits, ...rules.collections.backgrounds].flatMap((option) => String(option.data?.items ?? '').split(',').map((part) => part.trim().split('*')[0])).filter(Boolean);
    expect(items.filter((id) => !known.has(id))).toEqual([]);
    const spells = new Set(rules.collections.spells.map((spell) => spell.id));
    const given = [...rules.collections.species, ...rules.collections.lineages].flatMap((option) => (option.data?.spells as [number, string][] | undefined) ?? []);
    expect(given.filter(([, id]) => !spells.has(id))).toEqual([]);
  });

  it('has enough spells to choose from', async () => {
    const rules = await load();
    const short: string[] = [];
    for (const { id } of rules.collections.classes)
      for (const level of [1, 2, 3, 5, 9, 11, 17, 20])
        for (const step of rules.steps({ class: [id], level, abilities: { str: 14, dex: 14, con: 14, int: 14, wis: 14, cha: 14 } }))
          for (const field of step.fields) if (field.kind === 'pick' && field.collection === 'spells' && field.id !== 'spells' && field.options.length < field.max) short.push(`${id} ${level} ${field.id}`);
          else if (field.kind === 'pick' && field.id === 'spells' && id !== 'wizard' && field.options.length < field.max) short.push(`${id} ${level} spells`);
    expect(short).toEqual([]);
  });

  it('makes every class at every level', async () => {
    const rules = await load();
    for (const { id } of rules.collections.classes) {
      for (let level = 1; level <= 20; level++) {
        const choices = rules.quickBuild(picker(level * 31), { class: [id], level });
        expect(errors(rules, choices), `${id} ${level}`).toEqual([]);
        const sheet = rules.derive(choices);
        expect(sheet.level).toBe(level);
        for (const feature of sheet.features) expect(feature.text.trim(), `${id} ${level}: ${feature.name}`).not.toBe('');
      }
    }
  }, 60_000);
});

describe('fifth edition, 2024', () => {
  const load = () => loadRuleset('dnd5e-2024');

  it('works out a fighter as the book does', async () => {
    const rules = await load();
    // 17 Strength, 14 Constitution, chain mail, d10.
    expect(vital(rules, FIGHTER, 'hp')).toBe(12);
    expect(stat(rules, FIGHTER, 'ac')).toBe('16');
    expect(attack(rules, FIGHTER, 'greatsword')).toBe('1d20+5 2d6+3');
    expect(rules.derive(FIGHTER).attacks.find((entry) => entry.id === 'greatsword')?.damage?.dice[0].minimum).toBe(3);
    expect(rules.derive(FIGHTER).attacks.find((entry) => entry.id === 'greatsword')?.text).toContain('Graze');
    const defended = { ...FIGHTER, style: ['defense'], armor: ['shield'] };
    expect(stat(rules, defended, 'ac')).toBe('19');
    // Level 5: +3 to be proficient, two attacks, and the feat of level 4 brings Strength to 19.
    const five = { ...FIGHTER, level: 5, subclass: ['champion'], 'feat-4': ['ability-score-improvement'], 'boost-feat-4': ['str', 'str'] };
    expect(vital(rules, five, 'hp')).toBe(12 + 4 * 8);
    expect(attack(rules, five, 'greatsword')).toBe('1d20+7 2d6+4');
    expect(stat(rules, five, 'attacks')).toBe('2');
    expect(rules.derive(five).attacks[0].attack?.critical).toBe(19);
  });

  it('counts spell slots and what a caster can do with them', async () => {
    const rules = await load();
    const wizard = rules.quickBuild(picker(3), { class: ['wizard'], level: 5, background: ['sage'], boosts: ['int', 'int', 'con'] });
    const sheet = rules.derive(wizard);
    expect(sheet.vitals.filter((entry) => entry.id.startsWith('slots')).map((entry) => entry.max)).toEqual([4, 3, 2]);
    // 15 + 2 from the past + 2 at level 4 = 19: 8 + 3 + 4.
    expect(stat(rules, wizard, 'spell-dc')).toBe('15');
    const mine = { ...wizard, spells: ['fireball', 'magic-missile', 'shield'], spellbook: ['fireball', 'magic-missile', 'shield'] };
    const third = rules.derive(mine).powers.find((group) => group.label === 'Level 3');
    expect(third?.ids).toEqual(['fireball']);
    expect(third?.rolls?.fireball.map((roll) => roll.notation)).toEqual(['8d6']);
    const warlock = rules.quickBuild(picker(3), { class: ['warlock'], level: 11 });
    const pact = rules.derive(warlock).vitals.find((entry) => entry.id === 'pact');
    expect([pact?.max, pact?.label, pact?.recovers]).toEqual([3, 'Pact slots (level 5)', 'rest']);
    expect(rules.derive(warlock).powers.some((group) => group.label === 'Level 6')).toBe(true);
  });

  it('asks only what fits', async () => {
    const rules = await load();
    const fields = (choices: Choices) => rules.steps(choices).flatMap((step) => step.fields);
    expect(fields({}).some((field) => field.id === 'spells')).toBe(false);
    expect(fields({ class: ['fighter'], level: 2 }).some((field) => field.id === 'subclass')).toBe(false);
    const subclasses = fields({ class: ['fighter'], level: 3 }).find((field) => field.id === 'subclass');
    expect(subclasses?.kind === 'pick' && subclasses.options).toEqual(['champion']);
    const lineage = fields({ class: ['fighter'], species: ['elf'] }).find((field) => field.id === 'lineage');
    expect(lineage?.kind === 'pick' && lineage.options).toEqual(['elf-drow', 'elf-high-elf', 'elf-wood-elf']);
    // A pact that is not there yet hides what builds on it.
    const secrets = (invocations: string[]) => {
      const field = fields({ class: ['warlock'], level: 5, invocations }).find((entry) => entry.id === 'invocations');
      return field?.kind === 'pick' ? field.options : [];
    };
    expect(secrets([])).not.toContain('thirsting-blade');
    expect(secrets(['pact-of-the-blade'])).toContain('thirsting-blade');
    // Three points, at most two of them in one place.
    const problems = errors(rules, { ...FIGHTER, boosts: ['str', 'str', 'str'] });
    expect(problems.some((problem) => problem.fieldId === 'boosts')).toBe(true);
  });

  it('gives back Hit Points for Hit Dice', async () => {
    const rules = await load();
    const move = rules.derive(FIGHTER).restMoves?.short.moves[0];
    expect(move?.cost).toEqual({ vital: 'hit-dice', amount: 1 });
    expect(typeof move?.gives[0].amount === 'object' && move.gives[0].amount.notation).toBe('1d10+2');
  });

  it('reads the dice', async () => {
    const rules = await load();
    const swing = d20Roll('dnd5e-2024', 'attack', 'Swing', [{ label: 'Strength', value: 3 }], { target: { label: 'AC', value: 25 } });
    expect(rules.interpret(swing, [die(20)]).tone).toBe('critical');
    expect(rules.interpret({ ...swing, target: { label: 'AC', value: 2 } }, [die(1)]).tone).toBe('fumble');
    expect(rules.interpret({ ...swing, critical: 19 }, [die(19)]).tone).toBe('critical');
    const death = d20Roll('dnd5e-2024', 'death-save', 'Death save', []);
    expect(rules.interpret(death, [die(1)]).effects).toEqual([{ resource: 'death-failures', amount: 2, who: 'roller' }]);
    expect(rules.interpret(death, [die(20)]).effects).toEqual([{ resource: 'hp', amount: 1, who: 'roller' }]);
    // Advantage never adds up, and one of each cancels out.
    const better = rules.withEdge(swing, 3);
    expect(better.notation).toBe('2d20kh1+3');
    expect(rules.withEdge(better, -1).notation).toBe('1d20+3');
  });

  it('takes resistance and temporary Hit Points into account', async () => {
    const rules = await load();
    const target = { vitals: { hp: 20, 'temp-hp': 4 }, max: { hp: 20, 'temp-hp': 200 }, stats: { resistances: 'Cold, Fire' } };
    expect(rules.takeDamage(target, { amount: 15, type: 'fire' }).changes).toEqual([{ vital: 'temp-hp', delta: -4 }, { vital: 'hp', delta: -3 }]);
    expect(rules.takeDamage(target, { amount: 60, type: 'slashing' }).down).toBe(true);
  });

  it('has monsters that can fight', async () => {
    const rules = await load();
    const monster = (id: string) => rules.entities.find((entity) => entity.id === id)!;
    const goblin = monster('goblin-warrior');
    expect(goblin.vitals[0].max).toBe(10);
    expect(goblin.actions.find((action) => action.name === 'Scimitar')?.damage?.[0].notation).toBe('1d6+2');
    const dragon = monster('adult-red-dragon');
    expect(dragon.actions.some((action) => action.kind === 'legendary')).toBe(true);
    expect(dragon.actions.find((action) => /Fire Breath/.test(action.name))?.save?.target).toBe(21);
    expect(rules.encounter?.([{ level: 1 }, { level: 1 }, { level: 1 }, { level: 1 }], [goblin, goblin, goblin, goblin]).label).toBe('Easy');
  });
});

describe('fifth edition, 2014', () => {
  const load = () => loadRuleset('dnd5e-2014');

  it('lets the people decide about abilities', async () => {
    const rules = await load();
    const dwarf: Choices = { class: ['cleric'], level: 1, species: ['dwarf'], lineage: ['dwarf-hill-dwarf'], background: ['acolyte'], abilities: { str: 14, dex: 8, con: 13, int: 10, wis: 15, cha: 12 }, subclass: ['life-domain'], kit: ['cleric-b'] };
    const sheet = rules.derive(dwarf);
    expect(sheet.traits.map((trait) => trait.score)).toEqual([14, 8, 15, 10, 16, 12]);
    // 8 + 2 for Constitution + 1 for the hill dwarf. Chain mail and shield, which the life domain allows.
    expect(vital(rules, dwarf, 'hp')).toBe(11);
    expect(stat(rules, dwarf, 'ac')).toBe('18');
    expect(stat(rules, dwarf, 'spell-dc')).toBe('13');
    // Wisdom +3 and level 1: four prepared spells, and two more from the domain.
    const field = rules.steps(dwarf).flatMap((step) => step.fields).find((entry) => entry.id === 'spells');
    expect(field?.kind === 'pick' && field.max).toBe(4);
    expect(sheet.powers.find((group) => group.label === 'Level 1')?.ids).toEqual(['bless', 'cure-wounds']);
    const elf: Choices = { class: ['wizard'], species: ['half-elf'], boosts: ['int', 'con'], abilities: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 } };
    expect(rules.derive(elf).traits.map((trait) => trait.score)).toEqual([8, 14, 14, 16, 12, 12]);
  });

  it('counts the attacks of a fighter and the dice of a breath', async () => {
    const rules = await load();
    const fighter = (level: number): Choices => ({ class: ['fighter'], level, species: ['dragonborn'], lineage: ['dragonborn-green'], subclass: ['champion'], abilities: { str: 15, dex: 14, con: 13, int: 8, wis: 10, cha: 12 }, kit: ['fighter-b'], style: ['great-weapon-fighting'] });
    expect([1, 5, 11, 20].map((level) => stat(rules, fighter(level), 'attacks'))).toEqual([undefined, '2', '3', '4']);
    expect(attack(rules, fighter(1), 'greatsword')).toBe('1d20+5 2d6+3');
    const breath = (level: number) => rules.derive(fighter(level)).features.find((feature) => feature.id === 'dragonborn-breath-weapon');
    expect([1, 6, 11, 16].map((level) => breath(level)?.roll?.notation)).toEqual(['2d6', '3d6', '4d6', '5d6']);
    expect(breath(1)?.text).toContain('Constitution save, DC 11');
    expect(stat(rules, fighter(1), 'resistances')).toBe('Poison');
  });

  it('gives half of the Hit Dice back after a night', async () => {
    const rules = await load();
    const move = rules.derive({ class: ['rogue'], level: 7 }).restMoves?.long.moves[0];
    expect(move?.gives).toEqual([{ vital: 'hit-dice', amount: 3 }]);
  });

  it('keeps the secrets of a bard inside the number of known spells', async () => {
    const rules = await load();
    const max = (level: number, id: string) => {
      const field = rules.steps({ class: ['bard'], level, subclass: ['college-of-lore'] }).flatMap((step) => step.fields).find((entry) => entry.id === id);
      return field?.kind === 'pick' ? field.max : 0;
    };
    expect([max(9, 'spells'), max(9, 'secrets'), max(10, 'spells'), max(10, 'secrets')]).toEqual([12, 2, 12, 4]);
  });
});
