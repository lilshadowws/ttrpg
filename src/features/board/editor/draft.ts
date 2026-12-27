/** The board that is being drawn, what was done to it, and how the tools are set. */
import { create } from 'zustand';
import type { Board, BoardPatch, Id, LightSpec, OpeningKind, WallKind } from '../model/types';
import { applyPatch, invertPatch, isEmptyPatch, mergePatches } from '../model/board';
import type { HeightMode, Stamp } from '../model/edit';
import type { TerrainId } from '../model/terrain';

export type DraftTool = 'choose' | 'ground' | 'height' | 'room' | 'wall' | 'door' | 'thing' | 'creature' | 'light' | 'note' | 'copy' | 'erase';

/** Something on the board that is chosen, to be moved, turned or described. */
export interface Picked {
  kind: 'prop' | 'light' | 'pin' | 'creature' | 'wall';
  id: Id;
}

export interface ToolSettings {
  tool: DraftTool;
  ground: { terrain: TerrainId; shape: 'brush' | 'box' | 'fill'; size: number };
  height: { mode: HeightMode; size: number };
  room: { floor: TerrainId; wall: WallKind };
  wall: { kind: WallKind; shape: 'line' | 'box'; remove: boolean };
  door: { opening: OpeningKind; locked: boolean; secret: boolean };
  thing: { kind: string; many: boolean; size: number; rot: number; scale: number };
  creature: { id: string; side: 'foe' | 'ally' | 'neutral'; hidden: boolean };
  light: Pick<LightSpec, 'color' | 'bright' | 'dim' | 'flicker'>;
  note: { what: 'note' | 'start' | 'zone'; zone: Id | null; color: string; size: number };
  erase: { size: number; ground: boolean; walls: boolean; props: boolean; creatures: boolean; notes: boolean };
}

interface Draft extends ToolSettings {
  board: Board | null;
  /** The board lies on a table where people play. Its changes go there, and the table undoes them. */
  send: ((patch: BoardPatch) => void) | null;
  /** Patches that take back what was done, the latest last. */
  past: readonly BoardPatch[];
  future: readonly BoardPatch[];
  picked: Picked | null;
  stamp: Stamp | null;
}

export const useDraft = create<Draft>(() => ({
  board: null,
  send: null,
  past: [],
  future: [],
  picked: null,
  stamp: null,
  tool: 'ground',
  ground: { terrain: 'grass', shape: 'brush', size: 3 },
  height: { mode: 'raise', size: 3 },
  room: { floor: 'flagstone', wall: 'stone' },
  wall: { kind: 'stone', shape: 'line', remove: false },
  door: { opening: 'door', locked: false, secret: false },
  thing: { kind: 'oak', many: false, size: 5, rot: 0, scale: 1 },
  creature: { id: '', side: 'foe', hidden: false },
  light: { color: '#ffb066', bright: 3, dim: 6, flicker: true },
  note: { what: 'note', zone: null, color: '#ff8a5b', size: 3 },
  erase: { size: 2, ground: false, walls: true, props: true, creatures: true, notes: true },
}));

export const draft = useDraft.getState;

/** How many steps can be taken back. */
const MOST = 200;

type Part = Exclude<keyof ToolSettings, 'tool'>;

export function set<K extends Part>(part: K, patch: Partial<ToolSettings[K]>): void {
  useDraft.setState((now) => ({ [part]: { ...now[part], ...patch } }) as Partial<Draft>);
}

export function pickTool(tool: DraftTool): void {
  useDraft.setState({ tool, picked: null });
}

export const pick = (picked: Picked | null): void => useDraft.setState({ picked });

export function openDraft(board: Board): void {
  stroke = null;
  useDraft.setState({ board, send: null, past: [], future: [], picked: null, tool: 'ground' });
}

/** Draws on a board that is being played on. Called again whenever that board changed. */
export function followBoard(board: Board, send: (patch: BoardPatch) => void): void {
  const now = draft();
  // What is being drawn right now goes first; the table takes it as a patch afterwards.
  if (stroke || (now.board === board && now.send)) return;
  useDraft.setState({ board, send, past: [], future: [], ...(now.board?.id === board.id && now.send ? {} : { picked: null, stamp: null, tool: 'choose' }) });
}

let stroke: { before: Board; patch: BoardPatch } | null = null;

/** Everything until `end` counts as one step for undo. */
export function begin(): void {
  const { board } = draft();
  if (board) stroke = { before: board, patch: {} };
}

/** Changes the board. Outside of a stroke this is a step of its own. */
export function change(patch: BoardPatch): void {
  const { board, past, send } = draft();
  if (!board || isEmptyPatch(patch)) return;
  if (send && !stroke) {
    useDraft.setState({ board: applyPatch(board, patch) });
    return send(patch);
  }
  if (stroke) stroke.patch = mergePatches(stroke.patch, patch);
  const next = { ...applyPatch(board, patch), updatedAt: Date.now() };
  useDraft.setState(stroke ? { board: next } : { board: next, past: [...past, invertPatch(board, patch)].slice(-MOST), future: [] });
}

export function end(): void {
  if (!stroke) return;
  const { before, patch } = stroke;
  stroke = null;
  const { send } = draft();
  if (isEmptyPatch(patch)) return;
  if (send) send(patch);
  else useDraft.setState(({ past }) => ({ past: [...past, invertPatch(before, patch)].slice(-MOST), future: [] }));
}

/** Drops an unfinished stroke. */
export function cancel(): void {
  if (!stroke) return;
  useDraft.setState({ board: stroke.before });
  stroke = null;
}

export function undo(): void {
  const { board, past, future } = draft();
  const patch = past.at(-1);
  if (!board || !patch || stroke) return;
  useDraft.setState({ board: { ...applyPatch(board, patch), updatedAt: Date.now() }, past: past.slice(0, -1), future: [...future, invertPatch(board, patch)], picked: null });
}

export function redo(): void {
  const { board, past, future } = draft();
  const patch = future.at(-1);
  if (!board || !patch || stroke) return;
  useDraft.setState({ board: { ...applyPatch(board, patch), updatedAt: Date.now() }, past: [...past, invertPatch(board, patch)], future: future.slice(0, -1), picked: null });
}

/** The patch that takes away what is chosen. */
export function removePicked(): void {
  const { picked, board } = draft();
  if (!picked || !board) return;
  const { kind, id } = picked;
  pick(null);
  if (kind === 'prop') change({ props: { [id]: null } });
  if (kind === 'light') change({ lights: { [id]: null } });
  if (kind === 'pin') change({ pins: { [id]: null } });
  if (kind === 'creature') change({ roster: { [id]: null } });
  if (kind === 'wall') change({ walls: { [id]: null } });
}
