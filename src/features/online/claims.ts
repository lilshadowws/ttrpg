/**
 * Makes sure that a table is hosted, or a seat is taken, by one window at a time. The newest window wins:
 * it asks the other one to let go, waits until everything there is saved, and carries on.
 */
export interface Claim {
  release(): void;
}

interface Request {
  kind: 'let-go';
  name: string;
}

const CHANNEL = 'tabletop-claims';
/** A window that doesn't answer in this time is frozen or broken. */
const PATIENCE = 4_000;

const locks = (): LockManager | undefined =>
  typeof navigator === 'undefined' ? undefined : (navigator.locks as LockManager | undefined);

/** Is a window holding this? False where the browser can't tell. */
export async function isClaimed(name: string): Promise<boolean> {
  const state = await locks()?.query();
  return state?.held?.some((lock) => lock.name === name) ?? false;
}

/** `letGo` runs when another window takes over. The claim passes on once it settles. */
export async function claim(name: string, letGo: () => Promise<void> | void): Promise<Claim> {
  const manager = locks();
  if (!manager || typeof BroadcastChannel === 'undefined') return { release() {} };
  const channel = new BroadcastChannel(CHANNEL);
  const held: { drop?: () => void } = {};
  let leaving = false;
  let over = false;

  const release = () => {
    if (over) return;
    over = true;
    channel.close();
    held.drop?.();
  };
  const handOver = () => {
    if (over || leaving) return;
    leaving = true;
    void Promise.resolve()
      .then(letGo)
      .catch((error: unknown) => console.error('Could not let go cleanly', error))
      .then(release);
  };
  const acquire = (options: LockOptions) =>
    new Promise<void>((resolve, reject) => {
      const hold = () =>
        new Promise<void>((done) => {
          held.drop = done;
          resolve();
        });
      manager.request(name, options, hold).catch((error: unknown) => {
        // Rejected after we had it means that another window lost its patience with us.
        if (held.drop) handOver();
        else reject(error instanceof Error ? error : new Error(String(error)));
      });
    });

  channel.postMessage({ kind: 'let-go', name } satisfies Request);
  const wait = new AbortController();
  const timer = setTimeout(() => wait.abort(), PATIENCE);
  try {
    await acquire({ signal: wait.signal });
  } catch {
    await acquire({ steal: true });
  } finally {
    clearTimeout(timer);
  }
  channel.onmessage = (event: MessageEvent<Request>) => {
    if (event.data?.kind === 'let-go' && event.data.name === name) handOver();
  };
  return { release };
}
