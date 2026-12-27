import { describe, expect, it } from 'vitest';
import { seeded } from '@/core/random';
import { GAMES, loadRuleset, validatePack, withPacks } from '.';
import type { Choices, DiceGroup, RolledDie, RollSpec, Ruleset } from './types';
import { notation } from './shared/roll';

const ARCHETYPES = new Set(
  'humanoid giant skeleton ghost winged-humanoid quadruped hoofed dragon dinosaur serpent worm avian insect spider crab aquatic tentacled ooze cube plant tree elemental construct swarm centaur orb object'.split(' '),
);

/** "recharge" is for things that no rest brings back: the feature says how, and somebody marks it by hand. */
const REFRESH = new Set(['rest', 'short rest', 'long rest', 'scene', 'session', 'day', 'dawn', 'recharge']);

const picker = (seed: number) => {
  const random = seeded(seed);
  return (n: number) => Math.floor(random() * n);
};

function roll(dice: DiceGroup[], pick: (n: number) => number): RolledDie[] {
  return dice.flatMap((group) => {
    const values = Array.from({ length: group.count }, () => pick(group.sides) + 1);
    const order = [...values.keys()].sort((a, b) => values[b] - values[a]);
    const keep = group.keep ? new Set(group.keep.mode === 'highest' ? order.slice(0, group.keep.count) : order.slice(-group.keep.count)) : undefined;
    return values.map((value, index) => ({ sides: group.sides, value, role: group.role, ...(keep && !keep.has(index) ? { dropped: true } : {}) }));
  });
}

/** Every roll that a sheet or a stat block offers has to be one that the dice can throw. */
function checkSpec(spec: RollSpec, where: string) {
  expect(spec.label, where).not.toBe('');
  expect(Number.isFinite(spec.modifier), `${where}: modifier`).toBe(true);
  expect(spec.notation, `${where}: notation`).toBe(notation(spec.dice, spec.modifier));
  for (const group of spec.dice) {
    expect(group.count, `${where}: count`).toBeGreaterThan(0);
    expect(group.sides, `${where}: sides`).toBeGreaterThan(1);
  }
  const parts = spec.parts?.reduce((sum, part) => sum + part.value, 0);
  if (parts !== undefined) expect(parts, `${where}: parts`).toBe(spec.modifier);
}

