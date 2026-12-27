import { ChevronsUpDown, Search } from 'lucide-react';
import { Suspense, useState } from 'react';
import type { IconType } from 'react-icons';
import { GiBookshelf, GiCampfire, GiCog, GiGraduateCap, GiMeeple, GiRollingDices, GiRoundTable, GiTreasureMap } from 'react-icons/gi';
import { NavLink, useNavigate } from 'react-router';
import { useActiveGame } from '@/core/game';
import { useShellSlot } from '@/core/shell';
import { keyNames } from '@/core/shortcuts';
import { cx, Dialog, GameEmblem } from '@/ui';
import { GamePicker } from './GamePicker';
import { preload } from './preload';
import { openSearch } from './Search';

const PLACES: readonly [to: string, label: string, icon: IconType][] = [
  ['/', 'Home', GiCampfire],
  ['/play', 'Play', GiRoundTable],
  ['/characters', 'Characters', GiMeeple],
  ['/dice', 'Dice', GiRollingDices],
  ['/boards', 'Boards', GiTreasureMap],
  ['/compendium', 'Compendium', GiBookshelf],
  ['/learn', 'Learn', GiGraduateCap],
];

function Place({ to, label, icon: Icon }: { to: string; label: string; icon: IconType }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onPointerEnter={() => preload(to)}
      onFocus={() => preload(to)}
      className={({ isActive }) =>
        cx(
          'flex items-center gap-3 rounded-control font-semibold transition-colors max-md:min-w-19 max-md:flex-col max-md:gap-0.5 max-md:px-2 max-md:py-1.5 max-md:text-xs md:h-11 md:px-3',
          isActive ? 'paper bg-panel text-ink shadow-card' : 'text-second-ink/88 hover:bg-white/14 hover:text-second-ink',
        )
      }
    >
      <Icon size={24} className="shrink-0" />
      <span className="md:max-lg:sr-only">{label}</span>
    </NavLink>
  );
}

/** The edge of the table: which game is on it, and the places to go. A bar at the bottom on a phone. */
export function Rail() {
  const game = useActiveGame();
  const status = useShellSlot('status');
  const [choosing, setChoosing] = useState(false);
  const navigate = useNavigate();
  return (
    <nav
      aria-label="Main"
      className="relative z-10 flex shrink-0 bg-second text-second-ink max-md:order-last max-md:overflow-x-auto max-md:scrollbar-none md:w-19 md:flex-col md:gap-1 md:p-3 lg:w-58 lg:p-4"
    >
      <button
        type="button"
        onClick={() => setChoosing(true)}
        aria-label={game ? `Playing ${game.name}. Change game` : 'Choose a game'}
        className="group flex items-center gap-3 rounded-card text-left transition-colors hover:bg-white/14 max-md:px-3 md:mb-4 lg:-m-1 lg:mb-4 lg:p-2"
      >
        <span className="relative grid size-13 shrink-0 place-items-center overflow-hidden rounded-[0.5rem] bg-accent text-accent-ink shadow-card">
          <GameEmblem gameId={game?.id} size={36} />
          <span className="absolute inset-y-0 left-0 w-1 bg-black/25" />
        </span>
        <span className="min-w-0 flex-1 max-lg:sr-only">
          <span className="line-clamp-2 font-display text-[1.32rem] leading-[1.02]">{game?.name ?? 'Choose a game'}</span>
        </span>
        <ChevronsUpDown size={15} className="-mr-1 shrink-0 opacity-70 max-lg:hidden" />
      </button>

      <button
        type="button"
        onClick={openSearch}
        className="flex items-center gap-3 rounded-control font-semibold text-second-ink/88 transition-colors hover:bg-white/14 hover:text-second-ink max-md:min-w-19 max-md:flex-col max-md:gap-0.5 max-md:px-2 max-md:py-1.5 max-md:text-xs md:h-11 md:px-3"
      >
        <Search size={24} className="shrink-0 p-0.5" />
        <span className="md:max-lg:sr-only">Search</span>
        <span className="ml-auto text-sm font-medium opacity-70 max-lg:hidden">{keyNames('mod+k').join(' ')}</span>
      </button>
      {PLACES.map(([to, label, icon]) => (
        <Place key={to} to={to} label={label} icon={icon} />
      ))}

      <div className="flex gap-1 md:mt-auto md:flex-col">
        {status.map(({ id, component: Part }) => (
          <Suspense key={id} fallback={null}>
            <Part />
          </Suspense>
        ))}
        <Place to="/settings" label="Settings" icon={GiCog} />
      </div>

      <Dialog
        open={choosing}
        onClose={() => setChoosing(false)}
        title="Which game is on the table?"
        description="Characters, dice, boards and rules follow the game you pick. What you made for other games stays saved."
        tone="cloth"
        size="lg"
        className="pt-2"
      >
        <GamePicker
          onPick={() => {
            setChoosing(false);
            void navigate('/');
          }}
        />
      </Dialog>
    </nav>
  );
}
