import { useState } from 'react';
import { newId } from '@/core/ids';
import { useSession } from '@/core/session';
import type { RestMove } from '@/rules/types';
import { Button, cx, Dialog, NumberStepper, Select, toast } from '@/ui';
import { useTable } from './context';
import { Portrait } from './parts';
import { affordable, planRest, takeRest, type Rest, type Rester, type RestPick, type RestPicks } from './rest';

const COUNT = ['nothing', 'one move', 'two moves', 'three moves', 'four moves'];

/** Shows what a rest gives back before anything changes, and lets every hero choose what they do in it. */
export function RestDialog({ rest, only, onClose }: { rest: Rest; only?: string; onClose: () => void }) {
  const { ruleset, viewer } = useTable();
  const session = useSession()!;
  const [picks, setPicks] = useState<RestPicks>({});
  const [busy, setBusy] = useState(false);
  const resters = planRest(session, ruleset, rest, only);
  const choosing = resters.some((rester) => rester.choice);
  const go = async () => {
    setBusy(true);
    const undo = await takeRest({ ruleset, rest, picks, only, byId: viewer.id, logId: newId() });
    onClose();
    toast({
      text: `${rest.label} done`,
      tone: 'good',
      ...(undo && { action: { label: 'Undo', run: () => void (undo() || toast('Other things have happened since. Use Undo at the top.')) } }),
    });
  };
  return (
    <Dialog
      open
      size={choosing && resters.length > 1 ? 'lg' : 'md'}
      onClose={onClose}
      title={rest.label}
      description={rest.help}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void go()}>
            Rest now
          </Button>
        </>
      }
    >
      <ul className={cx('grid gap-4', choosing && resters.length > 1 && 'lg:grid-cols-2')}>
        {resters.map((rester) => (
          <li key={rester.character.id} className="rounded-card bg-raised p-4">
            <div className="flex items-center gap-3">
              <Portrait character={rester.character} size={44} />
              <div className="min-w-0">
                <h3 className="truncate font-semibold">{rester.character.name}</h3>
                <p className="text-sm text-soft">{rester.back.length ? `Comes back by itself: ${rester.back.join(', ')}` : rester.choice ? 'Nothing comes back by itself' : 'Nothing is missing'}</p>
              </div>
            </div>
            {rester.choice && <Moves rester={rester} everyone={resters} picks={picks[rester.character.id] ?? []} onChange={(next) => setPicks((all) => ({ ...all, [rester.character.id]: next }))} />}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function Moves({ rester, everyone, picks, onChange }: { rester: Rester; everyone: Rester[]; picks: RestPick[]; onChange: (picks: RestPick[]) => void }) {
  const { pick, repeat, moves } = rester.choice!;
  const self = rester.character.id;
  const times = (move: RestMove) => picks.filter((one) => one.move === move.id).length;
  const set = (move: RestMove, count: number) => {
    const others = picks.filter((one) => one.move !== move.id);
    const same = picks.filter((one) => one.move === move.id).slice(0, count);
    while (same.length < count) same.push({ move: move.id, for: self });
    onChange([...others, ...same]);
  };
  // One more click adds the move again where that is allowed. When all choices are used, the oldest makes room.
  const click = (move: RestMove) => {
    const most = pick ?? Infinity;
    if (times(move) && (!repeat || picks.length >= most)) set(move, 0);
    else if (picks.length < most) onChange([...picks, { move: move.id, for: self }]);
    else onChange([...picks.slice(1), { move: move.id, for: self }]);
  };
  const free = pick === undefined;
  return (
    <div className="mt-3">
      <p className="text-sm font-semibold">
        {free ? 'As often as you like' : `Choose ${COUNT[pick] ?? `${pick} moves`}`}
        {!free && repeat && pick > 1 && <span className="font-normal text-soft">, also the same one twice</span>}
        {!free && <span className="nums float-right font-normal text-soft">{`${picks.length} of ${pick}`}</span>}
      </p>
      <ul className="mt-2 grid gap-1.5">
        {moves.map((move) => {
          const count = times(move);
          const most = affordable(rester, move);
          if (free && repeat) {
            return (
              <li key={move.id} className="flex items-center gap-3 rounded-control bg-panel px-3 py-2">
                <Words move={move} />
                <NumberStepper compact label={move.label} value={count} min={0} max={Math.min(most, 99)} onChange={(value) => set(move, value)} />
              </li>
            );
          }
          return (
            <li key={move.id}>
              <button
                type="button"
                aria-pressed={count > 0}
                disabled={most < 1}
                onClick={() => click(move)}
                className={cx('flex w-full items-center gap-3 rounded-control px-3 py-2 text-left transition-colors disabled:opacity-45', count ? 'bg-accent text-accent-ink' : 'bg-panel hover:bg-sunken')}
              >
                <Words move={move} chosen={count > 0} />
                {count > 1 && <span className="nums font-bold">{count} times</span>}
              </button>
              {move.friend &&
                everyone.length > 1 &&
                picks.map((one, index) =>
                  one.move === move.id ? (
                    <label key={index} className="mt-1.5 flex items-center gap-3 pl-3 text-sm">
                      <span className="shrink-0 text-soft">For</span>
                      <Select
                        value={one.for}
                        onChange={(id) => onChange(picks.map((old, at) => (at === index ? { ...old, for: id } : old)))}
                        options={everyone.map(({ character }) => ({ value: character.id, label: character.id === self ? `${character.name} (own)` : character.name }))}
                      />
                    </label>
                  ) : null,
                )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Words({ move, chosen }: { move: RestMove; chosen?: boolean }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block font-semibold">{move.label}</span>
      <span className={cx('block text-sm', chosen ? 'opacity-90' : 'text-soft')}>{move.help}</span>
    </span>
  );
}
