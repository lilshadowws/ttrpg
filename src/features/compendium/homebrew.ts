import { gameMeta, type SavedPack } from '@/core/game';
import { newId } from '@/core/ids';
import { packs } from '@/core/packs';
import type { ContentPack, Entity, EntityAction, GameId, RollSpec, RuleOption, Ruleset } from '@/rules/types';
import { parseDice, respec, spec } from '@/rules/shared/roll';

/** The person's own options and creatures live in one pack for each game, which can be shared like any other pack. */
export const homebrewPackId = (gameId: GameId) => `homebrew-${gameId}`;

async function ownPack(gameId: GameId): Promise<SavedPack> {
  const id = homebrewPackId(gameId);
  const at = Date.now();
  return (
    (await packs().get(id)) ?? {
      format: 'tabletop-content-pack' as ContentPack['format'],
      version: 1,
      id,
      name: `My ${gameMeta(gameId)?.name ?? 'homebrew'} homebrew`,
      gameId,
      collections: {},
      entities: [],
      enabled: true,
      createdAt: at,
      updatedAt: at,
    }
  );
}

/** An id nobody else uses, readable enough to find it in a file. */
export function homebrewId(name: string): string {
  const words = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `my-${words || 'own'}-${newId(6)}`;
}

export async function saveOption(gameId: GameId, collection: string, option: RuleOption): Promise<void> {
  const pack = await ownPack(gameId);
  const others = (pack.collections[collection] ?? []).filter((one) => one.id !== option.id);
  await packs().save({ ...pack, enabled: true, collections: { ...pack.collections, [collection]: [...others, { ...option, source: pack.id, homebrew: true }] } });
}

export async function saveCreature(gameId: GameId, entity: Entity): Promise<void> {
  const pack = await ownPack(gameId);
  await packs().save({ ...pack, enabled: true, entities: [...pack.entities.filter((one) => one.id !== entity.id), { ...entity, gameId, source: pack.id, homebrew: true }] });
}

/** Takes something out of the person's own pack. Returns a function that brings it back. */
export async function removeHomebrew(gameId: GameId, id: string): Promise<() => Promise<unknown>> {
  const pack = await ownPack(gameId);
  await packs().save({
    ...pack,
    collections: Object.fromEntries(Object.entries(pack.collections).map(([key, options]) => [key, options.filter((one) => one.id !== id)])),
    entities: pack.entities.filter((one) => one.id !== id),
  });
  return () => packs().save(pack);
}

/* ------------------------------------------------------------------ attacks */

/** The roll to hit of this game, taken from any creature that has one. */
function attackTemplate(ruleset: Ruleset): RollSpec | undefined {
  for (const entity of ruleset.entities) for (const action of entity.actions) if (action.attack) return action.attack;
  return undefined;
}

export interface AttackDraft {
  /** Bonus to hit, or null when it needs no roll. */
  bonus: number | null;
  /** "2d6+3", or empty. */
  damage: string;
  damageType: string;
}

export function readAttack(action: EntityAction): AttackDraft {
  const damage = action.damage?.[0];
  return { bonus: action.attack ? action.attack.modifier : null, damage: damage?.notation ?? '', damageType: damage?.damageType ?? '' };
}

/** Puts the numbers of the form back into an action, in the way this game rolls. */
export function writeAttack(ruleset: Ruleset, action: EntityAction, draft: AttackDraft): EntityAction {
  const { attack: _attack, damage: _damage, ...rest } = action;
  const next: EntityAction = rest;
  const base = action.attack ?? attackTemplate(ruleset);
  if (draft.bonus !== null && base) {
    next.attack = respec({ ...base, label: action.name }, { modifier: draft.bonus, parts: [{ label: 'Attack', value: draft.bonus }] });
  }
  const { dice, modifier } = parseDice(draft.damage, 'damage');
  if (dice.length || modifier) {
    next.damage = [
      spec({
        label: `${action.name}, damage`,
        gameId: ruleset.meta.id,
        rollType: 'damage',
        dice,
        parts: [{ label: 'Bonus', value: modifier }],
        modifier,
        ...(draft.damageType.trim() && { damageType: draft.damageType.trim().toLowerCase() }),
      }),
      ...(action.damage?.slice(1) ?? []),
    ];
  }
  return next;
}
