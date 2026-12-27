import { ArrowLeft, Check, Eye, FileText, Lock, MoreHorizontal, NotebookPen, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fileName, saveFile } from '@/core/files';
import { dispatch, useSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { Button, EmptyState, Field, IconButton, Markdown, Menu, SearchInput, Select, TextInput, toast, type SelectOption } from '@/ui';
import { useTable } from './context';
import { closePage, journalText, mayDelete, mayWrite, namesIn, openPage, pageOf, pagesOf, readersOf, snippet, startPage, useJournalUi, writePage } from './journal';
import { GM_PAGE, type JournalPage } from './journalSlice';
import { peopleOf } from './lib';
import { LinkedText } from './LinkedText';
import { NameLinks } from './NameLinks';
import { PanelTitle } from './parts';
import { useDraft } from './useDraft';

/** The notebook of the table: people, places, clues, promises. Each page is private or shared. */
export function JournalPanel() {
  const { open } = useJournalUi();
  const session = useSession()!;
  const page = open ? pageOf(session, open) : undefined;
  useSeen();
  return page ? <PageView key={page.id} page={page} /> : <PageList />;
}

/** While the notes are on the screen, nothing in them counts as new. */
function useSeen() {
  const session = useSession()!;
  const journal = sliceOf(session, 'journal');
  useEffect(() => {
    useJournalUi.setState((ui) => ({ seen: { ...ui.seen, [session.id]: Date.now() } }));
  }, [journal, session.id]);
}

/** How many pages others wrote since this person looked last. */
export function useNewPages(): number {
  const session = useSession();
  const { viewer } = useTable();
  const { seen } = useJournalUi();
  const [start] = useState(Date.now);
  if (!session) return 0;
  const since = seen[session.id] ?? start;
  return pagesOf(session, viewer).filter((page) => page.byId !== viewer.id && page.id !== GM_PAGE && page.updatedAt > since && page.text.trim()).length;
}

function PageList() {
  const { viewer } = useTable();
  const session = useSession()!;
  const [query, setQuery] = useState('');
  const pages = pagesOf(session, viewer);
  const words = query.trim().toLowerCase();
  const shown = words ? pages.filter((page) => `${page.name}\n${page.text}`.toLowerCase().includes(words)) : pages;
  return (
    <div className="grid grid-cols-1 gap-4">
      <PanelTitle
        action={
          <span className="flex items-center gap-1">
            <Button size="sm" icon={Plus} onClick={() => startPage()}>
              New page
            </Button>
            {pages.some((page) => page.text.trim()) && (
              <IconButton icon={FileText} size="sm" label="Save all pages as text" onClick={() => saveFile(journalText(session, viewer), fileName(`${session.name}, notes`, 'md'), 'text/markdown')} />
            )}
          </span>
        }
      >
        Notes
      </PanelTitle>
      {pages.length > 6 && <SearchInput value={query} onChange={setQuery} placeholder="Search the notes" />}
      {shown.length > 0 && (
        <ul className="grid grid-cols-1 gap-1.5">
          {shown.map((page) => (
            <PageRow key={page.id} page={page} />
          ))}
        </ul>
      )}
      {!shown.length && words && <p className="py-4 text-center text-soft">No page says that.</p>}
      {pages.filter((page) => page.id !== GM_PAGE).length === 0 && !words && (
        <EmptyState icon={NotebookPen} title="Write down what matters">
          Who you met, what they want, where the key is. A page is private until you share it.
        </EmptyState>
      )}
    </div>
  );
}

function PageRow({ page }: { page: JournalPage }) {
  const { viewer } = useTable();
  const session = useSession()!;
  const shared = page.visibility === 'all';
  const Icon = shared ? UsersRound : Lock;
  return (
    <li>
      <button type="button" onClick={() => openPage(page.id)} className="w-full rounded-control bg-raised px-3 py-2.5 text-left hover:bg-line">
        <span className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate font-semibold">{page.name || 'A page without a name'}</span>
          <span className="flex shrink-0 items-center gap-1.5 self-center text-sm text-soft">
            <Icon size={14} /> {readersOf(page, viewer, session)}
          </span>
        </span>
        <span className="block truncate text-sm text-soft">{snippet(page.text) || 'Nothing on it yet'}</span>
      </button>
    </li>
  );
}

function PageView({ page }: { page: JournalPage }) {
  const { editing } = useJournalUi();
  const writable = mayWrite(page);
  return editing && writable ? <PageEditor page={page} /> : <PageReader page={page} writable={writable} />;
}

function PageReader({ page, writable }: { page: JournalPage; writable: boolean }) {
  const { viewer } = useTable();
  const session = useSession()!;
  const name = page.name.toLowerCase();
  const mentions = page.name ? pagesOf(session, viewer).filter((other) => other.id !== page.id && namesIn(other.text).includes(name)) : [];
  const remove = () => {
    void dispatch({ type: 'journal/remove', payload: { id: page.id } });
    closePage();
    toast({ text: `${page.name || 'The page'} is gone`, action: { label: 'Undo', run: () => void dispatch({ type: 'journal/save', payload: { page } }) } });
  };
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={closePage}>
          All notes
        </Button>
        <span className="flex items-center gap-1">
          {writable && (
            <Button size="sm" icon={Pencil} onClick={() => openPage(page.id, true)}>
              Write
            </Button>
          )}
          {mayDelete(page) && <Menu label="More" icon={MoreHorizontal} size="sm" items={[{ label: 'Delete this page', icon: Trash2, danger: true, onSelect: remove }]} />}
        </span>
      </div>
      <article className="paper plaque bg-panel p-5 shadow-card">
        <h2 className="font-display text-3xl text-balance">{page.name || 'A page without a name'}</h2>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-soft">
          <Eye size={15} /> {readersOf(page, viewer, session)}
        </p>
        {page.text.trim() ? (
          <NameLinks>
            <Markdown className="mt-4">{page.text}</Markdown>
          </NameLinks>
        ) : (
          <p className="mt-4 text-soft">Nothing on it yet.</p>
        )}
      </article>
      {mentions.length > 0 && (
        <section>
          <h3 className="font-display text-xl">Mentioned on</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {mentions.map((other) => (
              <li key={other.id}>
                <Button size="sm" onClick={() => openPage(other.id)}>
                  {other.name || 'A page without a name'}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PageEditor({ page }: { page: JournalPage }) {
  const { viewer } = useTable();
  const [name, setName] = useDraft(page.name, (next) => writePage(page.id, { name: next.trim().slice(0, 80) }));
  const [text, setText] = useDraft(page.text, (next) => writePage(page.id, { text: next }));
  const own = page.id === GM_PAGE;
  // A page nobody wrote anything on is not worth keeping.
  const done = () => {
    if (!name.trim() && !text.trim() && !own) {
      closePage();
      void dispatch({ type: 'journal/remove', payload: { id: page.id } });
    } else openPage(page.id);
  };
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-2xl">{own ? page.name : 'Write a page'}</h2>
        <Button size="sm" variant="primary" icon={Check} onClick={done}>
          Done
        </Button>
      </div>
      {!own && (
        <Field label="Name">
          <TextInput autoFocus={!page.name} value={name} onChange={(event) => setName(event.target.value)} placeholder="The old mill" maxLength={80} />
        </Field>
      )}
      <LinkedText label="Text" except={`page/${page.id}`} autoFocus={own || !!page.name} rows={14} value={text} onChange={setText} placeholder={'Write [[ and a name to link a hero, a creature or another page.\n\n- A line with a dash makes a list\n**Two stars** make it bold'} />
      {!own && (page.byId === viewer.id || viewer.role === 'gm') && <Readers page={page} />}
    </div>
  );
}

function Readers({ page }: { page: JournalPage }) {
  const { viewer, ruleset } = useTable();
  const session = useSession()!;
  const gm = viewer.role === 'gm';
  const mine: SelectOption<string> = { value: 'me', label: gm ? 'Only you' : `You and the ${ruleset.meta.gameMasterTitle}` };
  const options: SelectOption<string>[] = [mine, { value: 'all', label: 'Everyone at the table' }, { value: 'open', label: 'Everyone, and they may write too' }];
  // The game master can slip a page to one player, or read along on the page of one.
  if (gm) for (const person of peopleOf(session)) if (person.role === 'player') options.push({ value: person.id, label: `Only ${person.name} and you`, group: 'One player' });
  const value = page.visibility === 'all' ? (page.open ? 'open' : 'all') : page.visibility === 'gm' ? 'me' : gm ? (page.visibility[0] ?? 'me') : 'me';
  const choose = (next: string) => {
    if (next === 'all' || next === 'open') writePage(page.id, { visibility: 'all', open: next === 'open' });
    else writePage(page.id, { visibility: next === 'me' ? (gm ? 'gm' : [viewer.id]) : [next], open: false });
  };
  return (
    <Field label="Who can read it">
      <Select value={options.some((one) => one.value === value) ? value : 'me'} onChange={choose} options={options} />
    </Field>
  );
}
