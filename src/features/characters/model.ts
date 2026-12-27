import { newId } from '@/core/ids';
import { randomSeed, seeded } from '@/core/random';
import { type Character, emptySheet } from '@/core/types/character';
import {
  completeLook,
  dressAs,
  figureSpec,
  findPeople,
  heldFor,
  type HumanoidLook,
  isShield,
  type LookPatch,
  needsTwoHands,
  patchLook,
  roleColors,
  roleFor,
  type RoleId,
  speciesLook,
  wornFor,
} from '@/figures/humanoid';
import type { Choices, CreationStep, DerivedSheet, Field, GameId, LookHint, PickField, RuleOption, Ruleset } from '@/rules/types';

/**
 * What the creator works on. The answers to the questions of the game are in `choices`, everything else about a
 * hero is the same in every game. Plain JSON, so an unfinished hero can wait in the browser.
 */
export interface Draft {
  v: 1;
  /** The saved character that is being changed. A new hero has none. */
  id?: string;
  gameId: GameId;
  name: string;
  pronouns: string;
  playerName: string;
  choices: Choices;
  look: HumanoidLook;
  /** True while that part of the figure follows the choices. Turns false when the player changes it by hand. */
  auto: Auto;
  color: string;
  portrait?: string;
  /** The picture was taken from the figure, so it is taken again when the figure changes. */
  ownPicture: boolean;
}

export interface Auto {
  people: boolean;
  clothes: boolean;
  colors: boolean;
  gear: boolean;
}
const FOLLOW: Auto = { people: true, clothes: true, colors: true, gear: true };
const KEEP: Auto = { people: false, clothes: false, colors: false, gear: false };

/** Collections that say who somebody is, over all games. */
export const PEOPLE = ['ancestries', 'species', 'races', 'kin', 'peoples', 'lineages'];
/** Collections that say what somebody does, the best clue first. */
const ROLES = ['classes', 'ways', 'playbooks', 'roles', 'backgrounds', 'origins'];
/** Text fields that say the same in games without lists. */
const PEOPLE_TEXT = ['people', 'species', 'ancestry', 'race', 'kin'];
const ROLE_TEXT = ['concept', 'class', 'role', 'occupation', 'background'];

export const picked = (choices: Choices, id: string): string[] => {
  const value = choices[id];
  return Array.isArray(value) ? value : typeof value === 'string' && value ? [value] : [];
};

export const optionOf = (ruleset: Ruleset, collection: string, id: string): RuleOption | undefined => ruleset.collections[collection]?.find((one) => one.id === id);

/** The question for the hero's name, which the creator asks itself on the last page. */
export const isName = (field: Field) => field.kind === 'text' && field.id === 'name';

export interface Chosen {
  field: PickField;
  step: CreationStep;
  options: RuleOption[];
}

/** Everything that was picked from a list, in the order of the questions. */
export function chosenOptions(ruleset: Ruleset, choices: Choices, steps = ruleset.steps(choices)): Chosen[] {
  return steps.flatMap((step) =>
    step.fields
      .filter((field): field is PickField => field.kind === 'pick')
      .map((field) => ({
        field,
        step,
        options: picked(choices, field.id)
          .map((id) => optionOf(ruleset, field.collection, id))
          .filter((one): one is RuleOption => one !== undefined),
      })),
  );
}

const byCollection = (all: readonly Chosen[], names: readonly string[]) => {
  for (const name of names) {
    const found = all.find(({ field, options }) => options.length > 0 && field.collection === name);
    if (found) return found.options[0];
  }
  return undefined;
};

/** The question that asks for a people or for a class, or undefined when the game has no list for it. */
export function questionFor(ruleset: Ruleset, choices: Choices, what: 'people' | 'role'): { step: CreationStep; field: PickField } | undefined {
  const names = what === 'people' ? PEOPLE : ROLES;
  const steps = ruleset.steps(choices);
  for (const name of names) {
    for (const step of steps) {
      const field = step.fields.find((one): one is PickField => one.kind === 'pick' && one.collection === name);
      if (field) return { step, field };
    }
  }
  return undefined;
}

