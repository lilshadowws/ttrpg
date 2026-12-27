import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import type { RollResult } from '@/core/dice';
import { useSession, useSlice } from '@/core/session';
import { lessMotion } from '@/core/comfort';
import { useActiveGameId } from '@/core/game';
import type { Stage } from '@/three';
import { cx } from '@/ui';
import type { CollectionLook } from '../design/clean';
import { sampleDice } from '../design/collection';
import { chosenIds, lookOf, stableLook, stableTray, useChosen } from '../designs';
import { addRollScreen, playRoll, skipRoll } from '../player';
import { canDraw, getMotion, useOverlayPlace } from '../prefs';
import type { DiceTable, Motion } from '../render/table';
import { QuickRoll } from './QuickRoll';
import { ResultCard } from './ResultCard';

const OverlayTable = lazy(() => import('./OverlayTable'));

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

interface Shown {
  result: RollResult;
  look: CollectionLook | null;
  still: boolean;
}

/** Without 3D for this long, the card with the result comes first and the dice join it when they can. */
const PATIENCE = 6000;

/**
 * The tray that pops up on every screen when somebody rolls. It also throws the dice of the other people at the
 * table, with their own dice on their own tray.
 */
export default function RollOverlay() {
  const { pathname } = useLocation();
  const session = useSession();
  const [active] = useActiveGameId();
  const gameId = session?.gameId ?? active;
  // The dice pages have a tray of their own.
  const away = pathname.startsWith('/dice');
  const warm = !away && (pathname.startsWith('/play/') || pathname.startsWith('/boards/') || /^\/characters\/(?!new)/.test(pathname));
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [open, setOpen] = useState(false);
  const [place] = useOverlayPlace();
  const table = useRef<{ table: DiceTable; stage: Stage } | null>(null);
  const waiting = useRef<((value: { table: DiceTable; stage: Stage }) => void)[]>([]);
  const timer = useRef(0);
  const held = useRef(false);
  const showing = useRef<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useWatchLog();

  const onReady = useCallback((made: DiceTable | null, stage: Stage) => {
    table.current = made ? { table: made, stage } : null;
    if (made) {
      stage.setVisible(false);
      for (const done of waiting.current.splice(0)) done({ table: made, stage });
    }
  }, []);
  const whenReady = useCallback((): Promise<{ table: DiceTable; stage: Stage }> => {
    setMounted(true);
    return table.current ? Promise.resolve(table.current) : new Promise((done) => waiting.current.push(done));
  }, []);

  const close = useCallback(() => {
    clearTimeout(timer.current);
    showing.current = null;
    setOpen(false);
    const now = table.current;
    now?.table.finish();
    setTimeout(() => {
      now?.table.clear(0);
      now?.stage.setVisible(false);
    }, 320);
  }, []);
  const closeIn = useCallback(
    (ms: number) => {
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => (held.current ? closeIn(1200) : close()), ms);
    },
    [close],
  );

  useEffect(() => {
    if (away) return;
    return addRollScreen({
      priority: 0,
      async play(result, rush) {
        clearTimeout(timer.current);
        showing.current = result.id;
        const motion = getMotion();
        const { dice, tray } = await lookOf(result);
        const readFor = rush ? 700 : 3000 + Math.min(3000, (result.outcome.detail?.length ?? 0) * 25);
        if (motion === 'off' || !canDraw() || result.hidden || result.dice.length === 0) {
          table.current?.stage.setVisible(false);
          setShown({ result, look: dice, still: true });
          setOpen(true);
          await sleep(rush ? 150 : 250);
          closeIn(readFor);
          return;
        }
        setShown({ result, look: dice, still: false });
        const throwOn = async (how: Motion) => {
          const { table: on, stage } = await whenReady();
          await on.setTray(tray);
          if (showing.current !== result.id) return;
          on.calm = lessMotion();
          stage.setVisible(true);
          setOpen(true);
          await on.play(result, { look: dice, motion: how, rush });
        };
        const ready = await Promise.race([whenReady().then(() => true), sleep(PATIENCE).then(() => false)]);
        if (ready) await Promise.race([throwOn(motion), sleep(PATIENCE + 6000)]);
        else void throwOn('off');
        setOpen(true);
        setShown({ result, look: dice, still: true });
        closeIn(readFor);
      },
    });
  }, [away, closeIn, whenReady]);

  // Getting everything ready while nobody is waiting makes the first throw start at once.
  const { dice, tray } = useChosen(gameId, null);
  useEffect(() => {
    if (!warm || getMotion() === 'off' || !canDraw()) return;
    let live = true;
    const id = window.setTimeout(() => {
      void whenReady().then(async (ready) => {
        if (!live || !table.current) return;
        await ready.table.setTray(stableTray(tray.design));
        await ready.table.prepare(sampleDice(stableLook({ design: dice.design, slots: dice.slots, cuts: dice.cuts, percentile: dice.percentile }), [6, 12, 20]));
        if (live) await ready.stage.warmUp().catch(() => {});
      });
    }, 1800);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [warm, gameId, dice, tray, whenReady]);

  // Without a use for some time the 3D view gives its memory back.
  useEffect(() => {
    if (open || !mounted || warm) return;
    const id = setTimeout(() => setMounted(false), 90_000);
    return () => clearTimeout(id);
  }, [open, mounted, warm]);

  // The top layer keeps the tray above dialogs. Opening it again puts it above one that was opened since.
  useLayoutEffect(() => {
    const host = box.current;
    if (!host) return;
    if (host.matches(':popover-open')) {
      if (!open) return;
      host.hidePopover();
    }
    host.showPopover();
  }, [open, away]);

  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, close]);

  if (away) return null;
  const person = shown?.result.request.playerId ? session?.participants[shown.result.request.playerId] : undefined;
  const corner = place === 'corner';
  const flat = shown !== null && (shown.result.dice.length === 0 || shown.result.hidden === true);
  return (
    <>
      <QuickRoll />
      <div
        ref={box}
        popover="manual"
        inert={!open}
        aria-live="polite"
        className="pointer-events-none fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0"
      >
        <div
          className={cx(
            'absolute inset-0 transition-opacity duration-300',
            corner ? 'bg-[radial-gradient(ellipse_42%_52%_at_84%_84%,rgb(0_0_0/0.5),transparent)]' : 'bg-[radial-gradient(ellipse_62%_68%_at_50%_64%,rgb(0_0_0/0.62),transparent)]',
            open ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div
          className={cx(
            'absolute flex flex-col items-center transition-[translate,opacity,scale] duration-350 ease-out',
            corner ? 'right-4 bottom-4 w-[min(500px,92vw)]' : 'inset-x-0 bottom-5 mx-auto w-[min(1080px,96vw)]',
            open ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-24 scale-95 opacity-0',
          )}
        >
          {mounted && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Put the dice away"
              onClick={close}
              className={cx('relative block w-full cursor-default', open ? 'pointer-events-auto' : 'pointer-events-none', flat && 'invisible', corner ? 'h-[min(46vh,360px)]' : 'h-[min(62vh,660px)]')}
            >
              <Suspense fallback={null}>
                <OverlayTable onReady={onReady} className="!absolute inset-0" />
              </Suspense>
            </button>
          )}
          <div
            className={cx('w-full transition-[opacity,translate] duration-250 ease-out', corner ? 'max-w-[480px]' : 'max-w-[720px]', shown?.still ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0', open && shown?.still && 'pointer-events-auto')}
            onPointerEnter={() => (held.current = true)}
            onPointerLeave={() => (held.current = false)}
          >
            {shown && <ResultCard key={shown.result.id} result={shown.result} look={shown.look} who={person?.name} color={person?.color} onClose={close} className="min-h-32" />}
          </div>
        </div>
      </div>
    </>
  );
}

/** Throws the dice of new entries in the log of the open table. Those from before it was opened are skipped. */
function useWatchLog() {
  const session = useSession();
  const log = useSlice('log');
  const mark = useRef<{ id: string; at: number } | null>(null);
  useEffect(() => {
    if (!session) {
      mark.current = null;
      return;
    }
    const entries = log ?? [];
    const newest = entries.reduce((at, entry) => Math.max(at, entry.at), 0);
    if (mark.current?.id !== session.id) {
      for (const entry of entries) if (entry.roll) skipRoll(entry.roll.id);
      mark.current = { id: session.id, at: newest };
      return;
    }
    // Older entries can appear when another person takes the device. They are no news.
    const since = mark.current.at;
    for (const entry of entries.slice(-12)) {
      if (!entry.roll) continue;
      if (entry.at >= since) void playRoll(entry.roll);
      else skipRoll(entry.roll.id);
    }
    mark.current.at = Math.max(since, newest);
  }, [session, log]);
}

/** For the settings and the tests. */
export const nowInUse = chosenIds;
