import type { FigureSpec } from '@/figures/types';
import type { Id, Visibility } from '@/core/session/types';
import type { AssetId, StoredDoc } from '@/core/storage';
import type { Entity } from '@/rules/types';

export type { Id };

/**
 * The two things this feature works with.
 *
 * - `Board` is a drawing: terrain, walls, props, planned creatures. It can be used again and again.
 * - `Scene` is a board on the table: a copy of the drawing plus figures, fog and effects. Scenes live
 *   in the `encounter` slice of the session and only change through `encounter/*` actions.
 *
 * Both are plain JSON. No classes, functions, dates or three.js objects.
 *
 * Coordinates: one unit is one cell. The cell (3, 4) covers x 3..4 and z 4..5, so its centre is
 * (3.5, 4.5). Heights are stored in steps; see `STEP`.
 */

/** World height of one elevation step. Two steps are as tall as a cell is wide. */
export const STEP = 0.5;
export const MIN_STEPS = -8;
export const MAX_STEPS = 24;
export const MIN_BOARD = 8;
export const MAX_BOARD = 96;

export interface Point {
  x: number;
  z: number;
}

/* ------------------------------------------------------------------ board */

export type GridKind = 'square' | 'hex' | 'none';

export interface GridSettings {
  kind: GridKind;
  visible: boolean;
  /** Feet covered by one cell. */
  cellFeet: number;
}

/**
 * Walls stand on the edges between cells.
 * `h:x:z` is the north (-z) edge of cell (x, z), `v:x:z` its west (-x) edge.
 */
export type EdgeKey = string;

export type WallKind =
  | 'stone'
  | 'brick'
  | 'timber'
  | 'wood'
  | 'marble'
  | 'sandstone'
  | 'cave'
  | 'ruin'
  | 'palisade'
  | 'fence'
  | 'hedge'
  | 'bars'
  | 'ice'
  | 'metal'
  | 'rail';

export type OpeningKind = 'door' | 'gate' | 'portcullis' | 'arch' | 'window' | 'curtain';

export type DoorState = 'closed' | 'open' | 'locked' | 'broken';

export interface Wall {
  kind: WallKind;
  opening?: OpeningKind;
  /** Only for openings that can be shut. */
  state?: DoorState;
  /** A secret opening looks like plain wall to players until it is found. */
  secret?: boolean;
  /** Difficulty to unlock, force or find it. Game master only. */
  dc?: number;
}

export interface LightSpec {
  color: string;
  /** Radius of bright light, in cells. */
  bright: number;
  /** Radius where the light ends, in cells. */
  dim: number;
  /** Height above the ground, in units. */
  y?: number;
  flicker?: boolean;
}

export interface Prop {
  id: Id;
  /** Id in the prop catalogue. */
  kind: string;
  x: number;
  z: number;
  /** Extra height above the ground, in units. */
  y?: number;
  /** Radians around the vertical axis. */
  rot: number;
  scale: number;
  /** Picks the variation of the model. */
  seed: number;
  tint?: string;
  /** For example 'open', 'lit', 'out', 'sprung' or 'broken'. */
  state?: string;
  label?: string;
  /** Not shown to players. */
  hidden?: boolean;
  /** Game master only. */
  notes?: string;
  /** Can't be picked up by accident while drawing. */
  locked?: boolean;
}

export interface BoardLight extends LightSpec {
  id: Id;
  x: number;
  z: number;
  on: boolean;
}

export interface ZoneEffect {
  /** Moving through costs double. */
  difficult?: boolean;
  obscured?: 'light' | 'heavy';
  /** Free text such as "2d6 fire when entering". */
  hazard?: string;
}

export interface Zone {
  id: Id;
  name: string;
  color: string;
  /** Cell indexes, `z * width + x`. */
  cells: number[];
  effect?: ZoneEffect;
  /** What players may read. */
  text?: string;
  /** Not shown to players. */
  hidden?: boolean;
  /** Game master only. */
  notes?: string;
}

export interface Pin {
  id: Id;
  x: number;
  z: number;
  icon: string;
  color: string;
  title: string;
  /** What players read once the pin is shown to them. */
  text?: string;
  /** Not shown to players. */
  hidden?: boolean;
  /** Game master only. */
  notes?: string;
}

export interface Stroke {
  id: Id;
  color: string;
  /** Width in cells. */
  width: number;
  /** x, z, x, z, ... */
  points: number[];
  /** Player id, or 'gm'. */
  by: string;
  /** Not shown to players. */
  hidden?: boolean;
}

export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night' | 'underground';

export type Weather =
  | 'clear'
  | 'rain'
  | 'storm'
  | 'snow'
  | 'mist'
  | 'leaves'
  | 'petals'
  | 'embers'
  | 'ash'
  | 'fireflies'
  | 'sand'
  | 'bubbles'
  | 'motes';

export type TableStyle = 'wood' | 'slate' | 'felt' | 'sky' | 'sea' | 'void' | 'stars';

export interface Ambience {
  time: TimeOfDay;
  weather: Weather;
  table: TableStyle;
  /** Key in the soundscape list, or 'none'. */
  sound?: string;
}

