import { lazy } from 'react';
import { createHashRouter } from 'react-router';
import { AppLayout } from './AppLayout';
import { ErrorScreen } from './ErrorScreen';

/**
 * Every screen, loaded when it is opened. A feature owns the page components in its own folder,
 * so a new screen needs one line here and nothing else.
 */
const HomePage = lazy(() => import('@/features/home/HomePage'));
const CharactersPage = lazy(() => import('@/features/characters/CharactersPage'));
const CharacterCreatorPage = lazy(() => import('@/features/characters/CharacterCreatorPage'));
const CharacterSheetPage = lazy(() => import('@/features/characters/CharacterSheetPage'));
const DicePage = lazy(() => import('@/features/dice/DicePage'));
const DiceWorkshopPage = lazy(() => import('@/features/dice/DiceWorkshopPage'));
const BoardsPage = lazy(() => import('@/features/board/BoardsPage'));
const BoardEditorPage = lazy(() => import('@/features/board/BoardEditorPage'));
const PlayPage = lazy(() => import('@/features/play/PlayPage'));
const SessionPage = lazy(() => import('@/features/play/SessionPage'));
const OnlinePage = lazy(() => import('@/features/online/OnlinePage'));
const JoinPage = lazy(() => import('@/features/online/JoinPage'));
const WatchPage = lazy(() => import('@/features/online/WatchPage'));
const CompendiumPage = lazy(() => import('@/features/compendium/CompendiumPage'));
const LearnPage = lazy(() => import('@/features/learn/LearnPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const CreditsPage = lazy(() => import('@/features/settings/CreditsPage'));
const LabPage = lazy(() => import('@/features/lab/LabPage'));
const UiPage = lazy(() => import('@/features/lab/UiPage'));

export const router = createHashRouter([
  {
    element: <AppLayout />,
    errorElement: <ErrorScreen />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/characters', element: <CharactersPage /> },
      { path: '/characters/new', element: <CharacterCreatorPage /> },
      { path: '/characters/:id', element: <CharacterSheetPage /> },
      { path: '/characters/:id/edit', element: <CharacterCreatorPage /> },
      { path: '/dice', element: <DicePage /> },
      { path: '/dice/workshop', element: <DiceWorkshopPage /> },
      { path: '/boards', element: <BoardsPage /> },
      { path: '/play', element: <PlayPage /> },
      { path: '/online', element: <OnlinePage /> },
      { path: '/join/:code', element: <JoinPage /> },
      { path: '/compendium', element: <CompendiumPage /> },
      { path: '/compendium/:collection', element: <CompendiumPage /> },
      { path: '/compendium/:collection/:id', element: <CompendiumPage /> },
      { path: '/learn', element: <LearnPage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/credits', element: <CreditsPage /> },
    ],
  },
  {
    // Full-bleed screens without the app chrome.
    element: <AppLayout bare />,
    errorElement: <ErrorScreen />,
    children: [
      { path: '/boards/:id', element: <BoardEditorPage /> },
      { path: '/play/:id', element: <SessionPage /> },
      { path: '/watch', element: <WatchPage /> },
      { path: '/watch/:code', element: <WatchPage /> },
      { path: '/lab', element: <LabPage /> },
      { path: '/lab/ui', element: <UiPage /> },
    ],
  },
]);
