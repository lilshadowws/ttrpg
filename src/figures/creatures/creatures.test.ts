import { describe, expect, it } from 'vitest';
import { loadRuleset } from '@/rules';
import { GAMES } from '@/rules/games';
import type { ModelHint } from '@/rules/types';
import { sculpt } from '../sculpt';
import { shownHeight } from './builder';
import { personOf } from './people';
import { creatureRecipe, sculpted } from './recipe';

async function everyone() {
  const all = new Map<string, { id: string; hint: ModelHint }>();
  for (const game of GAMES) {
    const rules = await loadRuleset(game.id);
    for (const e of rules.entities) all.set(JSON.stringify(e.model), { id: e.id, hint: e.model });
  }
  return [...all.values()];
}

describe('creatures', () => {
  it('has a shape for every entity of every game', async () => {
    const entities = await everyone();
    expect(entities.length).toBeGreaterThan(300);
    for (const { id, hint } of entities) {
      if (hint.archetype === 'swarm') continue;
      if (!sculpted(hint.archetype)) {
        const { look } = personOf(hint, id);
        expect(Number.isFinite(look.heightCm), id).toBe(true);
        continue;
      }
      const { input, rest } = creatureRecipe(hint, id, 40, false);
      const bones = new Set(input.bones!.map((b) => b.name));
      expect(input.bones!.map((b) => b.name).filter((n, i, l) => l.indexOf(n) !== i), id).toEqual([]);
      for (const s of [...(input.shapes ?? []), ...(input.solids ?? [])]) if ('bone' in s && s.bone) expect(bones.has(s.bone), `${id}: ${s.bone}`).toBe(true);
      for (const s of input.solids ?? []) {
        const { position } = s.geo as { position: ArrayLike<number> };
        for (let i = 0; i < position.length; i++) if (!Number.isFinite(position[i])) throw new Error(`${id}: a corner is nowhere`);
      }
      const { legs, chains, wings } = rest.motion;
      for (const b of [...legs, ...chains, ...wings].flatMap((x) => x.bones)) expect(bones.has(b), `${id}: ${b} moves`).toBe(true);
    }
  }, 60_000);

  it('gives the same creature the same shape every time', () => {
    const hint: ModelHint = { archetype: 'dragon', colors: { primary: '#aa2222', secondary: '#ddaa66', accent: '#ffcc33' }, features: ['wings:bat', 'horns', 'spikes'], heightFeet: 12 };
    const make = () => sculpt(creatureRecipe(hint, 'one', 20, false).input);
    const a = make();
    expect(a.index.length).toBeGreaterThan(1000);
    expect(Array.from(make().position)).toEqual(Array.from(a.position));
  });

  it('shows sizes in order and keeps giants on the table', () => {
    const heights = [0.5, 1, 3, 6, 12, 20, 40, 80].map(shownHeight);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(shownHeight(5)).toBe(1);
    expect(shownHeight(80)).toBeLessThan(9);
  });
});
