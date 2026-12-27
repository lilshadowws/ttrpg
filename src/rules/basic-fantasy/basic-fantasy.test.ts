import { describe, expect, it } from 'vitest';
import { loadRuleset } from '..';
import { plainLooks, unknownLooks } from './foes';
import { abilityTarget, attackRoll, bonusOf, interpret, percentRoll, saveRoll, withEdge } from './rolls';
import { MEETINGS } from './tables';

const rules = await loadRuleset('basic-fantasy');
const zero = () => 0;
const die = (value: number, sides = 20) => [{ value, sides, role: 'main' }];
const hero = (id: string) => rules.adventures![0].heroes.find((entry) => entry.id === id)!.choices;

describe('Basic Fantasy', () => {
  it('has the whole game', () => {
    expect(rules.collections.spells).toHaveLength(105);
    expect(rules.collections.weapons).toHaveLength(20);
    expect(rules.entities.length).toBeGreaterThan(245);
    expect(plainLooks()).toEqual([]);
    for (const foe of rules.entities) expect(foe.summary.length, foe.id).toBeGreaterThan(5);
    expect(unknownLooks()).toEqual([]);
  });

  it('every kit and every meeting exists', () => {
    const known = new Set(['weapons', 'armor', 'gear'].flatMap((name) => rules.collections[name].map(({ id }) => id)));
    for (const kit of rules.collections.kits) for (const id of kit.data!.items as string[]) if (id) expect(known.has(id), `${kit.id}: ${id}`).toBe(true);
    const foes = new Set(rules.entities.map(({ id }) => id));
    for (const list of Object.values(MEETINGS)) for (const entry of list.split(', ')) expect(foes.has(entry.split(' ')[1]), entry).toBe(true);
  });

  it('knows bonuses and targets', () => {
    expect([3, 4, 8, 9, 12, 13, 16, 18].map(bonusOf)).toEqual([-3, -2, -1, 0, 0, 1, 2, 3]);
    expect([1, 2, 3, 4, 19, 20].map(abilityTarget)).toEqual([17, 16, 16, 15, 8, 7]);
  });

  it('reads the dice', () => {
    const sword = { ...attackRoll('Sword', [{ label: 'STR', value: 2 }]), target: { label: 'Armor Class', value: 15 } };
    expect(interpret(sword, die(13)).tone).toBe('success');
    expect(interpret(sword, die(12)).tone).toBe('failure');
    expect(interpret(sword, die(20)).tone).toBe('critical');
    expect(interpret(percentRoll('Hide', 25), die(25, 100)).tone).toBe('success');
    expect(interpret(percentRoll('Hide', 25), die(26, 100)).tone).toBe('failure');
    expect(interpret(saveRoll('Spells', 15), die(15)).tone).toBe('success');
    expect(withEdge(sword, 1).notation).toBe('1d20+4');
  });

  it('works out a fighter', () => {
    const sheet = rules.derive(hero('bruna'));
    const stat = (id: string) => sheet.stats.find((entry) => entry.id === id)?.value;
    expect(sheet.vitals[0].max).toBe(9); // d8 and CON 14
    expect(stat('ac')).toBe('17'); // chain mail 15, shield, DEX 13
    const sword = sheet.attacks.find(({ id }) => id === 'longsword-or-scimitar')!;
    expect(sword.attack!.modifier).toBe(3);
    expect(sword.damage!.notation).toBe('1d8+2');
    expect(stat('speed')).toMatch(/^[12]0 ft$/);
  });

  it('works out a halfling thief and a dwarf cleric', () => {
    const pip = rules.derive(hero('pip'));
    expect(pip.skills.find(({ id }) => id === 'open-locks')?.shown).toBe('25%');
    expect(pip.skills.find(({ id }) => id === 'save-death')?.shown).toBe('9+');
    expect(pip.attacks.find(({ id }) => id === 'sling')!.attack!.modifier).toBe(4);
    const josune = rules.derive(hero('josune'));
    expect(josune.vitals).toHaveLength(1); // no spells before level 2
    expect(josune.features.find(({ id }) => id === 'turn-undead')?.text).toContain('Skeleton 13');
  });

  it('gives elves two classes, and nobody else', () => {
    const elf = rules.quickBuild(zero, { race: ['elf'], class: ['fighter-magic-user'], level: 5 });
    expect(rules.check(elf)).toEqual([]);
    const sheet = rules.derive(elf);
    expect(sheet.vitals.map(({ id, max }) => [id, max]).slice(1)).toEqual([['slots-1', 2], ['slots-2', 2], ['slots-3', 1]]);
    expect(sheet.stats.find(({ id }) => id === 'attack')?.value).toBe('+4');
    expect(sheet.stats.find(({ id }) => id === 'xp')?.value).toBe('72,000 XP');
    expect(rules.check({ ...elf, race: ['human'] }).length).toBeGreaterThan(0);
    expect(rules.check({ ...elf, abilities: { str: 8, int: 12, wis: 10, dex: 10, con: 10, cha: 10 } }).some(({ message }) => message.includes('Strength 9'))).toBe(true);
  });

  it('takes money', () => {
    const own = { ...hero('bruna'), kit: ['own'], gold: 100, armor: ['plate-mail'] };
    expect(rules.check(own).some(({ message }) => message.includes('gold short'))).toBe(true);
  });
});
