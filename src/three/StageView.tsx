import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { MoodName } from './moods';
import { Stage, type StageOptions } from './stage';

export interface StageViewProps extends Omit<StageOptions, 'canvas' | 'mood'> {
  mood?: MoodName;
  /** Called once when the view is ready. Build your scene here and return a clean-up function. */
  onStage: (stage: Stage) => void | (() => void);
  className?: string;
  /** Describes the picture for people who cannot see it. */
  label?: string;
  /** Lies on top of the canvas. */
  children?: ReactNode;
}

/**
 * A 3D view in a React screen. It fills its parent, follows its size, stops while it is off screen
 * and frees everything when it leaves. The options are read once. Change the running stage instead.
 */
export function StageView({ onStage, className = '', label, children, mood, ...options }: StageViewProps) {
  const holder = useRef<HTMLDivElement>(null);
  const latest = useRef({ onStage, options, mood });
  const stageRef = useRef<Stage | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const parent = holder.current;
    if (!parent) return;
    let stage: Stage;
    try {
      stage = new Stage({ ...latest.current.options, mood: latest.current.mood });
    } catch (error) {
      console.error('This device cannot show 3D', error);
      setFailed(true);
      return;
    }
    stageRef.current = stage;
    stage.canvas.className = 'absolute inset-0 block h-full w-full outline-none';
    parent.prepend(stage.canvas);
    stage.resize(parent.clientWidth, parent.clientHeight);
    const cleanup = latest.current.onStage(stage);
    const sizes = new ResizeObserver(() => stage.resize(parent.clientWidth, parent.clientHeight));
    sizes.observe(parent);
    const sight = new IntersectionObserver(([entry]) => stage.setVisible(entry.isIntersecting));
    sight.observe(parent);
    stage.start();
    return () => {
      sizes.disconnect();
      sight.disconnect();
      cleanup?.();
      stage.dispose();
      stage.canvas.remove();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mood) stageRef.current?.setMood(mood);
  }, [mood]);

  return (
    <div ref={holder} className={`relative overflow-hidden ${className}`} role={label ? 'img' : undefined} aria-label={label}>
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-soft">
          This browser cannot show 3D. Turn on hardware acceleration in its settings, or try another browser.
        </p>
      )}
      {children}
    </div>
  );
}
