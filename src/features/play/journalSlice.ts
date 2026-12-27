import type { Id, SessionAction, Slice, Visibility } from '@/core/session/types';
import { ALLOWED, refuse } from '@/core/session/types';
import { canSee } from '@/core/session/visibility';

/** One page of the notes at a table: a person, a place, a clue, what happened last time. */
export interface JournalPage {
  id: Id;
  name: string;
  /** Simple Markdown. `[[Name]]` leads to a hero, a rule or another page. */
  text: string;
  /** Whoever started it. */
  byId: Id;
  visibility: Visibility;
  /** Everyone who can read it may write in it too. */
  open?: boolean;
  updatedAt: number;
}

export type JournalState = Record<Id, JournalPage>;

export interface JournalActions {
  /** Adds a page or replaces the one with the same id. */
  'journal/save': { page: JournalPage };
  'journal/remove': { id: Id };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends JournalActions {}
  interface SessionSlices {
    journal: JournalState;
  }
}

/** The game master's own page. It is always there, also before anything is written on it. */
export const GM_PAGE = 'gm';
export const PAGE_LIMIT = 200;
export const TEXT_LIMIT = 20_000;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const views = new WeakMap<JournalState, Map<Id, JournalState>>();

export const journalSlice: Slice<JournalState> = {
  key: 'journal',
  keepOnUndo: true,
  initial: () => ({}),
  reduce(slice, action) {
    const known = action as { [T in keyof JournalActions]: SessionAction<T, JournalActions[T]> }[keyof JournalActions];
    switch (known.type) {
      case 'journal/save': {
        const { page } = known.payload;
        if (!slice[page.id] && Object.keys(slice).length >= PAGE_LIMIT) return slice;
        return same(slice[page.id], page) ? slice : { ...slice, [page.id]: page };
      }
      case 'journal/remove': {
        if (!slice[known.payload.id]) return slice;
        const { [known.payload.id]: _gone, ...rest } = slice;
        return rest;
      }
      default:
        return slice;
    }
  },
  redact(slice, viewer) {
    const mayRead = (page: JournalPage) => page.byId === viewer.id || canSee(page.visibility, viewer);
    const pages = Object.values(slice);
    if (pages.every(mayRead)) return slice;
    let known = views.get(slice);
    if (!known) views.set(slice, (known = new Map()));
    let view = known.get(viewer.id);
    if (!view) known.set(viewer.id, (view = Object.fromEntries(pages.filter(mayRead).map((page) => [page.id, page]))));
    return view;
  },
  canPerform(slice, actor, action) {
    if (actor.role === 'spectator') return refuse('Only people at the table write notes.');
    if (action.type === 'journal/remove') {
      const page = slice[(action.payload as JournalActions['journal/remove']).id];
      return !page || actor.role === 'gm' || page.byId === actor.id ? ALLOWED : refuse('Only the writer can delete this page.');
    }
    const page = (action.payload as JournalActions['journal/save'])?.page;
    if (typeof page?.name !== 'string' || typeof page.text !== 'string') return refuse('This page is broken.');
    if (page.text.length > TEXT_LIMIT) return refuse('This page is full. Start another one.');
    const old = slice[page.id];
    if (!old && Object.keys(slice).length >= PAGE_LIMIT) return refuse('The notes are full. Delete a page you no longer need.');
    if (actor.role === 'gm') return ALLOWED;
    if (page.id === GM_PAGE) return refuse('This page belongs to the game master.');
    if (!old) return page.byId === actor.id ? ALLOWED : refuse('You can only write as yourself.');
    if (old.byId === actor.id && page.byId === actor.id) return ALLOWED;
    if (!old.open || !canSee(old.visibility, actor)) return refuse('Only the writer can change this page.');
    // Someone else's open page: the words may change, who reads it may not.
    return same([old.byId, old.visibility, old.open], [page.byId, page.visibility, page.open]) ? ALLOWED : refuse('Only the writer decides who can read this page.');
  },
};
