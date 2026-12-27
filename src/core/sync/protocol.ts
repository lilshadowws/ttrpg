import type { ActionInput, Id, SessionEvent, SessionState, Verdict, Viewer } from '../session';
import type { Delta } from './delta';

/** What the host and a player say to each other once their link stands. All of it is JSON. */

/** From a player to the host. */
export type ToHost =
  /** First message: may I come in? */
  | { t: 'join'; name: string; color: string; as: 'player' | 'spectator' }
  /** I'd like to do this. The host decides. */
  | { t: 'do'; action: ActionInput & { id: Id } }
  /** My copy no longer fits, send a fresh one. */
  | { t: 'resync' }
  | { t: 'want'; asset: string }
  | { t: 'none'; asset: string };

/** From the host to a player. */
export type ToGuest =
  /** The game master has to let you in first. */
  | { t: 'wait'; table: TableInfo }
  | { t: 'no-entry'; reason: Refusal }
  /** You are in. This is everything you may know. */
  | { t: 'in'; you: Viewer; state: SessionState; done: Id[] }
  /** What changed, and which of your actions are part of it. */
  | { t: 'patch'; delta?: Delta; done?: Id[] }
  /** An action of yours was not allowed. */
  | { t: 'denied'; id: Id; reason: string }
  | { t: 'want'; asset: string }
  | { t: 'none'; asset: string };

/** What someone may know before they are let in. */
export interface TableInfo {
  name: string;
  gameId: string;
  host: string;
}

export type Refusal = 'locked' | 'removed' | 'full' | 'declined';

/** Short-lived messages, over the fast channel. */
export interface FastEvent {
  t: 'event';
  event: SessionEvent;
}

/** Label of a file on its way. */
export interface AssetLabel {
  asset: string;
  type: string;
}

/** Why a link was closed on purpose. */
export type Goodbye =
  /** The person left the table. */
  | 'left'
  /** The page closed or reloads. Often comes back. */
  | 'away'
  /** The host ended the online table. */
  | 'closed'
  | 'removed'
  /** The same person connected from another window. */
  | 'replaced';

export type { Verdict };

/** Longest name and largest action the host accepts. */
export const NAME_LIMIT = 40;
export const ACTION_LIMIT = 256 * 1024;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Names come from strangers' keyboards: one line, no control characters, not endless. */
export function cleanName(name: unknown, fallback: string): string {
  if (typeof name !== 'string') return fallback;
  const clean = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...clean].slice(0, NAME_LIMIT).join('') || fallback;
}

export function cleanColor(color: unknown, fallback: string): string {
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;
}
