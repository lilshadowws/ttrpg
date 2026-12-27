/** The screens behind the main links, by address. The same files as in routes.tsx, so nothing is loaded twice. */
const SCREENS: Record<string, () => Promise<unknown>> = {
  '/': () => import('@/features/home/HomePage'),
  '/play': () => import('@/features/play/PlayPage'),
  '/characters': () => import('@/features/characters/CharactersPage'),
  '/dice': () => import('@/features/dice/DicePage'),
  '/boards': () => import('@/features/board/BoardsPage'),
  '/compendium': () => import('@/features/compendium/CompendiumPage'),
  '/learn': () => import('@/features/learn/LearnPage'),
  '/settings': () => import('@/features/settings/SettingsPage'),
};

/** Starts loading a screen when someone points at its link, so that it is there when they click. */
export function preload(to: string): void {
  // Without a connection the click itself tells what is wrong.
  SCREENS[to]?.().catch(() => {});
}