export interface Identity {
  /** The chosen people, when the game has a list of them. */
  people?: RuleOption;
  peopleText?: string;
  role?: RuleOption;
  roleText?: string;
}

const textOf = (choices: Choices, ids: readonly string[]) => {
  for (const id of ids) {
    const value = choices[id];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
};

/** Who the hero is and what they do, in any game. */
export function identityOf(ruleset: Ruleset, choices: Choices): Identity {
  const all = chosenOptions(ruleset, choices);
  const withLook = all.flatMap(({ options }) => options).find((one) => one.look);
  return {
    people: withLook ?? byCollection(all, PEOPLE),
    peopleText: textOf(choices, PEOPLE_TEXT),
    role: byCollection(all, ROLES),
    roleText: textOf(choices, ROLE_TEXT),
  };
}

/* ------------------------------------------------------------------ look */

const HINTS: Record<string, LookPatch> = {
  'pointed-ears': { head: { ears: 'pointed' } },
  'long-ears': { head: { ears: 'long' } },
  'big-ears': { head: { ears: 'big-round' } },
  'cat-ears': { head: { ears: 'cat' } },
  horns: { head: { horns: 'curled' } },
  antlers: { head: { horns: 'antlers' } },
  tusks: { head: { teeth: 'tusks' } },
  fangs: { head: { teeth: 'fangs' } },
  tail: { extras: { tail: 'lizard' } },
  'fluffy-tail': { extras: { tail: 'fluffy' } },
  scales: { skin: { texture: 'scales' } },
  fur: { skin: { texture: 'fur' }, hair: { style: 'bald' } },
  feathers: { skin: { texture: 'feathers' } },
  bark: { skin: { texture: 'bark' } },
  stone: { skin: { texture: 'stone' } },
  metal: { skin: { texture: 'metal' } },
  wings: { extras: { wings: 'feathered' } },
  'bat-wings': { extras: { wings: 'bat' } },
  beard: { hair: { beard: 'full' } },
  hooves: { extras: { legs: 'hooves' }, outfit: { boots: 'none' } },
  claws: { extras: { legs: 'claws' }, outfit: { boots: 'none' } },
  paws: { extras: { legs: 'paws' }, outfit: { boots: 'none' } },
  snout: { head: { shape: 'wolf' } },
  beak: { head: { shape: 'owl' } },
  shell: { extras: { shell: true } },
  halo: { extras: { bits: ['halo'] } },
  gills: { extras: { bits: ['fins'] } },
  fins: { extras: { bits: ['fins'] } },
  glow: { skin: { pattern: 'runes', glow: 0.7 } },
};
const BUILD: Record<LookHint['build'], number> = { small: 0, slim: -0.4, average: 0, stocky: 0.5, tall: -0.1, huge: 0.6 };

/** A look for a people that nobody sculpted, made from the short description in the rules. */
function hintedLook(hint: LookHint): HumanoidLook {
  const patches = hint.features.map((feature) => HINTS[feature]).filter((one): one is LookPatch => one !== undefined);
  return patchLook(speciesLook('human'), ...patches, {
    heightCm: Math.round((hint.heightCm[0] + hint.heightCm[1]) / 2),
    body: { build: BUILD[hint.build], legs: hint.build === 'small' ? -0.25 : 0, headSize: hint.build === 'small' ? 0.3 : 0 },
    skin: { ...(hint.skinTones[0] ? { color: hint.skinTones[0] } : {}), ...(hint.skinTones[1] ? { second: hint.skinTones[1] } : {}) },
    ...(hint.hairColors?.[0] ? { hair: { color: hint.hairColors[0] } } : {}),
    ...(hint.eyeColors?.[0] ? { face: { eyeColor: hint.eyeColors[0] } } : {}),
  });
}

/** Which of the sculpted peoples fits a name or an id. Undefined when none does. */
export function sculptedPeople(...names: (string | undefined)[]): string | undefined {
  for (const name of names) {
    if (!name) continue;
    const { id } = findPeople(name);
    if (id !== 'human' || /human/i.test(name)) return id;
  }
  return undefined;
}

/** The natural look of the chosen people, without anything a player changed. */
export function peopleLook({ people, peopleText }: Identity): HumanoidLook {
  const id = sculptedPeople(people?.id, people?.name, peopleText);
  if (id) return speciesLook(id);
  return people?.look ? hintedLook(people.look) : speciesLook('human');
}

/** Callings whose names say too little for the general word list. */
const CALLINGS: Record<string, RoleId> = {
  blade: 'warrior',
  light: 'priest',
  magic: 'wizard',
  shadow: 'rogue',
  song: 'bard',
  wild: 'ranger',
  hammer: 'engineer',
  shield: 'guardian',
  beast: 'brawler',
};

export const roleIdOf = ({ role, roleText }: Identity): RoleId | undefined =>
  (role && CALLINGS[role.id]) ?? roleFor(role?.id) ?? roleFor(role?.name) ?? roleFor(roleText) ?? roleFor(role?.summary);

/** Light armour goes under a robe or a dress, heavier armour changes how somebody looks. */
const LIGHT = ['leathers', 'gambeson', 'furs', 'robe'];
const FLOWING = ['robe', 'dress', 'noble', 'coat'];

/** The clothes, weapon and pose that belong to the choices, laid over a body. */
export function outfitted(ruleset: Ruleset, choices: Choices, body: HumanoidLook, seed: number): HumanoidLook {
  const role = roleIdOf(identityOf(ruleset, choices)) ?? 'traveller';
  const colors = roleColors(role, seed);
  let look = dressAs(body, role, colors ? { outfit: { ...colors, capeColor: colors.second } } : undefined);

  // A hand on the chin hides the face behind wide sleeves. Players can still choose it.
  if (look.pose === 'thinking') look = patchLook(look, { pose: 'relaxed' });
  const sheet = ruleset.derive(choices);
  const weapons = sheet.attacks.map((attack) => heldFor(attack.name)).filter((item) => item !== undefined && item !== 'none');
  const things = sheet.inventory.map((item) => item.name);
  const shield = things.map(heldFor).find((item) => item && isShield(item));
  const armour = things.map(wornFor).find((style) => style !== undefined);

  if (weapons.length) {
    const main = weapons.find((item) => !isShield(item!)) ?? 'none';
    const second = weapons.find((item) => item !== main && !isShield(item!));
    const { gear } = look;
    // An instrument, a book or a light stays in the other hand when there is room for it.
    const extra = ['lute', 'book', 'orb', 'horn', 'lantern', 'torch', 'potion', 'banner'].includes(gear.main) ? gear.main : undefined;
    const off = needsTwoHands(main) ? 'none' : (shield ?? (extra && extra !== 'lute' ? extra : isShield(gear.off) ? 'none' : gear.off));
    const fitsPose = main === gear.main || (needsTwoHands(main) && needsTwoHands(gear.main) && (main === 'bow') === (gear.main === 'bow'));
    look = patchLook(look, {
      gear: {
        main,
        off,
        back: extra === 'lute' ? 'lute' : second === 'bow' || main === 'bow' ? 'quiver' : needsTwoHands(main) && shield ? 'shield' : gear.back,
      },
      ...(fitsPose ? {} : { pose: main === 'bow' ? 'archer' : look.pose === 'archer' || look.pose === 'performing' ? 'heroic' : look.pose }),
    });
  } else if (shield && !needsTwoHands(look.gear.main)) look = patchLook(look, { gear: { off: shield } });

  if (armour && armour !== look.outfit.style) {
    look = LIGHT.includes(armour) && FLOWING.includes(look.outfit.style) ? patchLook(look, { outfit: { shoulders: 'leather', gloves: 'bracers' } }) : patchLook(look, { outfit: { style: armour } });
  }
  return look;
}

/** The clothes, colours and weapon of a calling, as an idea in the look editor. */
export function dressedAs(look: HumanoidLook, role: RoleId): HumanoidLook {
  const colors = roleColors(role, look.seed);
  return dressAs(look, role, colors ? { outfit: { ...colors, capeColor: colors.second } } : undefined);
}

/** The look that fits the choices, for a hero nobody has changed by hand yet. */
export function suggestLook(ruleset: Ruleset, choices: Choices, seed: number): HumanoidLook {
  return patchLook(outfitted(ruleset, choices, peopleLook(identityOf(ruleset, choices)), seed), { seed });
}

/** Lets the figure follow new choices, except where the player has already changed it by hand. */
export function followChoices(ruleset: Ruleset, draft: Draft, choices: Choices): Draft {
  const { auto, look } = draft;
  const before = identityOf(ruleset, draft.choices);
  const after = identityOf(ruleset, choices);
  const newPeople = before.people?.id !== after.people?.id || before.peopleText !== after.peopleText;
  let body = look;
  if (newPeople && auto.people) {
    const next = peopleLook(after);
    if (next.species !== look.species || !before.people) {
      body = patchLook(next, {
        outfit: { ...look.outfit, boots: next.outfit.boots === 'none' ? 'none' : look.outfit.boots === 'none' ? 'boots' : look.outfit.boots },
        gear: look.gear,
        pose: look.pose,
        seed: look.seed,
      });
    }
  }
  if (!auto.clothes && !auto.gear) return { ...draft, choices, look: body };
  const worn = outfitted(ruleset, choices, body, look.seed);
  const { primary, second, leather, metal, capeColor, hatColor } = look.outfit;
  const next = patchLook(worn, {
    ...(auto.clothes ? {} : { outfit: body.outfit }),
    ...(auto.gear ? {} : { gear: body.gear, pose: body.pose }),
  });
  return { ...draft, choices, look: auto.colors ? next : patchLook(next, { outfit: { primary, second, leather, metal, capeColor, hatColor } }) };
}

/* --------------------------------------------------------------- choices */

/** Drops picks that a new choice made impossible, such as the spells of another class. */
export function tidyChoices(ruleset: Ruleset, choices: Choices): Choices {
  let next = choices;
  for (let round = 0; round < 6; round++) {
    let changed = false;
    for (const step of ruleset.steps(next)) {
      for (const field of step.fields) {
        if (field.kind !== 'pick' || !(field.id in next)) continue;
        const now = picked(next, field.id);
        const allowed = now.filter((id) => field.options.includes(id));
        const kept = field.max > 0 ? allowed.slice(0, field.max) : [];
        if (kept.length === now.length) continue;
        next = { ...next, [field.id]: kept };
        changed = true;
      }
    }
    if (!changed) break;
  }
  return next;
}

/** Answers that have only one sensible value are filled in: a list with one option, a number with a start. */
export function fillObvious(ruleset: Ruleset, choices: Choices): Choices {
  let next = choices;
  for (let round = 0; round < 6; round++) {
    let changed = false;
    for (const field of ruleset.steps(next).flatMap((step) => step.fields)) {
      if (field.id in next) continue;
      if (field.kind === 'pick' && !field.optional && field.min > 0 && field.options.length === field.min && !field.repeat) next = { ...next, [field.id]: [...field.options] };
      else if (field.kind === 'number') next = { ...next, [field.id]: field.start };
      else continue;
      changed = true;
    }
    if (!changed) break;
  }
  return next;
}

export const levelField = (ruleset: Ruleset, choices: Choices): Extract<Field, { kind: 'number' }> | undefined =>
  ruleset
    .steps(choices)
    .flatMap((step) => step.fields)
    .find((field): field is Extract<Field, { kind: 'number' }> => field.kind === 'number' && field.id === 'level');

/** True when the player has answered this question, whether or not the answer is allowed. */
export function isAnswered(field: Field, choices: Choices): boolean {
  const value = choices[field.id];
  if (value === undefined || value === '') return false;
  if (field.kind === 'pick') return picked(choices, field.id).length >= Math.max(1, field.min);
  if (field.kind === 'assign') return typeof value === 'object' && field.slots.every((slot) => slot.id in (value as Record<string, number>));
  return true;
}

/* ---------------------------------------------------------------- drafts */

export function newDraft(ruleset: Ruleset, color: string, choices: Choices = {}, seed = randomSeed() % 100000): Draft {
  const all = fillObvious(ruleset, choices);
  return {
    v: 1,
    gameId: ruleset.meta.id,
    name: '',
    pronouns: '',
    playerName: '',
    choices: all,
    look: suggestLook(ruleset, all, seed),
    auto: FOLLOW,
    color,
    ownPicture: true,
  };
}

export const isHumanoidSpec = (spec: Character['appearance'] | undefined) => spec?.builder === 'humanoid';

/** Opens a saved character in the creator. */
export function draftOf(character: Character, ruleset: Ruleset): Draft {
  const look = isHumanoidSpec(character.appearance) ? completeLook(character.appearance.params) : suggestLook(ruleset, character.choices, 1);
  return {
    v: 1,
    id: character.id,
    gameId: character.gameId,
    name: character.name,
    pronouns: character.pronouns ?? '',
    playerName: character.playerName ?? '',
    choices: character.choices,
    look,
    auto: KEEP,
    color: character.color,
    portrait: character.portrait,
    ownPicture: character.sheet.extra.ownPicture !== false,
  };
}

/** The record to save. Play values of an existing character stay, and new maximum values are respected. */
export function toCharacter(draft: Draft, ruleset: Ruleset, old?: Character, now = Date.now()): Character {
  const sheet = ruleset.derive(draft.choices);
  return {
    v: 1,
    id: old?.id ?? draft.id ?? newId(),
    name: draft.name.trim() || 'Nameless hero',
    gameId: draft.gameId,
    createdAt: old?.createdAt ?? now,
    updatedAt: now,
    ...(draft.pronouns.trim() ? { pronouns: draft.pronouns.trim() } : {}),
    ...(draft.playerName.trim() ? { playerName: draft.playerName.trim() } : {}),
    level: sheet.level,
    headline: sheet.headline,
    // Some games ask for the name among their questions. The one from the last page counts.
    choices: 'name' in draft.choices || ruleset.steps(draft.choices).some((step) => step.fields.some(isName)) ? { ...draft.choices, name: draft.name.trim() || 'Nameless hero' } : draft.choices,
    sheet: { ...emptySheet(), ...old?.sheet, extra: { ...old?.sheet.extra, ownPicture: draft.ownPicture }, vitals: fitVitals(old, ruleset, sheet) },
    appearance: figureSpec(draft.look),
    ...(draft.portrait ? { portrait: draft.portrait } : {}),
    color: draft.color,
  };
}

/** When a level or a new choice raises a maximum, what was full stays full. */
function fitVitals(old: Character | undefined, ruleset: Ruleset, next: DerivedSheet): Record<string, number> {
  if (!old) return {};
  const before = new Map(ruleset.derive(old.choices).vitals.map((vital) => [vital.id, vital]));
  const vitals: Record<string, number> = {};
  for (const vital of next.vitals) {
    const now = old.sheet.vitals[vital.id];
    if (now === undefined) continue;
    const was = before.get(vital.id);
    const gained = was && vital.style === 'pool' && vital.max > was.max && now >= was.start && was.start === was.max ? vital.max - was.max : 0;
    vitals[vital.id] = Math.min(vital.max, Math.max(0, now + gained));
  }
  return vitals;
}

/* ----------------------------------------------------------------- words */

export const signed = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);
/** What to print large for a trait or a skill: the game's own word for it, or the modifier with its sign. */
export const shownValue = (one: { modifier: number; shown?: string }) => one.shown ?? signed(one.modifier);

export const listWords = (words: readonly string[], joiner = 'and'): string =>
  words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} ${joiner} ${words[words.length - 1]}`;

/** Three ideas out of many, the same ones for the same seed. */
export function someOf<T>(list: readonly T[], count: number, seed: number): T[] {
  const random = seeded(seed);
  return [...list]
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .slice(0, count)
    .map(({ item }) => item);
}