function checkSheet(rules: Ruleset, choices: Choices, where: string) {
  const sheet = rules.derive(choices);
  expect(JSON.parse(JSON.stringify(sheet)), where).toEqual(sheet);
  expect(sheet.headline, where).not.toMatch(/undefined|NaN|\[object/);
  expect(sheet.traits.length, where).toBeGreaterThan(0);
  expect(new Set(sheet.vitals.map((vital) => vital.id)).size, `${where}: vitals`).toBe(sheet.vitals.length);
  for (const vital of sheet.vitals) {
    expect(vital.max, `${where}: ${vital.id}`).toBeGreaterThanOrEqual(0);
    expect(vital.start, `${where}: ${vital.id}`).toBeLessThanOrEqual(vital.max);
  }
  for (const stat of sheet.stats) expect(stat.value, `${where}: ${stat.id}`).not.toMatch(/undefined|NaN/);
  for (const trait of sheet.traits) checkSpec(trait.roll, `${where}: ${trait.id}`);
  for (const skill of sheet.skills) checkSpec(skill.roll, `${where}: ${skill.id}`);
  expect(new Set(sheet.attacks.map((attack) => attack.id)).size, `${where}: attacks`).toBe(sheet.attacks.length);
  for (const attack of sheet.attacks) {
    if (attack.attack) checkSpec(attack.attack, `${where}: ${attack.id}`);
    if (attack.damage) checkSpec(attack.damage, `${where}: ${attack.id} damage`);
  }
  const known = (collection: string) => new Set(rules.collections[collection]?.map((option) => option.id));
  for (const power of sheet.powers) {
    const all = known(power.collection);
    for (const id of power.ids) expect(all.has(id), `${where}: ${id} in ${power.collection}`).toBe(true);
    for (const [id, rolls] of Object.entries(power.rolls ?? {})) for (const spec of rolls) checkSpec(spec, `${where}: ${id}`);
  }
  // A rest has to know what it gives back, so the words have to be the ones that rests use.
  for (const vital of sheet.vitals) if (vital.recovers) expect(vital.recovers !== 'recharge' && REFRESH.has(vital.recovers), `${where}: ${vital.id} recovers after "${vital.recovers}"`).toBe(true);
  for (const feature of sheet.features) {
    if (feature.uses) expect(REFRESH.has(feature.uses.per), `${where}: ${feature.id} per "${feature.uses.per}"`).toBe(true);
    if (feature.roll) checkSpec(feature.roll, `${where}: ${feature.id}`);
  }
  const vitals = new Set(sheet.vitals.map((vital) => vital.id));
  for (const [rest, { moves }] of Object.entries(sheet.restMoves ?? {})) {
    expect(rules.play.rests.some((entry) => entry.id === rest), `${where}: rest ${rest}`).toBe(true);
    for (const move of moves) {
      for (const { vital, amount } of move.gives) {
        expect(vitals.has(vital), `${where}: ${move.id} gives ${vital}`).toBe(true);
        if (typeof amount === 'object') checkSpec(amount, `${where}: ${move.id}`);
      }
      if (move.cost) expect(vitals.has(move.cost.vital), `${where}: ${move.id} costs ${move.cost.vital}`).toBe(true);
    }
  }
  return sheet;
}

/** Every game, and Daggerheart as the public website has it: without the pack that a private computer may hold. */
const SETS: { name: string; id: string; load: () => Promise<Ruleset> }[] = [
  ...GAMES.map((game) => ({ name: game.id, id: game.id, load: () => loadRuleset(game.id) })),
  { name: 'daggerheart without its pack', id: 'daggerheart', load: () => (publicDaggerheart ??= import('./daggerheart').then((module) => module.default([]))) },
];
let publicDaggerheart: Promise<Ruleset> | undefined;

describe.each(SETS)('$name', ({ id, load }) => {
  const meta = GAMES.find((game) => game.id === id)!;

  it('loads once and describes itself', async () => {
    expect(load()).toBe(load());
    const rules = await load();
    expect(rules.meta.id).toBe(id);
    expect(rules.meta.name).toBe(meta.name);
    expect(rules.guide.sections.length).toBeGreaterThan(2);
    expect(rules.guide.firstSession.length).toBeGreaterThan(2);
    expect(rules.conditions.length).toBeGreaterThan(3);
    expect(JSON.stringify(rules).length).toBeGreaterThan(1000);
  });

  it('has clean options', async () => {
    const rules = await load();
    for (const [collection, options] of Object.entries(rules.collections)) {
      expect(new Set(options.map((option) => option.id)).size, `${collection}: ids`).toBe(options.length);
      for (const option of options) {
        expect(option.name.trim(), `${collection}/${option.id}`).not.toBe('');
        expect(option.summary.trim(), `${collection}/${option.id}: summary`).not.toBe('');
        expect(rules.sources[option.source], `${collection}/${option.id}: source ${option.source}`).toBeDefined();
      }
    }
    for (const def of rules.collectionDefs) if (!rules.needsPack) expect(rules.collections[def.id]?.length, def.id).toBeGreaterThan(0);
  });

  it('explains itself without gaps', async () => {
    const rules = await load();
    for (const rest of rules.play.rests) for (const word of rest.restores) expect(REFRESH.has(word), `${rest.id}: ${word}`).toBe(true);
    expect(new Set((rules.tables ?? []).map((table) => table.id)).size).toBe(rules.tables?.length ?? 0);
    for (const table of rules.tables ?? []) {
      checkSpec(table.roll, table.id);
      // Every result of the dice has exactly one row.
      const lowest = table.roll.dice.reduce((sum, dice) => sum + dice.count, 0);
      const highest = table.roll.dice.reduce((sum, dice) => sum + dice.count * dice.sides, 0);
      let next = lowest;
      for (const row of table.rows) {
        expect(row.from, `${table.id}: ${row.text}`).toBe(next);
        expect(row.text.trim(), table.id).not.toBe('');
        next = row.to + 1;
      }
      expect(next, `${table.id}: last row`).toBe(highest + 1);
    }
    for (const list of rules.names ?? []) {
      expect(list.first.length, list.id).toBeGreaterThan(9);
      expect(new Set(list.first).size, list.id).toBe(list.first.length);
    }
    // Words of the interface are plain: no long dashes.
    const written = JSON.stringify([rules.play, rules.guide, rules.conditions, rules.tables ?? [], rules.meta]);
    expect(written).not.toMatch(/—|undefined|\bTODO\b/);
  });

  it('has creatures that can stand on a board and fight', async () => {
    const rules = await load();
    expect(new Set(rules.entities.map((entity) => entity.id)).size).toBe(rules.entities.length);
    for (const entity of rules.entities) {
      const where = entity.id;
      expect(entity.gameId, where).toBe(id);
      expect(ARCHETYPES.has(entity.model.archetype), `${where}: ${entity.model.archetype}`).toBe(true);
      for (const color of Object.values(entity.model.colors)) expect(color, where).toMatch(/^#[0-9a-f]{6}$/);
      expect(entity.model.heightFeet, where).toBeGreaterThan(0);
      expect(entity.squares, where).toBeGreaterThanOrEqual(1);
      expect(entity.vitals.length, where).toBeGreaterThan(0);
      expect(entity.summary.trim(), `${where}: summary`).not.toBe('');
      expect(rules.sources[entity.source], `${where}: source`).toBeDefined();
      for (const action of entity.actions) {
        if (action.attack) checkSpec(action.attack, `${where}: ${action.name}`);
        for (const damage of action.damage ?? []) checkSpec(damage, `${where}: ${action.name} damage`);
      }
    }
    const everyone = new Set(rules.entities.map((entity) => entity.id));
    for (const place of rules.environments) for (const foes of place.foes) for (const foe of foes.ids) expect(everyone.has(foe), `${place.id}: ${foe}`).toBe(true);
  });

  it('builds a complete, legal character at every level', async () => {
    const rules = await load();
    const { min, max } = rules.meta.levels;
    for (let level = min; level <= max; level++) {
      for (let seed = 1; seed <= 12; seed++) {
        const choices = rules.quickBuild(picker(seed * 100 + level), min === max ? {} : { level });
        const open = rules.check(choices).filter((problem) => problem.severity !== 'warning');
        expect(open, `level ${level}, seed ${seed}: ${JSON.stringify(choices)}`).toEqual([]);
        const sheet = checkSheet(rules, choices, `level ${level}, seed ${seed}`);
        expect(sheet.level).toBe(min === max ? sheet.level : level);
      }
    }
  });

  it('copes with nothing and with nonsense', async () => {
    const rules = await load();
    checkSheet(rules, {}, 'empty');
    expect(rules.check({}).length).toBeGreaterThan(0);
    const nonsense: Choices = Object.fromEntries(rules.steps({}).flatMap((step) => step.fields).map((field) => [field.id, ['no-such-thing']]));
    checkSheet(rules, nonsense, 'nonsense');
    rules.check(nonsense);
  });

  it('reads every roll it offers', async () => {
    const rules = await load();
    expect(new Set(rules.rollTypes.map((type) => type.id)).size).toBe(rules.rollTypes.length);
    const pick = picker(7);
    for (const type of rules.rollTypes) {
      const spec: RollSpec = { label: type.label, gameId: id, rollType: type.id, dice: type.dice, modifier: 0, notation: notation(type.dice) };
      for (const edge of [-2, -1, 0, 1, 2]) {
        const edged = rules.withEdge(spec, type.edge === 'none' ? 0 : edge);
        checkSpec(edged, `${type.id} with ${edge}`);
        for (let round = 0; round < 30; round++) {
          const target = type.targets?.[0] ?? (type.compare === 'none' ? undefined : { label: type.targetLabel ?? 'Target', value: 10 });
          const outcome = rules.interpret(target ? { ...edged, target } : edged, roll(edged.dice, pick));
          expect(Number.isFinite(outcome.total), type.id).toBe(true);
          expect(outcome.title, type.id).not.toMatch(/^$|undefined|NaN/);
        }
      }
    }
  });

  it('has adventures that can be played from beginning to end', async () => {
    const rules = await load();
    const sheet = rules.derive(rules.quickBuild(picker(3)));
    const known = new Set([...sheet.traits, ...sheet.skills].map((entry) => entry.id));
    const foes = new Map(rules.entities.map((entity) => [entity.id, entity]));
    for (const adventure of rules.adventures ?? []) {
      const where = `${id}: ${adventure.id}`;
      expect(JSON.stringify(adventure), where).not.toMatch(/[{][a-z]+[}]|undefined|TODO|—/);
      const scenes = new Set(adventure.scenes.map((scene) => scene.id));
      expect(scenes.size, where).toBe(adventure.scenes.length);
      const reached = new Set([adventure.scenes[0].id]);
      for (const scene of adventure.scenes) {
        // Scenes stand in the order in which they are reached, so nobody gets stuck.
        expect(reached.has(scene.id), `${where}: ${scene.id} is never reached`).toBe(true);
        for (const { scene: next } of scene.next) {
          expect(scenes.has(next), `${where}: ${next}`).toBe(true);
          reached.add(next);
        }
        for (const check of scene.checks) {
          checkSpec(check.roll, `${where}: ${check.label}`);
          expect(rules.rollTypes.map((type) => type.id), `${where}: ${check.label}`).toContain(check.roll.rollType);
          if (check.trait) expect(known.has(check.trait), `${where}: ${check.label} needs ${check.trait}`).toBe(true);
          expect(check.success && check.failure && check.when, `${where}: ${check.label}`).toBeTruthy();
        }
        const group = scene.foes.flatMap((foe) => {
          const entity = foes.get(foe.entity);
          expect(entity, `${where}: ${foe.entity}`).toBeDefined();
          return entity ? Array.from({ length: foe.count + (foe.perHero ? Math.round(4 / foe.perHero) : 0) }, () => entity) : [];
        });
        if (group.length && rules.encounter) {
          const rating = rules.encounter([1, 2, 3, 4].map(() => ({ level: adventure.level })), group);
          expect(rating.ratio, `${where}: ${scene.id} is ${rating.label}, ${rating.points} of ${rating.budget}`).toBeGreaterThan(0.2);
          expect(rating.ratio, `${where}: ${scene.id} is ${rating.label}, ${rating.points} of ${rating.budget}`).toBeLessThan(1.7);
        }
      }
      expect(new Set(adventure.heroes.map((hero) => hero.id)).size, where).toBe(adventure.heroes.length);
      for (const hero of adventure.heroes) {
        expect(rules.check(hero.choices).filter((problem) => problem.severity !== 'warning'), `${where}: ${hero.id}`).toEqual([]);
        checkSheet(rules, hero.choices, `${where}: ${hero.id}`);
      }
    }
  });

  it('knows what a hit does', async () => {
    const rules = await load();
    for (const entity of rules.entities.slice(0, 40)) {
      const vitals = Object.fromEntries(entity.vitals.map((vital) => [vital.id, vital.start]));
      const max = Object.fromEntries(entity.vitals.map((vital) => [vital.id, vital.max]));
      const stats = Object.fromEntries(entity.stats.map((stat) => [stat.id, stat.value]));
      expect(rules.takeDamage({ vitals, max, stats }, { amount: 0 }).changes, entity.id).toEqual([]);
      const huge = rules.takeDamage({ vitals, max, stats }, { amount: 100_000 });
      for (const change of huge.changes) {
        const after = vitals[change.vital] + change.delta;
        expect(after, `${entity.id}: ${change.vital}`).toBeGreaterThanOrEqual(0);
        expect(after, `${entity.id}: ${change.vital}`).toBeLessThanOrEqual(max[change.vital]);
      }
    }
  });
});

describe('content packs', () => {
  it('explains what is wrong with a file', () => {
    expect(validatePack(null).errors).toHaveLength(1);
    expect(validatePack({ format: 'something-else' }).errors).toHaveLength(1);
    expect(validatePack({ format: 'tabletop-content-pack', version: 1 }).errors).toHaveLength(2);
  });

  it('adds a creature that somebody typed in with almost nothing filled out', async () => {
    const rules = await loadRuleset('freeform');
    const { pack, errors } = validatePack({
      format: 'tabletop-content-pack',
      version: 1,
      name: 'My monsters',
      gameId: 'freeform',
      collections: { relics: [{ name: 'Moon bell', text: 'It rings when someone lies.' }] },
      entities: [{ name: 'Mud king', model: { archetype: 'nonsense' } }],
    });
    expect(errors).toEqual([]);
    const more = withPacks(rules, [pack!]);
    expect(more).not.toBe(rules);
    expect(more.entities).toHaveLength(rules.entities.length + 1);
    expect(more.entities.at(-1)).toMatchObject({ id: 'mud-king', gameId: 'freeform', model: { archetype: 'humanoid' }, squares: 1 });
    expect(more.collections.relics[0].summary).toBe('It rings when someone lies.');
    expect(more.sources['my-monsters'].label).toBe('My monsters');
    // Packs can be added on top of packs.
    expect(withPacks(more, [pack!]).entities).toHaveLength(more.entities.length);
  });
});
