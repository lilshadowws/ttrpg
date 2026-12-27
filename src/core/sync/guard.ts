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
      if (!isRecord(entry) || typeof entry.id !== 'string') return ODD;
      return entry.kind === 'event' && entry.roll === undefined
        ? ALLOWED
        : refuse('Only the table itself writes down rolls.');
    }
    case 'chat/say':
      return isRecord(payload.message) ? ALLOWED : ODD;
    case 'session/updateParticipant': {
      const { patch } = payload;
      return isRecord(patch) && fits(patch, { avatar: isText, ready: isBoolean, characterIds: isIds })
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
    default:
      return ALLOWED;
  }
}

/** Names and colours in the form that everyone's screen can show, and times from the clock of this device. */
export function tidy(type: string, payload: Record<string, unknown>, state: SessionState): unknown {
  if (type === 'log/add' && isRecord(payload.entry)) {
    return { ...payload, entry: { ...payload.entry, at: Date.now() } };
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
const isId: Check = (value) => typeof value === 'string' && value.length > 0 && value.length <= 128;
const isBoolean: Check = (value) => typeof value === 'boolean';
const isNumber: Check = (value) => typeof value === 'number' && Number.isFinite(value);
const isIds: Check = (value) => Array.isArray(value) && value.length <= 500 && value.every(isId);
const isRecordOf =
  (check: Check): Check =>
  (value) =>
    isRecord(value) && Object.values(value).every(check);
const isListOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.length <= 2_000 && value.every(check);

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
  portrait: isText,
  color: isText,
  sheet: (value) => isRecord(value) && fits(value, SHEET),
};
const CHARACTER_NEEDS = ['id', 'name', 'gameId', 'level', 'choices', 'appearance', 'color', 'sheet'];

/** Every known key holds the right kind of thing. Keys that are missing or unknown are fine. */
function fits(value: Record<string, unknown>, checks: Record<string, Check>): boolean {
  return Object.entries(checks).every(([key, check]) => value[key] === undefined || check(value[key]));
}

/** Not nested without end, and nothing that reaches into the objects of the app. */
function isPlain(value: unknown, depth = 0): boolean {
  if (typeof value !== 'object' || value === null) return true;
  if (depth > 40) return false;
  if (Array.isArray(value)) return value.every((item) => isPlain(item, depth + 1));
  return Object.keys(value).every(
    (key) => key !== '__proto__' && isPlain((value as Record<string, unknown>)[key], depth + 1),
  );
}
