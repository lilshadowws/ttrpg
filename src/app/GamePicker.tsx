import { Check, Info, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useActiveGameId } from '@/core/game';
import { GAMES } from '@/rules';
import type { GameMeta } from '@/rules/types';
import { Button, cx, GameEmblem, IconButton, Pips } from '@/ui';

const EFFORT = ['', 'Learn it in minutes', 'Easy to learn', 'Some rules to learn', 'A lot of rules', 'For rules lovers'];

/** The games as boxes on a shelf. Picking one dyes the whole app and filters everything in it. */
export function GamePicker({ onPick, className }: { onPick?: (game: GameMeta) => void; className?: string }) {
  const [active, setActive] = useActiveGameId();
  return (
    <ul className={cx('grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-3 xl:grid-cols-4', className)}>
      {GAMES.map((game) => (
        <li key={game.id}>
          <GameBox
            game={game}
            active={game.id === active}
            onPick={() => {
              setActive(game.id);
              onPick?.(game);
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/** The cover has the name, the back of the box says what kind of game it is. */
function GameBox({ game, active, onPick }: { game: GameMeta; active: boolean; onPick: () => void }) {
  const [turned, setTurned] = useState(false);
  const { primary, secondary } = game.theme;
  const colours = { ['--game-primary' as string]: primary, ['--game-secondary' as string]: secondary };
  const face = 'absolute inset-0 rounded-[0.6rem] overflow-hidden backface-hidden';
  return (
    <article className="cloth group relative aspect-3/4 perspective-distant" style={colours}>
      <div className={cx('relative size-full transition-transform duration-500 ease-out transform-3d', turned && 'rotate-y-180')}>
        <div className={cx(face, 'shadow-pop transition-transform duration-300 ease-out', !turned && 'group-hover:-translate-y-2')} inert={turned}>
          <button type="button" onClick={onPick} aria-pressed={active} className="absolute inset-0 flex flex-col text-left -outline-offset-4" style={{ background: primary }}>
            <span className="absolute top-[18%] left-[10%] w-[112%] transition-transform duration-700 ease-out group-hover:scale-106" style={{ color: secondary }}>
              <GameEmblem gameId={game.id} size="100%" />
            </span>
            <span className="relative p-5 pr-4 pl-7">
              <span className="block font-display text-[clamp(1.9rem,2.6vw,2.75rem)] text-white">{game.name}</span>
            </span>
            <span className="relative mt-auto block py-3.5 pr-14 pl-7 text-[0.95rem] leading-snug font-semibold text-black/85" style={{ background: secondary }}>
              {game.tagline}
              {active && (
                <span className="absolute -top-5 right-4 grid size-10 -rotate-12 place-items-center rounded-full bg-white shadow-card">
                  <Check size={24} strokeWidth={3} />
                  <span className="sr-only">You are playing this</span>
                </span>
              )}
            </span>
            {/* The edge of the box, where the light falls off. */}
            <span className="absolute inset-y-0 left-0 w-3 bg-linear-to-r from-black/45 via-black/10 to-white/15" />
          </button>
          <IconButton
            icon={Info}
            label={`What is ${game.name}?`}
            size="sm"
            onClick={() => setTurned(true)}
            className="absolute right-2.5 bottom-2 !text-black/80 hover:!bg-black/15"
          />
        </div>

        <div className={cx(face, 'paper flex rotate-y-180 flex-col bg-panel p-5 shadow-pop')} inert={!turned}>
          <h3 className="font-display text-2xl">{game.name}</h3>
          <p className="mt-2 min-h-0 flex-1 overflow-y-auto text-[0.95rem] leading-snug">{game.pitch}</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
            <dt className="text-faint">Players</dt>
            <dd>{game.players.ideal}</dd>
            <dt className="text-faint">Evening</dt>
            <dd>{game.sessionLength}</dd>
            <dt className="text-faint">Dice</dt>
            <dd>{game.coreDice}</dd>
            <dt className="text-faint">Rules</dt>
            <dd>
              <Pips label="How many rules" value={game.complexity} max={5} size={12} className="my-1 !flex-nowrap !gap-1" />
              {EFFORT[game.complexity]}
            </dd>
          </dl>
          <div className="mt-4 flex gap-2">
            <Button variant="primary" size="sm" className="flex-1" onClick={onPick}>
              {active ? 'Keep playing' : 'Play this'}
            </Button>
            <IconButton icon={Undo2} label="Turn the box back" size="sm" onClick={() => setTurned(false)} />
          </div>
        </div>
      </div>
    </article>
  );
}
