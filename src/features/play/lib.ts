import type { Participant, SessionState, Viewer } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { Character } from '@/core/types/character';
import type { Vital } from '@/rules/types';

/** Colours that people at one table can tell apart, also with a colour vision deficiency. */
export const SEAT_COLORS = ['#e0574f', '#3f8fd6', '#46a36b', '#e09f2d', '#9a63d1', '#d65f9c', '#24a3a3', '#8d8a34', '#c46a3b', '#6b7fe0'];

/** The first colour nobody at the table has yet. */
export function freeColor(taken: readonly string[]): string {
  return SEAT_COLORS.find((color) => !taken.includes(color)) ?? SEAT_COLORS[taken.length % SEAT_COLORS.length]!;
}

/** Everyone who plays on this device, the game master first. */
export function seatsOf(session: SessionState): Participant[] {
  return peopleOf(session).filter((person) => person.via === 'seat');
}

/** Everyone at the table, the game master first, then in the order they came. */
export function peopleOf(session: SessionState): Participant[] {
  return Object.values(session.participants)
    .filter((person) => person.role !== 'spectator')
    .sort((a, b) => Number(b.role === 'gm') - Number(a.role === 'gm') || a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
}

export function gmId(session: SessionState): string | undefined {
  return Object.values(session.participants).find((person) => person.role === 'gm')?.id;
}

/** The characters somebody plays, their main character first. */
export function charactersOf(session: SessionState, personId: string | null): Character[] {
  const order = personId ? (session.participants[personId]?.characterIds ?? []) : [];
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  return Object.values(sliceOf(session, 'characters'))
    .filter((entry) => entry.ownerId === personId)
    .map((entry) => entry.character)
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
}

/** May this person change this character's sheet? */
export function mayEdit(session: SessionState, viewer: Viewer | null, characterId: string): boolean {
  if (!viewer) return false;
  return viewer.role === 'gm' || sliceOf(session, 'characters')[characterId]?.ownerId === viewer.id;
}

/** The value of a vital now. A missing one is at its start. */
export function vitalValue(values: Record<string, number>, vital: Vital): number {
  return Math.min(vital.max, Math.max(0, values[vital.id] ?? vital.start));
}

const FIRST = ['Silver', 'Sunken', 'Crooked', 'Last', 'Whispering', 'Burning', 'Hollow', 'Golden', 'Salt', 'Winter', 'Broken', 'Seventh', 'Quiet', 'Thorn', 'Midnight'];
const SECOND = ['Lantern', 'Bell', 'Crown', 'Harbour', 'Gate', 'Orchard', 'Mirror', 'Tower', 'River', 'Oath', 'Key', 'Hearth', 'Raven', 'Compass', 'Mask'];

/** A name for a new table, for people who don't want to think of one. */
export function tableName(pick: (length: number) => number): string {
  return `The ${FIRST[pick(FIRST.length)]} ${SECOND[pick(SECOND.length)]}`;
}
