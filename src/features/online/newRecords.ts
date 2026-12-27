import { newId } from '@/core/ids';
import { toBase64Url } from '@/core/sync/net/bytes';
import { createKeyPair } from '@/core/sync/net/crypto';
import { createRoomCode } from '@/core/sync/net/roomCode';
import type { HostedTable, Visit } from './records';

const newSecret = () => toBase64Url(createKeyPair().secret);

export function createHostedTable(session: {
  id: string;
  name: string;
  gameId: string;
}): HostedTable {
  const at = Date.now();
  return {
    id: session.id,
    name: session.name,
    gameId: session.gameId,
    createdAt: at,
    updatedAt: at,
    code: createRoomCode(),
    secret: newSecret(),
    reach: 'nobody',
  };
}

/** A new seat. Its key is made for this one table, so tables can't tell that the same person sits at both. */
export function createVisit(
  input: Pick<Visit, 'code' | 'as' | 'person'> & Partial<Pick<Visit, 'host' | 'relay' | 'here'>>,
): Visit {
  const at = Date.now();
  return {
    id: newId(),
    name: 'Online table',
    createdAt: at,
    updatedAt: at,
    secret: newSecret(),
    ...input,
  };
}
