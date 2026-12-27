import { createContext, useContext } from 'react';
import type { SessionState, Viewer } from '@/core/session';
import type { Ruleset } from '@/rules/types';

/** What the parts of the table screen share. The session itself comes from the session hooks. */
export interface TableUi {
  ruleset: Ruleset;
  viewer: Viewer;
  isGm: boolean;
  /** The open tab of the side panel. */
  tab: string;
  setTab: (tab: string) => void;
  /** The character on the Sheet tab. */
  characterId: string | null;
  openCharacter: (id: string) => void;
  /** Starts giving this device to somebody else. */
  passTo: (personId: string) => void;
}

export const TableContext = createContext<TableUi | null>(null);

export function useTable(): TableUi {
  const table = useContext(TableContext);
  if (!table) throw new Error('This only works inside an open table');
  return table;
}

export const personOf = (session: SessionState, id: string | null | undefined) => (id ? session.participants[id] : undefined);
