import { dispatch } from '@/core/session';
import type { Handout } from '@/core/sync/slices/room';
import { toast } from '@/ui';

/** Holds a handout up for everyone it is meant for. One that was only for the game master becomes public with it. */
export async function holdUp(handout: Handout): Promise<void> {
  if (handout.visibility === 'gm') {
    await dispatch({
      type: 'room/putHandout',
      payload: { handout: { ...handout, visibility: 'all' } },
    });
  }
  const verdict = await dispatch({ type: 'room/show', payload: { id: handout.id } });
  if (!verdict.ok) toast({ text: verdict.reason, tone: 'bad' });
}

export async function putAway(): Promise<void> {
  await dispatch({ type: 'room/show', payload: { id: null } });
}
