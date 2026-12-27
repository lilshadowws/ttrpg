import { type ReactNode, useEffect, useRef } from 'react';
import type { FigureAnimation } from '@/figures';
import type { GameMeta } from '@/rules/types';
import { moodForGame, StageView } from '@/three';
import { type Focus, HeroScene, type Inset, type StageHero } from './heroScene';

export type { Focus, Inset, StageHero } from './heroScene';

const NOTHING: Inset = { left: 0, right: 0, top: 0, bottom: 0 };

/** The table where heroes are made, filling its parent. Panels can lie on top, `inset` says how much they cover. */
export function HeroStage({
  game,
  heroes,
  selected = null,
  focus = 'body',
  paints,
  inset = NOTHING,
  motion,
  onPick,
  label,
  className,
  children,
}: {
  game: GameMeta;
  heroes: readonly StageHero[];
  selected?: string | null;
  focus?: Focus;
  /** The colours the hero is painted with. They fill the pots on the table. */
  paints?: readonly string[];
  inset?: Inset;
  /** Plays an animation once, each time `at` changes. */
  motion?: { name: FigureAnimation; at: number };
  onPick?: (id: string) => void;
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  const scene = useRef<HeroScene | null>(null);
  const latest = useRef({ heroes, selected, focus, paints, inset, onPick });
  useEffect(() => {
    latest.current = { heroes, selected, focus, paints, inset, onPick };
  });

  const key = JSON.stringify(heroes);
  useEffect(() => {
    scene.current?.setHeroes(JSON.parse(key) as StageHero[]);
  }, [key]);
  useEffect(() => {
    scene.current?.setSelected(selected);
  }, [selected]);
  useEffect(() => {
    scene.current?.setFocus(focus);
  }, [focus]);
  const colors = paints?.join();
  useEffect(() => {
    if (colors) scene.current?.setPaints(colors.split(','));
  }, [colors]);
  const { left, right, top, bottom } = inset;
  useEffect(() => {
    scene.current?.setInset({ left, right, top, bottom });
  }, [left, right, top, bottom]);
  useEffect(() => {
    if (motion) scene.current?.play(motion.name);
  }, [motion]);

  return (
    <StageView
      mood={moodForGame(game.id)}
      fov={28}
      shadowArea={4}
      className={className}
      label={label}
      onStage={(stage) => {
        const view = new HeroScene(stage, game);
        scene.current = view;
        const now = latest.current;
        view.onPick = (id) => latest.current.onPick?.(id);
        view.setInset(now.inset);
        view.setHeroes(now.heroes);
        view.setSelected(now.selected);
        view.setFocus(now.focus);
        if (now.paints) view.setPaints(now.paints);
        return () => {
          view.dispose();
          scene.current = null;
        };
      }}
    >
      {children}
    </StageView>
  );
}
