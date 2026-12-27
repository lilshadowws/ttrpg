/** The dice as the rest of the app sees them. Loaded the first time someone rolls. */
import type { DiceApi, RollRequest, RollResult } from '@/core/dice/types';
import { newId } from '@/core/ids';
import { dispatch, getSession, subscribeSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { kindsFor, prepareRules, resolveRequest, rulesFor } from './engine/resolve';
import { playRoll } from './player';

type Listener = (result: RollResult) => void;
const decided = new Set<Listener>();
const settled = new Set<Listener>();

const tell = (listeners: Set<Listener>, result: RollResult) => {
  for (const listener of [...listeners]) listener(result);
};
const listen = (listeners: Set<Listener>) => (listener: Listener) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Adds the roller's own dice and tray to a request. The designs feature fills this in. */
let addLook: (request: RollRequest) => RollRequest = (request) => request;
export function setLookSource(source: typeof addLook) {
  addLook = source;
}

async function roll(input: RollRequest): Promise<RollResult> {
  const request = addLook({ ...input, id: input.id ?? newId() });
  await prepareRules(request.gameId);
  const result = getSession() ? await rollAtTable(request) : resolveRequest(request);
  tell(decided, result);
  await playRoll(result);
  tell(settled, result);
  return result;
}

/** Asks the authority of the open session for the roll and waits until it stands in the log. */
async function rollAtTable(request: RollRequest): Promise<RollResult> {
  const find = () => {
    const session = getSession();
    return session
      ? sliceOf(session, 'log').find((entry) => entry.id === request.id)?.roll
      : undefined;
  };
  let stop = () => {};
  const logged = new Promise<RollResult>((resolve) => {
    const look = () => {
      const found = find();
      if (found) resolve(found);
    };
    stop = subscribeSession(look);
    look();
  });
  try {
    const verdict = await dispatch({ type: 'dice/roll', payload: { request } });
    if (!verdict.ok) throw new Error(verdict.reason);
    return await logged;
  } finally {
    stop();
  }
}

export const diceApi: DiceApi = {
  prepare: async (gameId) => {
    await prepareRules(gameId);
  },
  roll,
  resolve: (request) => resolveRequest({ ...request, id: request.id ?? newId() }),
  show: playRoll,
  onDecided: listen(decided),
  onSettled: listen(settled),
  kinds: (gameId) => kindsFor(rulesFor(gameId)),
};
