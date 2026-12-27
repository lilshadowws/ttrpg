import { useEffect, type RefObject } from 'react';
import type { DiceTable } from '../render/table';

type Part = RefObject<HTMLElement | null>;
/** `under` hangs below the top part, such as the card with a result. */
type Parts = Partial<Record<'left' | 'right' | 'top' | 'bottom' | 'under', Part>>;

/** Tells the camera which part of the view the panels leave free. Below `narrow` pixels the panels stand under the tray. */
export function useFreeSpace(table: DiceTable | null, frame: Part, { left, right, top, bottom, under }: Parts, narrow = 700) {
  useEffect(() => {
    if (!table) return;
    const measure = () => {
      const all = frame.current?.getBoundingClientRect();
      if (!all) return;
      if (all.width < narrow) {
        table.padding = { top: 70, right: 8, bottom: 8, left: 8 };
        return;
      }
      const box = (part?: Part) => part?.current?.getBoundingClientRect();
      const [l, r, t, b] = [box(left), box(right), box(top), box(bottom)];
      const card = under?.current?.offsetHeight ?? 0;
      table.padding = {
        top: (t ? t.bottom - all.top : 20) + (card ? card - 6 : 0),
        right: r ? all.right - r.left + 20 : 24,
        bottom: b ? all.bottom - b.top + 14 : 20,
        left: l ? l.right - all.left + 20 : 20,
      };
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const part of [frame, left, right, top, bottom, under]) if (part?.current) watch.observe(part.current);
    return () => watch.disconnect();
  }, [table, frame, left, right, top, bottom, under, narrow]);
}
