import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSession, useSlice, useViewer } from '@/core/session/hooks';
import { useAssetUrl, useCollection } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { Avatar, Button, Dialog, toast } from '@/ui';
import { bringCharacter } from '../bringing';
import { PickCharacter } from '../people/PickCharacter';
import { useOnline } from '../state';

/** What a player at an online table is asked about their own characters. */
export function OwnCharacters() {
  const guest = useOnline((state) => state.guest);
  if (guest?.phase.at !== 'in' || guest.visit.as !== 'player') return null;
  return (
    <>
      <WhoDoYouPlay key={guest.visit.id} />
      <ChangedAtHome />
      <JustMade />
    </>
  );
}

function CharacterNote({
  character,
  children,
  actions,
}: {
  character: Character;
  children: string;
  actions: React.ReactNode;
}) {
  const portrait = useAssetUrl(character.portrait);
  return (
    <div
      role="status"
      className="paper pointer-events-auto grid animate-rise gap-3 rounded-card bg-panel p-4 shadow-pop"
    >
      <div className="flex items-center gap-3">
        <Avatar name={character.name} src={portrait} color={character.color} size={40} />
        <p className="min-w-0">{children}</p>
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

/** The character was changed at home since the last game, for example for a new level. Only the player knows which counts. */
function ChangedAtHome() {
  const changed = useOnline((state) => state.changedAtHome);
  const settle = async (id: string, use: 'home' | 'table') => {
    const { settleCharacter } = await import('../joining');
    await settleCharacter(id, use);
  };
  return changed.map((character) => (
    <CharacterNote
      key={character.id}
      character={character}
      actions={
        <>
          <Button size="sm" variant="primary" onClick={() => void settle(character.id, 'home')}>
            Use mine
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void settle(character.id, 'table')}>
            Keep the one at the table
          </Button>
        </>
      }
    >
      {`You changed ${character.name} at home. Which version do you want to play?`}
    </CharacterNote>
  ));
}

/** Somebody left the table to make a character, and now it is done. */
function JustMade() {
  const { pathname } = useLocation();
  const session = useSession();
  const atTable = useSlice('characters');
  const library = useCollection<Character>('characters');
  const navigate = useNavigate();
  const [known, setKnown] = useState<ReadonlySet<string> | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = useMemo(() => library?.map((character) => character.id), [library]);
  useEffect(() => {
    if (ids && !known) setKnown(new Set(ids));
  }, [ids, known]);
  // Not while they are still at it.
  if (!session || !atTable || !library || !known || /^\/characters\/(new|[^/]+\/edit)/.test(pathname)) return null;
  const fresh = library.find(
    (character) =>
      character.gameId === session.gameId && !known.has(character.id) && !atTable[character.id],
  );
  if (!fresh) return null;
  const settled = () => setKnown(new Set(known).add(fresh.id));
  const bring = async () => {
    setBusy(true);
    const verdict = await bringCharacter(fresh);
    setBusy(false);
    if (!verdict.ok) {
      toast({ text: verdict.reason, tone: 'bad' });
      return;
    }
    settled();
    void navigate(`/play/${session.id}`);
  };
  return (
    <CharacterNote
      character={fresh}
      actions={
        <>
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void bring()}>
            Bring to the table
          </Button>
          <Button size="sm" variant="ghost" onClick={settled}>
            Not now
          </Button>
        </>
      }
    >
      {`${fresh.name} is ready. Do you want to play them at ${session.name}?`}
    </CharacterNote>
  );
}

/** The first thing at a new table. Asked once, because the same choice is in the party list all evening. */
function WhoDoYouPlay() {
  const { pathname } = useLocation();
  const session = useSession();
  const viewer = useViewer();
  const characters = useSlice('characters');
  const [asked, setAsked] = useState(false);
  const hasOne = Object.values(characters ?? {}).some((entry) => entry.ownerId === viewer?.id);
  useEffect(() => {
    if (hasOne) setAsked(true);
  }, [hasOne]);
  if (asked || hasOne || !session || !viewer || pathname !== `/play/${session.id}`) return null;
  const name = session.participants[viewer.id]?.name;
  return (
    <Dialog
      open
      size="lg"
      tone="cloth"
      title="Who do you play?"
      description={`Welcome to ${session.name}${name ? `, ${name}` : ''}.`}
      onClose={() => setAsked(true)}
      actions={
        <Button variant="ghost" onClick={() => setAsked(true)}>
          Decide later
        </Button>
      }
    >
      <PickCharacter onPick={() => setAsked(true)} />
    </Dialog>
  );
}
