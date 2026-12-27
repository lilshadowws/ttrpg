import { ArrowLeft, Copy, MoreHorizontal, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { GiBookshelf } from 'react-icons/gi';
import { Link, useNavigate, useParams } from 'react-router';
import { useActiveGame, useRuleset } from '@/core/game';
import type { Ruleset } from '@/rules/types';
import { Button, cx, Dialog, EmptyState, Field, IconButton, LinkButton, Menu, SearchInput, Select, toast } from '@/ui';
import { PackNotice } from '../settings/PackNotice';
import { catalogue, facetName, matches, search, type Entry, type Filters, type Shelf } from './catalogue';
import { EntryPage } from './Entry';
import { homebrewPackId, removeHomebrew } from './homebrew';
import { CreatureEditor, OptionEditor } from './HomebrewEditor';

/** Everything the chosen game knows: options, creatures, places, conditions and words. */
export default function CompendiumPage() {
  const game = useActiveGame();
  if (!game) {
    return (
      <div className="grid h-full place-items-center p-8">
        <EmptyState
          icon={GiBookshelf}
          title="Which game do you want to look up?"
          action={
            <LinkButton to="/" variant="primary">
              Choose a game
            </LinkButton>
          }
        >
          The compendium shows the options, creatures and rules of the game you play.
        </EmptyState>
      </div>
    );
  }
  return <Library key={game.id} gameId={game.id} />;
}

function Library({ gameId }: { gameId: string }) {
  const ruleset = useRuleset(gameId);
  const { collection, id } = useParams();
  const navigate = useNavigate();
  const shelves = useMemo(() => catalogue(ruleset), [ruleset]);
  const shelf = shelves.find((one) => one.id === collection) ?? shelves[0];
  const [query, setQuery] = useState('');
  const words = useDeferredValue(query);
  const [draft, setDraft] = useState<{ from: Entry; editing: boolean } | null>(null);
  const [starting, setStarting] = useState(false);
  if (!shelf) return null;
  const entry = id ? shelf.entries.find((one) => one.id === id) : undefined;
  const writable = shelf.entries[0]?.thing.kind === 'option' || shelf.entries[0]?.thing.kind === 'creature';

  return (
    <div className="flex h-full max-lg:flex-col">
      {/* Shelves */}
      <nav aria-label="Shelves" className="flex w-60 shrink-0 flex-col overflow-y-auto px-3 py-6 max-lg:hidden">
        <h1 className="px-3 pb-4 font-display text-4xl">Compendium</h1>
        <ul className="grid grid-cols-1 gap-0.5">
          {shelves.map(({ id: shelfId, label, icon: Icon, entries }) => (
            <li key={shelfId} className="min-w-0">
              <Link
                to={`/compendium/${shelfId}`}
                aria-current={shelfId === shelf.id ? 'page' : undefined}
                className={cx('flex h-10 items-center gap-3 rounded-control px-3 font-medium', shelfId === shelf.id ? 'paper bg-panel text-ink' : 'text-soft hover:bg-raised hover:text-ink')}
              >
                <Icon size={20} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                <span className="nums text-sm opacity-70">{entries.length}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className={cx('flex min-h-0 w-full flex-col border-line lg:w-96 lg:shrink-0 lg:border-x', entry && 'max-lg:hidden')}>
        <div className="grid gap-3 p-4 lg:pt-6">
          <Select className="lg:hidden" aria-label="Shelf" value={shelf.id} onChange={(next) => void navigate(`/compendium/${next}`)} options={shelves.map((one) => ({ value: one.id, label: `${one.label} (${one.entries.length})` }))} />
          <div className="flex gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder={`Search ${shelf.label.toLowerCase()}`} className="min-w-0 flex-1" />
            {writable && <IconButton icon={Plus} label="Make your own" className="!bg-raised hover:!bg-line" onClick={() => (entry ? setDraft({ from: entry, editing: false }) : setStarting(true))} />}
          </div>
        </div>
        <Results key={shelf.id} ruleset={ruleset} shelves={shelves} shelf={shelf} query={words} selected={entry?.id} />
      </div>

      <section aria-label="Entry" className={cx('min-h-0 min-w-0 flex-1 overflow-y-auto', !entry && 'max-lg:hidden')}>
        <PackNotice ruleset={ruleset} className="m-6 mb-0" />
        {entry ? (
          <div key={`${shelf.id}/${entry.id}`} className="mx-auto max-w-3xl p-6 max-lg:p-4">
            <IconButton icon={ArrowLeft} label="Back to the list" className="mb-2 lg:hidden" onClick={() => void navigate(`/compendium/${shelf.id}`)} />
            <EntryPage ruleset={ruleset} shelf={shelf} entry={entry} actions={writable && <EntryMenu gameId={gameId} entry={entry} onDraft={(editing) => setDraft({ from: entry, editing })} onGone={() => void navigate(`/compendium/${shelf.id}`)} />} />
          </div>
        ) : (
          <div className="grid h-full place-items-center p-8">
            <EmptyState icon={shelf.icon} title={shelf.label}>
              {shelf.help || 'Choose something from the list to read it.'}
            </EmptyState>
          </div>
        )}
      </section>
      {starting && <StartFrom shelf={shelf} onClose={() => setStarting(false)} onPick={(from) => (setStarting(false), setDraft({ from, editing: false }))} />}
      {draft && <Editor ruleset={ruleset} {...draft} onClose={() => setDraft(null)} onSaved={(saved) => (setDraft(null), void navigate(`/compendium/${shelf.id}/${saved}`))} />}
    </div>
  );
}

function Editor({ ruleset, from, ...rest }: { ruleset: Ruleset; from: Entry; editing: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  if (from.thing.kind === 'creature') return <CreatureEditor ruleset={ruleset} from={from.thing.entity} {...rest} />;
  if (from.thing.kind === 'option') return <OptionEditor ruleset={ruleset} def={from.thing.def} from={from.thing.option} {...rest} />;
  return null;
}

/** Your own things start as a copy, so that the rules can work with them from the first moment. */
function StartFrom({ shelf, onClose, onPick }: { shelf: Shelf; onClose: () => void; onPick: (entry: Entry) => void }) {
  const [id, setId] = useState(shelf.entries[0]!.id);
  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title={`Make your own ${shelf.singular.toLowerCase()}`}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => onPick(shelf.entries.find((entry) => entry.id === id)!)}>
            Go on
          </Button>
        </>
      }
    >
      <Field label="Which one is closest to your idea?" hint="Yours starts as a copy of it. The original stays as it is.">
        <Select value={id} onChange={setId} options={shelf.entries.map((entry) => ({ value: entry.id, label: entry.mark ? `${entry.name} (${entry.mark})` : entry.name }))} />
      </Field>
    </Dialog>
  );
}

function EntryMenu({ gameId, entry, onDraft, onGone }: { gameId: string; entry: Entry; onDraft: (editing: boolean) => void; onGone: () => void }) {
  const source = entry.thing.kind === 'option' ? entry.thing.option.source : entry.thing.kind === 'creature' ? entry.thing.entity.source : '';
  const own = source === homebrewPackId(gameId);
  const remove = async () => {
    const undo = await removeHomebrew(gameId, entry.id);
    onGone();
    toast({ text: `${entry.name} is gone`, action: { label: 'Undo', run: () => void undo() } });
  };
  return (
    <Menu
      label="More"
      icon={MoreHorizontal}
      items={[
        ...(own ? [{ label: 'Change it', icon: Pencil, onSelect: () => onDraft(true) }] : []),
        { label: own ? 'Make a copy' : 'Make your own version', icon: Copy, onSelect: () => onDraft(false) },
        ...(own ? (['line', { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void remove() }] as const) : []),
      ]}
    />
  );
}

function Results({ ruleset, shelves, shelf, query, selected }: { ruleset: Ruleset; shelves: Shelf[]; shelf: Shelf; query: string; selected: string | undefined }) {
  const [filters, setFilters] = useState<Filters>({});
  const list = useRef<HTMLUListElement>(null);
  const active = Object.values(filters).some(Boolean);
  const found = useMemo(() => search(shelf.entries, query).filter((entry) => matches(entry, filters)), [shelf, query, filters]);
  const elsewhere = useMemo(
    () => (query.trim().length < 2 ? [] : shelves.filter((one) => one !== shelf).map((one) => ({ one, count: search(one.entries, query).length })).filter(({ count }) => count > 0)),
    [shelves, shelf, query],
  );

  // Arrow keys walk through the list like through a book.
  const navigate = useNavigate();
  const walk = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const at = found.findIndex((entry) => entry.id === selected);
    const next = found[Math.min(found.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)))];
    if (next) void navigate(`/compendium/${shelf.id}/${next.id}`, { replace: true });
  };
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-current]');
    row?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  return (
    <>
      {shelf.facets.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {shelf.facets.map((facet) => (
            <FacetSelect key={facet.key} ruleset={ruleset} shelf={shelf} facet={facet} value={filters[facet.key] ?? ''} onChange={(value) => setFilters((old) => ({ ...old, [facet.key]: value }))} />
          ))}
          {active && <IconButton icon={X} label="Remove all filters" size="sm" onClick={() => setFilters({})} />}
        </div>
      )}
      <ul ref={list} onKeyDown={walk} className="min-h-0 flex-1 overflow-y-auto px-3 pb-6">
        {found.map((entry) => (
          <Row key={entry.id} shelf={shelf} entry={entry} selected={entry.id === selected} />
        ))}
        {found.length === 0 && (
          <li className="px-3 py-8 text-center text-soft">
            Nothing here fits.
            {active && (
              <button type="button" onClick={() => setFilters({})} className="mx-auto mt-2 block font-semibold text-accent-text underline underline-offset-3">
                Remove the filters
              </button>
            )}
          </li>
        )}
        {elsewhere.length > 0 && (
          <li className="mt-3 border-t border-line px-3 pt-3">
            <p className="text-sm text-soft">Also found in</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {elsewhere.map(({ one, count }) => (
                <Link key={one.id} to={`/compendium/${one.id}`} className="rounded-control bg-raised px-3 py-1.5 text-sm font-medium hover:bg-line">
                  {one.label} <span className="nums text-soft">{count}</span>
                </Link>
              ))}
            </div>
          </li>
        )}
      </ul>
    </>
  );
}

