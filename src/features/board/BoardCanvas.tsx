import { useEffect, useRef, type ReactNode } from 'react';
import { assets } from '@/core/storage';
import { StageView } from '@/three';
import { BoardControls } from './engine/controls';
import { BoardView } from './engine/view';

/** The 3D board with its camera and controls. It fills its parent. What it shows and what a click does is up to `onReady`. */
export function BoardCanvas({ onReady, label, children }: { onReady: (view: BoardView, controls: BoardControls) => void | (() => void); label: string; children?: ReactNode }) {
  const latest = useRef(onReady);
  useEffect(() => {
    latest.current = onReady;
  });
  return (
    <div className="absolute inset-0" role="group" aria-label={label}>
      {/* No mood here: the board sets its own, from the time of day and the ground. */}
      <StageView
        background="mood"
        rich
        className="h-full"
        onStage={(stage) => {
          const view = new BoardView(stage);
          view.assetUrl = async (id) => (await assets.url(id)) ?? null;
          const controls = new BoardControls(view);
          const stop = latest.current(view, controls);
          return () => {
            stop?.();
            controls.dispose();
            view.dispose();
          };
        }}
      />
      {children}
    </div>
  );
}
