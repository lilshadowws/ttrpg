import { describe, expect, it } from 'vitest';
import { seeded } from '@/core/random';
import { GAMES, loadRuleset, referenceOf, withPacks } from '..';
import type { RuleOption } from '../types';
import type { Sourced } from './references';

const option = (rest: Partial<RuleOption>): RuleOption => ({ id: 'test-blade', name: 'Test Blade', summary: 'A sword.', source: 'mine', tags: [], facets: {}, ...rest });

describe('source notes', () => {
  it.each(GAMES.map(({ id }) => id))('everything in %s says which book it is from, or that it is ours', async (gameId) => {
    const rules = await loadRuleset(gameId);
    const lists: [string, Sourced[]][] = [
      ...Object.entries(rules.collections), ['entities', rules.entities], ['environments', rules.environments], ['conditions', rules.conditions], ['tables', rules.tables ?? []], ['adventures', rules.adventures ?? []],
    ];
    for (const [collection, items] of lists) {
      for (const item of items) {
        const note = referenceOf(rules, collection, item);
        const where = `${collection}/${item.id}`;
        expect(note.kind, where).not.toBe('pack');
        expect(note.line, where).not.toMatch(/undefined|Unknown/);
        if (note.kind === 'book' || note.kind === 'retold') {
          expect(note.publisher, where).toBeTruthy();
          // Nobody has looked into the printed books, so nobody may claim a page.
          expect(note.page, where).toBeUndefined();
          expect(note.note, where).toContain('page is not confirmed');
        }
      }
    }
    // Entries that are named one by one have to be there.
    for (const key of Object.keys(rules.references?.items ?? {})) {
      const [collection, id] = key.split('/');
      const list = lists.find(([name]) => name === collection)?.[1] ?? [];
      expect(list.some((item) => item.id === id), key).toBe(true);
    }
  });

  it.each(GAMES.map(({ id }) => id))('every feature on a sheet in %s has one', async (gameId) => {
    const rules = await loadRuleset(gameId);
    const random = seeded(7);
    for (let level = 1; level <= 10; level++) {
      for (const feature of rules.derive(rules.quickBuild((n) => Math.floor(random() * n), { level })).features) expect(feature.reference?.line, `${feature.id} ${feature.name}`).toBeTruthy();
    }
  });

  it('never credits our own things to a book', async () => {
    const rules = await loadRuleset('twilight-sword');
    for (const collection of ['feats', 'spells', 'weapons', 'items']) for (const item of rules.collections[collection]) expect(referenceOf(rules, collection, item).kind, item.id).toBe('original');
    for (const foe of rules.entities) expect(referenceOf(rules, 'entities', foe).kind, foe.id).toBe('original');
  });

  it('shows the book and the chapter in one line', async () => {
    const rules = await loadRuleset('dnd5e-2024');
    const fireball = rules.collections.spells.find(({ id }) => id === 'fireball')!;
    expect(referenceOf(rules, 'spells', fireball)).toMatchObject({ kind: 'book', line: 'Player’s Handbook (2024), Chapter 7: Spells', from: 'System Reference Document 5.2.1' });
  });

  it('takes the page from a pack of somebody who has the book', async () => {
    const pack = { format: 'tabletop-content-pack' as const, version: 1 as const, id: 'mine', name: 'From my shelf', gameId: 'twilight-sword', entities: [], collections: { weapons: [option({ printed: { book: 'core', page: 12 } }), option({ id: 'plain' })] } };
    const rules = withPacks(await loadRuleset('twilight-sword'), [pack]);
    const get = (id: string) => referenceOf(rules, 'weapons', rules.collections.weapons.find((item) => item.id === id)!);
    expect(get('test-blade').line).toBe('Twilight Sword Core Rulebook, page 12');
    expect(get('plain')).toMatchObject({ kind: 'pack', line: 'From my shelf' });
  });
});
