import { ChevronDown, Paintbrush } from 'lucide-react';
import { useState } from 'react';
import { GiRollingDices } from 'react-icons/gi';
import type { DiceCollection, DiceTray } from '../design/types';
import { Button, cx, Dialog, LinkButton, SearchInput } from '@/ui';
import { useChosen, useDiceSets, useTrays } from '../designs';
import { DiceThumb, TrayThumb } from './Thumbs';

type Kind = 'dice' | 'tray';

/** Two buttons with the dice and the tray in use. Each opens the shelf with all of them. */
export function DesignPicker({ gameId, seat }: { gameId: string; seat: string | null }) {
  const { dice, tray, choose } = useChosen(gameId, seat);
  const [open, setOpen] = useState<Kind | null>(null);
  const button = (kind: Kind, name: string, thumb: React.ReactNode) => (
    <button type="button" onClick={() => setOpen(kind)} className="cloth flex h-13 min-w-0 items-center gap-3 rounded-full bg-panel/85 py-1 pr-4 pl-1.5 text-left backdrop-blur-sm transition-colors hover:bg-panel" data-tip={kind === 'dice' ? 'Other dice' : 'Another tray'}>
      {thumb}
      <span className="truncate font-semibold max-lg:hidden">{name}</span>
      <ChevronDown size={18} className="shrink-0 text-soft max-lg:hidden" />
    </button>
  );
  return (
    <>
      {button('dice', dice.name, <DiceThumb look={dice} className="h-10 w-16 rounded-full" />)}
      {button('tray', tray.name, <TrayThumb design={tray.design} className="h-10 w-16 rounded-full" />)}
      {open === 'dice' && <Shelf kind="dice" current={dice.id} gameId={gameId} onClose={() => setOpen(null)} onPick={(id) => choose({ collection: id })} />}
      {open === 'tray' && <Shelf kind="tray" current={tray.id} gameId={gameId} onClose={() => setOpen(null)} onPick={(id) => choose({ tray: id })} />}
    </>
  );
}

function Shelf({ kind, current, gameId, onPick, onClose }: { kind: Kind; current: string; gameId: string; onPick: (id: string) => void; onClose: () => void }) {
  const sets = useDiceSets();
  const trays = useTrays();
  const [search, setSearch] = useState('');
  const words = search.trim().toLowerCase();
  const all: (DiceCollection | DiceTray)[] = kind === 'dice' ? sets : trays;
  // Those made for this game come first, those made for another game last.
  const rank = (d: DiceCollection | DiceTray) => (d.gameId === gameId ? 0 : d.builtIn ? (d.gameId ? 3 : 2) : 1);
  const list = all.filter((d) => !words || `${d.name} ${d.note ?? ''}`.toLowerCase().includes(words)).sort((a, b) => rank(a) - rank(b));
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      tone="cloth"
      title={kind === 'dice' ? 'Choose your dice' : 'Choose your tray'}
      description="Your choice counts for this game. Every game can have its own."
      actions={
        <>
          <LinkButton to={`/dice/workshop?part=${kind}`} variant="ghost" icon={Paintbrush} onClick={onClose}>
            Make your own
          </LinkButton>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <SearchInput value={search} onChange={setSearch} placeholder={kind === 'dice' ? 'Search dice' : 'Search trays'} className="mb-4 max-w-72" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3 pb-2">
        {list.map((item) => {
          const on = item.id === current;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(item.id)}
              className={cx('grid content-start gap-2 rounded-card p-2.5 text-left outline-3 outline-transparent transition-[background-color,outline-color]', on ? 'bg-raised !outline-second' : 'hover:bg-raised')}
            >
              {'slots' in item ? <DiceThumb look={item} className="aspect-[16/10] w-full rounded-control" /> : <TrayThumb design={item.design} className="aspect-[16/10] w-full rounded-control" />}
              <span className="px-1 pb-1">
                <span className="block truncate font-semibold">{item.name}</span>
                {item.note && <span className="line-clamp-2 text-sm text-soft">{item.note}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {!list.length && (
        <p className="grid justify-items-center gap-2 py-10 text-soft">
          <GiRollingDices size={36} /> Nothing found for “{search}”.
        </p>
      )}
    </Dialog>
  );
}
