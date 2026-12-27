import { ArrowUpRight, Search as SearchIcon } from 'lucide-react';
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { IconType } from 'react-icons';
import { GiCardboardBox, GiCog, GiD10, GiDiceEightFacesEight, GiGraduateCap, GiMeeple, GiPassport, GiRollingDices, GiRoundTable, GiSaveArrow, GiTreasureMap } from 'react-icons/gi';
import { useNavigate } from 'react-router';
import { create } from 'zustand';
import { useActiveGame, useRuleset } from '@/core/game';
import type { SessionState } from '@/core/session';
import { useShortcut } from '@/core/shortcuts';
import { useCollection, type StoredDoc } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { catalogue, search, type Entry, type Shelf } from '@/features/compendium/catalogue';
import type { GameId, Ruleset } from '@/rules/types';
import { cx, Dialog, Drawer, Kbd, LinkButton, Spinner } from '@/ui';

// The page of a creature has a 3D figure on it, and the first screen should not wait for that.
const EntryPage = lazy(() => import('@/features/compendium/Entry').then((part) => ({ default: part.EntryPage })));

const useSearch = create<{ open: boolean; peek: { shelf: Shelf; entry: Entry } | null }>(() => ({ open: false, peek: null }));

export const openSearch = () => useSearch.setState({ open: true });

/** Shows one entry of the compendium beside whatever is on the screen. */
export const peekAt = (peek: { shelf: Shelf; entry: Entry }) => useSearch.setState({ open: false, peek });

interface Hit {
  id: string;
  name: string;
  note: string;
  mark?: string;
  icon: IconType;
  to?: string;
  peek?: { shelf: Shelf; entry: Entry };
}

const PAGES: (Hit & { words: string })[] = [
  { id: 'p-play', name: 'Set up a table', note: 'Play', icon: GiRoundTable, to: '/play', words: 'play session campaign game start' },
  { id: 'p-join', name: 'Join a table with a code', note: 'Online', icon: GiPassport, to: '/online', words: 'online friends multiplayer code join' },
  { id: 'p-new', name: 'Make a character', note: 'Characters', icon: GiMeeple, to: '/characters/new', words: 'create hero new character sheet' },
  { id: 'p-chars', name: 'All characters', note: 'Characters', icon: GiMeeple, to: '/characters', words: 'heroes sheets' },
  { id: 'p-dice', name: 'Roll dice', note: 'Dice', icon: GiRollingDices, to: '/dice', words: 'throw tray roller' },
  { id: 'p-shop', name: 'Make your own dice and trays', note: 'Dice', icon: GiD10, to: '/dice/workshop', words: 'workshop design customise colours' },
  { id: 'p-boards', name: 'All boards', note: 'Boards', icon: GiTreasureMap, to: '/boards', words: 'maps battlemap presets draw' },
  { id: 'p-learn', name: 'Learn the game', note: 'Learn', icon: GiGraduateCap, to: '/learn', words: 'beginner tutorial help rules how to play' },
  { id: 'p-games', name: 'Change the game', note: 'Home', icon: GiCardboardBox, to: '/', words: 'pick choose switch system' },
  { id: 'p-backup', name: 'Save a backup', note: 'Settings', icon: GiSaveArrow, to: '/settings', words: 'export import move device file' },
  { id: 'p-settings', name: 'Settings', note: 'Graphics, text size, content packs', icon: GiCog, to: '/settings', words: 'options graphics quality contrast motion packs homebrew' },
];

const contains = (text: string, words: string[]) => words.every((word) => text.toLowerCase().includes(word));

/** Finds anything: a hero, a board, a rule, a page. Opens with Ctrl+K from every screen. */
export function SearchHost() {
  const { open, peek } = useSearch();
  const game = useActiveGame();
  useShortcut('mod+k', 'Search for anything', openSearch);
  return (
    <>
      <Dialog open={open} plain title="Search" onClose={() => useSearch.setState({ open: false })}>
        <Palette key={game?.id ?? 'none'} gameId={game?.id ?? null} />
      </Dialog>
      {peek && game && (
        <Suspense fallback={null}>
          <Peek gameId={game.id} {...peek} />
        </Suspense>
      )}
    </>
  );
}

/** Loads the rules next to the search, so that typing works from the first moment. */
function Rules({ gameId, onReady }: { gameId: GameId; onReady: (shelves: Shelf[]) => void }) {
  const ruleset = useRuleset(gameId);
  useEffect(() => onReady(catalogue(ruleset)), [ruleset, onReady]);
  return null;
}

