import { Check, Plus } from 'lucide-react';
import { useState } from 'react';
import { GiMeeple } from 'react-icons/gi';
import { useSession, useSlice, useViewer } from '@/core/session/hooks';
import type { Verdict } from '@/core/session/types';
import { useAssetUrl, useCollection } from '@/core/storage';
import { isWaiting } from '@/core/sync/slices/room';
import type { Character } from '@/core/types/character';
import { confirm, cx, EmptyState, LinkButton, SectionTitle, Spinner, toast } from '@/ui';
import { bringCharacter, takeCharacter } from '../bringing';

/** Seats that the game master set up without a name are called this. */
const NOBODY_YET = /^Player \d+$/;

/**
 * Who do you play? Shows the characters in this device's library that fit the game of the open table, and those at
 * the table that wait for someone.
 */
export function PickCharacter({
  forId,
  onPick,
  className,
}: {
  /** The participant who gets the character. Default: whoever holds this device. */
  forId?: string;
  /** Called with the character's id once it is at the table. */
  onPick?: (characterId: string) => void;
  className?: string;
}) {
  const session = useSession();
  const viewer = useViewer();
  const atTable = useSlice('characters');
  const room = useSlice('room');
  const library = useCollection<Character>('characters');
  const [busy, setBusy] = useState<string | null>(null);
  if (!session || !viewer || !atTable) return null;

  const owner = forId ?? viewer.id;
  const mine = library?.filter((character) => character.gameId === session.gameId);
  // On another device this includes those that the game master keeps at a seat for somebody.
  const waiting = Object.values(atTable)
    .filter(({ ownerId, character }) =>
      viewer.role === 'gm' ? ownerId === null : isWaiting(session, character.id),
    )
    .map(({ ownerId, character }) => {
      const seat = ownerId ? session.participants[ownerId]?.name : undefined;
      // A seat without a player's name carries a number, or the name of the character.
      const named = seat && !NOBODY_YET.test(seat) && seat !== character.name;
      return { character, keptFor: named ? seat : undefined };
    });
  const mayTake = viewer.role === 'gm' || Boolean(room?.freeCharacters);

  const pick = async (character: Character, work: () => Promise<Verdict>) => {
    setBusy(character.id);
    const verdict = await work();
    setBusy(null);
    if (verdict.ok) onPick?.(character.id);
    else toast({ text: verdict.reason, tone: 'bad' });
  };
  const take = async (character: Character, keptFor?: string) => {
    const sure =
      !keptFor ||
      (await confirm({
        title: `Are you ${keptFor}?`,
        body: `${character.name} is kept for ${keptFor}. Take the character only if that is you.`,
        action: `Play ${character.name}`,
      }));
    if (sure) await pick(character, () => takeCharacter(character.id, owner));
  };

  return (
    <div className={cx('@container grid gap-8', className)}>
      {mayTake && waiting.length > 0 && (
        <section>
          <SectionTitle>Ready to play</SectionTitle>
          <p className="mt-1 text-soft">These characters are at the table and wait for a player.</p>
          <ul className="mt-4 grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
            {waiting.map(({ character, keptFor }) => (
              <li key={character.id}>
                <CharacterCard
                  character={character}
                  note={keptFor && `Kept for ${keptFor}`}
                  busy={busy === character.id}
                  disabled={busy !== null}
                  onPick={() => void take(character, keptFor)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <SectionTitle
          actions={
            mine && mine.length > 0 ? (
              <LinkButton to="/characters/new" size="sm" icon={Plus}>
                Make a new one
              </LinkButton>
            ) : undefined
          }
        >
          From your library
        </SectionTitle>
        {!mine ? (
          <Spinner className="mt-4" />
        ) : mine.length === 0 ? (
          <EmptyState
            icon={GiMeeple}
            title="No character for this game yet"
            className="mt-4 !py-9"
            action={
              <LinkButton to="/characters/new" variant="primary" icon={Plus}>
                Make a character
              </LinkButton>
            }
          >
            Make one now, step by step. The table stays open, and you bring the character here when it is done.
          </EmptyState>
        ) : (
          <ul className="mt-4 grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
            {mine.map((character) => {
              const entry = atTable[character.id];
              return (
                <li key={character.id}>
                  <CharacterCard
                    character={character}
                    here={entry?.ownerId === owner}
                    busy={busy === character.id}
                    disabled={
                      busy !== null || (entry !== undefined && entry.ownerId !== null)
                    }
                    onPick={() =>
                      void pick(character, () =>
                        entry ? takeCharacter(character.id, owner) : bringCharacter(character, owner),
                      )
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function CharacterCard({
  character,
  note,
  here,
  busy,
  disabled,
  onPick,
}: {
  character: Character;
  note?: string;
  here?: boolean;
  busy: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  const portrait = useAssetUrl(character.portrait);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      className={cx(
        'paper plaque flex h-full w-full items-center gap-4 bg-panel p-3.5 text-left shadow-card transition-[transform,box-shadow] duration-200',
        'enabled:hover:-translate-y-1 enabled:hover:shadow-pop disabled:cursor-default',
        disabled && !here && !busy && 'opacity-55',
      )}
    >
      <span
        className="grid size-17 shrink-0 place-items-center overflow-hidden rounded-control text-white"
        style={{ background: character.color }}
      >
        {portrait ? (
          <img src={portrait} alt="" className="size-full object-cover" />
        ) : (
          <GiMeeple size={38} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-display text-2xl">{character.name}</span>
        <span className="mt-0.5 line-clamp-2 block text-sm text-soft">{character.headline}</span>
        {note && <span className="mt-1 block text-sm font-semibold text-accent-text">{note}</span>}
      </span>
      {busy && <Spinner label="" className="!gap-0" />}
      {here && (
        <span className="flex items-center gap-1 text-sm font-semibold text-good">
          <Check size={17} /> At the table
        </span>
      )}
    </button>
  );
}
