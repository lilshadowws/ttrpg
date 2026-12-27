/** What the person holding this device is doing with the board: tool, chosen figures, open cards. Never saved or sent. */

import { create } from 'zustand';
import type { RollSpec } from '@/rules/types';
import type { AreaLook, AreaShape, Id, MoveMode } from '../model/types';

export type Tool = 'move' | 'measure' | 'area' | 'draw' | 'erase' | 'point' | 'fog' | 'place' | 'build';

/** How a hit is taken by one figure. */
export type Share = 'full' | 'half' | 'none' | 'double';

export interface Save {
  /** Name of the save or reaction as the game says it: "Dexterity save". */
  label: string;
  /** What the figure adds up, by its trait. */
  trait: string;
  target: number;
}

export interface HitRow {
  id: Id;
  share: Share;
  /** Armour slots it marks (Daggerheart). */
  armor: number;
  /** What the attack or the save came to, in words: "17 against 15". */
  note?: string;
  /** Whether the save went well, for its colour. */
  saved?: boolean;
  /** The attack went past it, so it starts at nothing. */
  missed?: boolean;
}

/** Dice that have an effect on several figures at once, on their way to being applied. */
export interface Resolve {
  id: string;
  title: string;
  kind: 'damage' | 'heal';
  from?: Id;
  style: 'melee' | 'ranged' | 'magic';
  /** Damage that can still be rolled, one button for each. */
  specs: RollSpec[];
  /** Null until it is rolled or typed. */
  amount: number | null;
  type?: string;
  breakdown?: string;
  save?: Save;
  rows: HitRow[];
  /** Dice are on the table for it at this moment. */
  rolling?: boolean;
  critical?: boolean;
}

/** A shape that is being laid on the board. */
export interface AreaDraft {
  shape: AreaShape;
  /** In cells. */
  size: number;
  width: number;
  color: string;
  look: AreaLook;
  name: string;
  /** Starts at this figure: cones, lines, bursts around somebody. */
  from?: Id;
  /** Starts at the figure and turns towards the pointer. */
  anchored: boolean;
  /** What happens to those inside. */
  action?: { title: string; specs: RollSpec[]; save?: Save; style: Resolve['style'] };
  /** Difficult ground, as a rule of the effect. */
  difficult?: boolean;
}

/** An attack that waits for somebody to be pointed out. */
export interface Aim {
  from: Id;
  actionId: string;
  name: string;
}

export interface PenSettings {
  color: string;
  width: number;
  /** Only the game master sees it. */
  secret: boolean;
}

export interface FogBrush {
  reveal: boolean;
  /** 'room' fills up to the walls. */
  shape: 'brush' | 'rect' | 'room';
  radius: number;
}

export interface MenuAt {
  x: number;
  y: number;
  /** Place on the board. */
  at: { x: number; z: number };
  token?: Id;
  prop?: Id;
  pin?: Id;
  wall?: string;
}

interface BoardUi {
  /** The scene the game master looks at, when it is not the one the players see. */
  sceneId: Id | null;
  tool: Tool;
  selected: readonly Id[];
  targets: readonly Id[];
  mode: MoveMode | null;
  aim: Aim | null;
  menu: MenuAt | null;
  resolve: Resolve | null;
  area: AreaDraft;
  pen: PenSettings;
  fog: FogBrush;
  /** The creature that is being placed with each click. */
  placing: { entityId: string; hidden: boolean; side: 'foe' | 'ally' | 'neutral' } | null;
  /** Hides everything but the picture. */
  cinema: boolean;
  /** The creature whose page lies open. */
  page: Id | null;
}

const FIRST: BoardUi = {
  sceneId: null,
  tool: 'move',
  selected: [],
  targets: [],
  mode: null,
  aim: null,
  menu: null,
  resolve: null,
  area: { shape: 'circle', size: 4, width: 1, color: '#ff8a3c', look: 'fire', name: 'Area', anchored: false },
  pen: { color: '#ffd166', width: 0.12, secret: false },
  fog: { reveal: true, shape: 'brush', radius: 1.5 },
  placing: null,
  cinema: false,
  page: null,
};

export const useBoardUi = create<BoardUi>(() => FIRST);

export const boardUi = useBoardUi.getState;
export const setBoardUi = useBoardUi.setState;

/** Back to a clean slate, when the table, the scene or the person changes. */
export function resetBoardUi(keep: Partial<BoardUi> = {}) {
  const { area, pen, fog, cinema } = boardUi();
  setBoardUi({ ...FIRST, area, pen, fog, cinema, ...keep });
}

export function pickTool(tool: Tool) {
  setBoardUi((ui) => ({
    tool: ui.tool === tool && tool !== 'move' ? 'move' : tool,
    menu: null,
    aim: null,
    placing: tool === 'place' ? ui.placing : null,
    ...(tool === 'area' ? {} : { area: ui.area.action ? { ...ui.area, action: undefined, from: undefined, anchored: false } : ui.area }),
  }));
}

export function select(ids: readonly Id[]) {
  setBoardUi((ui) => ({
    selected: ids,
    menu: null,
    mode: null,
    aim: ids.length === 1 && ui.aim?.from === ids[0] ? ui.aim : null,
    page: ui.page && ids.includes(ui.page) ? ui.page : null,
  }));
}

export function toggle(list: readonly Id[], id: Id): Id[] {
  return list.includes(id) ? list.filter((one) => one !== id) : [...list, id];
}
