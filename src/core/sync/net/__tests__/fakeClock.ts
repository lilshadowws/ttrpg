import type { Clock } from '../clock';

/** A clock that only moves when the test says so. Everything due runs in order. */
export class FakeClock implements Clock {
  private time = 0;
  private next = 1;
  private readonly timers = new Map<number, { at: number; run: () => void }>();

  now(): number {
    return this.time;
  }

  after(ms: number, run: () => void): () => void {
    const id = this.next++;
    this.timers.set(id, { at: this.time + Math.max(0, ms), run });
    return () => this.timers.delete(id);
  }

  /** Lets time pass, up to the given number of milliseconds. */
  advance(ms: number): void {
    const end = this.time + ms;
    for (;;) {
      let due: { id: number; at: number; run: () => void } | null = null;
      for (const [id, timer] of this.timers) {
        if (timer.at > end) continue;
        if (!due || timer.at < due.at || (timer.at === due.at && id < due.id)) {
          due = { id, ...timer };
        }
      }
      if (!due) break;
      this.timers.delete(due.id);
      this.time = Math.max(this.time, due.at);
      due.run();
    }
    this.time = end;
  }

  /** Lets time pass in small steps, with room for promises in between. */
  async run(ms: number, step = 10): Promise<void> {
    for (let left = ms; left > 0; left -= step) {
      this.advance(Math.min(step, left));
      await Promise.resolve();
      await Promise.resolve();
    }
  }

  /** Runs until the condition holds. Fails when it takes longer than `limit` milliseconds of fake time. */
  async until(condition: () => boolean, limit = 60_000, step = 10): Promise<void> {
    const end = this.time + limit;
    while (!condition()) {
      if (this.time >= end) throw new Error(`Still waiting after ${limit} ms`);
      this.advance(step);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }
  }
}
