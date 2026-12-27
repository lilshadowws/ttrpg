/** Opens the board picker from anywhere. Small on purpose: the picker itself loads when it is needed. */

import { lazy, Suspense } from 'react';
import { create } from 'zustand';
import { getSession, getViewer } from '@/core/session';

export interface PickerOptions {
  /** Words of the scene that needs a place, such as "tavern" or "graveyard". Fitting boards come first. */
  tags?: readonly string[];
}

const usePicker = create<{ open: PickerOptions | null }>(() => ({ open: null }));

const PickBoard = lazy(() => import('./PickBoard'));

/** Lets the game master choose a board for the open table. Does nothing for anybody else. */
export function openBoardPicker(options: PickerOptions = {}): void {
  if (getSession() && getViewer()?.role === 'gm') usePicker.setState({ open: options });
}

/** Sits above every screen and waits. */
export function BoardPickerHost() {
  const open = usePicker((state) => state.open);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <PickBoard tags={open.tags} onClose={() => usePicker.setState({ open: null })} />
    </Suspense>
  );
}
