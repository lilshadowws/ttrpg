/** Saved dice and trays, which of them are in use, and the look that travels with a roll. No three.js in here. */
import { useMemo } from 'react';
import type { RollLook, RollRequest, RollResult } from '@/core/dice/types';
import { newId } from '@/core/ids';
import { getSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { collection, getPref, setPref, useCollection, usePref } from '@/core/storage';
import { cleanLook, cleanTray, DEFAULT_DIE, DEFAULT_TRAY, type CollectionLook } from './design/clean';
import { BUILT_IN_DICE, BUILT_IN_TRAYS, starterFor } from './design/presets';
import type { DiceCollection, DiceTray, DieDesign, TrayDesign } from './design/types';

export const ownDice = collection<DiceCollection>('dice.collections');
export const ownTrays = collection<DiceTray>('dice.trays');

/** A saved record may be older than the app, so it is read with care. */
const readDice = (doc: DiceCollection): DiceCollection => ({ ...doc, ...cleanLook(doc) });
const readTray = (doc: DiceTray): DiceTray => ({ ...doc, design: cleanTray(doc.design) });

/** Own dice first, then those that come with the app. */
export function useDiceSets(): DiceCollection[] {
  const own = useCollection<DiceCollection>('dice.collections');
  return useMemo(() => [...(own ?? []).map(readDice), ...BUILT_IN_DICE], [own]);
}

export function useTrays(): DiceTray[] {
  const own = useCollection<DiceTray>('dice.trays');
  return useMemo(() => [...(own ?? []).map(readTray), ...BUILT_IN_TRAYS], [own]);
}

/* ------------------------------------------------------------------------------------- which are in use */

export interface Choice {
  collection: string;
  tray: string;
}
type Choices = Record<string, Partial<Choice>>;
const PREF = 'dice.choice';
/** Every game has its own dice and tray. At a shared device every seat can have its own too. */
const keyOf = (gameId: string | null | undefined, seat?: string | null) => (seat ? `${gameId ?? 'any'}/${seat}` : (gameId ?? 'any'));

function pick(choices: Choices, gameId: string | null | undefined, seat?: string | null): Choice {
  return { ...starterFor(gameId), ...choices[keyOf(gameId)], ...(seat ? choices[keyOf(gameId, seat)] : {}) };
}

export const chosenIds = (gameId: string | null | undefined, seat?: string | null): Choice => pick(getPref<Choices>(PREF, {}), gameId, seat);

export function choose(change: Partial<Choice>, gameId: string | null | undefined, seat?: string | null) {
  const choices = getPref<Choices>(PREF, {});
  const key = keyOf(gameId, seat);
  setPref<Choices>(PREF, { ...choices, [key]: { ...choices[key], ...change } });
}

/** The dice and the tray in use, and a way to change them. */
export function useChosen(gameId: string | null | undefined, seat?: string | null) {
  const [choices] = usePref<Choices>(PREF, {});
  const sets = useDiceSets();
  const trays = useTrays();
  return useMemo(() => {
    const ids = pick(choices, gameId, seat);
    const starter = starterFor(gameId);
    const dice = sets.find((s) => s.id === ids.collection) ?? sets.find((s) => s.id === starter.collection) ?? BUILT_IN_DICE[0];
    const tray = trays.find((t) => t.id === ids.tray) ?? trays.find((t) => t.id === starter.tray) ?? BUILT_IN_TRAYS[0];
    return { dice, tray, choose: (change: Partial<Choice>) => choose(change, gameId, seat) };
  }, [choices, sets, trays, gameId, seat]);
}

async function chosenDesigns(gameId: string, seat?: string | null): Promise<{ dice: DiceCollection; tray: DiceTray }> {
  const ids = chosenIds(gameId, seat);
  const starter = starterFor(gameId);
  const find = async <T extends { id: string }>(id: string, fallback: string, builtIn: readonly T[], get: (id: string) => Promise<T | undefined>): Promise<T> => {
    const known = builtIn.find((b) => b.id === id);
    if (known) return known;
    const own = await get(id).catch(() => undefined);
    return own ?? builtIn.find((b) => b.id === fallback) ?? builtIn[0];
  };
  const [dice, tray] = await Promise.all([
    find(ids.collection, starter.collection, BUILT_IN_DICE, (id) => ownDice.get(id)),
    find(ids.tray, starter.tray, BUILT_IN_TRAYS, (id) => ownTrays.get(id)),
  ]);
  return { dice, tray };
}

/* ----------------------------------------------------------------------------------- look of a roll */

/** Only what differs from the usual, so that it is small enough to travel with every roll. */
function difference<T extends object>(design: T, base: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(design).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify((base as Record<string, unknown>)[key])),
  ) as Partial<T>;
}

