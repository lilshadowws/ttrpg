import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAssetUrl } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { cx, GameTag } from '@/ui';

export type CardHero = Pick<Character, 'id' | 'name' | 'headline' | 'portrait' | 'color' | 'gameId' | 'playerName'>;

/** A hero as a card with a large picture, for lists and for choosing. Give it `to` or `onClick`. */
export function HeroCard({
  character,
  to,
  onClick,
  selected,
  showGame,
  children,
  className,
}: {
  character: CardHero;
  to?: string;
  onClick?: () => void;
  selected?: boolean;
  /** For lists with heroes of different games. */
  showGame?: boolean;
  /** Buttons in the corner, beside the main link. */
  children?: ReactNode;
  className?: string;
}) {
  const picture = useAssetUrl(character.portrait);
  const body = (
    <>
      <span className="relative block aspect-square overflow-hidden" style={{ background: `radial-gradient(circle at 50% 35%, color-mix(in oklab, ${character.color} 55%, #fff 8%), color-mix(in oklab, ${character.color} 45%, #14121a) 75%)` }}>
        {picture ? (
          <img src={picture} alt="" className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]" />
        ) : (
          <span className="grid size-full place-items-center font-display text-7xl text-white/85">{character.name.slice(0, 1)}</span>
        )}
      </span>
      <span className="grid gap-0.5 p-4">
        <span className="truncate font-display text-3xl leading-tight">{character.name}</span>
        <span className="leading-snug text-soft">{character.headline}</span>
        {character.playerName && <span className="text-sm text-soft">Played by {character.playerName}</span>}
        {showGame && <GameTag gameId={character.gameId} className="mt-1" />}
      </span>
    </>
  );
  const shape = cx(
    'paper plaque group block w-full overflow-hidden bg-panel text-left shadow-card outline-3 outline-transparent transition-[transform,box-shadow,outline-color] duration-200 ease-out hover:-translate-y-1 hover:shadow-pop focus-visible:outline-second',
    selected && '-translate-y-1 !outline-second shadow-pop',
  );
  return (
    <div className={cx('relative', className)}>
      {to ? (
        <Link to={to} className={shape}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onClick} aria-pressed={selected} className={shape}>
          {body}
        </button>
      )}
      {children && <div className="absolute top-3 right-3">{children}</div>}
    </div>
  );
}
