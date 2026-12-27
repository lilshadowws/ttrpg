import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { RollResult } from '@/core/dice';
import type { Character } from '@/core/types/character';
import { loadRuleset } from '@/rules';
import type { Ruleset } from '@/rules/types';
import { characterToCombatant } from './combatant';
import { writeStl } from './figure/exports';
import { readyHeroes } from './heroes';
import { toCharacter } from './model';
import { paginate, pieces } from './print/paginate';
import { effectsOn, mergeSheet, vitalNow } from './sheet/state';

const GAMES = ['dnd5e-2024', 'dnd5e-2014', 'daggerheart', 'twilight-sword', 'cairn', 'basic-fantasy', 'dungeon-world', 'freeform'];
const rules: Record<string, Ruleset> = {};
const heroOf = (gameId: string): Character => toCharacter(readyHeroes(rules[gameId]!)[0]!.draft, rules[gameId]!);

beforeAll(async () => {
  for (const id of GAMES) rules[id] = await loadRuleset(id);
});

describe('the sheet', () => {
  it('starts with the values of the game and keeps them inside their limits', () => {
    const hero = heroOf('twilight-sword');
    const sheet = rules['twilight-sword']!.derive(hero.choices);
    const hearts = sheet.vitals.find((vital) => vital.id === 'hearts')!;
    expect(vitalNow(hero, hearts)).toBe(hearts.max);
    expect(vitalNow({ ...hero, sheet: mergeSheet(hero.sheet, { vitals: { hearts: 999 } }) }, hearts)).toBe(hearts.max);
    expect(vitalNow({ ...hero, sheet: mergeSheet(hero.sheet, { vitals: { hearts: -3 } }) }, hearts)).toBe(0);
  });

  it('merges maps and replaces lists', () => {
    const { sheet } = heroOf('daggerheart');
    const next = mergeSheet({ ...sheet, vitals: { hp: 2, stress: 1 }, conditions: [{ id: 'hidden' }] }, { vitals: { hp: 3 }, conditions: [] });
    expect(next.vitals).toEqual({ hp: 3, stress: 1 });
    expect(next.conditions).toEqual([]);
  });

  it('applies what a roll does to the roller and leaves the rest alone', () => {
    const hero = heroOf('daggerheart');
    const sheet = rules.daggerheart!.derive(hero.choices);
    const start = vitalNow(hero, sheet.vitals.find((vital) => vital.id === 'hope')!);
    const result = { outcome: { effects: [{ resource: 'hope', delta: 1, on: 'actor' }, { resource: 'fear', delta: 1, on: 'gm' }] } } as unknown as RollResult;
    const { vitals, notes } = effectsOn(hero, sheet, result);
    expect(vitals).toEqual({ hope: start + 1 });
    expect(notes).toHaveLength(1);
  });
});

describe('a hero on the board', () => {
  it.each(GAMES)('has health, speed, size and attacks with something to roll in %s', (gameId) => {
    const hero = heroOf(gameId);
    const fighter = characterToCombatant(hero, rules[gameId]!);
    expect(fighter.hp?.max).toBeGreaterThan(0);
    expect(fighter.hp?.left).toBe(fighter.hp?.max);
    // In these games there is no number to beat. Armor comes off the damage instead.
    if (gameId === 'cairn' || gameId === 'dungeon-world') expect(fighter.defence).toBeUndefined();
    else expect(fighter.defence?.value).toBeGreaterThan(0);
    expect(fighter.speedFeet).toBeGreaterThan(0);
    expect(fighter.attacks.every((attack) => attack.attack || attack.damage)).toBe(true);
    // It travels to other devices as plain data.
    expect(JSON.parse(JSON.stringify(fighter))).toEqual(fighter);
  });

  it('counts marks the other way round', () => {
    const hero = heroOf('daggerheart');
    const hurt = { ...hero, sheet: mergeSheet(hero.sheet, { vitals: { hp: 2 } }) };
    const { hp, thresholds } = characterToCombatant(hurt, rules.daggerheart!);
    expect(hp).toMatchObject({ marks: true, value: 2, left: hp!.max - 2 });
    expect(thresholds!.severe).toBeGreaterThan(thresholds!.major);
  });
});

describe('printing', () => {
  const block = (key: string, height: number, withNext = false) => ({ key, height, withNext });

  it('fills columns, then pages', () => {
    const pages = paginate([block('a', 40), block('b', 40), block('c', 40), block('d', 40), block('e', 90)], { first: 80, rest: 100, columns: 2, gap: 0 });
    expect(pages).toEqual([[['a', 'b'], ['c', 'd']], [['e']]]);
  });

  it('never leaves a heading alone at the foot of a column', () => {
    const pages = paginate([block('a', 70), block('title', 10, true), block('text', 30)], { first: 100, rest: 100, columns: 2, gap: 0 });
    expect(pages).toEqual([[['a'], ['title', 'text']]]);
  });

  it('loses nothing when a block is taller than a page', () => {
    const pages = paginate([block('a', 500), block('b', 10)], { first: 100, rest: 100, columns: 1, gap: 0 });
    expect(pages.flat(2)).toEqual(['a', 'b']);
  });

  it('cuts a text between paragraphs and keeps lists and tables whole', () => {
    expect(pieces('One.\nStill one.\n\nTwo:\n- a\n- b\n\n| a | b |\n|---|---|\n| 1 | 2 |')).toEqual(['One.\nStill one.', 'Two:\n- a\n- b', '| a | b |\n|---|---|\n| 1 | 2 |']);
  });
});

describe('the file for a 3D printer', () => {
  it('has one record for every triangle, with Z up', () => {
    const triangle = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 2, 0]);
    const file = new DataView(writeStl([triangle], 'Müller'));
    expect(file.byteLength).toBe(84 + 50);
    expect(file.getUint32(80, true)).toBe(1);
    const at = (i: number) => new Vector3(file.getFloat32(84 + i * 12, true), file.getFloat32(88 + i * 12, true), file.getFloat32(92 + i * 12, true));
    // The top of the triangle, 2 along Y in the app, is 2 along Z in the file.
    expect(at(3).toArray()).toEqual([0, 0, 2]);
    // The side that looks at the viewer still does.
    expect(at(0).toArray().map(Math.round)).toEqual([0, -1, 0]);
  });
});
