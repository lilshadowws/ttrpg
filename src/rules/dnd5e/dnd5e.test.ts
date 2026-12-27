import { describe, expect, it } from 'vitest';
import { seeded } from '@/core/random';
import { loadRuleset } from '..';
import type { Choices, RolledDie, Ruleset } from '../types';
import { d20Roll } from './core';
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

describe('fifth edition, 2024', () => {
  const load = () => loadRuleset('dnd5e-2024');

  it('knows every feature that has numbers of its own', async () => {
    const rules = await load();
    const known = new Set(['classes', 'subclasses', 'species', 'lineages'].flatMap((collection) => rules.collections[collection].flatMap((option) => option.features ?? []).map((feature) => feature.id)));
    expect(Object.keys(EFFECTS_2024).filter((id) => !known.has(id))).toEqual([]);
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