/** A creature the game master planned to stand here when play starts. */
export interface RosterEntry {
  id: Id;
  /** Id in the game's list of entities. */
  entityId: string;
  name?: string;
  x: number;
  z: number;
  facing: number;
  side: Side;
  hidden?: boolean;
  notes?: string;
}

/** The game master's own map picture, laid over the ground. */
export interface Backdrop {
  /** Id in the asset store; the picture itself is never in this document. */
  imageId: AssetId;
  x: number;
  z: number;
  width: number;
  depth: number;
  opacity: number;
}

export interface Board extends StoredDoc {
  v: 1;
  gameId: string;
  description?: string;
  tags?: string[];
  /** Cells from west to east. */
  width: number;
  /** Cells from north to south. */
  depth: number;
  grid: GridSettings;
  /** Terrain code of every cell; see the terrain catalogue. */
  ground: number[];
  /** Elevation of every cell, in steps. */
  height: number[];
  walls: Record<EdgeKey, Wall>;
  props: Record<Id, Prop>;
  lights: Record<Id, BoardLight>;
  zones: Record<Id, Zone>;
  pins: Record<Id, Pin>;
  strokes: Record<Id, Stroke>;
  roster: Record<Id, RosterEntry>;
  /** Where the party starts. */
  starts: Point[];
  ambience: Ambience;
  backdrop?: Backdrop;
  /** Set when the board came from a preset or a generator. */
  origin?: { presetId: string; seed: number };
}

/**
 * A change to a board. Every drawing tool produces one of these, so the same
 * tools work in the editor (with undo) and during play (sent as an action).
 * `null` removes an entry.
 */
export interface BoardPatch {
  ground?: Record<number, number>;
  height?: Record<number, number>;
  walls?: Record<EdgeKey, Wall | null>;
  props?: Record<Id, Prop | null>;
  lights?: Record<Id, BoardLight | null>;
  zones?: Record<Id, Zone | null>;
  pins?: Record<Id, Pin | null>;
  strokes?: Record<Id, Stroke | null>;
  roster?: Record<Id, RosterEntry | null>;
  meta?: Partial<
    Pick<Board, 'name' | 'description' | 'tags' | 'grid' | 'starts' | 'ambience' | 'gameId'>
  > & { backdrop?: Backdrop | null };
  /** Replaces the whole drawing, for example after resizing it. */
  replace?: Board;
}

/* ---------------------------------------------------------------- scenes */

export type Side = 'party' | 'ally' | 'neutral' | 'foe';

export type MoveMode = 'walk' | 'fly' | 'swim' | 'climb' | 'burrow' | 'teleport';

export type Speeds = Partial<Record<Exclude<MoveMode, 'teleport'>, number>>;

/** Something that goes up and down in play. The short form of `Vital` in the rules. */
export interface TokenVital {
  id: string;
  label: string;
  max: number;
  start: number;
  /** 'damage' counts marks up from 0, 'pool' counts down from max. */
  style: 'pool' | 'damage';
  display: 'bar' | 'pips';
  color: string;
}

/**
 * The numbers play needs, copied from the rules when the figure is placed, so that the authority
 * can work without the rules data. Anything a game doesn't have is left out.
 */
export interface TokenStats {
  vitals: TokenVital[];
  /** Armour class, evasion or difficulty, under the name the game uses. */
  defence?: { label: string; value: number };
  /** In feet for each turn. */
  speeds: Speeds;
  /** Longest melee reach in feet. */
  reach?: number;
  /** Added to the initiative roll. */
  initiative?: number;
  /** Daggerheart: damage from here on marks 2 or 3 hit points. */
  thresholds?: { major: number; severe: number };
  /** Taken off every hit (Twilight Sword). */
  soak?: number;
  /** Cairn: what is left of a hit at 0 health comes off this vital, and only at 0 of it a figure falls. */
  overflow?: string;
  resist?: string[];
  immune?: string[];
  vulnerable?: string[];
  /** Sees in the dark up to this many feet. */
  darkvision?: number;
  /** Turns it gets in each round, when that is not one. */
  turns?: number;
}

export type Until =
  | { kind: 'manual' }
  /** Ends when this figure's turn starts or ends, after `rounds` more of them. */
  | { kind: 'turn'; tokenId: Id; edge: 'start' | 'end'; rounds: number };

export interface TokenCondition {
  /** Id in the game's list of conditions. */
  id: string;
  name: string;
  /** For conditions that stack, such as exhaustion. */
  level?: number;
  until?: Until;
  source?: string;
}

export interface TurnUse {
  /** Feet moved since the turn began. */
  moved: number;
  action?: boolean;
  bonus?: boolean;
  reaction?: boolean;
  /** More movement this turn, in feet, for example after a dash. */
  extra?: number;
  /** Leaving someone's reach doesn't give them a free attack. */
  disengaged?: boolean;
  dodging?: boolean;
  /** Feet moved diagonally, for the 5-10-5 way of counting. */
  diagonals?: number;
}

