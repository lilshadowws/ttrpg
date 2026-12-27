import { describe, expect, it } from 'vitest';
import { GAMES, loadRuleset } from '@/rules';
import { readyHeroes } from './heroes';
import { toCharacter, draftOf, fillObvious, followChoices, identityOf, newDraft, questionFor, sculptedPeople, tidyChoices } from './model';
import { randomName } from './names';

describe.each(GAMES.map((game) => game.id))('creating a hero for %s', (id) => {
  it('offers four different heroes who are complete', async () => {
    const ruleset = await loadRuleset(id);
    const heroes = readyHeroes(ruleset);
    expect(heroes).toHaveLength(4);
    for (const hero of heroes) {
      expect(hero.name).toBeTruthy();
      expect(hero.pitch.length).toBeGreaterThan(8);
      expect(ruleset.check(hero.draft.choices).filter((problem) => problem.severity === 'error')).toEqual([]);
      expect(hero.spec.builder).toBe('humanoid');
    }
    expect(new Set(heroes.map((hero) => hero.name)).size).toBe(4);
    expect(readyHeroes(ruleset).map((hero) => hero.name)).toEqual(heroes.map((hero) => hero.name));
  });

  it('saves a hero and opens it again', async () => {
    const ruleset = await loadRuleset(id);
    const [hero] = readyHeroes(ruleset);
    const saved = toCharacter(hero!.draft, ruleset);
    expect(saved.headline).toBeTruthy();
    expect(JSON.parse(JSON.stringify(saved))).toEqual(saved);
    const again = toCharacter(draftOf(saved, ruleset), ruleset, saved);
    expect(again.choices).toEqual(saved.choices);
    expect(again.appearance).toEqual(saved.appearance);
    expect(again.id).toBe(saved.id);
  });

  it('gives a name for every seed', async () => {
    const ruleset = await loadRuleset(id);
    const names = new Set(Array.from({ length: 20 }, (_, i) => randomName(ruleset, {}, i)));
    expect(names.size).toBeGreaterThan(8);
  });
});

describe('the figure follows the choices', () => {
  it('changes people and clothes until the player takes over', async () => {
    const ruleset = await loadRuleset('daggerheart');
    const role = questionFor(ruleset, {}, 'role')!;
    let draft = newDraft(ruleset, '#fff', {}, 7);
    draft = followChoices(ruleset, draft, { ...draft.choices, [role.field.id]: ['wizard'] });
    expect(draft.look.outfit.style).toBe('robe');
    const people = questionFor(ruleset, draft.choices, 'people')!;
    draft = followChoices(ruleset, draft, { ...draft.choices, [people.field.id]: ['katari'] });
    expect(draft.look.species).toBe('katari');
    expect(draft.look.outfit.style).toBe('robe');
    expect(identityOf(ruleset, draft.choices).people?.id).toBe('katari');
    // The weapons of this game come with its content pack, which is only on private computers.
    if (!ruleset.needsPack) {
      draft = followChoices(ruleset, draft, { ...draft.choices, primary: ['greatsword'], armor: ['full-plate-armor'] });
      expect(draft.look.gear.main).toBe('greatsword');
      expect(draft.look.gear.off).toBe('none');
    }
    const mine = { ...draft, auto: { people: false, clothes: false, colors: false, gear: false } };
    expect(followChoices(ruleset, mine, { ...draft.choices, [people.field.id]: ['dwarf'] }).look).toEqual(draft.look);
  });

  it('knows sculpted peoples and leaves the others to their description', () => {
    expect(sculptedPeople('high-elf')).toBe('elf');
    expect(sculptedPeople('Human')).toBe('human');
    expect(sculptedPeople('sky-whale-folk')).toBeUndefined();
  });

  it('drops picks that are no longer possible', async () => {
    const ruleset = await loadRuleset('daggerheart');
    const role = questionFor(ruleset, {}, 'role')!;
    const wizard = ruleset.quickBuild(() => 0, { [role.field.id]: ['wizard'] });
    const next = fillObvious(ruleset, tidyChoices(ruleset, { ...wizard, [role.field.id]: ['guardian'] }));
    const allowed = new Map(ruleset.steps(next).flatMap((step) => step.fields.filter((field) => field.kind === 'pick').map((field) => [field.id, field.options])));
    for (const [field, options] of allowed) for (const id of (next[field] as string[] | undefined) ?? []) expect(options).toContain(id);
  });
});
