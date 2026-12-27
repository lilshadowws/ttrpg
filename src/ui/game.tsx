import type { IconType } from 'react-icons';
import {
  GiCardJoker,
  GiDungeonGate,
  GiEclipseFlare,
  GiRelicBlade,
  GiRollingDices,
  GiSeaDragon,
  GiSpikedDragonHead,
  GiStonePile,
  GiTorch,
} from 'react-icons/gi';
import { gameMeta } from '@/core/game';
import type { GameId } from '@/rules/types';
import { cx } from './cx';

const EMBLEMS: Record<string, IconType> = {
  'dnd5e-2024': GiSpikedDragonHead,
  'dnd5e-2014': GiSeaDragon,
  daggerheart: GiEclipseFlare,
  'twilight-sword': GiRelicBlade,
  cairn: GiStonePile,
  'basic-fantasy': GiDungeonGate,
  'dungeon-world': GiTorch,
  freeform: GiRollingDices,
};

/** Our own picture for a game. Never a logo of its publisher. */
export function GameEmblem({ gameId, size = 24, className }: { gameId: GameId | null | undefined; size?: number | string; className?: string }) {
  const Icon = (gameId && EMBLEMS[gameId]) || GiCardJoker;
  return <Icon size={size} className={className} aria-hidden="true" />;
}

/** The game something belongs to, for lists that show more than one game. */
export function GameTag({ gameId, className }: { gameId: GameId | null | undefined; className?: string }) {
  const game = gameMeta(gameId);
  if (!game) return null;
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-sm font-medium text-soft', className)}>
      <span className="grid size-5 place-items-center rounded-full text-white" style={{ background: game.theme.primary }}>
        <GameEmblem gameId={gameId} size={13} />
      </span>
      {game.name}
    </span>
  );
}
