import { useLayoutEffect } from 'react';
import { RouterProvider } from 'react-router';
import { useActiveGame } from '@/core/game';
import { OverlayHost } from '@/ui';
import { FileHost } from './FileHost';
import { router } from './routes';

/** Dyes the whole app in the colours of the chosen game. */
function useGameColours() {
  const game = useActiveGame();
  useLayoutEffect(() => {
    const style = document.documentElement.style;
    const colours = {
      '--game-surface': game?.theme.surface,
      '--game-primary': game?.theme.primary,
      '--game-secondary': game?.theme.secondary,
    };
    for (const [name, colour] of Object.entries(colours)) {
      if (colour) style.setProperty(name, colour);
      else style.removeProperty(name);
    }
  }, [game]);
}

export function App() {
  useGameColours();
  return (
    <>
      {/* Without transitions a click answers at once, also while a heavy screen is still loading. */}
      <RouterProvider router={router} useTransitions={false} />
      <FileHost />
      <OverlayHost />
    </>
  );
}
