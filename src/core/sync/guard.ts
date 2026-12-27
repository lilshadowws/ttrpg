import { sliceOf } from '../session/engine';
import type { SessionState, Verdict } from '../session/types';
import { ALLOWED, refuse } from '../session/types';
import { cleanColor, cleanName, isRecord } from './protocol';

/**
 * What arrives from a player's device, before the rules of the session look at it. The slices decide who may do
 * what. This only keeps out what would break the table for everyone: values of the wrong kind from an old or
 * damaged app, and rolls that somebody made up.
 */
export function inspect(type: string, payload: Record<string, unknown>, state: SessionState): Verdict {
  if (!isPlain(payload)) return refuse('This device sent something the table does not understand.');
  switch (type) {
    case 'log/add': {
      const { entry } = payload;
      if (!isRecord(entry) || !isId(entry.id)) return ODD;
      if (entry.kind !== 'event' || entry.roll !== undefined)
        return refuse('Only the table itself writes down rolls.');
      return complete(entry, LOG_ENTRY) ? ALLOWED : ODD;
    }
    case 'chat/say':
      return isRecord(payload.message) ? ALLOWED : ODD;
    case 'counters/add':
      // How far a number can go is not for a player to say. `tidy` takes care of the upper end.
      return isId(payload.key) && isNumber(payload.delta) && maybe(isNumber)(payload.max) && !payload.min
        ? ALLOWED
        : ODD;
    case 'table/pause':
      return isBoolean(payload.paused) ? ALLOWED : ODD;
    case 'room/hand':
      return isBoolean(payload.up) ? ALLOWED : ODD;
    case 'session/updateParticipant': {
      const { patch } = payload;
      return isRecord(patch) && fits(patch, { avatar: isPicture, ready: isBoolean, characterIds: isIds })
        ? ALLOWED
        : ODD;
    }
    case 'characters/add': {
      const { character } = payload;
      if (!isRecord(character)) return ODD;
      if (CHARACTER_NEEDS.some((key) => character[key] === undefined)) return ODD;
      if (character.gameId !== state.gameId) return refuse('This character belongs to another game.');
      return isId(character.id) && fits(character, CHARACTER) ? ALLOWED : ODD;
    }
    case 'characters/patch': {
      const { patch } = payload;
      if (!isRecord(patch) || 'sheet' in patch || !fits(patch, CHARACTER)) return ODD;
      return patch.gameId === undefined || patch.gameId === state.gameId
        ? ALLOWED
        : refuse('This character belongs to another game.');
    }
    case 'characters/sheet':
      return isRecord(payload.patch) && fits(payload.patch, SHEET) ? ALLOWED : ODD;
    case 'room/sharePack': {
      const { pack } = payload;
      return isRecord(pack) && isId(pack.id) && isText(pack.name) && isText(pack.asset) ? ALLOWED : ODD;
    }
    default: {
      const checks = BOARD[type];
      return !checks || complete(payload, checks) ? ALLOWED : ODD;
    }
  }
}

/** Longest short-lived message that is passed on. They are meant to stay below 1 kB. */
const EVENT_LIMIT = 8 * 1024;

/** The same for messages that are not saved: pings, live drags, rulers. */
export function mayPassOn(type: string, payload: unknown): boolean {
  if (type.length > 64 || !isRecord(payload) || !isPlain(payload)) return false;
  if (JSON.stringify(payload).length > EVENT_LIMIT) return false;
  // Only the game master turns everyone's camera.
  if (type === 'encounter/look') return false;
  const checks = SIGNALS[type];
  return !checks || complete(payload, checks);
}

/** Names and colours in the form that everyone's screen can show, and times from the clock of this device. */
export function tidy(type: string, payload: Record<string, unknown>, state: SessionState): unknown {
  if (type === 'log/add' && isRecord(payload.entry)) {
    return { ...payload, entry: { ...payload.entry, at: Date.now() } };
  }
  if (type === 'counters/add' && typeof payload.max === 'number') {
    // Never below what is there already, or a player could take the game master's Fear away with it.
    const now = sliceOf(state, 'counters').values[String(payload.key)] ?? 0;
    return { ...payload, max: Math.max(payload.max, now) };
  }
  if (type !== 'session/updateParticipant' || !isRecord(payload.patch)) return payload;
  const { patch } = payload;
  const person = state.participants[String(payload.id)];
  if (!person) return payload;
  return {
    ...payload,
    patch: {
      ...patch,
      ...('name' in patch && { name: cleanName(patch.name, person.name) }),
      ...('color' in patch && { color: cleanColor(patch.color, person.color) }),
    },
  };
}

