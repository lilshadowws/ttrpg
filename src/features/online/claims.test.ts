import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claim, isClaimed } from './claims';

/** As much of the Web Locks API as this needs: a queue for each name, and taking a lock by force. */
class FakeLocks {
  private readonly held = new Map<string, (reason: Error) => void>();
  private readonly waiting = new Map<string, (() => void)[]>();

  request = (name: string, options: LockOptions, run: () => Promise<void>): Promise<void> =>
    new Promise((resolve, reject) => {
      const start = () => {
        this.held.set(name, reject);
        void run().then(() => {
          if (this.held.get(name) !== reject) return;
          this.held.delete(name);
          resolve();
          this.waiting.get(name)?.shift()?.();
        });
      };
      if (options.steal) {
        this.held.get(name)?.(new Error('stolen'));
        start();
      } else if (!this.held.has(name)) start();
      else {
        const line = this.waiting.get(name) ?? [];
        this.waiting.set(name, [...line, start]);
        options.signal?.addEventListener('abort', () => {
          this.waiting.set(name, (this.waiting.get(name) ?? []).filter((one) => one !== start));
          reject(new Error('aborted'));
        });
      }
    });

  query = async () => ({ held: [...this.held.keys()].map((name) => ({ name })) });
}

beforeEach(() => vi.stubGlobal('navigator', { locks: new FakeLocks() }));
afterEach(() => vi.unstubAllGlobals());

describe('one window at a time', () => {
  it('hands over to the newest window once the old one has saved', async () => {
    const story: string[] = [];
    const first = await claim('seat', async () => {
      story.push('the first saves');
      await new Promise((resolve) => setTimeout(resolve, 30));
      story.push('the first is done');
    });
    expect(await isClaimed('seat')).toBe(true);
    const second = await claim('seat', () => void story.push('the second leaves'));
    story.push('the second is in');
    expect(story).toEqual(['the first saves', 'the first is done', 'the second is in']);
    first.release();
    expect(await isClaimed('seat')).toBe(true);
    second.release();
    await vi.waitFor(async () => expect(await isClaimed('seat')).toBe(false));
  });

  it('leaves other tables and seats alone', async () => {
    const letGo = vi.fn();
    const one = await claim('seat one', letGo);
    const two = await claim('seat two', letGo);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(letGo).not.toHaveBeenCalled();
    one.release();
    two.release();
  });

  it('does not wait forever for a window that hangs', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await claim('seat', () => new Promise<void>(() => {}));
      const waiting = claim('seat', () => {});
      await vi.advanceTimersByTimeAsync(5_000);
      const second = await waiting;
      expect(await isClaimed('seat')).toBe(true);
      second.release();
    } finally {
      vi.useRealTimers();
    }
  });

  it('works where the browser has no locks', async () => {
    vi.stubGlobal('navigator', {});
    const one = await claim('seat', () => {});
    expect(await isClaimed('seat')).toBe(false);
    one.release();
  });
});
