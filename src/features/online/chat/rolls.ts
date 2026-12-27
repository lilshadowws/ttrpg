import { useEffect, useState } from 'react';
import { rollShown } from '@/features/dice/player';

/**
 * The chat must not give a result away while the dice are still rolling. New rolls stay covered until their throw
 * lies still. Rolls that nobody shows on this device are uncovered at once.
 */

/** Long enough for the tray to pick up a roll that has just arrived. */
const PICK_UP = 120;
/** Whatever happens to the throw, nobody waits longer than this. */
const LONGEST = 12_000;
const FRESH = 15_000;

const uncovered = new Set<string>();

export function useUncovered(id: string, at: number): boolean {
  const [shown, setShown] = useState(() => uncovered.has(id) || Date.now() - at > FRESH);
  useEffect(() => {
    if (shown) return;
    let live = true;
    const uncover = () => {
      uncovered.add(id);
      if (live) setShown(true);
    };
    const wait = setTimeout(() => {
      const throwing = rollShown(id);
      if (throwing) void throwing.then(uncover);
      else uncover();
    }, PICK_UP);
    const limit = setTimeout(uncover, LONGEST);
    return () => {
      live = false;
      clearTimeout(wait);
      clearTimeout(limit);
    };
  }, [id, shown]);
  return shown;
}