function Row({ shelf, entry, selected }: { shelf: Shelf; entry: Entry; selected: boolean }) {
  return (
    <li className="[contain-intrinsic-size:auto_3.75rem] [content-visibility:auto]">
      <Link
        to={`/compendium/${shelf.id}/${entry.id}`}
        aria-current={selected ? 'true' : undefined}
        className={cx('block rounded-control px-3 py-2', selected ? 'paper bg-panel text-ink' : 'hover:bg-raised')}
      >
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate font-semibold">{entry.name}</span>
          {entry.mark && <span className="shrink-0 text-sm text-soft">{entry.mark}</span>}
        </span>
        <span className="block truncate text-sm text-soft">{entry.summary}</span>
      </Link>
    </li>
  );
}

function FacetSelect({ ruleset, shelf, facet, value, onChange }: { ruleset: Ruleset; shelf: Shelf; facet: Shelf['facets'][number]; value: string; onChange: (value: string) => void }) {
  const options = useMemo(() => {
    const values = [...new Set(shelf.entries.flatMap((entry) => (entry.facets[facet.key] ?? []) as string | number | boolean | string[]))];
    const named = values.map((one) => ({ value: String(one), label: facetName(ruleset, facet.key, one), order: one }));
    named.sort((a, b) => (typeof a.order === 'number' && typeof b.order === 'number' ? a.order - b.order : a.label.localeCompare(b.label)));
    const text = (entry: { value: string; label: string }) =>
      facet.key === 'challenge' ? (shelf.entries.find((one) => String(one.facets.challenge) === entry.value)?.mark ?? entry.label) : facet.type === 'number' ? `${facet.label} ${entry.label}` : entry.label;
    return [{ value: '', label: facet.label }, ...named.map((entry) => ({ value: entry.value, label: text(entry) }))];
  }, [ruleset, shelf, facet]);
  return <Select aria-label={facet.label} value={value} onChange={onChange} options={options} className={cx('!h-9 !w-auto max-w-40 text-sm', value && 'paper')} />;
}
