import { seeded, seedFrom } from '@/core/random';
import { figureSpec } from '@/figures/humanoid';
import type { FigureSpec } from '@/figures';
import type { Choices, Ruleset, RuleOption } from '@/rules/types';
import { type Draft, identityOf, newDraft, optionOf, questionFor, roleIdOf } from './model';
import { randomName } from './names';

/** A finished hero for people who want to play now and read later. */
export interface ReadyHero {
  id: string;
  name: string;
  headline: string;
  /** One sentence on how it plays. */
  pitch: string;
  /** Good for a first game. */
  easy: boolean;
  draft: Draft;
  spec: FigureSpec;
  /** With this seed `characterFrom` makes the very same hero. */
  seed: number;
}

const RING = ['#e0574f', '#3f8fd6', '#46a36b', '#e09f2d'];

/** Options in a fair order: easy ones first, then the rest, shuffled the same way for the same seed. */
function order(options: readonly RuleOption[], random: () => number): RuleOption[] {
  return options
    .map((option) => ({ option, rank: (option.beginner?.difficulty ?? 2) + random() * 0.9 }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ option }) => option);
}

function sentence(text: string): string {
  const first = text.trim().split(/(?<=[.!?])\s/)[0] ?? '';
  return first.endsWith('.') || first.endsWith('!') || first.endsWith('?') ? first : `${first}.`;
}

function finish(ruleset: Ruleset, choices: Choices, seed: number, index: number, more: { id?: string; name?: string; pitch?: string }, taken: readonly string[] = []): ReadyHero {
  const draft = newDraft(ruleset, RING[index % RING.length]!, choices, seed);
  const identity = identityOf(ruleset, draft.choices);
  const { role } = identity;
  let name = more.name ?? randomName(ruleset, draft.choices, seed);
  for (let i = 1; i < 20 && taken.includes(name.split(' ')[0]!); i++) name = randomName(ruleset, draft.choices, seed + i);
  const headline = ruleset.derive(draft.choices).headline;
  const spec = figureSpec(draft.look);
  return {
    // The middle part changes with the figure, so that a picture never shows somebody else. The seed stays at the end.
    id: more.id ?? `${ruleset.meta.id}-${seedFrom(JSON.stringify(spec)).toString(36)}-${seed}`,
    name,
    headline,
    pitch: more.pitch ?? sentence(role?.beginner?.playstyle ?? role?.summary ?? identity.roleText ?? headline),
    easy: role?.beginner?.difficulty === 1,
    draft: { ...draft, name },
    spec,
    seed,
  };
}

/**
 * Four heroes who are ready to play, all of a different people and with a different job. `round` gives four others.
 * A game can bring its own with its first adventure.
 */
export function readyHeroes(ruleset: Ruleset, round = 0): ReadyHero[] {
  const own = ruleset.adventures?.flatMap((adventure) => adventure.heroes) ?? [];
  if (own.length >= 4 && round * 4 < own.length) {
    return own.slice(round * 4, round * 4 + 4).map((hero, i) => finish(ruleset, hero.choices, seedFrom(hero.id) % 100000, i, hero));
  }
  const start = seedFrom(`${ruleset.meta.id} heroes ${round}`);
  const random = seeded(start);
  const roleQuestion = questionFor(ruleset, {}, 'role');
  const all = (question: typeof roleQuestion) => question?.field.options.map((id) => optionOf(ruleset, question.field.collection, id)).filter((one): one is RuleOption => one !== undefined) ?? [];
  const roles = order(all(roleQuestion), random);
  // Easy ones come first in the first round, later rounds go on from there.
  const from = roles.length > 4 ? (round * 4) % roles.length : 0;
  const first = roles.length ? Array.from({ length: 4 }, (_, i) => roles[(from + i) % roles.length]!) : [];
  const peopleOf = (choices: Choices) => questionFor(ruleset, choices, 'people');
  const used = new Set<string>();
  const usedRoles = new Set<string>();
  const heroes: ReadyHero[] = [];
  for (let i = 0; i < 4; i++) {
    const role = first[i];
    let fixed: Choices = role && roleQuestion ? { [roleQuestion.field.id]: [role.id] } : {};
    const question = peopleOf(fixed);
    if (question) {
      const free = all(question).filter((one) => !used.has(one.id) && !one.tags.includes('mixed'));
      const people = free[Math.floor(random() * free.length)];
      if (people) {
        used.add(people.id);
        fixed = { ...fixed, [question.field.id]: [people.id] };
      }
    }
    const seed = (start + i * 7919) % 100000;
    // Games without lists of classes: try a few times until the four differ.
    let choices: Choices = fixed;
    for (let attempt = 0; attempt < 8; attempt++) {
      const chance = seeded(seed + attempt * 101);
      choices = ruleset.quickBuild((n) => Math.floor(chance() * n), fixed);
      const doing = roleIdOf(identityOf(ruleset, choices)) ?? `${attempt}`;
      if (role || !usedRoles.has(doing)) {
        usedRoles.add(doing);
        break;
      }
    }
    heroes.push(finish(ruleset, choices, seed, i, {}, heroes.map((hero) => hero.name.split(' ')[0]!)));
  }
  return heroes;
}
