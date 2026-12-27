import { describe, expect, it } from 'vitest';
import { loadRuleset } from '@/rules';
import { squareFrom } from '../model/areas';
import { areaOfText, deedsOfSheet, saveSpec } from './deeds';
import type { SessionState } from '@/core/session';
import type { Token } from '../model/types';

describe('spells on the board', () => {
  it('reads shapes in the words of every game', () => {
    expect(areaOfText('filling a 20 ft radius sphere')).toMatchObject({ shape: 'circle', cells: 4 });
    expect(areaOfText('Each creature in a 15-foot cube')).toMatchObject({ shape: 'square', cells: 3 });
    expect(areaOfText('a 60-foot Cone')).toMatchObject({ shape: 'cone', cells: 12, anchored: true });
  });

  it('knows who saves against a wizard’s spells, and what they cost', async () => {
    for (const id of ['dnd5e-2024', 'dnd5e-2014'] as const) {
      const ruleset = await loadRuleset(id);
      let found = 0;
      for (let i = 0; i < 60 && found < 3; i++) {
        const sheet = ruleset.derive(ruleset.quickBuild((n) => (i * 7 + 3) % n, { class: 'wizard' }));
        for (const deed of deedsOfSheet(sheet, ruleset)) {
          if (deed.id === 'spells/thunderwave' || deed.name === 'Thunderwave') {
            expect(deed.save).toMatchObject({ trait: 'con', half: true });
            expect(deed.area).toMatchObject({ shape: 'square', cells: 3, anchored: true });
            expect(deed.level).toBe(1);
            found++;
          }
        }
      }
    }
  });

  it('takes the number to reach from the creature in Basic Fantasy', async () => {
    const ruleset = await loadRuleset('basic-fantasy');
    const entity = ruleset.entities.find((one) => one.stats.some((stat) => stat.id === 'saves' && stat.detail?.includes('Spells ')))!;
    const token = { id: 't', name: entity.name, entityId: entity.id, stats: { vitals: [] } } as unknown as Token;
    const spec = saveSpec({ gameId: 'basic-fantasy', slices: { characters: {} } } as unknown as SessionState, token, { trait: 'spells', target: 0 }, ruleset);
    expect(spec?.target?.value).toBeGreaterThan(1);
    expect(entity.stats.find((stat) => stat.id === 'saves')?.detail).toContain(`Spells ${spec?.target?.value}`);
  });
});

describe('squares that start at a figure', () => {
  const from = { x: 5.5, z: 5.5, size: 1 };
  it('stay on whole cells and never cover their caster', () => {
    for (const size of [1, 2, 3, 4])
      for (let turn = 0; turn < 16; turn++) {
        const at = squareFrom(from, size, { x: 5.5 + 4 * Math.sin((turn * Math.PI) / 8), z: 5.5 + 4 * Math.cos((turn * Math.PI) / 8) });
        expect(Number.isInteger(at.x - size / 2) && Number.isInteger(at.z - size / 2)).toBe(true);
        expect(Math.max(Math.abs(at.x - 5.5), Math.abs(at.z - 5.5))).toBe((size + 1) / 2);
      }
  });
});
