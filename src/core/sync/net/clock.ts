/** Time, handed in from outside so that tests can run hours of play in a moment. */
export interface Clock {
  /** Milliseconds that only ever go up. */
  now(): number;
  /** Runs once after `ms`. Returns a function that cancels it. */
  after(ms: number, run: () => void): () => void;
}

/**
 * Browsers slow the timers of a hidden tab down to one a minute, which would freeze the table whenever the game
 * master looks something up in another tab. Timers in a worker keep running, so the real clock lives in one.
 */
const WORKER_SOURCE = `
const timers = new Map();
onmessage = ({ data: [id, ms] }) => {
  if (ms < 0) { clearTimeout(timers.get(id)); timers.delete(id); return; }
  timers.set(id, setTimeout(() => { timers.delete(id); postMessage(id); }, ms));
};`;

let worker: Worker | null | undefined;
let nextTimer = 1;
const waiting = new Map<number, () => void>();

function timerWorker(): Worker | null {
  if (worker !== undefined) return worker;
  worker = null;
  try {
    if (typeof Worker === 'undefined' || typeof document === 'undefined') return worker;
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
    const made = new Worker(url);
    URL.revokeObjectURL(url);
    made.onmessage = (event: MessageEvent<number>) => {
      const run = waiting.get(event.data);
      waiting.delete(event.data);
      run?.();
    };
    made.onerror = () => {
      // A strict content policy can forbid workers. Fall back, and don't lose what is already waiting.
      worker = null;
      for (const [id, run] of waiting) {
        waiting.delete(id);
        setTimeout(run, 0);
      }
    };
    worker = made;
  } catch {
    worker = null;
  }
  return worker;
}

export const realClock: Clock = {
  now: () => performance.now(),
  after(ms, run) {
    const timers = timerWorker();
    if (!timers) {
      const handle = setTimeout(run, ms);
      return () => clearTimeout(handle);
    }
    const id = nextTimer++;
    waiting.set(id, run);
    timers.postMessage([id, Math.max(0, ms)]);
    return () => {
      if (waiting.delete(id)) timers.postMessage([id, -1]);
    };
  },
};
