import { UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dispatch, getSession } from '@/core/session';
import { useAssetUrl } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { PickCharacter } from '@/features/online';
import type { Ruleset } from '@/rules/types';
import { Button, cx, Dialog, SectionTitle, toast } from '@/ui';
import { charactersOf } from '../encounter/people';
import { latestFigures } from '../library/table';
import { director } from './director';
import { now, useBoard, type Now } from './now';
import { heroesFor, missingHeroes } from './party';
import { pickTool } from './ui';

/** Heroes this person may put on the board who are not on it yet. */
function waitingFor(at: Now): Character[] {
  const missing = missingHeroes(at.session, at.scene);
  return at.isGm ? missing : missing.filter((hero) => charactersOf(at.session)[hero.id]?.ownerId === at.viewer.id);
}

/** Puts figures of these heroes at the start and shows the first one. */
async function place(heroes: readonly Character[], ruleset: Ruleset): Promise<boolean> {
  const at = now();
  if (!at || !heroes.length) return false;
  const tokens = heroesFor(at.scene, heroes, ruleset, latestFigures(at.encounter));
  if (!tokens.length) {
    toast({ text: 'There is no free square at the start.', tone: 'bad' });
    return false;
  }
  const answer = await dispatch({ type: 'encounter/addTokens', payload: { sceneId: at.scene.id, tokens } });
  if (!answer.ok) {
    toast({ text: answer.reason, tone: 'bad' });
    return false;
  }
  pickTool('move');
  director()?.visit(tokens[0].id);
  toast({ text: tokens.length === 1 ? `${tokens[0].name} is on the board. Drag the figure to where it belongs.` : `${tokens.length} heroes are on the board.`, tone: 'good' });
  return true;
}

/** Somebody went to the creator from here. Their new hero goes onto the board as soon as it is back at the table. */
const AWAITED = 'board.awaited';

function useAwaited(at: Now | null, ruleset: Ruleset) {
  const characters = at?.session.slices.characters;
  useEffect(() => {
    const note = sessionStorage.getItem(AWAITED);
    if (!at || !note) return;
    const { table, known } = JSON.parse(note) as { table: string; known: string[] };
    if (table !== at.session.id) return sessionStorage.removeItem(AWAITED);
    const fresh = waitingFor(at).filter((hero) => !known.includes(hero.id));
    if (!fresh.length) return;
    sessionStorage.removeItem(AWAITED);
    void place(fresh, ruleset);
  }, [characters]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** The way for a hero onto the board: those at the table, saved ones, finished ones, and new ones. */
export function AddHero({ ruleset }: { ruleset: Ruleset }) {
  const at = useBoard();
  const [open, setOpen] = useState(false);
  useAwaited(at, ruleset);
  if (!at || at.viewer.role === 'spectator') return null;
  const waiting = waitingFor(at);
  // A player whose hero stands on the board has no use for it any more.
  if (!at.isGm && !waiting.length && Object.values(charactersOf(at.session)).some((entry) => entry.ownerId === at.viewer.id)) return null;
  return (
    <>
      <Button
        variant="primary"
        icon={UserPlus}
        className={cx('pointer-events-auto shadow-pop', waiting.length > 0 && 'ring-4 ring-accent-soft')}
        data-tip={waiting.length ? 'Heroes at this table who are not on the board yet' : 'Put a player character on the board'}
        data-tip-place="right"
        onClick={() => setOpen(true)}
      >
        Add hero
        {waiting.length > 0 && (
          <span className="nums ml-1 grid h-6 min-w-6 place-items-center rounded-full bg-second px-1.5 text-sm font-bold text-second-ink" aria-label={`${waiting.length} waiting`}>
            {waiting.length}
          </span>
        )}
      </Button>
      {open && <HeroDialog at={at} waiting={waiting} ruleset={ruleset} onClose={() => setOpen(false)} />}
    </>
  );
}

function HeroDialog({ at, waiting, ruleset, onClose }: { at: Now; waiting: readonly Character[]; ruleset: Ruleset; onClose: () => void }) {
  const put = async (heroes: readonly Character[]) => {
    if (await place(heroes, ruleset)) onClose();
  };
  /** The hero sits at the table now. Waits until this device knows about it, which can take a moment online. */
  const seated = async (id: string) => {
    for (let i = 0; i < 40; i++) {
      const session = getSession();
      const hero = session && charactersOf(session)[id]?.character;
      if (hero) return void put([hero]);
      await new Promise((done) => setTimeout(done, 100));
    }
    onClose();
  };
  return (
    <Dialog open size="lg" onClose={onClose} title="Add a hero to the board" description="The figure goes to the start. From there you can drag it anywhere.">
      <div
        className="grid gap-8"
        onClickCapture={(event) => {
          if (!(event.target as Element).closest('a[href*="characters/new"]')) return;
          sessionStorage.setItem(AWAITED, JSON.stringify({ table: at.session.id, known: Object.keys(charactersOf(at.session)) }));
        }}
      >
        {waiting.length > 0 && (
          <section>
            <SectionTitle
              actions={
                waiting.length > 1 && (
                  <Button size="sm" variant="primary" onClick={() => void put(waiting)}>
                    Add all {waiting.length}
                  </Button>
                )
              }
            >
              At the table, not on the board
            </SectionTitle>
            <ul className="mt-4 flex flex-wrap gap-3">
              {waiting.map((hero) => (
                <li key={hero.id}>
                  <Waiting hero={hero} onPick={() => void put([hero])} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <PickCharacter forId={at.isGm ? null : undefined} onPick={(id) => void seated(id)} />
      </div>
    </Dialog>
  );
}

function Waiting({ hero, onPick }: { hero: Character; onPick: () => void }) {
  const portrait = useAssetUrl(hero.portrait);
  return (
    <button type="button" onClick={onPick} className="flex items-center gap-3 rounded-control bg-raised py-2 pr-4 pl-2 text-left hover:bg-accent-soft">
      <span className="size-12 shrink-0 overflow-hidden rounded-full" style={{ background: hero.color }}>
        {portrait && <img src={portrait} alt="" className="size-full object-cover" />}
      </span>
      <span>
        <span className="block font-semibold">{hero.name}</span>
        <span className="block max-w-48 truncate text-sm text-soft">{hero.headline}</span>
      </span>
    </button>
  );
}
