/**
 * What the rest of the app uses of the board. Everything here is light: the 3D board, the ready boards and the
 * panels load when they are needed.
 */

import { lazy } from 'react';
import { useSlice, useViewer } from '@/core/session';
import type * as Shelf from './library/shelf';
import type * as Table from './library/table';
import { useBoardUi } from './play/ui';

export type { FoeOptions, FoeOrder, PutOptions } from './library/table';
export type { FoundBoard, ShelfBoard } from './library/shelf';
export { openBoardPicker, type PickerOptions } from './library/picker';

/** The board of the running session with all its tools. Fills its parent, which has to be positioned. */
export const BoardStage = lazy(() => import('./BoardStage'));

/** Side panel for the game master: boards at the table, figures, creatures to add, light and weather. 400 px wide. */
export const EncounterPanel = lazy(() => import('./panel/EncounterPanel'));

/** The dialog behind `openBoardPicker()`, for a screen that wants to show it itself. */
export const PickBoard = lazy(() => import('./library/PickBoard'));

/** Whether there is a board for this person to look at. The game master may look at one that nobody else sees yet. */
export function useHasBoard(): boolean {
  const encounter = useSlice('encounter');
  const viewer = useViewer();
  const looking = useBoardUi((ui) => ui.sceneId);
  if (!encounter) return false;
  if (encounter.activeId && encounter.scenes[encounter.activeId]) return true;
  return viewer?.role === 'gm' && looking !== null && encounter.scenes[looking] !== undefined;
}

/**
 * Puts creatures on the open board: entity ids, or `{ entity, count, name }`. They find free squares close to each
 * other, a good distance away from the heroes. `{ hidden: true }` keeps them from the players at first.
 */
export const addFoes: typeof Table.addFoes = async (...args) => (await import('./library/table')).addFoes(...args);

/** Puts a board on the table, with the creatures planned for it and the heroes at its start. Resolves to its scene id. */
export const putOnTable: typeof Table.putOnTable = async (...args) => (await import('./library/table')).putOnTable(...args);

/** Boards that fit words like "tavern" or "graveyard", best first. `found.make()` draws one for `putOnTable`. */
export const findBoards: typeof Shelf.findBoards = async (...args) => (await import('./library/shelf')).findBoards(...args);

/** Pictures of figures for lists: `useTokenPicture(entry.tokenId)` for the turn order, `useFigurePicture(entity.figure)` for a creature. Null until ready. */
export { useFigurePicture, useTokenPicture } from './library/figurePicture';
