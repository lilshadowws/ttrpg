import { create } from 'zustand';
import { newId } from '@/core/ids';
import { allowed, dispatch, getSession, getViewer, type SessionState, type Viewer } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { openSessionTab } from '@/core/shell';
import { toast } from '@/ui';
import { GM_PAGE, type JournalPage } from './journalSlice';
import { gmId, peopleOf } from './lib';

/** The tab of the side panel that holds the notes. */
export const NOTES_TAB = 'notes';

/** Which page lies open on this device, and what has been read. */
export const useJournalUi = create<{ open: string | null; editing: boolean; seen: Record<string, number> }>(() => ({ open: null, editing: false, seen: {} }));

export function openPage(id: string, editing = false): void {
  useJournalUi.setState({ open: id, editing });
  openSessionTab(NOTES_TAB);
}

export const closePage = () => useJournalUi.setState({ open: null, editing: false });

const emptyGmPage = (session: SessionState): JournalPage => ({ id: GM_PAGE, name: 'My own notes', text: '', byId: gmId(session) ?? '', visibility: 'gm', updatedAt: 0 });

/** A page as it is now. The game master's own page exists before anything is written on it. */
export function pageOf(session: SessionState, id: string): JournalPage | undefined {
  return sliceOf(session, 'journal')[id] ?? (id === GM_PAGE ? emptyGmPage(session) : undefined);
}

/** Every page this person can read: the game master's own first, then the newest. */
export function pagesOf(session: SessionState, viewer: Viewer): JournalPage[] {
  const pages = Object.values(sliceOf(session, 'journal')).filter((page) => page.id !== GM_PAGE);
  pages.sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
  return viewer.role === 'gm' ? [pageOf(session, GM_PAGE)!, ...pages] : pages;
}

/** Changes parts of a page, on top of whatever others wrote in the meantime. */
export function writePage(id: string, patch: Partial<Omit<JournalPage, 'id' | 'byId' | 'updatedAt'>>): void {
  const session = getSession();
  const page = session && pageOf(session, id);
  if (page) void dispatch({ type: 'journal/save', payload: { page: { ...page, ...patch, updatedAt: Date.now() } } });
}

/** Starts a page and opens it for writing. Only the writer and the game master can read it until it is shared. */
export function startPage(name = ''): void {
  const viewer = getViewer();
  if (!viewer) return;
  const page: JournalPage = { id: newId(), name, text: '', byId: viewer.id, visibility: viewer.role === 'gm' ? 'gm' : [viewer.id], updatedAt: Date.now() };
  void dispatch({ type: 'journal/save', payload: { page } });
  openPage(page.id, true);
}

/** Adds a line to the end of the game master's own page. */
export function addToNotes(line: string): void {
  const session = getSession();
  if (!session) return;
  const text = pageOf(session, GM_PAGE)?.text ?? '';
  writePage(GM_PAGE, { text: text.trim() ? `${text.trimEnd()}\n${line}` : line });
  toast('Added to your notes');
}

export const mayWrite = (page: JournalPage) => allowed({ type: 'journal/save', payload: { page: { ...page, updatedAt: page.updatedAt + 1 } } }).ok;
export const mayDelete = (page: JournalPage) => page.id !== GM_PAGE && allowed({ type: 'journal/remove', payload: { id: page.id } }).ok;

/** Who can read a page, in words for this person. */
export function readersOf(page: JournalPage, viewer: Viewer, session: SessionState): string {
  if (page.visibility === 'all') return page.open ? 'Everyone writes' : 'Everyone';
  const you = viewer.role === 'gm' || page.byId === viewer.id || (page.visibility !== 'gm' && page.visibility.includes(viewer.id));
  const others = peopleOf(session).filter(
    (person) => person.id !== viewer.id && (person.role === 'gm' || person.id === page.byId || (page.visibility !== 'gm' && page.visibility.includes(person.id))),
  );
  const names = others.map((person) => person.name);
  if (!names.length) return 'Only you';
  return you ? `You and ${names.join(', ')}` : names.join(', ');
}

/** The first words of a page, without any marks. */
export function snippet(text: string): string {
  const line = text.split('\n').find((one) => one.trim()) ?? '';
  return line
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_all, name: string, shown?: string) => shown ?? name)
    .replace(/^[#>\-*\s]+/, '')
    .replace(/[*_`]/g, '')
    .slice(0, 140);
}

/** Every name a text links to, in lower case. */
export const namesIn = (text: string) => [...text.matchAll(/\[\[([^\]|\n]+)/g)].map((match) => match[1]!.trim().toLowerCase());

/** All pages somebody can read, as one text. */
export function journalText(session: SessionState, viewer: Viewer): string {
  const pages = pagesOf(session, viewer).filter((page) => page.text.trim());
  return [`# ${session.name}`, ...pages.map((page) => `## ${page.name}\n\n${page.text.trim()}`)].join('\n\n').concat('\n');
}
