import { Copy, Download, EllipsisVertical, FileUp, PencilLine, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { GiMeeple } from 'react-icons/gi';
import { useNavigate } from 'react-router';
import { OPENABLE, openFile, pickFile } from '@/core/files';
import { gameMeta, useActiveGame } from '@/core/game';
import { getPref, useCollection } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { ago, Button, EmptyState, LinkButton, Menu, Notice, Page, PageHeader, SearchInput, Segmented, Spinner } from '@/ui';
import { peoplePicture, rolePicture } from './creator/pictures';
import { HeroCard } from './HeroCard';
import { copyHero, removeHero, saveHeroes } from './library';
import type { Draft } from './model';

/** All heroes on this device, the ones of the chosen game first. */
export default function CharactersPage() {
  const game = useActiveGame();
  const all = useCollection<Character>('characters');
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'game' | 'all'>('game');
  const waiting = game && getPref<{ draft: Draft; at: number } | null>(`hero-draft:${game.id}`, null);

  if (!all) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    );
  }
  const mine = game ? all.filter((hero) => hero.gameId === game.id) : all;
  const others = all.length - mine.length;
  const scoped = scope === 'all' || !game ? all : mine;
  const words = query.trim().toLowerCase();
  const shown = words ? scoped.filter((hero) => `${hero.name} ${hero.headline ?? ''} ${hero.playerName ?? ''} ${gameMeta(hero.gameId)?.name ?? ''}`.toLowerCase().includes(words)) : scoped;
  const open = async () => {
    const file = await pickFile(OPENABLE);
    if (file) openFile(file);
  };

  return (
    <Page wide>
      <PageHeader
        title={game ? `Heroes for ${game.name}` : 'Heroes'}
        actions={
          <>
            <Button variant="ghost" icon={FileUp} onClick={() => void open()}>
              Open a file
            </Button>
            {all.length > 0 && (
              <LinkButton to="/characters/new" variant="primary" icon={Plus}>
                New hero
              </LinkButton>
            )}
          </>
        }
      >
        {all.length > 0 ? 'Each one has a sheet to play with, a figure for the board and pages to print.' : 'Your hero gets a sheet, a figure for the board and pages to print.'}
      </PageHeader>

      {waiting && (
        <Notice tone="info" className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p>
            <strong>{waiting.draft.name || 'A hero you began'}</strong> is not finished yet, last changed {ago(waiting.at)}.
          </p>
          <LinkButton to="/characters/new?continue=1" size="sm">
            Go on
          </LinkButton>
        </Notice>
      )}

      {all.length > 0 && (
        <div className="mt-7 flex flex-wrap items-center gap-3">
          {game && others > 0 && (
            <Segmented
              label="Which heroes"
              value={scope}
              onChange={setScope}
              options={[
                { value: 'game', label: game.name },
                { value: 'all', label: 'All games' },
              ]}
            />
          )}
          {scoped.length > 6 && <SearchInput value={query} onChange={setQuery} placeholder="Search by name, class or player" className="w-80 max-w-full" />}
        </div>
      )}

      {shown.length > 0 ? (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(14.5rem,1fr))] gap-5">
          {shown.map((hero) => (
            <li key={hero.id} className="animate-rise">
              <HeroCard character={hero} to={`/characters/${hero.id}`} showGame={scope === 'all' || !game}>
                <HeroMenu hero={hero} />
              </HeroCard>
            </li>
          ))}
        </ul>
      ) : words ? (
        <p className="mt-10 text-center text-lg text-soft">No hero fits “{query}”.</p>
      ) : (
        <FirstHero gameName={game?.name} others={others} />
      )}
    </Page>
  );
}

function HeroMenu({ hero }: { hero: Character }) {
  const navigate = useNavigate();
  return (
    <div className="cloth rounded-control bg-table/80">
      <Menu
        label={`More for ${hero.name}`}
        icon={EllipsisVertical}
        size="sm"
        items={[
          { label: 'Change', icon: PencilLine, onSelect: () => void navigate(`/characters/${hero.id}/edit`) },
          { label: 'Make a copy', icon: Copy, onSelect: () => void copyHero(hero) },
          { label: 'Save as a file', icon: Download, onSelect: () => void saveHeroes([hero], hero.name) },
          { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void removeHero(hero) },
        ]}
      />
    </div>
  );
}

/** Before the first hero there is a small crowd that shows what is possible. */
function FirstHero({ gameName, others }: { gameName?: string; others: number }) {
  const crowd = [peoplePicture('katari'), rolePicture('paladin'), peoplePicture('groda'), rolePicture('wizard'), peoplePicture('clank'), rolePicture('ranger'), peoplePicture('elf')].filter((one) => one !== undefined);
  return (
    <EmptyState
      className="mt-8"
      icon={crowd.length ? undefined : GiMeeple}
      title="Who do you want to be?"
      action={
        <LinkButton to="/characters/new" variant="primary" size="lg" icon={Plus}>
          Make your first hero
        </LinkButton>
      }
    >
      {crowd.length > 0 && (
        <span className="mb-4 flex justify-center -space-x-5" aria-hidden="true">
          {crowd.map((src) => (
            <img key={src} src={src} alt="" className="size-24 max-md:size-16" />
          ))}
        </span>
      )}
      Answer a few questions{gameName ? ` for ${gameName}` : ''}, or take one of four ready heroes and play in a minute.
      {others > 0 && ` You have ${others} ${others === 1 ? 'hero' : 'heroes'} for other games.`}
    </EmptyState>
  );
}
