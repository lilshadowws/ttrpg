/** Turns the session into what the board shows: figures with their labels, and what is in view. */

import type { SessionState, Viewer } from '@/core/session';
import type { Condition } from '@/rules/types';
import { healthLeft } from '../encounter/health';
import { characterOf, conditionsOf, turnsOf, valuesOf, activeEntry } from '../encounter/people';
import { viewNow } from '../encounter/redact';
import type { FigureView } from '../engine/figures';
import type { LabelInfo } from '../engine/labels';
import type { Picture } from '../engine/view';
import type { EncounterState, Id, Scene, Token } from '../model/types';
import { HEALTH_PARTS, HEALTH_WORDS } from './words';

export interface Looks {
  /** Names over every figure, or only over the ones that matter now. */
  names: 'all' | 'some' | 'none';
  selected: readonly Id[];
  targets: readonly Id[];
  hovered: Id | null;
  conditions: readonly Condition[];
}

const dressed = new WeakMap<Token, { appearance: unknown; color: string; copy: Token }>();

/** A character's figure wears what its player chose. */
function withLooks(session: SessionState, token: Token): Token {
  const entry = characterOf(session, token);
  if (!entry) return token;
  const { appearance, color } = entry.character;
  const known = dressed.get(token);
  if (known && known.appearance === appearance && known.color === color) return known.copy;
  const copy: Token = { ...token, figure: token.figure ?? appearance, color, name: entry.character.name || token.name };
  dressed.set(token, { appearance, color, copy });
  return copy;
}

/** What is left of a figure from 0 to 1, as far as this person may know. */
export function healthShown(session: SessionState, token: Token): { part: number | null; words?: string } {
  const { healthHint } = token;
  if (healthHint !== undefined && token.stats.vitals.length === 0) {
    if (typeof healthHint === 'number') return { part: healthHint };
    return { part: HEALTH_PARTS[healthHint], words: HEALTH_WORDS[healthHint] };
  }
  const values = valuesOf(session, token);
  const part = healthLeft(token.stats, values);
  const hp = token.stats.vitals.find((vital) => vital.id === 'hp');
  if (part === null || !hp) return { part: null };
  const value = values.hp ?? hp.start;
  return { part, words: hp.style === 'damage' ? `${hp.max - value} of ${hp.max}` : `${value}/${hp.max}` };
}

function labelOf(session: SessionState, token: Token, looks: Looks, active: boolean, health: ReturnType<typeof healthShown>): LabelInfo | null {
  const chosen = looks.selected.includes(token.id) || looks.targets.includes(token.id) || looks.hovered === token.id;
  const hidden = token.visibility !== undefined && token.visibility !== 'all';
  const marks = conditionsOf(session, token).map((condition) => {
    const known = looks.conditions.find((one) => one.id === condition.id);
    return { id: condition.id, name: `${known?.name ?? condition.name}${condition.level && condition.level > 1 ? ` ${condition.level}` : ''}`, ...(known?.color ? { color: known.color } : {}) };
  });
  if (token.concentration) marks.push({ id: 'concentration', name: 'Concentrating' });
  if (looks.names === 'none' && !chosen) return marks.length ? { marks } : null;
  const wounded = health.part !== null && health.part < 1;
  const named = looks.names === 'all' || chosen || active || token.kind === 'character';
  const info: LabelInfo = {};
  if (named) info.name = token.name;
  if (hidden) info.hidden = true;
  if (chosen) info.strong = true;
  if (health.part !== null && (chosen || wounded) && token.status !== 'dead') info.bar = health.part;
  if (chosen && health.words) info.health = health.words;
  if (token.status === 'dead') info.note = 'defeated';
  else if (token.status === 'down') info.note = 'down';
  if ((token.lift ?? 0) >= 0.5) info.lift = Math.round((token.lift ?? 0) * 5);
  if (marks.length) info.marks = marks;
  if (!named && !marks.length && info.bar === undefined && !info.hidden) return null;
  return info;
}

export function figureViews(session: SessionState, scene: Scene, looks: Looks): FigureView[] {
  const active = activeEntry(turnsOf(session))?.tokenId;
  return Object.values(scene.tokens).map((token) => {
    const shown = withLooks(session, token);
    const health = healthShown(session, token);
    const isActive = active === token.id;
    return {
      token: shown,
      health: health.part,
      ...(isActive ? { active: true } : {}),
      ...(token.visibility !== undefined && token.visibility !== 'all' ? { hidden: true } : {}),
      label: labelOf(session, shown, looks, isActive, health),
    };
  });
}

export function pictureOf(session: SessionState, encounter: EncounterState, scene: Scene, viewer: Viewer, looks: Looks): Picture {
  const isGm = viewer.role === 'gm';
  return {
    scene,
    figures: figureViews(session, scene, looks),
    // The game master sees where the party can look at this moment.
    watched: scene.fog.enabled ? viewNow(scene, encounter.rules, isGm ? { id: '', role: 'spectator' } : viewer, session) : null,
    uncovered: scene.fog.enabled ? scene.fog.seen : null,
    covered: !isGm,
    drafting: false,
  };
}
