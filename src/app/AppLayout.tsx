import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useShellSlot } from '@/core/shell';

const LINKS = [
  ['/', 'Home'],
  ['/characters', 'Characters'],
  ['/dice', 'Dice'],
  ['/boards', 'Boards'],
  ['/play', 'Play'],
  ['/compendium', 'Compendium'],
  ['/learn', 'Learn'],
  ['/settings', 'Settings'],
] as const;

/** The frame around every screen. `bare` leaves out the navigation, for boards and running sessions. */
export function AppLayout({ bare = false }: { bare?: boolean }) {
  const root = useShellSlot('root');
  const status = useShellSlot('status');
  return (
    <div className="flex h-full flex-col">
      {!bare && (
        <header className="flex items-center gap-4 border-b border-line bg-panel px-6 py-3">
          {LINKS.map(([to, label]) => (
            <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'text-accent-text' : 'text-soft')}>
              {label}
            </NavLink>
          ))}
          <span className="ml-auto flex items-center gap-2">
            {status.map(({ id, component: Part }) => (
              <Part key={id} />
            ))}
          </span>
        </header>
      )}
      <main className="weave min-h-0 flex-1 overflow-auto">
        <Suspense fallback={<p className="p-8 text-soft">Loading…</p>}>
          <Outlet />
        </Suspense>
      </main>
      {root.map(({ id, component: Part }) => (
        <Suspense key={id} fallback={null}>
          <Part />
        </Suspense>
      ))}
    </div>
  );
}