const ODD = refuse('This device sent something the table does not understand.');

type Check = (value: unknown) => boolean;

const isText: Check = (value) => typeof value === 'string' && value.length <= 200_000;
const isShortText: Check = (value) => typeof value === 'string' && value.length <= 2_000;
const isId: Check = (value) => typeof value === 'string' && value.length > 0 && value.length <= 128;
const isBoolean: Check = (value) => typeof value === 'boolean';
const isNumber: Check = (value) => typeof value === 'number' && Number.isFinite(value);
const isIds: Check = (value) => Array.isArray(value) && value.length <= 500 && value.every(isId);
/** A picture is a file of ours or part of the message. One from elsewhere would tell its server who looks at it. */
const isPicture: Check = (value) => {
  if (!isText(value)) return false;
  const text = value as string;
  if (/^data:image\//i.test(text)) return true;
  try {
    return new URL(text, 'https://here.invalid').host === 'here.invalid';
  } catch {
    return false;
  }
};
const maybe =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const oneOf =
  (...values: string[]): Check =>
  (value) =>
    values.includes(value as string);
const isRecordOf =
  (check: Check): Check =>
  (value) =>
    isRecord(value) && Object.values(value).every(check);
const isListOf =
  (check: Check, most = 2_000): Check =>
  (value) =>
    Array.isArray(value) && value.length <= most && value.every(check);

const SHEET: Record<string, Check> = {
  vitals: isRecordOf(isNumber),
  uses: isRecordOf(isNumber),
  coins: isRecordOf(isNumber),
  ready: isRecordOf(isIds),
  extra: isRecord,
  notes: isText,
  conditions: isListOf((value) => isRecord(value) && isId(value.id)),
  inventory: isListOf(
    (value) => isRecord(value) && isId(value.id) && isText(value.name) && isNumber(value.quantity),
  ),
};

const CHARACTER: Record<string, Check> = {
  name: isText,
  gameId: isId,
  level: isNumber,
  headline: isText,
  playerName: isText,
  pronouns: isText,
  choices: isRecord,
  appearance: isRecord,
  portrait: isPicture,
  color: isText,
  sheet: (value) => isRecord(value) && fits(value, SHEET),
};
const CHARACTER_NEEDS = ['id', 'name', 'gameId', 'level', 'choices', 'appearance', 'color', 'sheet'];

const isVisibility: Check = (value) => value === 'all' || value === 'gm' || isIds(value);

const LOG_ENTRY: Record<string, Check> = {
  id: isId,
  byId: isId,
  name: isShortText,
  text: maybe(isShortText),
  color: maybe(isShortText),
  visibility: isVisibility,
};

/* What players may ask of the board. */

/** Boards are at most a few hundred cells wide. */
const isPlace: Check = (value) => isNumber(value) && Math.abs(value as number) < 10_000;
const isAmount: Check = (value) => isNumber(value) && (value as number) >= 0 && (value as number) < 100_000;
const isUntil: Check = (value) =>
  isRecord(value) &&
  (value.kind === 'manual' ||
    (value.kind === 'turn' &&
      complete(value, { tokenId: isId, edge: oneOf('start', 'end'), rounds: isAmount })));

const AREA: Record<string, Check> = {
  name: isShortText,
  shape: oneOf('circle', 'cone', 'line', 'square'),
  x: isPlace,
  z: isPlace,
  facing: isNumber,
  size: isAmount,
  width: maybe(isAmount),
  color: isShortText,
  look: isShortText,
  attachedTo: maybe(isId),
  effect: maybe(
    (value) =>
      isRecord(value) &&
      fits(value, { difficult: isBoolean, obscured: oneOf('light', 'heavy'), hazard: isShortText }),
  ),
  until: maybe(isUntil),
  visibility: maybe(isVisibility),
};

const BOARD: Record<string, Record<string, Check>> = {
  'encounter/move': {
    id: isId,
    to: (value) => isPoint(value),
    mode: maybe(isShortText),
    lift: maybe(isPlace),
  },
  'encounter/face': { id: isId, facing: isNumber },
  'encounter/useTurn': {
    id: isId,
    patch: isRecordOf((value) => isNumber(value) || isBoolean(value)),
  },
  'encounter/attack': {
    from: isId,
    to: isIds,
    name: isShortText,
    style: oneOf('melee', 'ranged', 'magic'),
    type: maybe(isShortText),
    total: maybe(isNumber),
    result: maybe(oneOf('hit', 'miss', 'crit')),
  },
  'encounter/damage': {
    hits: isListOf(
      (value) =>
        isRecord(value) &&
        complete(value, {
          id: isId,
          amount: isAmount,
          type: maybe(isShortText),
          half: maybe(isBoolean),
          direct: maybe(isBoolean),
          marks: maybe(isAmount),
        }),
    ),
    from: maybe(isId),
    label: maybe(isShortText),
  },
  'encounter/heal': {
    ids: isIds,
    amount: isAmount,
    vital: maybe(isId),
    label: maybe(isShortText),
  },
  'encounter/condition': {
    id: isId,
    condition: (value) =>
      isRecord(value) &&
      complete(value, {
        id: isId,
        name: isShortText,
        level: maybe(isNumber),
        until: maybe(isUntil),
        source: maybe(isShortText),
      }),
    on: isBoolean,
  },
  'encounter/door': { sceneId: maybe(isId), edge: isId, state: isId },
  'encounter/prop': { sceneId: maybe(isId), id: isId, state: isId },
  'encounter/draw': {
    sceneId: maybe(isId),
    stroke: (value) =>
      isRecord(value) &&
      complete(value, {
        id: isId,
        color: isShortText,
        width: isAmount,
        points: isListOf(isPlace, 20_000),
        by: isId,
        hidden: maybe(isBoolean),
      }),
  },
  'encounter/erase': { sceneId: maybe(isId), ids: isIds },
  'encounter/addEffect': {
    sceneId: maybe(isId),
    effect: (value) => isRecord(value) && isId(value.id) && isId(value.byId) && complete(value, AREA),
  },
  'encounter/patchEffect': {
    id: isId,
    patch: (value) => isRecord(value) && fits(value, AREA),
  },
  'encounter/removeEffect': { id: isId },
};

const isPoint: Check = (value) => isRecord(value) && complete(value, { x: isPlace, z: isPlace });
const SIGNALS: Record<string, Record<string, Check>> = {
  'encounter/ping': { sceneId: isId, x: isPlace, z: isPlace, color: isShortText },
  'encounter/drag': { sceneId: isId, id: isId, to: (value) => value === null || isPoint(value) },
  'encounter/ruler': { sceneId: isId, points: isListOf(isPoint), color: isShortText },
  'chat/typing': { name: isShortText },
};

/** Every one of these keys is there and holds the right kind of thing. Unknown keys are fine. */
function complete(value: Record<string, unknown>, checks: Record<string, Check>): boolean {
  return Object.entries(checks).every(([key, check]) => check(value[key]));
}

/** Every known key holds the right kind of thing. Keys that are missing or unknown are fine. */
function fits(value: Record<string, unknown>, checks: Record<string, Check>): boolean {
  return Object.entries(checks).every(([key, check]) => value[key] === undefined || check(value[key]));
}

/** What every object has from the start. Looked up as an id, "constructor" would find something that is not ours. */
const isBuiltIn = (name: string) => name in Object.prototype;
/** Here people may write whatever they like. */
const FREE_TEXT = new Set(['name', 'text', 'notes', 'label', 'headline', 'playerName', 'pronouns', 'note']);

/** Not nested without end, and nothing that reaches into the objects of the app. */
function isPlain(value: unknown, key = '', depth = 0): boolean {
  if (typeof value === 'string') return FREE_TEXT.has(key) || !isBuiltIn(value);
  if (typeof value !== 'object' || value === null) return true;
  if (depth > 40) return false;
  if (Array.isArray(value)) return value.every((item) => isPlain(item, key, depth + 1));
  return Object.entries(value).every(
    ([name, item]) => !isBuiltIn(name) && isPlain(item, name, depth + 1),
  );
}
