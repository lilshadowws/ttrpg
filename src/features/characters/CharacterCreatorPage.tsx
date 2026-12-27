import { useEffect, useState } from 'react';
import { GiMeeple } from 'react-icons/gi';
import { useParams, useSearchParams } from 'react-router';
import { GamePicker } from '@/app/GamePicker';
import { gameMeta, useActiveGame, useActiveGameId, useRuleset } from '@/core/game';
import { useDoc } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { GameMeta } from '@/rules/types';
import { EmptyState, LinkButton, Page, PageHeader, Spinner } from '@/ui';
import { HeroMaker } from './creator/HeroMaker';
import { draftOf } from './model';

/** Another screen can ask for the hero: `?then=/play/abc?bring=:id`. Only addresses inside the app count. */
function useThen(): string | undefined {
  const [search] = useSearchParams();
  const then = search.get('then');
  return then?.startsWith('/') && !then.startsWith('//') ? then : undefined;
}

/** Makes a new hero for the chosen game, or changes a saved one. */
export default function CharacterCreatorPage() {
  const { id } = useParams();
  const game = useActiveGame();
  if (id) return <EditHero key={id} id={id} />;
  if (!game) {
    return (
      <Page>
        <PageHeader title="Which game is your hero for?">Every game asks different questions. You only see the ones that belong to yours.</PageHeader>
        <GamePicker className="mt-8" />
      </Page>
    );
  }
  return <NewHero key={game.id} game={game} />;
}

function NewHero({ game }: { game: GameMeta }) {
  const [search] = useSearchParams();
  return <HeroMaker goOn={search.has('continue')} game={game} ruleset={useRuleset(game.id)} then={useThen()} />;
}

function EditHero({ id }: { id: string }) {
  const character = useDoc<Character>('characters', id);
  const [active, setActive] = useActiveGameId();
  const gameId = character?.gameId;
  // The screen takes the colours of the hero's own game.
  useEffect(() => {
    if (gameId && gameId !== active && gameMeta(gameId)) setActive(gameId);
  }, [gameId, active, setActive]);
  if (character === undefined) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    );
  }
  const game = gameMeta(character?.gameId);
  if (!character || !game) return <Missing />;
  return <Loaded key={character.id} character={character} game={game} />;
}

function Loaded({ character, game }: { character: Character; game: GameMeta }) {
  const ruleset = useRuleset(game.id);
  const [search] = useSearchParams();
  const then = useThen();
  // Changes from elsewhere while the creator is open do not throw away what is being typed here.
  const [old] = useState(() => {
    const level = Number(search.get('level'));
    const draft = draftOf(character, ruleset);
    return { character, draft: level > character.level ? { ...draft, choices: { ...draft.choices, level } } : draft };
  });
  const [first] = useState(() => {
    const wanted = search.get('page');
    if (wanted) return wanted;
    return ruleset.check(old.draft.choices).find((problem) => problem.severity !== 'warning')?.stepId;
  });
  return <HeroMaker game={game} ruleset={ruleset} old={old} firstPage={first} then={then} />;
}

export function Missing() {
  return (
    <div className="grid h-full place-items-center p-8">
      <EmptyState
        icon={GiMeeple}
        title="This hero is not on this device"
        action={
          <LinkButton to="/characters" variant="primary">
            All characters
          </LinkButton>
        }
      >
        Heroes are saved in the browser where they were made. Save one as a file to bring it to another device.
      </EmptyState>
    </div>
  );
}
