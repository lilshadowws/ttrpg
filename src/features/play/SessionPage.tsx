import { useEffect, useState } from 'react';
import { GiRoundTable } from 'react-icons/gi';
import { useParams, useSearchParams } from 'react-router';
import { dispatch, getSession, openLocalSession, useSessionValue } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { collection } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { EmptyState, LinkButton, Spinner, toast } from '@/ui';
import { Table } from './Table';

/** Somebody went away to make a hero and is back: the hero sits down at the table with them. */
async function bring(characterId: string, forId: string | null) {
  const session = getSession();
  const character = await collection<Character>('characters').get(characterId);
  if (!session || !character || character.gameId !== session.gameId || sliceOf(session, 'characters')[characterId]) return;
  const verdict = await dispatch({ type: 'characters/add', payload: { character, ownerId: forId && session.participants[forId] ? forId : null } });
  toast(verdict.ok ? { text: `${character.name} is at the table`, tone: 'good' } : { text: verdict.reason, tone: 'bad' });
}

/** Opens a table by its address. It stays open when you leave the screen, so you can look something up and come back. */
export default function SessionPage() {
  const { id = '' } = useParams();
  const openId = useSessionValue((session) => session.id);
  const [missing, setMissing] = useState<string | null>(null);
  const [query, setQuery] = useSearchParams();
  const newcomer = query.get('bring');
  const forId = query.get('for');

  useEffect(() => {
    let live = true;
    void openLocalSession(id).then((found) => {
      if (live && !found) setMissing(id);
    });
    return () => {
      live = false;
    };
  }, [id]);

  const open = openId === id;
  useEffect(() => {
    if (!open || !newcomer) return;
    setQuery({}, { replace: true });
    void bring(newcomer, forId);
  }, [open, newcomer, forId, setQuery]);

  if (open) return <Table key={id} />;
  return (
    <div className="grid h-full place-items-center p-8">
      {missing === id ? (
        <EmptyState
          icon={GiRoundTable}
          title="This table is not here"
          action={
            <LinkButton to="/play" variant="primary">
              Show my tables
            </LinkButton>
          }
        >
          It was deleted, or it is saved on another device.
        </EmptyState>
      ) : (
        <Spinner label="Opening the table" />
      )}
    </div>
  );
}