function Palette({ gameId }: { gameId: GameId | null }) {
  const [query, setQuery] = useState('');
  const text = useDeferredValue(query);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [at, setAt] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const navigate = useNavigate();
  const characters = useCollection<Character>('characters');
  const sessions = useCollection<SessionState>('sessions');
  const boards = useCollection<StoredDoc>('boards');
  const sets = useCollection<StoredDoc>('dice.collections');

  const hits = useMemo<Hit[]>(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const here = <T extends StoredDoc>(all: readonly T[] | undefined) => (all ?? []).filter((one) => (!one.gameId || one.gameId === gameId) && contains(one.name, words));
    const own: Hit[] = [
      ...here(characters).map((one) => ({ id: one.id, name: one.name, note: one.headline ?? 'Character', icon: GiMeeple, to: `/characters/${one.id}` })),
      ...here(sessions).map((one) => ({ id: one.id, name: one.name, note: 'Table', icon: GiRoundTable, to: `/play/${one.id}` })),
      ...here(boards).map((one) => ({ id: one.id, name: one.name, note: 'Board', icon: GiTreasureMap, to: `/boards/${one.id}` })),
      ...here(sets).map((one) => ({ id: one.id, name: one.name, note: 'Dice set', icon: GiDiceEightFacesEight, to: '/dice' })),
    ];
    if (!words.length) return [...own.slice(0, 6), ...PAGES.slice(0, 6)];
    const pages = PAGES.filter((page) => contains(`${page.name} ${page.note} ${page.words}`, words));
    const named: Hit[] = [];
    const mentioned: Hit[] = [];
    for (const shelf of shelves) {
      for (const entry of search(shelf.entries, text).slice(0, 12)) {
        const hit: Hit = { id: `${shelf.id}/${entry.id}`, name: entry.name, note: `${shelf.singular}. ${entry.summary}`, mark: entry.mark, icon: shelf.icon, peek: { shelf, entry } };
        (contains(entry.name, words) ? named : mentioned).push(hit);
      }
    }
    const whole = words.join(' ');
    const order = (hit: Hit) => (hit.name.toLowerCase() === whole ? 0 : hit.name.toLowerCase().startsWith(whole) ? 1 : 2);
    named.sort((a, b) => order(a) - order(b));
    return [...own.slice(0, 8), ...named.slice(0, 24), ...pages.slice(0, 5), ...mentioned.slice(0, 12)];
  }, [text, shelves, characters, sessions, boards, sets, gameId]);

  const current = Math.min(at, hits.length - 1);
  const choose = (hit: Hit | undefined) => {
    if (!hit) return;
    useSearch.setState({ open: false, peek: hit.peek ?? null });
    if (hit.to) void navigate(hit.to);
  };
  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  return (
    <>
      {gameId && (
        <Suspense fallback={null}>
          <Rules gameId={gameId} onReady={setShelves} />
        </Suspense>
      )}
      <div className="flex items-center gap-3 border-b border-line px-5">
        <SearchIcon size={22} className="shrink-0 text-faint" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={hits[current] ? `hit-${current}` : undefined}
          aria-label="Search for anything"
          placeholder="A hero, a spell, a creature, a rule"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setAt(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setAt((current + (event.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(1, hits.length));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              choose(hits[current]);
            }
          }}
          className="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-faint"
        />
        <Kbd>Esc</Kbd>
      </div>
      <ul ref={list} id="search-results" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2">
        {hits.map((hit, index) => (
          <li
            key={hit.id}
            id={`hit-${index}`}
            role="option"
            aria-selected={index === current}
            onPointerMove={() => setAt(index)}
            onClick={() => choose(hit)}
            className={cx('flex cursor-pointer items-center gap-3 rounded-control px-3 py-2', index === current && 'bg-accent-soft')}
          >
            <hit.icon size={24} className="shrink-0 text-accent-text" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{hit.name}</span>
              <span className="block truncate text-sm text-soft">{hit.note}</span>
            </span>
            {hit.mark && <span className="shrink-0 text-sm text-soft">{hit.mark}</span>}
          </li>
        ))}
        {hits.length === 0 && <li className="px-3 py-10 text-center text-soft">Nothing is called that. Try a shorter word.</li>}
      </ul>
    </>
  );
}

/** Reads one entry without leaving the screen, so that a table stays open behind it. */
function Peek({ gameId, shelf, entry }: { gameId: GameId; shelf: Shelf; entry: Entry }) {
  const ruleset: Ruleset = useRuleset(gameId);
  const close = () => useSearch.setState({ peek: null });
  return (
    <Drawer
      open
      size="md"
      title={shelf.label}
      onClose={close}
      actions={
        <LinkButton to={`/compendium/${shelf.id}/${entry.id}`} icon={ArrowUpRight} onClick={close}>
          Open in the compendium
        </LinkButton>
      }
    >
      <Suspense fallback={<Spinner className="m-6" />}>
        <EntryPage ruleset={ruleset} shelf={shelf} entry={entry} />
      </Suspense>
    </Drawer>
  );
}