/** Pictures stay on this device, so others see the number instead. */
function withoutPictures<T extends Partial<DieDesign>>(design: T): T {
  if (!design.faces) return design;
  const faces = Object.fromEntries(
    Object.entries(design.faces).map(([die, marks]) => [die, Object.fromEntries(Object.entries(marks).filter(([, mark]) => mark.kind !== 'image'))]),
  );
  return { ...design, faces };
}

const LIMIT = 6000;

export function packLook(dice: CollectionLook, tray: TrayDesign): RollLook {
  const look = {
    design: withoutPictures(difference(dice.design, DEFAULT_DIE)),
    ...(Object.keys(dice.slots).length ? { slots: Object.fromEntries(Object.entries(dice.slots).map(([k, v]) => [k, withoutPictures(v)])) } : {}),
    ...(Object.keys(dice.cuts).length ? { cuts: dice.cuts } : {}),
    ...(dice.percentile === 'ball' ? { percentile: 'ball' } : {}),
  };
  const packed: RollLook = {
    collection: look,
    tray: { ...difference(tray, DEFAULT_TRAY), ...(tray.emblem.kind === 'image' ? { emblem: { kind: 'none' } } : {}) },
  };
  if (JSON.stringify(packed).length > LIMIT) {
    // Marks on single faces take the most room.
    delete (look.design as Partial<DieDesign>).faces;
    for (const slot of Object.values(look.slots ?? {})) delete (slot as Partial<DieDesign>).faces;
  }
  return packed;
}

/** Sends the roller's dice along when others at the table should see them. */
export async function addLook(request: RollRequest): Promise<RollRequest> {
  if (request.look || !getSession()) return request;
  const { dice, tray } = await chosenDesigns(request.gameId, request.playerId);
  return { ...request, look: packLook(dice, tray.design) };
}

const read = new Map<string, unknown>();
/** The same designs give the same objects, so that nothing is built twice. */
function once<T>(kind: string, value: unknown, clean: (value: unknown) => T): T {
  const key = `${kind}${JSON.stringify(value)}`;
  let known = read.get(key) as T | undefined;
  if (!known) {
    known = clean(value);
    if (read.size > 60) read.clear();
    read.set(key, known);
  }
  return known;
}
export const stableLook = (value: unknown): CollectionLook => once('d', value, cleanLook);
export const stableTray = (value: unknown): TrayDesign => once('t', value, cleanTray);

/** The dice and tray that a roll is shown with. */
export async function lookOf(result: RollResult): Promise<{ dice: CollectionLook; tray: TrayDesign }> {
  const session = getSession();
  const shared = session ? sliceOf(session, 'dice').tableTray : null;
  const { look } = result;
  const own = look && (shared || look.tray) ? null : await chosenDesigns(result.request.gameId, result.request.playerId);
  const dice = look ? look.collection : own!.dice;
  const tray = shared ?? (look ? look.tray : own!.tray.design);
  return {
    dice: stableLook({ design: (dice as CollectionLook).design, slots: (dice as CollectionLook).slots, cuts: (dice as CollectionLook).cuts, percentile: (dice as CollectionLook).percentile }),
    tray: stableTray(tray),
  };
}

/* --------------------------------------------------------------------------------------------- saving */

const stamp = () => ({ createdAt: Date.now(), updatedAt: Date.now() });

/** A copy with a name of its own that can be changed. */
export function copyOf<T extends DiceCollection | DiceTray>(source: T, name: string): T {
  const { builtIn: _, ...rest } = source;
  return { ...structuredClone(rest), id: newId(), name, ...stamp() } as T;
}

/** Dice and trays from nothing, from a code or by chance. They are not saved yet. */
export const makeDice = (name: string, look: CollectionLook = { design: DEFAULT_DIE, slots: {}, cuts: {}, percentile: 'pair' }): DiceCollection => structuredClone({ v: 1, id: newId(), name, design: look.design, slots: look.slots, cuts: look.cuts, percentile: look.percentile, ...stamp() });
export const makeTray = (name: string, design: TrayDesign = DEFAULT_TRAY): DiceTray => structuredClone({ v: 1, id: newId(), name, design, ...stamp() });
