import { SearchX } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useCollection } from '@/core/storage';
import { cx, EmptyState, SearchInput } from '@/ui';
import type { Board } from '../model/types';
import { blankShelf, fitOf, makerShelf, ownShelf, readyShelf, searchShelf, type ShelfBoard } from './shelf';
import { MapPicture } from './thumbs';

/** Everything on the shelf of a game, own boards first. */
export function useShelf(gameId: string): ShelfBoard[] {
  const saved = useCollection<Board>('boards');
  return useMemo(() => [...ownShelf(saved ?? [], gameId), ...makerShelf(gameId), ...readyShelf(gameId), ...blankShelf(gameId)], [saved, gameId]);
}

export const mapKey = (board: Pick<ShelfBoard, 'key' | 'updatedAt'>, seed?: number) => `${board.key}:${board.updatedAt}${seed === undefined ? '' : `:${seed}`}`;

export interface GalleryProps {
  shelf: readonly ShelfBoard[];
  /** Key of the chosen board. */
  value?: string | null;
  onPick: (board: ShelfBoard) => void;
  /** Double click, or Enter on the chosen one. */
  onOpen?: (board: ShelfBoard) => void;
  /** Words of the scene that needs a place. Fitting boards come first. */
  wanted?: readonly string[];
  /** Buttons beside the search. */
  extra?: ReactNode;
  className?: string;
}

/** A wall of small maps, sorted by where they are, with a search for places and moods. */
export function Gallery({ shelf, value, onPick, onOpen, wanted, extra, className }: GalleryProps) {
  const [query, setQuery] = useState('');
  const sections = useMemo(() => {
    if (query.trim()) {
      const found = searchShelf(shelf, query);
      return found.length ? [{ label: `${found.length} ${found.length === 1 ? 'board' : 'boards'} found`, boards: found }] : [];
    }
    const groups = new Map<string, ShelfBoard[]>();
    for (const board of shelf) groups.set(board.group, [...(groups.get(board.group) ?? []), board]);
    const all = [...groups].map(([label, boards]) => ({ label, boards }));
    if (!wanted?.length) return all;
    const fitting = shelf
      .map((board) => ({ board, score: fitOf(board, wanted) }))
      .filter(({ score, board }) => score >= 0.45 && board.kind !== 'blank')
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(({ board }) => board);
    return fitting.length ? [{ label: 'Fits this scene', boards: fitting }, ...all] : all;
  }, [shelf, query, wanted]);
  return (
    <div className={cx('grid content-start gap-7', className)}>
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Tavern, forest, crypt, ship" className="min-w-60 flex-1" />
        {extra}
      </div>
      {sections.map((section) => (
        <section key={section.label}>
          <h3 className="text-lg font-semibold">{section.label}</h3>
          <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-4">
            {section.boards.map((board) => (
              <li key={board.key}>
                <Tile board={board} chosen={board.key === value} onPick={() => onPick(board)} onOpen={onOpen && (() => onOpen(board))} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!sections.length && (
        <EmptyState icon={SearchX} title="No board like that">
          Try another word for the place, or take an empty board and draw it.
        </EmptyState>
      )}
    </div>
  );
}

function Tile({ board, chosen, onPick, onOpen }: { board: ShelfBoard; chosen: boolean; onPick: () => void; onOpen?: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onPick}
      onDoubleClick={onOpen}
      title={board.summary}
      className={cx(
        'paper plaque block w-full bg-panel p-2 text-left shadow-card outline-3 outline-transparent transition-[transform,box-shadow,outline-color] duration-200 ease-out hover:-translate-y-1 hover:shadow-pop focus-visible:outline-second',
        chosen && '-translate-y-1 !outline-second shadow-pop',
      )}
    >
      <MapPicture id={mapKey(board)} make={() => board.make()} className="aspect-[7/5] rounded-control" />
      <span className="block truncate px-1.5 pt-2 pb-1 font-semibold">{board.name}</span>
    </button>
  );
}
