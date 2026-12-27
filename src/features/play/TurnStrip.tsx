import { BellRing, ChevronLeft, EyeOff, MoreHorizontal, RotateCcw, Shuffle, SkipForward, Swords, X } from 'lucide-react';
import { useState } from 'react';
import { GiHoodedFigure } from 'react-icons/gi';
import { requestFromSpec, requestSpec, resolveRoll } from '@/core/dice';
import { allowed, dispatch, getSession, useSession, useSlice, type TurnEntry, type TurnMode } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { useAssetUrl } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { useTokenPicture } from '@/features/board';
import type { RollSpec, Ruleset } from '@/rules/types';
import { Button, cx, Dialog, IconButton, Markdown, Menu, NumberStepper, Popover, toast } from '@/ui';
import { personOf, useTable } from './context';
import { entriesFor, MODES, sideOf } from './turns';

/** Whose turn it is, above the board. Works for initiative, a spotlight that jumps around, and two sides. */
export function TurnStrip() {
  const { isGm, ruleset } = useTable();
  const turns = useSlice('turns');
  const [ordering, setOrdering] = useState(false);
  if (!turns) return null;

  if (!turns.running) {
    if (!isGm || ruleset.play.turns === 'free') return null;
    const start = () => {
      const session = getSession();
      if (!session) return;
      if (ruleset.play.turns === 'initiative') setOrdering(true);
      else void dispatch({ type: 'turns/setOrder', payload: { order: entriesFor(session), mode: ruleset.play.turns, activeId: null, round: 1 } });
    };
    return (
      <>
        <Button icon={Swords} onClick={start} className="pointer-events-auto shadow-pop" data-tip={ruleset.play.turnHelp}>
          {ruleset.play.turns === 'initiative' ? 'Roll initiative' : ruleset.play.turns === 'spotlight' ? 'Track the spotlight' : 'Start a fight'}
        </Button>
        {ordering && <OrderDialog onClose={() => setOrdering(false)} />}
      </>
    );
  }
  return (
    <>
      <Running onReorder={() => setOrdering(true)} />
      {ordering && <OrderDialog onClose={() => setOrdering(false)} />}
    </>
  );
}

