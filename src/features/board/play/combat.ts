/**
 * From a button to dice to figures: attacks, spells with an area, saves, damage and healing.
 *
 * An attack is rolled, the authority compares it with defences that this device may not know, and the answer
 * comes back as beats. Then a card collects who takes how much, and applies it in one step.
 */

import { loadDice, requestFromSpec, requestSpec, resolveRoll, type RollRequest, type RollResult } from '@/core/dice';
import { newId } from '@/core/ids';
import { dispatch, getBackend, getSession, subscribeSession, together, type SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { RollSpec, Ruleset } from '@/rules/types';
import { toast } from '@/ui';
import type { HitInput } from '../encounter/actions';
import { applyHeal, applyHit, healthVital, valueOf } from '../encounter/health';
import { activeEntry, characterOf, controls, sceneWith, turnsOf, valuesOf } from '../encounter/people';
import { tokensIn } from '../model/areas';
import { boardProfile } from '../model/games';
import type { AreaLook, Beat, Id, Scene, Token } from '../model/types';
import { against, critical, deedOfRoll, deedsOf, rollTypeOf, saveSpec, sheetOf, type Deed } from './deeds';
import { now } from './now';
import { boardUi, changeResolve, select, setBoardUi, type HarmPart, type HitRow, type Resolve, type Save, type Share } from './ui';

/** Rolls started here, so that they are not picked up a second time as rolls from the sheet. */
const own = new Set<string>();

export function rollerOf(session: SessionState, token: Token): Partial<RollRequest> {
  const owner = characterOf(session, token)?.ownerId;
  return {
    actorId: token.characterId ?? token.id,
    actorName: token.name,
    ...(owner ? { playerId: owner } : {}),
    visibility: token.visibility && token.visibility !== 'all' ? 'gm' : 'everyone',
  };
}

async function roll(session: SessionState, token: Token, spec: RollSpec, extra: Partial<RollRequest> = {}): Promise<RollResult> {
  const id = newId();
  own.add(id);
  return requestSpec(spec, { ...rollerOf(session, token), ...extra, id });
}

/** Tells the table what somebody does, for things that need no dice. */
export function say(token: Token, text: string) {
  const at = now();
  if (!at) return;
  void dispatch({
    type: 'log/add',
    payload: { entry: { id: newId(), at: Date.now(), kind: 'event', byId: at.viewer.id, name: token.name, text, visibility: token.visibility ?? 'all', ...(token.color ? { color: token.color } : {}) } },
  });
}

export function undoable(text: string) {
  const backend = getBackend();
  const at = now();
  toast(at?.isGm && backend?.undo ? { text, action: { label: 'Undo', run: () => void backend.undo?.() } } : text);
}

/** Hides figures from the players, or shows them, in one step. */
export async function setHidden(ids: readonly Id[], hidden: boolean) {
  await together(async () => {
    for (const id of ids) await dispatch({ type: 'encounter/patchToken', payload: { id, patch: { visibility: hidden ? 'gm' : undefined } } });
  });
}

/** Takes figures off the board, with a way back. */
export async function removeFigures(ids: readonly Id[]) {
  const at = now();
  const names = ids.map((id) => at?.scene.tokens[id]?.name).filter(Boolean) as string[];
  const answer = await dispatch({ type: 'encounter/removeTokens', payload: { ids: [...ids] } });
  if (!answer.ok) return void toast({ text: answer.reason, tone: 'bad' });
  undoable(names.length === 1 ? `${names[0]} is off the board` : `${names.length} figures are off the board`);
  select(boardUi().selected.filter((id) => !ids.includes(id)));
}

/* ------------------------------------------------------------------ attacks */

/** Uses an attack, a spell or a feature of a figure. Asks for a target when there is none yet. */
export async function strike(ruleset: Ruleset, tokenId: Id, deed: Deed) {
  const at = now();
  const token = at?.scene.tokens[tokenId];
  if (!at || !token) return;
  if (deed.area) return aimArea(token, deed);
  const targets = boardUi().targets.filter((id) => at.scene.tokens[id]);
  const wantsTarget = Boolean(deed.attack) || deed.damage.length > 0 || Boolean(deed.save);
  if (!wantsTarget) {
    if (!(await pay(ruleset, token, deed))) return;
    await spendSlot(ruleset, token, deed);
    say(token, `uses ${deed.name}.`);
    return;
  }
  if (!targets.length) {
    setBoardUi({ aim: { from: token.id, deedId: deed.id, name: deed.name }, tool: 'move', menu: null });
    return;
  }
  await perform(ruleset, token, deed, targets);
}

/** Somebody was pointed out for an attack that waited for a target. */
export async function pickTarget(ruleset: Ruleset, id: Id) {
  const at = now();
  const { aim } = boardUi();
  const token = aim && at?.scene.tokens[aim.from];
  if (!at || !aim || !token) return setBoardUi({ aim: null });
  const deed = deedsOf(at.session, token, ruleset).find((one) => one.id === aim.deedId);
  setBoardUi({ aim: null, targets: [id] });
  if (!deed) return;
  if (aim.rolled) return judge(ruleset, token, deed, [id], aim.rolled.total, aim.rolled.verdict);
  await perform(ruleset, token, deed, [id]);
}

async function perform(ruleset: Ruleset, token: Token, deed: Deed, targets: readonly Id[]) {
  const at = now();
  if (!at || !(await pay(ruleset, token, deed))) return;
  spendAction(token, deed);
  const slot = await spendSlot(ruleset, token, deed);
  if (!deed.attack) {
    openHarm(ruleset, { from: token, deed, targets, slot });
    return;
  }
  const { edge } = boardUi();
  const only = targets.length === 1 ? at.scene.tokens[targets[0]] : undefined;
  // Players who may not know the number find out whether they hit when the authority has compared it.
  const spec = against(deed.attack, only?.stats.defence, ruleset);
  setBoardUi({ edge: 0 });
  const result = await roll(at.session, token, spec, edge ? { advantage: edge } : {});
  await judge(ruleset, token, deed, targets, result.total, verdictOf(ruleset, result), slot);
}

/** What the dice alone say: critical, fumble, or a roll against the attacker's own number. */
export function verdictOf(ruleset: Ruleset, result: RollResult): 'hit' | 'miss' | 'crit' | undefined {
  const { outcome, request } = result;
  if (outcome.critical) return 'crit';
  if (outcome.key.startsWith('critical-failure') || outcome.key === 'fumble') return 'miss';
  const type = request.spec && rollTypeOf(request.spec, ruleset);
  if (type?.compare === 'at-most' && outcome.success !== undefined) return outcome.success ? 'hit' : 'miss';
  return undefined;
}

async function judge(ruleset: Ruleset, token: Token, deed: Deed, targets: readonly Id[], total: number, verdict?: 'hit' | 'miss' | 'crit', slot?: Resolve['slot']) {
  const at = now();
  if (!at) return;
  const known = new Set(at.scene.beats.map((beat) => beat.id));
  const type = deed.damage[0]?.damageType;
  const answer = await dispatch({
    type: 'encounter/attack',
    payload: { from: token.id, to: [...targets], name: deed.name, style: deed.style, total, ...(type ? { type } : {}), ...(verdict ? { result: verdict } : {}) },
  });
  if (!answer.ok) return toast({ text: answer.reason, tone: 'bad' });
  if (!deed.damage.length && !deed.save) return;
  const beats = await answers(known, token.id, targets);
  const hits = beats.filter((beat) => beat.result !== 'miss');
  if (!hits.length) return;
  openHarm(ruleset, {
    from: token,
    deed,
    targets,
    critical: hits.some((beat) => beat.result === 'crit'),
    missed: beats.flatMap((beat) => (beat.result === 'miss' && beat.to ? [beat.to] : [])),
    note: String(total),
    slot,
  });
}

/** Waits until the answer to an attack shows up in the session. Online it can come a moment later. */
function answers(known: ReadonlySet<Id>, from: Id, to: readonly Id[]): Promise<Beat[]> {
  const read = (): Beat[] => {
    const session = getSession();
    const scene = session && sceneWith(sliceOf(session, 'encounter'), from);
    return scene ? scene.beats.filter((beat) => !known.has(beat.id) && beat.kind === 'attack' && beat.from === from && beat.to !== undefined && to.includes(beat.to)) : [];
  };
  const first = read();
  if (first.length) return Promise.resolve(first);
  return new Promise((resolve) => {
    const done = (beats: Beat[]) => {
      stop();
      clearTimeout(timer);
      resolve(beats);
    };
    const stop = subscribeSession(() => {
      const beats = read();
      if (beats.length) done(beats);
    });
    const timer = setTimeout(() => done([]), 2500);
  });
}

/** Takes the price of a feature off the creature that uses it. Returns false when it can't pay. */
async function pay(ruleset: Ruleset, token: Token, deed: Deed): Promise<boolean> {
  const { cost } = deed;
  const at = now();
  if (at && deed.concentration && boardProfile(at.session.gameId).concentration) void dispatch({ type: 'encounter/patchToken', payload: { id: token.id, patch: { concentration: deed.name } } });
  if (!cost || !at || !at.isGm || token.characterId) return true;
  const vital = token.stats.vitals.find((one) => one.id === cost.resource);
  if (vital) {
    const value = valueOf(token.vitals, vital);
    const left = vital.style === 'damage' ? vital.max - value : value;
    if (left < cost.amount) {
      toast({ text: `${token.name} has not enough ${vital.label} for ${deed.name}.`, tone: 'bad' });
      return false;
    }
    await dispatch({ type: 'encounter/vitals', payload: { id: token.id, vitals: { [vital.id]: vital.style === 'damage' ? value + cost.amount : value - cost.amount } } });
    return true;
  }
  const shared = ruleset.play.tableResources.find((one) => one.id === cost.resource);
  if (shared) {
    const value = sliceOf(at.session, 'counters').values[shared.id] ?? shared.start;
    if (value < cost.amount) {
      toast({ text: `${deed.name} costs ${cost.amount} ${shared.label}, and there is ${value || 'none'}.`, tone: 'bad' });
      return false;
    }
    await dispatch({ type: 'counters/add', payload: { key: shared.id, delta: -cost.amount, max: shared.max } });
  }
  return true;
}

/** Slots a character can cast this with, the smallest first. */
function slotsFor(session: SessionState, token: Token, level: number, ruleset: Ruleset) {
  const entry = characterOf(session, token);
  if (!entry || !level) return [];
  const values = entry.character.sheet.vitals;
  return sheetOf(entry.character.choices, ruleset)
    .vitals.flatMap((vital) => {
      const slot = /^slots-(\d)$/.exec(vital.id) ?? (vital.id === 'pact' ? /level (\d)/.exec(vital.label) : null);
      return slot && vital.max > 0 ? [{ vital: vital.id, level: Number(slot[1]), left: values[vital.id] ?? vital.start }] : [];
    })
    .filter((slot) => slot.level >= level)
    .sort((a, b) => a.level - b.level);
}

/** Uses up a spell slot. Never stops anybody: some spells are cast without one. */
async function spendSlot(ruleset: Ruleset, token: Token, deed: Deed, level = deed.level ?? 0): Promise<Resolve['slot']> {
  const at = now();
  if (!at || !level) return undefined;
  const slots = slotsFor(at.session, token, level, ruleset);
  if (!slots.length) return undefined;
  const slot = slots.find((one) => one.left > 0);
  if (!slot) {
    toast({ text: `${token.name} has no spell slot left for ${deed.name}.`, tone: 'bad' });
    return undefined;
  }
  await setSlot(token, slot.vital, slot.left - 1);
  toast(`Level ${slot.level} slot used, ${slot.left - 1 || 'none'} left`);
  return { vital: slot.vital, level: slot.level };
}

async function setSlot(token: Token, vital: string, left: number) {
  if (token.characterId) await dispatch({ type: 'characters/sheet', payload: { id: token.characterId, patch: { vitals: { [vital]: left } } } });
}

/** The dice of a higher slot were chosen after the spell was cast: the bigger slot goes, the smaller one comes back. */
async function changeSlot(ruleset: Ruleset, resolve: Resolve, token: Token) {
  const at = now();
  const level = Math.max(0, ...resolve.parts.filter((part) => part.on).map((part) => Number(/level (\d) slot/i.exec(part.spec?.label ?? '')?.[1] ?? 0)));
  if (!at || !resolve.slot || level <= resolve.slot.level) return;
  const all = slotsFor(at.session, token, 1, ruleset);
  const next = all.find((one) => one.level >= level && one.left > 0);
  const old = all.find((one) => one.vital === resolve.slot?.vital);
  if (!next || !old) return void toast({ text: `${token.name} has no level ${level} slot left.`, tone: 'bad' });
  await together(async () => {
    await setSlot(token, old.vital, old.left + 1);
    await setSlot(token, next.vital, next.left - 1);
  });
  changeResolve(resolve.id, () => ({ slot: { vital: next.vital, level: next.level } }));
}

/** Ticks off the action of whoever is on. It is a reminder and never stops anybody. */
function spendAction(token: Token, deed: Deed) {
  const at = now();
  if (!at) return;
  const { marks } = boardProfile(at.session.gameId);
  const turns = turnsOf(at.session);
  if (!turns.running || !marks.length) return;
  const mark = deed.kind === 'bonus' || deed.kind === 'reaction' ? deed.kind : 'action';
  if (!marks.includes(mark) || token.turn[mark]) return;
  if (mark !== 'reaction' && activeEntry(turns)?.tokenId !== token.id) return;
  void dispatch({ type: 'encounter/useTurn', payload: { id: token.id, patch: { [mark]: true } } });
}

/* -------------------------------------------------------------------- areas */

const LOOKS: [RegExp, AreaLook, string][] = [
  [/fire|flame|burn/i, 'fire', '#ff8a3c'],
  [/cold|ice|frost|water/i, 'ice', '#8fdcff'],
  [/poison|acid/i, 'poison', '#9be22f'],
  [/lightning|thunder|storm/i, 'lightning', '#a9c8ff'],
  [/radiant|holy|light/i, 'holy', '#ffe59a'],
  [/necrotic|dark|shadow/i, 'dark', '#a06bff'],
  [/web/i, 'web', '#e8e8e8'],
  [/fog|mist|smoke|cloud/i, 'mist', '#cfd8e3'],
];

export function lookOf(deed: Pick<Deed, 'name' | 'damage'>): { look: AreaLook; color: string } {
  const text = `${deed.damage[0]?.damageType ?? ''} ${deed.name}`;
  const found = LOOKS.find(([pattern]) => pattern.test(text));
  return found ? { look: found[1], color: found[2] } : { look: 'magic', color: '#b99bff' };
}

/** Puts the shape of a spell or a breath under the pointer. */
export function aimArea(token: Token, deed: Deed) {
  if (!deed.area) return;
  const { shape, cells, width = 1, anchored } = deed.area;
  setBoardUi({
    tool: 'area',
    aim: null,
    menu: null,
    area: { shape, size: cells, width, anchored, ...lookOf(deed), name: deed.name, from: token.id, deedId: deed.id },
  });
}

/** The shape of a spell was laid down: everyone inside is in for it. */
export async function strikeArea(ruleset: Ruleset) {
  const at = now();
  const { area } = boardUi();
  const token = area.from ? at?.scene.tokens[area.from] : undefined;
  if (!at || !area.at || !token || !area.deedId) return;
  const deed = deedsOf(at.session, token, ruleset).find((one) => one.id === area.deedId);
  if (!deed || !(await pay(ruleset, token, deed))) return;
  spendAction(token, deed);
  const slot = await spendSlot(ruleset, token, deed);
  const targets = insideOf(at.scene).filter((id) => id !== token.id || !area.anchored);
  if (!deed.damage.length && !deed.save) {
    say(token, `uses ${deed.name}.`);
    return;
  }
  openHarm(ruleset, { from: token, deed, targets, slot });
}

/** Everybody inside the shape that lies on the board now. */
export function insideOf(scene: Scene, spot = boardUi().area.at): Id[] {
  const { shape, width } = boardUi().area;
  return spot ? tokensIn(scene, { shape, width, size: draftSize(scene), ...spot }).map((token) => token.id) : [];
}

/** Size of the shape in cells. A burst around somebody is measured from the edge of their space. */
export function draftSize(scene: Scene): number {
  const { area } = boardUi();
  const from = area.from ? scene.tokens[area.from] : undefined;
  return area.anchored && area.shape === 'circle' && from ? area.size + from.size / 2 : area.size;
}

/* --------------------------------------------------------------------- card */

interface Harm {
  from?: Token;
  deed?: Deed;
  title?: string;
  kind?: Resolve['kind'];
  targets: readonly Id[];
  critical?: boolean;
  missed?: readonly Id[];
  note?: string;
  slot?: Resolve['slot'];
}

const partOf = (spec: RollSpec, on: boolean): HarmPart => ({ id: newId(6), spec, amount: null, on, ...(spec.damageType ? { type: spec.damageType.replace(/^direct /, '') } : {}) });

/** Opens the card on which harm is rolled, shared out and applied. */
export function openHarm(ruleset: Ruleset, { from, deed, title, kind, targets, critical: crit = false, missed = [], note, slot }: Harm): Resolve {
  const profile = boardProfile(ruleset.meta.id);
  const specs = deed?.damage ?? [];
  // Several rolls of one kind of harm are alternatives, such as a sword in one hand or in two.
  const seen = new Set<string>();
  const parts = specs.map((spec) => {
    const type = spec.damageType ?? '';
    const on = !seen.has(type);
    seen.add(type);
    return partOf(spec, on);
  });
  const saves: Save[] = deed?.save
    ? [{ label: saveName(ruleset, deed.save.trait), trait: deed.save.trait, target: deed.save.target, good: deed.save.half ? 'half' : 'none' }]
    : deed && !deed.attack && !deed.heals && !deed.area
      ? (profile.evades ?? []).map((evade) => ({ ...evade, target: 0, good: 'none' as const }))
      : [];
  const resolve: Resolve = {
    id: newId(8),
    title: title ?? deed?.name ?? (kind === 'heal' ? 'Healing' : 'Damage'),
    kind: kind ?? (deed?.heals ? 'heal' : 'damage'),
    ...(from ? { from: from.id } : {}),
    parts: parts.length || (deed?.save && !title) ? parts : [{ id: newId(6), amount: null, on: true }],
    saves,
    rows: targets.map((id): HitRow => (missed.includes(id) ? { id, share: 'none', armor: 0, missed: true, ...(note ? { note } : {}) } : { id, share: 'full', armor: 0 })),
    critical: crit,
    ...(slot ? { slot } : {}),
    direct: specs.some((spec) => /direct/i.test(spec.damageType ?? '')),
  };
  setBoardUi({ resolve, menu: null, aim: null });
  return resolve;
}

export function saveName(ruleset: Ruleset, trait: string): string {
  const type = ruleset.rollTypes.find((one) => one.id === 'save') ?? ruleset.rollTypes.find((one) => one.id === 'reaction');
  // "dex" is written out: "Dexterity".
  const known = ruleset.entities.find((entity) => entity.traits.some((one) => one.id === trait))?.traits.find((one) => one.id === trait)?.label ?? trait;
  const name = known.charAt(0).toUpperCase() + known.slice(1);
  return type ? `${name} ${type.label.toLowerCase()}` : `${name} roll`;
}

/** Rolls everything on the card that has no number yet, on the tray. */
export async function rollHarm(ruleset: Ruleset, id: string) {
  const at = now();
  const resolve = boardUi().resolve;
  if (!at || resolve?.id !== id || resolve.rolling) return;
  const token = resolve.from ? at.scene.tokens[resolve.from] : undefined;
  changeResolve(id, () => ({ rolling: true }));
  if (token) await changeSlot(ruleset, resolve, token);
  try {
    for (const part of resolve.parts) {
      if (!part.on || !part.spec || part.amount !== null) continue;
      const spec = resolve.critical ? critical(part.spec, ruleset.meta.id) : part.spec;
      const extra = token ? rollerOf(at.session, token) : { actorName: at.session.participants[at.viewer.id]?.name };
      const rollId = newId();
      own.add(rollId);
      const result = await requestSpec(spec, { ...extra, id: rollId });
      fill(id, part.id, result);
    }
  } finally {
    changeResolve(id, () => ({ rolling: false }));
  }
}

function fill(id: string, partId: string, result: RollResult) {
  changeResolve(id, (resolve) => ({
    parts: resolve.parts.map((part) => (part.id === partId ? { ...part, amount: Math.max(0, result.total), breakdown: result.breakdown } : part)),
  }));
}

/** Rolls to get out of the way: for one figure on the tray, for all of them at once behind the scenes. */
export async function rollSaves(ruleset: Ruleset, id: string, save: Save, only?: Id) {
  const at = now();
  const resolve = boardUi().resolve;
  if (!at || resolve?.id !== id) return;
  const told: string[] = [];
  for (const row of resolve.rows) {
    const token = at.scene.tokens[row.id];
    if (!token || (only ? row.id !== only : row.saved !== undefined || row.missed)) continue;
    const spec = saveSpec(at.session, token, save, ruleset);
    if (!spec) {
      if (only) toast({ text: `${token.name} has no number for this. Choose the share by hand.`, tone: 'info' });
      continue;
    }
    const extra = rollerOf(at.session, token);
    const rollId = newId();
    own.add(rollId);
    const result = only ? await requestSpec(spec, { ...extra, id: rollId }) : await resolveRoll(requestFromSpec(spec, { ...extra, id: rollId }));
    const saved = result.outcome.success ?? result.total >= save.target;
    told.push(`${token.name} ${saved ? 'makes it' : 'fails'} (${result.total})`);
    changeResolve(id, (card) => ({
      rows: card.rows.map((one) => (one.id === row.id ? { ...one, saved, note: `${save.label}: ${result.total}`, share: saved ? save.good : 'full' } : one)),
    }));
  }
  if (!only && told.length) {
    const from = resolve.from ? at.scene.tokens[resolve.from] : undefined;
    const name = save.target ? `${save.label} of ${save.target}` : save.label;
    void dispatch({ type: 'log/add', payload: { entry: { id: newId(), at: Date.now(), kind: 'event', byId: at.viewer.id, name: from?.name ?? resolve.title, text: `${name}: ${told.join(', ')}.`, visibility: 'all' } } });
  }
}

export function setShare(id: string, tokenId: Id, share: Share) {
  changeResolve(id, (resolve) => ({ rows: resolve.rows.map((row) => (row.id === tokenId ? { ...row, share } : row)) }));
}

/** Puts a figure on the open card, or takes it off. */
export function toggleRow(tokenId: Id) {
  const { resolve } = boardUi();
  if (!resolve) return;
  changeResolve(resolve.id, ({ rows }) => ({ rows: rows.some((row) => row.id === tokenId) ? rows.filter((row) => row.id !== tokenId) : [...rows, { id: tokenId, share: 'full', armor: 0 }] }));
}

export function amountOf(resolve: Resolve): number | null {
  const known = resolve.parts.filter((part) => part.on && part.amount !== null);
  return known.length ? known.reduce((sum, part) => sum + (part.amount ?? 0), 0) : null;
}

/** The hits that one row comes to. */
function hitsFor(resolve: Resolve, row: HitRow, oneHit: boolean): HitInput[] {
  const parts = resolve.parts.filter((part) => part.on && part.amount !== null);
  if (row.share === 'none' || !parts.length) return [];
  const rest = { ...(row.share === 'half' ? { half: true } : {}), ...(row.share === 'double' ? { double: true } : {}), ...(row.armor ? { armor: row.armor } : {}) };
  if (oneHit) {
    const type = parts[0].type;
    return [{ id: row.id, amount: amountOf(resolve) ?? 0, ...(type ? { type } : {}), ...(resolve.direct ? { direct: true } : {}), ...rest }];
  }
  return parts.map((part, i) => ({
    id: row.id,
    amount: part.amount ?? 0,
    ...(part.type ? { type: part.type } : {}),
    // Armour takes its share off the hit once.
    ...(resolve.direct || i > 0 ? { direct: true } : {}),
    ...rest,
  }));
}

export interface Preview {
  /** "−14", "2 Hit Points", "no harm". */
  text: string;
  /** What is left afterwards: "3 of 17". */
  left: string;
  falls: boolean;
  because: string[];
}

/** What applying the card would do to a figure. Null when this device doesn't know its numbers. */
export function previewOf(session: SessionState, token: Token, resolve: Resolve, row: HitRow): Preview | null {
  const hp = healthVital(token.stats);
  if (!hp || amountOf(resolve) === null) return null;
  const values = valuesOf(session, token);
  const leftOf = (value: number) => `${hp.style === 'damage' ? hp.max - value : value} of ${hp.max}`;
  if (resolve.kind === 'heal') {
    const amount = row.share === 'none' ? 0 : row.share === 'half' ? Math.floor((amountOf(resolve) ?? 0) / 2) : (amountOf(resolve) ?? 0) * (row.share === 'double' ? 2 : 1);
    const { vitals, gained } = applyHeal(token.stats, values, amount);
    return { text: gained ? `+${gained}` : 'nothing to heal', left: leftOf(vitals[hp.id] ?? valueOf(values, hp)), falls: false, because: [] };
  }
  let current = values;
  let lost = 0;
  let falls = false;
  const because: string[] = [];
  for (const hit of hitsFor(resolve, row, boardProfile(session.gameId).oneHit === true)) {
    const result = applyHit(token.stats, current, hit);
    current = { ...current, ...result.vitals };
    lost += result.lost;
    falls ||= result.falls;
    for (const why of result.because) if (!because.includes(why)) because.push(why);
  }
  return { text: lost ? `−${lost}` : 'no harm', left: leftOf(valueOf(current, hp)), falls, because };
}

/** Does what the card says, to everyone on it at once. */
export async function applyHarm(resolve: Resolve): Promise<boolean> {
  const at = now();
  const amount = amountOf(resolve);
  if (!at || amount === null) return false;
  const rows = resolve.rows.filter((row) => row.share !== 'none' && at.scene.tokens[row.id]);
  if (resolve.kind === 'heal') {
    let refused: string | null = null;
    // One step for undo, whoever got how much.
    await together(async () => {
      for (const [share, factor] of [['full', 1], ['half', 0.5], ['double', 2]] as const) {
        const ids = rows.filter((row) => row.share === share).map((row) => row.id);
        if (!ids.length || refused) continue;
        const answer = await dispatch({ type: 'encounter/heal', payload: { ids, amount: Math.floor(amount * factor), label: resolve.title } });
        if (!answer.ok) refused = answer.reason;
      }
    });
    if (refused) {
      toast({ text: refused, tone: 'bad' });
      return false;
    }
  } else if (rows.length) {
    const oneHit = boardProfile(at.session.gameId).oneHit === true;
    const answer = await dispatch({
      type: 'encounter/damage',
      payload: { hits: rows.flatMap((row) => hitsFor(resolve, row, oneHit)), ...(resolve.from ? { from: resolve.from } : {}), label: resolve.title },
    });
    if (!answer.ok) {
      toast({ text: answer.reason, tone: 'bad' });
      return false;
    }
  }
  setBoardUi((ui) => ({ resolve: null, targets: [], ...(ui.area.deedId ? { tool: 'move' as const, area: { ...ui.area, at: undefined, deedId: undefined, from: undefined, anchored: false } } : {}) }));
  if (rows.length) undoable(resolve.kind === 'heal' ? 'Healing applied' : rows.length === 1 ? 'Damage applied' : `Damage applied to ${rows.length} figures`);
  return true;
}

/* ------------------------------------------------------- rolls from the sheet */

/** Picks up attacks and damage that were rolled on a sheet or a stat block, and carries them on to the board. */
export function listenForRolls(ruleset: Ruleset): () => void {
  let stop = () => {};
  let live = true;
  void loadDice().then((dice) => {
    if (live) stop = dice.onSettled((result) => carryOn(ruleset, result));
  });
  return () => {
    live = false;
    stop();
  };
}

function carryOn(ruleset: Ruleset, result: RollResult) {
  if (result.hidden || own.has(result.id)) return;
  const at = now();
  if (!at) return;
  const { actorId, label, spec } = result.request;
  const ui = boardUi();
  const token = actorId ? Object.values(at.scene.tokens).find((one) => one.id === actorId || one.characterId === actorId) : ui.page ? at.scene.tokens[ui.page] : undefined;
  if (!token || !controls(at.session, at.viewer, token)) return;
  const match = deedOfRoll(deedsOf(at.session, token, ruleset), label?.replace(/ \(critical\)$/, ''), spec?.notation);
  if (!match) return;
  const targets = ui.targets.filter((id) => at.scene.tokens[id]);
  if (match.part === 'attack') {
    const verdict = verdictOf(ruleset, result);
    spendAction(token, match.deed);
    if (targets.length) void judge(ruleset, token, match.deed, targets, result.total, verdict);
    else setBoardUi({ aim: { from: token.id, deedId: match.deed.id, name: match.deed.name, rolled: { total: result.total, ...(verdict ? { verdict } : {}) } }, tool: 'move' });
    return;
  }
  const open = ui.resolve;
  const waiting = open?.from === token.id ? open.parts.find((part) => part.amount === null && part.spec?.label === label) : undefined;
  if (open && waiting) return fill(open.id, waiting.id, result);
  const card = openHarm(ruleset, { from: token, deed: match.deed, targets });
  const part = card.parts.find((one) => one.spec?.label === label) ?? card.parts[0];
  // The dice are on the table already, so other ways to roll it are out.
  changeResolve(card.id, ({ parts }) => ({ parts: parts.map((one) => ({ ...one, on: one.id === part.id || (one.on && one.type !== part.type) })) }));
  fill(card.id, part.id, result);
}
