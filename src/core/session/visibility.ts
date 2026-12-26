import type { SessionState, Viewer, Visibility } from './types';

/** The game master sees everything. Everyone else sees 'all' and lists they are on. */
export function canSee(visibility: Visibility | undefined, viewer: Viewer): boolean {
  if (viewer.role === 'gm') return true;
  if (visibility === undefined || visibility === 'all') return true;
  if (visibility === 'gm') return false;
  return visibility.includes(viewer.id);
}

/** Stands in for someone who is not at the table, such as a shared screen. Sees only public things. */
export const SPECTATOR: Viewer = { id: 'spectator', role: 'spectator' };

export function viewerOf(state: SessionState, id: string | undefined): Viewer {
  const participant = id ? state.participants[id] : undefined;
  return participant ? { id: participant.id, role: participant.role } : SPECTATOR;
}

export function gmOf(state: SessionState) {
  return Object.values(state.participants).find((participant) => participant.role === 'gm');
}

/** Players in the order they joined. */
export function playersOf(state: SessionState) {
  return Object.values(state.participants)
    .filter((participant) => participant.role === 'player')
    .sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
}
