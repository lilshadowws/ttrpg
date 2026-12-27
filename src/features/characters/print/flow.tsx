import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';

export const MM = 96 / 25.4;

export interface Piece {
  key: string;
  node: ReactNode;
  withNext?: boolean;
  fresh?: boolean;
}

/** Heights of pieces of text at a given width, taken out of sight, again when the fonts have come in. */
export function useHeights(pieces: readonly Piece[], signature: string): { ref: RefObject<HTMLDivElement | null>; heights: Record<string, number> | null } {
  const ref = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<Record<string, number> | null>(null);
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    let off = false;
    void document.fonts?.ready.then(() => !off && setFonts((n) => n + 1));
    return () => {
      off = true;
    };
  }, []);
  useLayoutEffect(() => {
    const next: Record<string, number> = {};
    for (const child of ref.current?.children ?? []) {
      const element = child as HTMLElement;
      if (element.dataset.key) next[element.dataset.key] = element.getBoundingClientRect().height;
    }
    setHeights((old) => (old && Object.keys(old).length === Object.keys(next).length && Object.entries(next).every(([key, value]) => Math.abs((old[key] ?? -1) - value) < 0.3) ? old : next));
  }, [pieces, signature, fonts]);
  return { ref, heights };
}

/** The place where pieces are laid out once to be measured. It has the type of the page and the width of a column. */
export function Measure({ measure, pieces, width, className }: { measure: RefObject<HTMLDivElement | null>; pieces: readonly Piece[]; width: number; className?: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute top-0 left-0 h-0 w-0 overflow-hidden" inert>
      <div ref={measure} className={`paper sheet-page ${className ?? ''}`} style={{ display: 'block', width: `${width}mm`, padding: 0, overflow: 'visible' }}>
        {pieces.map((piece) => (
          <div key={piece.key} data-key={piece.key} style={{ display: 'flow-root' }}>
            {piece.node}
          </div>
        ))}
      </div>
    </div>
  );
}
