import { collection } from '@/core/storage';
import type { SessionState } from '@/core/session';
import { invitePath } from './config';
import { hostedTables, visits, windowVisit, type Visit } from './records';

/** Longer than this, and the join page shows what is going on. */
const QUICK = 2_500;

/**
 * Opens a session that this window was part of before a reload: hosts it again, or sits down at it again.
 * Resolves to false when the session has nothing to do with online play.
 */
export async function openOnline(sessionId: string): Promise<boolean> {
  const mine = windowVisit();
  const own = mine ? await visits.get(mine) : undefined;
  if (own?.sessionId === sessionId) return sitDownAgain(own);

  const table = await hostedTables.get(sessionId);
  if (table && table.reach !== 'nobody') {
    const { reopen } = await import('./hosting');
    return reopen(sessionId);
  }
  // A session that was made on this device opens here, even when another window visited it as a player.
  if (await collection<SessionState>('sessions').get(sessionId)) return false;
  const seat = (await visits.list()).find(
    (visit) => visit.sessionId === sessionId && visit.as === 'player',
  );
  return seat ? sitDownAgain(seat) : false;
}

async function sitDownAgain(visit: Visit): Promise<boolean> {
  const { join } = await import('./joining');
  const entered = join(visit);
  const quick = await Promise.race([
    entered,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), QUICK)),
  ]);
  if (quick !== null) return quick;
  location.replace(`#${invitePath(visit, visit.as === 'spectator' ? 'watch' : 'join')}`);
  return entered;
}
