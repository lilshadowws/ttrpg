import { Suspense, use, useMemo } from 'react';
import type { IconType } from 'react-icons';
import { GiGraduateCap, GiMeeple, GiRollingDices, GiRoundTable, GiTreasureMap } from 'react-icons/gi';
import { Link } from 'react-router';
import { GamePicker } from '@/app/GamePicker';
import { useActiveGame } from '@/core/game';
import type { SessionState } from '@/core/session';
import { useAssetUrl, useCollection, type StoredDoc } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { GameMeta } from '@/rules/types';
import { moodForGame } from '@/three';
import { ago, LinkButton, Page, PageHeader, SectionTitle } from '@/ui';
import { sampleParty } from './samples';
import { TableScene, type TableFigure } from './TableScene';

export default function HomePage() {
  const game = useActiveGame();
  if (!game) {
    return (
      <Page>
        <PageHeader title="What are we playing tonight?">
          Pick a box. Characters, dice, boards and rules follow the game you choose, and you can change it at any time.
        </PageHeader>
        <GamePicker className="mt-8" />
      </Page>
    );
  }
  return <GameHome key={game.id} game={game} />;
}

type SavedBoard = StoredDoc & { thumbnail?: string };

const samples = new Map<string, Promise<TableFigure[]>>();

/** The own heroes on the table, or an example party while there are none. */
function Party({ game, own }: { game: GameMeta; own: TableFigure[] }) {
  if (!own.length && !samples.has(game.id)) samples.set(game.id, sampleParty(game.id).catch(() => []));
  const figures = own.length ? own : use(samples.get(game.id)!);
  return <TableScene game={game} figures={figures} mood={moodForGame(game.id)} className="!absolute inset-0 animate-[fade_0.8s_both]" />;
}

function GameHome({ game }: { game: GameMeta }) {
  const characters = useCollection<Character>('characters');
  const sessions = useCollection<SessionState>('sessions');
  const boards = useCollection<SavedBoard>('boards');
  const mine = useMemo(() => (characters ?? []).filter((character) => character.gameId === game.id), [characters, game.id]);
  const figures = useMemo<TableFigure[]>(() => mine.slice(0, 5).map((character) => ({ spec: character.appearance, color: character.color })), [mine]);
  const recent = useMemo<Recent[]>(() => {
    const all: Recent[] = [
      ...mine.map((one) => ({ id: one.id, name: one.name, note: one.headline ?? 'Character', to: `/characters/${one.id}`, at: one.updatedAt, icon: GiMeeple, picture: one.portrait, color: one.color })),
      ...(sessions ?? []).filter((one) => one.gameId === game.id).map((one) => ({ id: one.id, name: one.name, note: tableNote(one), to: `/play/${one.id}`, at: one.updatedAt, icon: GiRoundTable })),
      ...(boards ?? []).filter((one) => one.gameId === game.id).map((one) => ({ id: one.id, name: one.name, note: 'Board', to: `/boards/${one.id}`, at: one.updatedAt, icon: GiTreasureMap, picture: one.thumbnail })),
    ];
    return all.sort((a, b) => b.at - a.at).slice(0, 6);
  }, [mine, sessions, boards, game.id]);
  const lastTable = (sessions ?? []).filter((one) => one.gameId === game.id).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const ready = characters && sessions && boards;

  return (
    <>
      <section className="relative h-[min(62vh,40rem)] min-h-104">
        {ready && (
          <Suspense>
            <Party game={game} own={figures} />
          </Suspense>
        )}
        <div className="absolute inset-0 bg-linear-to-r from-table via-table/55 via-35% to-transparent to-65%" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-table to-transparent" />
        <div className="relative flex h-full max-w-3xl flex-col justify-end px-5 pb-10 md:px-10">
          <h1 className="font-display text-[clamp(3.25rem,6.4vw,6.25rem)] leading-[0.88]">{game.name}</h1>
          <p className="mt-4 max-w-[42ch] text-lg text-soft">{game.tagline}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {lastTable ? (
              <LinkButton to={`/play/${lastTable.id}`} variant="primary" size="lg" icon={GiRoundTable}>
                Back to {lastTable.name}
              </LinkButton>
            ) : (
              <LinkButton to="/play" variant="primary" size="lg" icon={GiRoundTable}>
                Set up a table
              </LinkButton>
            )}
            <LinkButton to="/characters/new" size="lg" icon={GiMeeple}>
              Make a character
            </LinkButton>
          </div>
        </div>
      </section>

      <div className="grid gap-12 px-5 pt-2 pb-16 md:px-10">
        {recent.length > 0 && (
          <section>
            <SectionTitle>On your shelf</SectionTitle>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {recent.map((item) => (
                <li key={item.id}>
                  <RecentCard item={item} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <SectionTitle>{recent.length ? 'Make something new' : 'Where to start'}</SectionTitle>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Start to="/learn" icon={GiGraduateCap} title="Learn the game">
              Never played before? Read the basics in five minutes and try your first roll.
            </Start>
            <Start to="/characters/new" icon={GiMeeple} title="Make a character">
              Step by step, with help at every choice. You get a sheet, a picture and a 3D figure.
            </Start>
            <Start to="/boards" icon={GiTreasureMap} title="Build a board">
              Draw a place to explore or take a ready one, and put creatures on it.
            </Start>
            <Start to="/dice" icon={GiRollingDices} title="Roll some dice">
              Pick your dice, make them your own and throw them on your tray.
            </Start>
          </ul>
        </section>
      </div>
    </>
  );
}

interface Recent {
  id: string;
  name: string;
  note: string;
  to: string;
  at: number;
  icon: IconType;
  picture?: string;
  color?: string;
}

function tableNote(session: SessionState): string {
  const players = Object.values(session.participants).filter((one) => one.role === 'player').length;
  return players === 1 ? 'Table with 1 player' : `Table with ${players} players`;
}

function RecentCard({ item }: { item: Recent }) {
  const picture = useAssetUrl(item.picture);
  return (
    <Link to={item.to} className="paper plaque group flex h-full items-center gap-4 bg-panel p-4 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-pop">
      <span
        className="grid size-18 shrink-0 place-items-center overflow-hidden rounded-control bg-accent-soft text-accent-text"
        style={item.color && !picture ? { background: item.color, color: '#fff' } : undefined}
      >
        {picture ? <img src={picture} alt="" className="size-full object-cover" /> : <item.icon size={38} />}
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 font-display text-2xl">{item.name}</span>
        <span className="mt-1 block truncate text-sm text-soft">{item.note}</span>
        <span className="block text-sm text-faint">{ago(item.at)}</span>
      </span>
    </Link>
  );
}

function Start({ to, icon: Icon, title, children }: { to: string; icon: IconType; title: string; children: string }) {
  return (
    <li>
      <Link to={to} className="group flex h-full flex-col rounded-panel bg-panel p-6 transition-colors hover:bg-raised">
        <Icon size={44} className="text-accent-text transition-transform duration-300 ease-out group-hover:-rotate-8 group-hover:scale-110" />
        <span className="mt-5 font-display text-3xl">{title}</span>
        <span className="mt-2 text-soft">{children}</span>
      </Link>
    </li>
  );
}
