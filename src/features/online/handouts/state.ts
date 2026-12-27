import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { useSessionValue, useSlice, useViewer } from '@/core/session/hooks';
import type { Id, Participant, Visibility } from '@/core/session/types';
import type { Handout } from '@/core/sync/slices/room';
import { useSeatKey } from '../chat/state';

/** Which handouts a person has read. Light on purpose, because the side panel counts the new ones with it. */
interface HandoutUi {
  /** `id@time` of everything that each person at this device has had in front of them. */
  read: Readonly<Record<string, ReadonlySet<string>>>;
  /** What they have put away themselves while the game master still holds it up: `turn` by person. */
  closed: Readonly<Record<string, number>>;
}

export const useHandoutUi = create<HandoutUi>()(() => ({ read: {}, closed: {} }));

const mark = (handout: Handout) => `${handout.id}@${handout.at}`;

/** Newest first. */
export function useHandouts(): readonly Handout[] {
  const handouts = useSlice('room')?.handouts;
  return useMemo(() => Object.values(handouts ?? {}).sort((a, b) => b.at - a.at), [handouts]);
}

export function markRead(seatKey: string, handouts: readonly Handout[]): void {
  const old = useHandoutUi.getState().read[seatKey];
  const fresh = handouts.map(mark).filter((one) => !old?.has(one));
  if (old && fresh.length === 0) return;
  useHandoutUi.setState((state) => ({
    read: { ...state.read, [seatKey]: new Set([...(old ?? []), ...fresh]) },
  }));
}

export function useIsNew(): (handout: Handout) => boolean {
  const key = useSeatKey();
  const read = useHandoutUi((state) => (key ? state.read[key] : undefined));
  return (handout) => read !== undefined && !read.has(mark(handout));
}

/** For the tab. The game master made them, so nothing is new to them. */
export function useNewHandouts(): number {
  const viewer = useViewer();
  const isNew = useIsNew();
  const handouts = useHandouts();
  return viewer?.role === 'player' ? handouts.filter(isNew).length : 0;
}

/** What lies on the table when somebody sits down is not news. */
export function useHandoutMemory(): void {
  const key = useSeatKey();
  const handouts = useHandouts();
  useEffect(() => {
    if (key && !useHandoutUi.getState().read[key]) markRead(key, handouts);
  }, [key, handouts]);
}

/** "Everyone", "Only you", "Ana and Tom". */
export function useWhoSees(visibility: Visibility): string {
  const people = useSessionValue((session) => session.participants);
  return whoSees(visibility, people ?? {});
}

export function whoSees(visibility: Visibility, people: Record<Id, Participant>): string {
  if (visibility === 'all') return 'Everyone can see it';
  const names = visibility === 'gm' ? [] : visibility.flatMap((id) => people[id]?.name ?? []);
  if (names.length === 0) return 'Only you can see it';
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `${list} can see it`;
}

/** The words of a text, without the signs that make them bold or start a heading. For previews. */
export const plainWords = (markdown: string): string =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/(\*\*|__|\*|`)(?=\S)([^*`]*?\S)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim();
