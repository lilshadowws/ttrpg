/** What the person holding this device is doing with the board: tool, chosen figures, open cards. Never saved or sent. */

import { create } from 'zustand';
import type { RollSpec } from '@/rules/types';
import type { AreaLook, AreaShape, Id, MoveMode, Point } from '../model/types';

export type Tool = 'move' | 'measure' | 'area' | 'draw' | 'erase' | 'point' | 'fog' | 'place' | 'build';

/** How a hit is taken by one figure. */
export type Share = 'full' | 'half' | 'none' | 'double';

/** A roll that can take somebody out of harm's way. */
export interface Save {
  /** Name of the roll as the game says it: "Dexterity save", "Dodge". */
  label: string;
  /** What the figure adds up, by its trait. */
  trait: string;
  target: number;
  rollType?: string;
  /** What is left of the harm when it goes well. */
  good: Share;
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

/** One kind of harm in a hit: "2d6 fire". */
export interface HarmPart {
  id: string;
  spec?: RollSpec;
  /** Null until it is rolled or typed. */
  amount: number | null;
  type?: string;
  breakdown?: string;
  /** Left out for alternatives, such as a sword in one hand or two. */
  on: boolean;
}

/** Dice that have an effect on several figures at once, on their way to being applied. */
export interface Resolve {
  id: string;
  title: string;
  kind: 'damage' | 'heal';
  from?: Id;
  parts: HarmPart[];
  /** Rolls against it, one of them for each figure. */
  saves: Save[];
  rows: HitRow[];
  critical: boolean;
  /** Goes through armour. */
  direct: boolean;
  /** Spell slot that was used for it, so that a higher one can take its place. */
  slot?: { vital: string; level: number };
  /** Dice are on the table for it at this moment. */
  rolling?: boolean;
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
  /** Where it was laid down. Follows the pointer until then. */
  at?: Point & { facing: number; origin?: Point };
  /** What happens to those inside. */
  deedId?: string;
  /** Difficult ground, as a rule of the effect. */
  difficult?: boolean;
}

/** An attack that waits for somebody to be pointed out. */
export interface Aim {
  from: Id;
  deedId: string;
  name: string;
  /** Already rolled, on the sheet or with real dice. */
  rolled?: { total: number; verdict?: 'hit' | 'miss' | 'crit' };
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
  at: Point;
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
  /** Advantage or disadvantage on the next attack. */
  edge: -1 | 0 | 1;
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
  /** The pin whose note lies open. */
  pin: Id | null;
  names: 'all' | 'some' | 'none';
  /** The camera goes to whoever acts. */
  follow: boolean;
  /** The open part of the game master's side panel. */
  panel: 'figures' | 'add' | 'place';
}

const FIRST: BoardUi = {
  sceneId: null,
  tool: 'move',
  selected: [],
  targets: [],
  mode: null,
  edge: 0,
  aim: null,
  menu: null,
  resolve: null,
  area: { shape: 'circle', size: 4, width: 1, color: '#ff8a3c', look: 'fire', name: 'Area', anchored: false },
  pen: { color: '#ffd166', width: 0.12, secret: false },
  fog: { reveal: true, shape: 'brush', radius: 1.5 },
  placing: null,
  cinema: false,
  page: null,
  pin: null,
  names: 'some',
  follow: true,
  panel: 'figures',
};

export const useBoardUi = create<BoardUi>(() => FIRST);

export const boardUi = useBoardUi.getState;
export const setBoardUi = useBoardUi.setState;

/** Back to a clean slate, when the table, the scene or the person changes. */
export function resetBoardUi(keep: Partial<BoardUi> = {}) {
  const { area, pen, fog, cinema, names, follow, panel } = boardUi();
  setBoardUi({ ...FIRST, area: freeArea(area), pen, fog, cinema, names, follow, panel, ...keep });
}

/** The same shape, but no longer somebody's spell. */
function freeArea(area: AreaDraft): AreaDraft {
  const { at: _at, deedId, from: _from, ...rest } = area;
  return { ...rest, anchored: false, ...(deedId ? { name: 'Area' } : {}) };
}

export function pickTool(tool: Tool) {
  setBoardUi((ui) => ({
    tool: ui.tool === tool && tool !== 'move' ? 'move' : tool,
    menu: null,
    aim: null,
    pin: null,
    placing: tool === 'place' ? ui.placing : null,
    area: freeArea(ui.area),
  }));
}

/** Changes the shape that is being laid. */
export function shapeArea(patch: Partial<AreaDraft>) {
  setBoardUi((ui) => ({ area: { ...ui.area, ...patch } }));
}

export function select(ids: readonly Id[]) {
  setBoardUi((ui) => ({
    selected: ids,
    targets: ui.targets.filter((id) => !ids.includes(id)),
    menu: null,
    pin: null,
    mode: null,
    aim: ids.length === 1 && ui.aim?.from === ids[0] ? ui.aim : null,
    page: ui.page && ids.length === 1 ? ids[0] : null,
  }));
}

export function toggle(list: readonly Id[], id: Id): Id[] {
  return list.includes(id) ? list.filter((one) => one !== id) : [...list, id];
}

/** Changes the open card, if it is still the same one. */
export function changeResolve(id: string, change: (resolve: Resolve) => Partial<Resolve>) {
  setBoardUi((ui) => (ui.resolve?.id === id ? { resolve: { ...ui.resolve, ...change(ui.resolve) } } : {}));
}
