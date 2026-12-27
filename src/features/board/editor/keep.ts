/** Own boards on this device. */
import { assets, collection } from '@/core/storage';
import { copyBoard } from '../model/board';
import type { Board } from '../model/types';
import { saveThumbnail } from '../library/thumbs';

export type SavedBoard = Board & { thumbnail?: string };

export const boards = () => collection<SavedBoard>('boards');

/** A copy with its own id. The small picture stays with the board it was made for. */
export function ownCopy(board: SavedBoard, changes: Partial<Board> = {}): SavedBoard {
  const { thumbnail: _, ...rest } = board;
  return copyBoard(rest, changes);
}

/** Saves the board with a fresh small picture for the lists. */
export async function keepBoard(board: Board): Promise<void> {
  const before = await boards().get(board.id);
  const thumbnail = await saveThumbnail(board).catch(() => undefined);
  await boards().put({ ...board, ...(thumbnail ? { thumbnail } : {}) });
  if (thumbnail && before?.thumbnail && before.thumbnail !== thumbnail) await assets.remove(before.thumbnail);
}
