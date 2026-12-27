import { useState } from 'react';
import { requestSpec } from '@/core/dice';
import type { SessionState } from '@/core/session';
import { affordable, planRest, playMoves, type Rest, type RestPick } from '@/features/play/rest';
import { Button, cx, Dialog, NumberStepper, toast } from '@/ui';
import { AgainDialog, againFields } from './Again';
import { useSheet } from './state';

/** A rest for one hero away from the table: what comes back, and the moves of the game to choose from. */
export function RestAlone({ rest, onClose }: { rest: Rest; onClose: () => void }) {
  const { character, ruleset, patch, rechoose } = useSheet();
  const [done, setDone] = useState(false);
  const [picks, setPicks] = useState<RestPick[]>([]);
  const [busy, setBusy] = useState(false);
  const plan = () => planRest({ slices: { characters: { [character.id]: { ownerId: null, character } } } } as unknown as SessionState, ruleset, rest);
  const rester = plan()[0];
  if (!rester) return null;
  const { choice } = rester;
  const most = choice?.pick ?? Infinity;
  const count = (id: string) => picks.filter((one) => one.move === id).length;
  const set = (id: string, times: number) => setPicks([...picks.filter((one) => one.move !== id), ...Array.from({ length: times }, () => ({ move: id, for: character.id }))]);

  const go = async () => {
    setBusy(true);
    const now = plan();
    const before = { vitals: { ...character.sheet.vitals }, uses: { ...character.sheet.uses } };
    const told = await playMoves(now, { [character.id]: picks }, async (spec) => (await requestSpec(spec, { actorId: character.id, actorName: character.name })).total);
    patch(now[0]!.patch);
    const all = [...now[0]!.back, ...(told[character.id] ?? [])];
    toast({ text: all.length ? `${rest.label}: ${all.join(', ')}` : `${rest.label} done. Nothing was missing.`, tone: 'good', action: { label: 'Undo', run: () => patch(before) }, ms: 9000 });
    if (againFields(ruleset, character.choices, rest.restores).length) setDone(true);
    else onClose();
  };
  if (done) return <AgainDialog character={character} restores={rest.restores} onSave={rechoose} onClose={onClose} />;

  return (
    <Dialog
      open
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
      <p className="rounded-control bg-raised px-3.5 py-3">{rester.back.length ? `Comes back by itself: ${rester.back.join(', ')}.` : choice ? 'Nothing comes back by itself. Choose what you do.' : 'Nothing is missing.'}</p>
      {choice && (
        <div className="mt-4">
          <p className="flex justify-between font-semibold">
            <span>{choice.pick ? `Choose ${choice.pick === 1 ? 'one' : choice.pick === 2 ? 'two' : choice.pick}` : 'As often as you like'}</span>
            {choice.pick !== undefined && (
              <span className="nums text-soft">
                {picks.length} of {choice.pick}
              </span>
            )}
          </p>
          <ul className="mt-2 grid gap-1.5">
            {choice.moves.map((move) => {
              const times = count(move.id);
              const can = Math.min(affordable(rester, move), most - (picks.length - times));
              return (
                <li key={move.id} className={cx('flex items-center gap-3 rounded-control px-3.5 py-2.5', times ? 'bg-second-soft' : 'bg-raised')}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{move.label}</span>
                    <span className="block text-sm text-soft">{move.help}</span>
                  </span>
                  <NumberStepper compact label={move.label} value={times} min={0} max={Math.max(times, choice.repeat ? can : Math.min(1, can))} onChange={(value) => set(move.id, value)} />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