export type TokenStatus = 'up' | 'down' | 'dead';

/** How much of a figure's health players see. */
export type HealthView = 'exact' | 'bar' | 'words' | 'hidden';

export interface Token {
  id: Id;
  name: string;
  kind: 'character' | 'creature' | 'object';
  /** A character of this session. Its health and conditions are in the characters slice. */
  characterId?: Id;
  /** A creature in the game's data. */
  entityId?: string;
  /** A homebrew creature, kept whole because other devices don't have it. */
  entity?: Entity;
  /** Participants who may move it, besides the owner of the character. */
  controllers?: Id[];
  side: Side;
  x: number;
  z: number;
  /** Height above the ground, in units, for anything that flies. */
  lift?: number;
  /** Radians around the vertical axis; 0 looks towards +Z. */
  facing: number;
  /** Cells across: 0.5, 1, 2, 3, 4 or more. */
  size: number;
  /** What it looks like. Characters use their own appearance. */
  figure?: FigureSpec;
  /** Ring colour. Falls back to the colour of its side. */
  color?: string;
  stats: TokenStats;
  /** Current values by vital id. Creatures only. */
  vitals: Record<string, number>;
  /** Creatures only. */
  conditions: Record<string, TokenCondition>;
  /** When conditions of a character run out, by condition id. */
  timers?: Record<string, Until>;
  status: TokenStatus;
  deathSaves?: { success: number; failure: number };
  /** The spell or effect it has to concentrate on. */
  concentration?: string;
  /** Left out means everyone may see it. */
  visibility?: Visibility;
  light?: LightSpec;
  /** A ring of influence around it. Radius in cells. */
  aura?: { radius: number; color: string; name: string };
  turn: TurnUse;
  /** Overrides the table rule for this figure. */
  healthView?: HealthView;
  /** What players get instead of the numbers. Filled in by redaction. */
  healthHint?: number | 'fresh' | 'hurt' | 'bloodied' | 'dying' | 'gone';
  /** Colour variant of a foe (Twilight Sword). */
  variant?: string;
  /** Stays where it is until the game master lets go of it. */
  locked?: boolean;
  /** Game master only. */
  notes?: string;
  addedAt: number;
}

export type AreaShape = 'circle' | 'cone' | 'line' | 'square';

export type AreaLook = 'plain' | 'fire' | 'ice' | 'poison' | 'holy' | 'dark' | 'web' | 'lightning' | 'mist' | 'magic';

/** A spell or hazard that stays on the board. */
export interface AreaEffect {
  id: Id;
  name: string;
  shape: AreaShape;
  x: number;
  z: number;
  /** Radians, for cones, lines and squares that grow away from a point. */
  facing: number;
  /** Radius, length or side, in cells. */
  size: number;
  /** Width of a line, in cells. */
  width?: number;
  color: string;
  look: AreaLook;
  /** Moves along with this figure. */
  attachedTo?: Id;
  /** The participant who placed it. */
  byId: Id;
  effect?: ZoneEffect;
  until?: Until;
  visibility?: Visibility;
}

export interface FogState {
  enabled: boolean;
  /**
   * manual: the game master uncovers cells by hand.
   * sight: what the party can see is uncovered while it moves.
   */
  mode: 'manual' | 'sight';
  /** The cells uncovered so far: '0' or '1' for each cell. */
  seen: string;
}

/** Something that just happened, so that every screen can show it: a swing, a spell, a wound. */
export interface Beat {
  id: Id;
  kind: 'attack' | 'damage' | 'heal' | 'cast' | 'fall' | 'rise';
  from?: Id;
  to?: Id;
  style?: 'melee' | 'ranged' | 'magic';
  /** Kind of damage or magic, for the colour of the effect. */
  type?: string;
  result?: 'hit' | 'miss' | 'crit';
  /** Left out when the viewer may not know it. */
  amount?: number;
  at: number;
}

export interface Scene {
  id: Id;
  name: string;
  board: Board;
  tokens: Record<Id, Token>;
  effects: Record<Id, AreaEffect>;
  fog: FogState;
  /** The last few things that happened, newest last. */
  beats: Beat[];
  addedAt: number;
}

/** How this table plays. The game master can change each of them. */
export interface TableRules {
  /** How diagonal steps count on a square grid. */
  diagonals: 'equal' | 'alternate' | 'true';
  /** Players can't move farther than their speed in a turn. */
  limitMoves: boolean;
  /** Players can only move their figure in its own turn. */
  turnLock: boolean;
  /** Say so when a move leaves an enemy's reach. */
  opportunityAttacks: boolean;
  /** How players see the health of foes. */
  foeHealth: HealthView;
  /** The party sees what any one of them sees. */
  sharedSight: boolean;
  /** Darkness limits sight. */
  darkness: boolean;
  /** A player's hit takes the damage off the target at once. */
  playerDamage: boolean;
  /** Players can draw on the board. */
  playersDraw: boolean;
}

export interface EncounterState {
  /** The scene the players see. */
  activeId: Id | null;
  scenes: Record<Id, Scene>;
  rules: TableRules;
}
