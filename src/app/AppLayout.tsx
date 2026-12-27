import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useShellSlot } from '@/core/shell';
import { ErrorBoundary, Spinner } from '@/ui';
import { Rail } from './Rail';
import { SearchHost } from './Search';
import { ShortcutHelp } from './ShortcutHelp';

/** The frame around every screen. `bare` leaves out the navigation, for boards and running sessions. */
export function AppLayout({ bare = false }: { bare?: boolean }) {
  const root = useShellSlot('root');
  const { pathname } = useLocation();
  return (
    <div className="flex h-full max-md:flex-col">
      {!bare && <Rail />}
      <main key={bare ? 'bare' : 'page'} className="weave relative min-h-0 min-w-0 flex-1 overflow-auto">
        <ErrorBoundary resetOn={[pathname]} fallback={(error, retry) => <PageError error={error} retry={retry} />}>
          <Suspense fallback={<Waiting />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <SearchHost />
      <ShortcutHelp />
      {root.map(({ id, component: Part }) => (
        <ErrorBoundary key={id} fallback={null}>
          <Suspense fallback={null}>
            <Part />
          </Suspense>
        </ErrorBoundary>
      ))}
    </div>
  );
}

function Waiting() {
  return (
    <div className="grid h-full place-items-center p-8">
      {/* Fades in late, so that quick screens do not flash. */}
      <Spinner className="animate-[fade_0.3s_0.35s_both]" />
    </div>
  );
}

/** The browser remembers a part that did not arrive, so only loading the page again helps. */
const didNotArrive = (error: Error) => /import(ed|ing) (a )?module|dynamically imported|preload/i.test(error.message);

function PageError({ error, retry }: { error: Error; retry: () => void }) {
  const missing = didNotArrive(error);
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-md">
        <h1 className="font-display text-5xl">This screen did not open</h1>
        <p className="mt-3 text-soft">Your saved characters and boards are safe.</p>
        <p className="mt-3 rounded-control bg-sunken p-3 text-sm text-soft">{missing ? 'A part of the app did not arrive. Check your internet connection.' : error.message}</p>
        <button type="button" onClick={missing ? () => location.reload() : retry} className="mt-6 rounded-control bg-accent px-5 py-2.5 font-semibold text-accent-ink">
          Try again
        </button>
      </div>
    </div>
  );
}
