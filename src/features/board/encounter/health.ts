/** What damage and healing do to a figure, in each way of keeping health. */

import type { TokenStats, TokenVital } from '../model/types';

export type Values = Readonly<Record<string, number>>;

export function vitalOf(stats: TokenStats, id: string): TokenVital | undefined {
  return stats.vitals.find((vital) => vital.id === id);
}

const HEALTH = ['hp', 'hit-points', 'hearts', 'wounds', 'health'];

/** What wounds are counted in: Hit Points, Hearts, whatever the game calls it. */
export function healthVital(stats: TokenStats): TokenVital | undefined {
  for (const id of HEALTH) {
    const vital = vitalOf(stats, id);
    if (vital) return vital;
  }
  return undefined;
}

export function valueOf(values: Values, vital: TokenVital): number {
  return values[vital.id] ?? vital.start;
}

/** What is left, from 0 to 1, whichever way the game counts. Null without hit points. */
export function healthLeft(stats: TokenStats, values: Values): number | null {
  const hp = healthVital(stats);
  if (!hp || hp.max <= 0) return null;
  const value = valueOf(values, hp);
  const left = hp.style === 'damage' ? hp.max - value : value;
  return Math.min(1, Math.max(0, left / hp.max));
}

export function healthWord(left: number): 'fresh' | 'hurt' | 'bloodied' | 'dying' | 'gone' {
  if (left <= 0) return 'gone';
  if (left <= 0.25) return 'dying';
  if (left <= 0.5) return 'bloodied';
  return left < 1 ? 'hurt' : 'fresh';
}

export interface Hit {
  amount: number;
  type?: string;
  half?: boolean;
  double?: boolean;
  direct?: boolean;
  marks?: number;
  armor?: number;
}

export interface HitResult {
  /** Only the values that changed. */
  vitals: Record<string, number>;
  /** Hit points lost or marked. */
  lost: number;
  /** Nothing left. */
  falls: boolean;
  /** Why the number differs from the roll, in plain words. */
  because: string[];
}

/** Armour slots that can still be marked (Daggerheart). */
export function armorLeft(stats: TokenStats, values: Values): number {
  const armor = vitalOf(stats, 'armor');
  if (!armor) return 0;
  const value = valueOf(values, armor);
  return Math.max(0, armor.style === 'damage' ? armor.max - value : value);
}

const TEMP = ['temp', 'temp-hp', 'temporary'];

const has = (list: readonly string[] | undefined, type: string | undefined) =>
  type !== undefined && (list?.some((entry) => entry.toLowerCase().includes(type.toLowerCase())) ?? false);

export function applyHit(stats: TokenStats, values: Values, hit: Hit): HitResult {
  const hp = healthVital(stats);
  const because: string[] = [];
  const vitals: Record<string, number> = {};
  if (!hp) return { vitals, lost: 0, falls: false, because };

  let amount = Math.max(0, Math.floor(hit.amount));
  if (hit.half) {
    amount = hp.style === 'damage' ? Math.ceil(amount / 2) : Math.floor(amount / 2);
    because.push('half');
  }
  if (hit.double) {
    amount *= 2;
    because.push('double');
  }
  if (has(stats.immune, hit.type)) {
    amount = 0;
    because.push(`immune to ${hit.type}`);
  } else {
    if (has(stats.resist, hit.type)) {
      amount = Math.floor(amount / 2);
      because.push(`resists ${hit.type}`);
    }
    if (has(stats.vulnerable, hit.type)) {
      amount *= 2;
      because.push(`vulnerable to ${hit.type}`);
    }
  }
  if (stats.soak && !hit.direct && amount > 0) {
    const kept = Math.min(amount, stats.soak);
    amount -= kept;
    because.push(`armour stops ${kept}`);
  }

  const now = valueOf(values, hp);
  if (hp.style === 'damage') {
    let marks = hit.marks;
    if (marks === undefined) {
      if (amount <= 0) marks = 0;
      else if (!stats.thresholds) marks = 1;
      else if (amount >= stats.thresholds.severe) {
        marks = 3;
        because.push('severe damage');
      } else if (amount >= stats.thresholds.major) {
        marks = 2;
        because.push('major damage');
      } else {
        marks = 1;
        because.push('minor damage');
      }
    }
    const spare = armorLeft(stats, values);
    const used = Math.min(Math.max(0, hit.armor ?? 0), marks, spare);
    if (used > 0) {
      const armor = vitalOf(stats, 'armor')!;
      vitals[armor.id] = valueOf(values, armor) + (armor.style === 'damage' ? used : -used);
      marks -= used;
      because.push(used === 1 ? 'one armour slot' : `${used} armour slots`);
    }
    const next = Math.min(hp.max, now + marks);
    if (next !== now) vitals[hp.id] = next;
    return { vitals, lost: next - now, falls: next >= hp.max && hp.max > 0, because };
  }

  const temp = stats.vitals.find((vital) => TEMP.includes(vital.id));
  const spare = temp ? valueOf(values, temp) : 0;
  if (temp && spare > 0 && amount > 0) {
    const used = Math.min(spare, amount);
    vitals[temp.id] = spare - used;
    amount -= used;
    because.push(`${used} off temporary hit points`);
  }
  const next = Math.max(0, now - amount);
  if (next !== now) vitals[hp.id] = next;
  const second = stats.overflow ? vitalOf(stats, stats.overflow) : undefined;
  if (second) {
    const before = valueOf(values, second);
    const more = Math.min(before, Math.max(0, amount - now));
    if (more > 0) {
      vitals[second.id] = before - more;
      because.push(`${more} off ${second.label}${before > more ? `, now a ${second.label} save at ${before - more}` : ''}`);
    }
    return { vitals, lost: now - next + more, falls: before - more <= 0, because };
  }
  return { vitals, lost: now - next, falls: next <= 0, because };
}

export function applyHeal(
  stats: TokenStats,
  values: Values,
  amount: number,
  vitalId?: string,
): { vitals: Record<string, number>; gained: number } {
  const vital = vitalId ? vitalOf(stats, vitalId) : healthVital(stats);
  if (!vital || amount <= 0) return { vitals: {}, gained: 0 };
  const now = valueOf(values, vital);
  const next = vital.style === 'damage' ? Math.max(0, now - amount) : Math.min(Math.max(vital.max, now), now + amount);
  return next === now ? { vitals: {}, gained: 0 } : { vitals: { [vital.id]: next }, gained: Math.abs(next - now) };
}
