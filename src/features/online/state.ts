import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { Character } from '@/core/types/character';
import type { EndReason, GuestPhase } from '@/core/sync/client';
import type { GuestInfo, HostBackend } from '@/core/sync/host';
import type { LinkStatus } from '@/core/sync/net/link';
import type { Invite } from './config';
import type { HostedTable, Visit } from './records';

/** What this window does online right now. Light on purpose: the engines load when they are needed. */
export interface OnlineState {
  host: { table: HostedTable; backend: HostBackend; invite: Invite } | null;
  guest: {
    visit: Visit;
    phase: GuestPhase;
    status: LinkStatus | null;
    /** When the present phase began, for "this takes longer than usual". */
    since: number;
  } | null;
  /** The game master looks at the code for the players. */
  inviting: boolean;
  /** Something ended without this person asking for it, and they have not seen it yet. */
  farewell: Farewell | null;
  /** Own characters that changed at home since they were last at the table. */
  changedAtHome: readonly Character[];
}

export type Farewell =
  /** `playing` is false when the person never got in. The join page tells them then. */
  | { why: Exclude<EndReason, 'left'>; visit: Visit; playing: boolean }
  /** Another window of this browser took the table over. */
  | { why: 'moved'; table: HostedTable };

export const useOnline = create<OnlineState>()(() => ({
  host: null,
  guest: null,
  inviting: false,
  farewell: null,
  changedAtHome: [],
}));

const NOBODY: readonly GuestInfo[] = [];
const never = () => () => {};

/** Everyone on another device, and those who wait at the door. */
export function useGuests(): readonly GuestInfo[] {
  const backend = useOnline((state) => state.host?.backend);
  const subscribe = useCallback(
    (listener: () => void) => backend?.subscribeGuests(listener) ?? never(),
    [backend],
  );
  return useSyncExternalStore(subscribe, () => backend?.getGuests() ?? NOBODY);
}

/** How many relays the host can use at the moment, or null when this window hosts nothing. */
export function useRelayCount(): number | null {
  const backend = useOnline((state) => state.host?.backend);
  const subscribe = useCallback(
    (listener: () => void) => backend?.onRelays(listener) ?? never(),
    [backend],
  );
  return useSyncExternalStore(subscribe, () => (backend ? backend.relaysUp.length : null));
}

/** The connection of one person at the table, seen from the host. */
export function useGuestOf(participantId: string): GuestInfo | undefined {
  const guests = useGuests();
  return useMemo(
    () => guests.find((guest) => guest.participantId === participantId),
    [guests, participantId],
  );
}
