import { describe, expect, it } from 'vitest';
import { loadRuleset } from '..';
import type { Choices } from '../types';
import { plainLooks, readAttacks } from './foes';
import { damage, interpret, saveRoll, withEdge } from './rolls';

const rules = await loadRuleset('cairn');
const zero = () => 0;
const die = (value: number, sides = 20) => [{ value, sides, role: 'main' }];

describe('Cairn', () => {
  it('has the whole game', () => {
    expect(rules.collections.spells).toHaveLength(100);
    expect(rules.entities.length).toBeGreaterThanOrEqual(148);
    expect(new Set(rules.collections.spells.map((spell) => spell.facets.group)).size).toBe(6);
    expect(rules.needsPack).toBeUndefined();
    expect(plainLooks()).toEqual([]);
    for (const foe of rules.entities) expect(foe.summary.length, foe.id).toBeGreaterThan(10);
  });

  it('every item of a gear set exists', () => {
    const gear = new Set(rules.collections.gear.map((item) => item.id));
    for (const pack of rules.collections.packages) for (const id of pack.data!.items as string[]) expect(gear.has(id), `${pack.id}: ${id}`).toBe(true);
    for (const table of rules.tables ?? []) for (const { ref } of table.rows) if (ref) expect(rules.collections[ref.collection].some((option) => option.id === ref.id), `${table.id}: ${ref.id}`).toBe(true);
  });

  it('a save works with the ability or less', () => {
    const roll = saveRoll('Climb', 'DEX', 12);
    expect(interpret(roll, die(12)).tone).toBe('success');
    expect(interpret(roll, die(13)).tone).toBe('failure');
    expect(interpret(saveRoll('Climb', 'DEX', 18), die(20)).tone).toBe('fumble');
    expect(interpret(saveRoll('Climb', 'DEX', 0), die(1)).tone).toBe('critical');
  });

  it('a good position rolls a d12, a bad one a d4, and saves stay as they are', () => {
    expect(withEdge(damage('Sword', [8]), 1).notation).toBe('1d12');
    expect(withEdge(damage('Claws', [6, 6]), -1).notation).toBe('1d4');
    expect(withEdge(saveRoll('Climb', 'DEX', 12), 1).notation).toBe('1d20');
  });

  it('only the highest of several damage dice counts', () => {
    const roll = damage('Sword and dagger', [8, 6]);
    expect(interpret(roll, [{ sides: 8, value: 3, role: 'damage' }, { sides: 6, value: 5, role: 'damage' }]).total).toBe(5);
    expect(readAttacks('claws (d6+d6) or tail spike (d8, blast), detachment')).toEqual([
      { name: 'Claws', dice: [6, 6], notes: [] },
      { name: 'Tail spike', dice: [8], notes: ['blast'] },
    ]);
  });

  it('a hit goes through Armor, HP and STR', () => {
    const target = { vitals: { hp: 4, str: 10 }, max: { hp: 4, str: 10 }, stats: { armor: '2' } };
    expect(rules.takeDamage(target, { amount: 2 }).changes).toEqual([]);
    expect(rules.takeDamage(target, { amount: 5 }).changes).toEqual([{ vital: 'hp', delta: -3 }]);
    const exact = rules.takeDamage(target, { amount: 6 });
    expect(exact.changes).toEqual([{ vital: 'hp', delta: -4 }]);
    expect(exact.detail).toContain('number 4');
    const deep = rules.takeDamage(target, { amount: 9 });
    expect(deep.changes).toEqual([{ vital: 'hp', delta: -4 }, { vital: 'str', delta: -3 }]);
    expect(deep.detail).toContain('7 or less');
    expect(deep.down).toBe(false);
    expect(rules.takeDamage(target, { amount: 40 }).down).toBe(true);
  });

  it('counts armor, slots and gold', () => {
    const knight: Choices = rules.quickBuild(zero, { package: ['knight'], gold: 10, hp: 5, bought: ['chalk', 'soap', 'twine'] });
    const sheet = rules.derive(knight);
    const stat = (id: string) => sheet.stats.find((entry) => entry.id === id)?.value;
    expect(stat('armor')).toBe('3');
    // Sword 2, chainmail 2, helmet, manacles, rations, torch 1 each, and five small things in two slots.
    expect(stat('slots')).toBe('10 of 10');
    expect(stat('gold')).toBe('7');
    expect(sheet.vitals.find((vital) => vital.id === 'hp')?.start).toBe(0);
    expect(rules.check({ ...knight, bought: ['plate'] }).some((problem) => problem.message.includes('gold short'))).toBe(true);
    expect(rules.check({ ...knight, bought: ['chalk', 'ladder-10-ft'] }).some((problem) => problem.message.includes('slots'))).toBe(true);
  });

  it('two weapons are one attack, and the ranger has a dog', () => {
    const thief = rules.derive(rules.quickBuild(zero, { package: ['thief'] }));
    expect(thief.attacks.map((attack) => attack.id)).toContain('two-weapons');
    expect(thief.attacks.find((attack) => attack.id === 'two-weapons')?.damage?.notation).toBe('2d6kh1');
    const ranger = rules.derive(rules.quickBuild(zero, { package: ['ranger'] }));
    expect(ranger.companions?.[0].name).toBe('Bloodhound');
    const elf = rules.derive(rules.quickBuild(zero, { package: ['elf'] }));
    expect(['charm', 'detect-magic']).toContain(elf.powers[0].ids[0]);
  });
});
