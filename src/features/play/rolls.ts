import type { Character } from '@/core/types/character';
import type { RollSpec, Ruleset, Scene } from '@/rules/types';

/** The roll of one hero for a check of the scene: their own numbers, with the difficulty that the scene sets. */
export function rollFor(ruleset: Ruleset, character: Character, check: Scene['checks'][number]): RollSpec {
  const sheet = ruleset.derive(character.choices);
  const own = check.trait ? (sheet.traits.find((one) => one.id === check.trait) ?? sheet.skills.find((one) => one.id === check.trait))?.roll : undefined;
  if (!own) return check.roll;
  const harder = own.target && check.roll.modifier ? check.roll.modifier : 0;
  return {
    ...own,
    label: `${check.label}, ${own.label}`,
    ...(own.target ? {} : check.roll.target ? { target: check.roll.target } : {}),
    ...(harder ? { modifier: own.modifier + harder, parts: [...(own.parts ?? []), { label: harder > 0 ? 'Easier here' : 'Harder here', value: harder }] } : {}),
  };
}