function Running({ onReorder }: { onReorder: () => void }) {
  const { isGm, viewer, ruleset } = useTable();
  const session = useSession()!;
  const turns = sliceOf(session, 'turns');
  const active = turns.order.find((entry) => entry.id === turns.activeId);
  const mine = active && (active.playerId === viewer.id || (isGm && active.playerId === null));
  const newRound = () =>
    void dispatch({
      type: 'turns/setOrder',
      payload: { order: turns.order.map((entry) => ({ ...entry, done: false })), activeId: turns.mode === 'initiative' ? (turns.order[0]?.id ?? null) : null, round: turns.round + 1 },
    });
  const jumpy = turns.mode !== 'initiative';
  const everyoneActed = jumpy && turns.order.every((entry) => entry.done || entry.id === turns.activeId);
  const turnOf = active ? (mine ? 'Your turn' : active.playerId ? `${personOf(session, active.playerId)?.name ?? active.name} plays ${active.name}` : active.name) : jumpy ? 'Who acts next?' : '';

  return (
    <div className="cloth pointer-events-auto flex max-w-full animate-rise flex-col items-center gap-2">
      <div className="flex max-w-full items-stretch gap-3 rounded-panel bg-panel/92 p-2 pr-3 shadow-pop backdrop-blur-sm">
        <div className="grid w-15 shrink-0 place-content-center text-center">
          <span className="text-sm text-soft">Round</span>
          <span className="nums font-display text-3xl">{turns.round}</span>
        </div>
        <ol className="flex min-w-0 items-end gap-1.5 overflow-x-auto scrollbar-none py-1">
          {turns.order.map((entry) => (
            <Entry key={entry.id} entry={entry} active={entry.id === turns.activeId} mode={turns.mode} />
          ))}
        </ol>
        <div className="flex shrink-0 items-center gap-1">
          {isGm && turns.mode === 'initiative' && <IconButton icon={ChevronLeft} label="Back one turn" size="sm" onClick={() => void dispatch({ type: 'turns/previous', payload: {} })} />}
          {everyoneActed && isGm ? (
            <Button variant="primary" icon={RotateCcw} onClick={newRound}>
              New round
            </Button>
          ) : (
            active &&
            allowed({ type: 'turns/next', payload: {} }).ok && (
              <Button variant="primary" iconRight={SkipForward} onClick={() => void dispatch(jumpy ? { type: 'turns/focus', payload: { id: null } } : { type: 'turns/next', payload: {} })}>
                {mine && !isGm ? 'End my turn' : jumpy ? 'Done' : 'Next'}
              </Button>
            )
          )}
          {isGm && (
            <Menu
              label="Turns"
              icon={MoreHorizontal}
              size="sm"
              items={[
                { label: 'New round', icon: RotateCcw, onSelect: newRound },
                { label: 'Change the order', icon: Shuffle, hint: 'Add newcomers, change numbers', onSelect: onReorder },
                'line',
                ...(['initiative', 'spotlight', 'sides'] as const).map((mode) => ({
                  label: MODES[mode].label,
                  hint: MODES[mode].help,
                  checked: turns.mode === mode,
                  onSelect: () => void dispatch({ type: 'turns/setMode', payload: { mode } }),
                })),
                'line',
                { label: 'Stop taking turns', icon: X, onSelect: () => void dispatch({ type: 'turns/end', payload: {} }) },
              ]}
            />
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {turnOf && <p className={cx('rounded-full px-4 py-1 text-sm font-semibold shadow-card', mine ? 'bg-accent text-accent-ink' : 'bg-panel/92 text-ink')}>{turnOf}</p>}
        {!!ruleset.play.turnStart?.length && (
          <Popover
            align="center"
            label="Easy to forget"
            className="w-80"
            trigger={(props) => (
              <button type="button" {...props} className="flex items-center gap-1.5 rounded-full bg-panel/92 px-3 py-1 text-sm font-semibold text-soft shadow-card hover:text-ink">
                <BellRing size={14} /> Easy to forget
              </button>
            )}
          >
            <ul className="grid list-disc gap-2 pl-4 marker:text-faint">
              {ruleset.play.turnStart.map((line) => (
                <li key={line}>
                  <Markdown small>{line}</Markdown>
                </li>
              ))}
            </ul>
          </Popover>
        )}
      </div>
    </div>
  );
}

function Entry({ entry, active, mode }: { entry: TurnEntry; active: boolean; mode: TurnMode }) {
  const { openCharacter } = useTable();
  const characters = useSlice('characters');
  const character = entry.characterId ? characters?.[entry.characterId]?.character : undefined;
  const focus = { type: 'turns/focus', payload: { id: entry.id } } as const;
  const canFocus = !active && allowed(focus).ok;
  const secret = entry.visibility !== undefined && entry.visibility !== 'all';
  return (
    <li className="shrink-0">
      <button
        type="button"
        onClick={() => (canFocus && mode !== 'initiative' ? void dispatch(focus) : character ? openCharacter(character.id) : canFocus ? void dispatch(focus) : undefined)}
        data-tip={`${entry.name}${secret ? ', hidden from the players' : ''}${entry.done ? ', has acted' : ''}`}
        data-tip-place="bottom"
        aria-current={active ? 'true' : undefined}
        className={cx(
          'relative block overflow-hidden rounded-control transition-[width,height,opacity,outline-color] duration-200 ease-out outline-3',
          active ? 'h-18 w-15 outline-accent' : 'h-14 w-11.5 outline-transparent hover:outline-line-strong',
          entry.done && !active && 'opacity-50',
        )}
        style={{ background: entry.color ?? (sideOf(entry) === 'party' ? 'var(--ui-second)' : '#4b4650') }}
      >
        <Face character={character} entry={entry} />
        <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 text-center text-xs leading-4.5 font-semibold text-white">{entry.name}</span>
        {entry.initiative !== undefined && mode === 'initiative' && (
          <span className="nums absolute top-0 left-0 rounded-br-md bg-black/65 px-1.5 text-xs leading-4.5 font-bold text-white">{entry.initiative}</span>
        )}
        {secret && <EyeOff size={14} className="absolute top-1 right-1 text-white" />}
      </button>
    </li>
  );
}

function Face({ character, entry }: { character?: Character; entry: TurnEntry }) {
  const portrait = useAssetUrl(character?.portrait);
  const figure = useTokenPicture(entry.tokenId);
  const src = portrait ?? figure;
  if (src) return <img src={src} alt="" className="size-full object-cover" />;
  return (
    <span className="grid size-full place-items-center pb-3 text-white/90">
      {character ? <span className="font-display text-2xl">{character.name.slice(0, 1)}</span> : entry.id === 'foes' ? <Swords size={22} /> : <GiHoodedFigure size={26} />}
    </span>
  );
}

/* --------------------------------------------------------------- initiative */

function bonusOf(entry: TurnEntry, ruleset: Ruleset): number {
  const session = getSession();
  if (!session) return 0;
  const character = entry.characterId ? sliceOf(session, 'characters')[entry.characterId]?.character : undefined;
  if (character) {
    const stat = ruleset.derive(character.choices).stats.find((one) => one.id === 'initiative');
    return Number.parseInt(stat?.value.replace('−', '-') ?? '0', 10) || 0;
  }
  for (const scene of Object.values(sliceOf(session, 'encounter').scenes)) {
    const token = entry.tokenId ? scene.tokens[entry.tokenId] : undefined;
    if (token) return token.stats.initiative ?? 0;
  }
  return 0;
}

/** Everyone's number, rolled here or typed in from dice on a real table. */
function OrderDialog({ onClose }: { onClose: () => void }) {
  const { ruleset } = useTable();
  const session = useSession()!;
  const turns = sliceOf(session, 'turns');
  const [entries] = useState(() => {
    const known = new Map(turns.order.map((entry) => [entry.id, entry]));
    return entriesFor(session).map((entry) => ({ ...entry, ...(known.get(entry.id) ?? {}) }));
  });
  const [numbers, setNumbers] = useState<Record<string, number | undefined>>(() => Object.fromEntries(entries.map((entry) => [entry.id, entry.initiative])));
  const [out, setOut] = useState<string[]>([]);
  const inPlay = entries.filter((entry) => !out.includes(entry.id));
  const base = ruleset.play.initiative;
  const lowFirst = ruleset.play.initiativeOrder === 'low';

  const specFor = (entry: TurnEntry): RollSpec | undefined => {
    if (!base) return undefined;
    const bonus = bonusOf(entry, ruleset);
    return { ...base, label: `${entry.name}, initiative`, modifier: bonus, parts: bonus ? [{ label: 'Bonus', value: bonus }] : [] };
  };
  const rollOne = async (entry: TurnEntry) => {
    const spec = specFor(entry);
    if (!spec) return;
    const result = await requestSpec(spec, { actorId: entry.characterId ?? entry.tokenId, actorName: entry.name, ...(entry.characterId ? {} : { visibility: 'gm' as const }) });
    setNumbers((all) => ({ ...all, [entry.id]: result.total }));
  };
  const rollRest = async () => {
    const rolled = await Promise.all(
      inPlay
        .filter((entry) => numbers[entry.id] === undefined)
        .map(async (entry) => {
          const spec = specFor(entry);
          return [entry.id, spec ? (await resolveRoll(requestFromSpec(spec, { actorName: entry.name }))).total : 0] as const;
        }),
    );
    setNumbers((all) => ({ ...all, ...Object.fromEntries(rolled) }));
    if (!rolled.length) toast('Everyone has a number already');
  };
  const missing = inPlay.filter((entry) => numbers[entry.id] === undefined).length;
  const start = () => {
    const order = inPlay.map((entry) => ({ ...entry, initiative: numbers[entry.id] ?? 0 }));
    void dispatch({ type: 'turns/setOrder', payload: turns.running ? { order, mode: turns.mode, lowFirst } : { order, mode: 'initiative', activeId: null, round: 1, lowFirst } });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Who goes first?"
      description={`Roll for everyone at once, let each player roll, or type in what real dice show. ${lowFirst ? 'Low' : 'High'} numbers go first.`}
      actions={
        <>
          <Button icon={Shuffle} onClick={() => void rollRest()} disabled={!missing || !base}>
            Roll for the rest
          </Button>
          <Button variant="primary" onClick={start} disabled={!inPlay.length}>
            {turns.running ? 'Keep this order' : 'Start round 1'}
          </Button>
        </>
      }
    >
      <ul className="grid gap-1.5">
        {entries.map((entry) => {
          const absent = out.includes(entry.id);
          return (
            <li key={entry.id} className={cx('flex items-center gap-3 rounded-control bg-raised px-3 py-2', absent && 'opacity-50')}>
              <span className="size-4 shrink-0 rounded-full" style={{ background: entry.color ?? '#77707c' }} />
              <span className="min-w-0 flex-1 truncate font-semibold">{entry.name}</span>
              {!absent && (
                <>
                  <NumberStepper compact label={`Initiative of ${entry.name}`} value={numbers[entry.id] ?? 0} onChange={(value) => setNumbers((all) => ({ ...all, [entry.id]: value }))} min={-20} max={99} />
                  <Button size="sm" onClick={() => void rollOne(entry)} disabled={!base}>
                    Roll
                  </Button>
                </>
              )}
              <Button size="sm" variant="ghost" onClick={() => setOut((all) => (absent ? all.filter((id) => id !== entry.id) : [...all, entry.id]))}>
                {absent ? 'Bring in' : 'Leave out'}
              </Button>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
