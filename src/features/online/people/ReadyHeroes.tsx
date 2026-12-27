import { use, useMemo } from 'react';
import { useRuleset } from '@/core/game';
import { useSlice } from '@/core/session/hooks';
import { collection } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { adventureOf, useRunning } from '@/features/play/adventure';
import { heroTools, readyCharacter, readyFor, type Ready } from '@/features/play/heroes';
import { cx } from '@/ui';

/** Portraits that were painted ahead of time, when the characters bring some. */
type Pictures = { heroPicture?: (id: string, gameId?: string) => string | undefined };

/** Finished heroes of the table's game, for people who want to play right away. */
export default function ReadyHeroes({
  gameId,
  color,
  busy,
  onPick,
}: {
  gameId: string;
  color: string;
  /** The hero who is on the way to the table. */
  busy: string | null;
  /** `make` builds the character and puts it into the library of this device. */
  onPick: (id: string, make: () => Promise<Character>) => void;
}) {
  const ruleset = useRuleset(gameId);
  const tools = use(heroTools());
  const running = useRunning();
  const atTable = useSlice('characters');
  const heroes = useMemo(
    () =>
      readyFor(tools, ruleset, adventureOf(ruleset, running)).map((hero) => ({
        ...hero,
        picture: (tools as Pictures).heroPicture?.(hero.id, gameId),
      })),
    [tools, ruleset, running, gameId],
  );
  const taken = new Set(Object.values(atTable ?? {}).map(({ character }) => character.name));
  const make = (hero: Ready) => async () => {
    const character = await readyCharacter(ruleset, hero, color);
    await collection<Character>('characters').put(character);
    return character;
  };
  return (
    <ul className="mt-4 grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-4">
      {heroes
        .filter((hero) => !taken.has(hero.name))
        .map((hero) => (
          <li key={hero.id}>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => onPick(hero.id, make(hero))}
              className={cx(
                'paper plaque flex h-full w-full items-center gap-4 bg-panel p-4 text-left shadow-card transition-[transform,box-shadow] duration-200',
                'enabled:hover:-translate-y-1 enabled:hover:shadow-pop disabled:cursor-default @4xl:flex-col @4xl:items-start @4xl:gap-3',
                busy !== null && busy !== hero.id && 'opacity-55',
              )}
            >
              {hero.picture && (
                <img
                  src={hero.picture}
                  alt=""
                  className="size-17 shrink-0 rounded-control object-cover object-top @4xl:h-40 @4xl:w-full"
                />
              )}
              <span className="min-w-0">
                <span className="block font-display text-2xl">{hero.name}</span>
                <span className="mt-0.5 block text-sm text-soft">
                  {busy === hero.id ? 'On the way to the table' : hero.pitch}
                </span>
              </span>
            </button>
          </li>
        ))}
    </ul>
  );
}
