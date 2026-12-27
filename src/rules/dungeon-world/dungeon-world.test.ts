import { describe, expect, it } from 'vitest';
import { loadRuleset } from '..';
import { plainLooks, unknownLooks } from './foes';
import { ALWAYS, PLAIN } from './people';
import { damageRoll, interpret, moveRoll, withEdge } from './rolls';

const rules = await loadRuleset('dungeon-world');
const zero = () => 0;
const two = (a: number, b: number) => [a, b].map((value) => ({ value, sides: 6, role: 'main' }));
const hero = (id: string) => rules.adventures![0].heroes.find((entry) => entry.id === id)!.choices;

describe('Dungeon World', () => {
  it('has the whole game', () => {
    expect(rules.collections.classes).toHaveLength(8);
    expect(rules.collections.spells).toHaveLength(63);
    expect(rules.entities.length).toBeGreaterThan(100);
    expect(plainLooks()).toEqual([]);
    expect(unknownLooks()).toEqual([]);
    for (const plain of PLAIN) expect(plain.advanced.length, plain.id).toBeGreaterThan(15);
  });

  it('leaves out what is under another licence', () => {
    const names = new Set(rules.entities.map(({ id }) => id));
    for (const id of ['aboleth', 'ankheg', 'choker', 'owlbear', 'purple-worm', 'roper', 'tarrasque', 'treant']) expect(names.has(id), id).toBe(false);
  });

  it('every set and every move points to something', () => {
    const gear = new Set(rules.collections.gear.map(({ id }) => id));
    for (const set of rules.collections.sets) for (const id of set.data!.items as string[]) expect(gear.has(id), `${set.id}: ${id}`).toBe(true);
    for (const [cls, list] of Object.entries(ALWAYS)) for (const id of list) expect(gear.has(id), `${cls}: ${id}`).toBe(true);
    for (const plain of PLAIN) {
      const known = new Set([...plain.moves, ...plain.advanced].map(({ id }) => id));
      for (const move of plain.advanced) for (const need of [move.replaces, move.requires]) if (need) expect(known.has(need), `${plain.id} ${move.id}: ${need}`).toBe(true);
    }
  });

  it('knows the three results', () => {
    const roll = moveRoll('Jump', [{ label: 'DEX', value: 1 }]);
    expect(interpret(roll, two(5, 4)).tone).toBe('success');
    expect(interpret(roll, two(3, 3)).tone).toBe('mixed');
    const miss = interpret(roll, two(2, 3));
    expect(miss.tone).toBe('failure');
    expect(miss.effects).toEqual([{ resource: 'xp', amount: 1, who: 'roller' }]);
    expect(withEdge(roll, 1).notation).toBe('2d6+2');
    expect(interpret(moveRoll('Last breath', [], 'last-breath'), two(3, 5)).title).toContain('bargain');
  });

  it('reads the damage of monsters', () => {
    expect(damageRoll('Bite', 'b[2d12]+9').notation).toBe('2d12kh1+9');
    expect(damageRoll('Ray', 'w[2d8–2]').notation).toBe('2d8kl1-2');
    expect(damageRoll('Axe', 'd6').notation).toBe('1d6');
  });

  it('works out a fighter and a thief', () => {
    const bruna = rules.derive(hero('bruna'));
    const stat = (id: string) => bruna.stats.find((entry) => entry.id === id)?.value;
    expect(bruna.vitals[0].max).toBe(25);
    expect(stat('armor')).toBe('3');
    expect(stat('load')).toBe('8 of 14');
    expect(bruna.attacks[0].name).toBe('Ancient hammer');
    expect(bruna.attacks[0].damage!.notation).toBe('1d10+1');
    const pip = rules.derive(hero('pip'));
    expect(pip.attacks.find(({ id }) => id === 'rapier')!.attack!.modifier).toBe(2);
    expect(pip.attacks.find(({ id }) => id === 'throwing-dagger')!.damage!.notation).toBe('1d8+2');
    expect(pip.features.find(({ id }) => id === 'uses-oil-of-tagit')?.uses?.max).toBe(3);
  });

  it('counts spells by their levels', () => {
    const ithiel = hero('ithiel');
    expect(rules.check(ithiel)).toEqual([]);
    expect(rules.check({ ...ithiel, prepared: ['wizard-magic-missile', 'wizard-invisibility', 'wizard-charm-person'] }).some(({ message }) => message.includes('3 levels together'))).toBe(true);
    expect(rules.derive(ithiel).powers.find(({ label }) => label === 'Cantrips')?.ids).toContain('wizard-detect-magic');
  });

  it('new moves take the place of old ones', () => {
    const fighter = rules.quickBuild(zero, { class: ['fighter'], race: ['human'], level: 7, moves: ['fighter-merciless', 'fighter-iron-hide', 'fighter-heirloom', 'fighter-armor-mastery'], 'moves-high': ['fighter-bloodthirsty', 'fighter-steel-hide'] });
    expect(rules.check(fighter)).toEqual([]);
    const sheet = rules.derive(fighter);
    const names = sheet.features.map(({ id }) => id);
    expect(names).toContain('fighter-steel-hide');
    expect(names).not.toContain('fighter-iron-hide');
    expect(sheet.attacks[0].damage!.dice.map(({ sides }) => sides)).toEqual([10, 8]);
    expect(rules.check({ ...fighter, moves: ['fighter-merciless', 'fighter-interrogator', 'fighter-heirloom', 'fighter-armor-mastery'] }).length).toBeGreaterThan(0);
  });

  it('armor comes off every hit', () => {
    const target = { vitals: { hp: 10 }, max: { hp: 10 }, stats: { armor: '2' } };
    expect(rules.takeDamage(target, { amount: 2 }).changes).toEqual([]);
    expect(rules.takeDamage(target, { amount: 7 }).changes).toEqual([{ vital: 'hp', delta: -5 }]);
    expect(rules.takeDamage(target, { amount: 30 }).down).toBe(true);
  });
});
