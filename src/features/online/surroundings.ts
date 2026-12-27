/** The things around a connection that a browser tells us about: networks, sleep, closing. */

/** Longer than this in the background, and a phone or laptop may have slept. */
const SLEPT = 20_000;

/** Calls `run` whenever what we know about the network may be out of date. Returns a way to stop. */
export function whenNetworkChanges(run: () => void): () => void {
  let hiddenAt = 0;
  const onVisible = () => {
    if (document.visibilityState === 'hidden') hiddenAt = performance.now();
    else if (hiddenAt && performance.now() - hiddenAt > SLEPT) run();
  };
  const connection = (navigator as { connection?: EventTarget }).connection;
  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', onVisible);
  document.addEventListener('resume', run);
  connection?.addEventListener('change', run);
  return () => {
    window.removeEventListener('online', run);
    document.removeEventListener('visibilitychange', onVisible);
    document.removeEventListener('resume', run);
    connection?.removeEventListener('change', run);
  };
}

/** Calls `run` when the page closes or reloads. A page that comes back out of the browser's cache starts fresh. */
export function whenPageCloses(run: () => void): () => void {
  const onShow = (event: PageTransitionEvent) => {
    if (event.persisted) location.reload();
  };
  window.addEventListener('pagehide', run);
  window.addEventListener('pageshow', onShow);
  return () => {
    window.removeEventListener('pagehide', run);
    window.removeEventListener('pageshow', onShow);
  };
}

/** Keeps the screen on. When the game master's computer sleeps, the table sleeps with it, and a TV has nobody to wake it. */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let wanted = true;
  const ask = async () => {
    if (!wanted || lock || document.visibilityState !== 'visible') return;
    try {
      const got = await (navigator.wakeLock as WakeLock | undefined)?.request('screen');
      if (!got) return;
      if (!wanted) {
        void got.release();
        return;
      }
      lock = got;
      got.addEventListener('release', () => {
        lock = null;
      });
    } catch {
      // Low battery or a browser that doesn't want to. Play goes on without it.
    }
  };
  const onVisible = () => void ask();
  document.addEventListener('visibilitychange', onVisible);
  void ask();
  return () => {
    wanted = false;
    document.removeEventListener('visibilitychange', onVisible);
    void lock?.release().catch(() => {});
    lock = null;
  };
}
