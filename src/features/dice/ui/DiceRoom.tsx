import { Bookmark, Dices, Eye, EyeOff, Hand, History, ListTree, Orbit, Palette, Settings2, Sigma } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { requestRoll, type RollRequest, type RollResult } from '@/core/dice';
import { gameMeta, useRuleset } from '@/core/game';
import { lessMotion } from '@/core/comfort';
import { newId } from '@/core/ids';
import { useIsGm, useSession, useViewer } from '@/core/session';
import { useShortcut } from '@/core/shortcuts';
import { StageView, type Stage } from '@/three';
import type { GameId } from '@/rules/types';
import { Button, cx, Field, IconButton, LinkButton, NumberStepper, Panel, Popover, Segmented, Slider, Tabs, TextInput, toast } from '@/ui';
import type { CollectionLook } from '../design/clean';
import type { DiceMacro } from '../design/types';
import { lookOf, stableLook, stableTray, useChosen } from '../designs';
import { requestOf, useDraft } from '../draft';
import { resolveRequest } from '../engine/resolve';
import { macros } from '../history';
import type { ThrowGesture } from '../physics/throw';
import { addRollScreen, replayRoll } from '../player';
import { wakeSound } from '../audio/sounds';
import { getMotion, useMotion, useOverlayPlace, useRealDice, useTopView, useVolume } from '../prefs';
import { previewDice } from '../preview';
import { DiceTable, type Motion } from '../render/table';
import { DiceButtons, diceFor, EdgeControl, FormulaInput, TargetControl } from './controls';
import { DesignPicker } from './DesignPicker';
import { OddsPanel } from './OddsPanel';
import { RealDice } from './RealDice';
import { ResultCard } from './ResultCard';
import { RollHistory, RollTypes, SavedRolls } from './RollLists';

type Tab = 'rolls' | 'saved' | 'history';

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The dice page: a big tray, every roll of the game, and room to build your own. */
export function DiceRoom({ gameId }: { gameId: GameId }) {
  const ruleset = useRuleset(gameId);
  const session = useSession();
  const viewer = useViewer();
  const atTable = session?.gameId === gameId && viewer && viewer.role !== 'spectator' ? viewer : null;
  const seat = atTable?.id ?? null;
  const { dice, tray } = useChosen(gameId, seat);
  const look = useMemo(() => stableLook({ design: dice.design, slots: dice.slots, cuts: dice.cuts, percentile: dice.percentile }), [dice]);
  const types = ruleset.rollTypes;
  const tools = useDraft(types);
  const { draft, type, problem } = tools;

  const [tab, setTab] = useState<Tab>('rolls');
  const [typing, setTyping] = useRealDice();
  const [secret, setSecret] = useState(false);
  const isGm = useIsGm();
  const [shown, setShown] = useState<{ result: RollResult; look: CollectionLook; still: boolean } | null>(null);
  const [table, setTable] = useState<DiceTable | null>(null);
  const [top] = useTopView();
  const [volume] = useVolume();
  const gesture = useRef<ThrowGesture | null>(null);

  const frame = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  /* ------------------------------------------------------------------------------------ the tray */

  useEffect(() => {
    void table?.setTray(stableTray(tray.design));
  }, [table, tray]);

  useEffect(() => {
    if (table) table.view.height = top ? 86 : 60;
  }, [table, top]);

  useFreeSpace(table, frame, { side, bar, head, card }, shown?.still === true);

  const request = useMemo(() => requestOf(draft, gameId, type), [draft, gameId, type]);
  const preview = useMemo(() => (problem ? [] : previewDice(request, look, ruleset)), [request, look, ruleset, problem]);

  // The dice of the next roll lie ready on the tray, until a result takes their place.
  const resting = shown === null;
  useEffect(() => {
    if (!table || !resting) return;
    const id = setTimeout(() => void table.show(preview), 90);
    return () => clearTimeout(id);
  }, [table, preview, resting]);

  /* ------------------------------------------------------------------------------------- the roll */

  useEffect(() => {
    if (!table) return;
    return addRollScreen({
      priority: 10,
      async play(result, rush) {
        const used = await lookOf(result);
        setShown({ result, look: used.dice, still: false });
        const motion: Motion = result.typed ? 'off' : getMotion();
        const held = gesture.current;
        gesture.current = null;
        await table.setTray(used.tray);
        if (document.hidden) table.finish();
        await Promise.race([table.play(result, { look: used.dice, motion, rush, gesture: held }), sleep(14_000)]);
        setShown({ result, look: used.dice, still: true });
      },
    });
  }, [table]);

  const roll = useCallback(
    (wanted: RollRequest) => {
      wakeSound();
      const who = atTable && session ? { playerId: atTable.id, actorName: session.participants[atTable.id]?.name, ...(secret && isGm ? { visibility: 'gm' as const } : {}) } : {};
      requestRoll({ ...wanted, ...who }).catch((error: unknown) => {
        table?.dropHand();
        toast({ text: error instanceof Error ? error.message : 'This roll did not work', tone: 'bad' });
      });
    },
    [atTable, session, table, secret, isGm],
  );
  const rollDraft = useCallback(() => {
    if (!problem) roll(request);
  }, [problem, roll, request]);

  useShortcut('r', 'Roll the dice', rollDraft, { group: 'Dice' });
  // Space and Enter do the same, unless a control has the focus.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== ' ' && event.key !== 'Enter') return;
      const at = document.activeElement;
      if (at && at !== document.body && at.matches('input, textarea, select, button, a, [role=menuitem]')) return;
      event.preventDefault();
      rollDraft();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [rollDraft]);

  const saved = (macro: DiceMacro): RollRequest => ({
    gameId,
    kind: macro.kind,
    label: macro.name,
    ...(macro.formula ? { formula: macro.formula } : {}),
    ...(macro.advantage ? { advantage: macro.advantage } : {}),
    ...(macro.target ? { target: macro.target } : {}),
  });
  const load = (macro: DiceMacro) => {
    tools.setDraft({ kind: macro.kind, formula: macro.formula ?? '1d20', edge: macro.advantage ?? 0, target: macro.target ?? null, label: macro.name });
    setShown(null);
  };

  /* -------------------------------------------------------------------------- throwing by hand */

  const hand = useThrowByHand(table, () => preview, problem === null, (thrown) => {
    gesture.current = thrown;
    rollDraft();
  });

  const onStage = useCallback((stage: Stage) => {
    const made = new DiceTable(stage, { table: true });
    made.pushIn = 0.2;
    made.calm = lessMotion();
    setTable(made);
    // For tests, which cannot see how the dice lie.
    if (import.meta.env.DEV) Object.assign(globalThis, { diceTable: made });
    return () => {
      setTable(null);
      made.dispose();
    };
  }, []);

  const typed = useMemo(() => (typing && !problem ? resolveRequest(request, { rules: ruleset, seed: 1, at: 0, rng: { die: (n) => n } }).dice : []), [typing, problem, request, ruleset]);

  return (
    <div ref={frame} className="relative h-full min-h-0 overflow-hidden max-md:flex max-md:flex-col max-md:overflow-y-auto">
      <div {...hand} className={cx('absolute inset-0 touch-none select-none max-md:relative max-md:h-[58vh] max-md:shrink-0', problem ? 'cursor-default' : 'cursor-grab active:cursor-grabbing')}>
        <StageView shadowArea={14} fov={30} label="A dice tray. Press Roll, or drag the dice and let go to throw them." className="!absolute inset-0" onStage={onStage} />
      </div>

      <div ref={head} className="pointer-events-none absolute top-0 right-0 left-0 z-10 flex items-center justify-between gap-3 p-4 md:left-[21rem]">
        <div className="pointer-events-auto flex min-w-0 gap-2">
          <DesignPicker gameId={gameId} seat={seat} />
        </div>
        <div className="cloth pointer-events-auto flex rounded-full bg-panel/85 p-1 backdrop-blur-sm">
          <IconButton icon={Hand} label={typing ? 'Let the app roll' : 'You roll real dice? Type in what they show'} active={typing} onClick={() => setTyping(!typing)} className="rounded-full" />
          {isGm && atTable && <IconButton icon={secret ? EyeOff : Eye} label={secret ? 'Only you see your rolls' : 'Everyone sees your rolls'} active={secret} onClick={() => setSecret(!secret)} className="rounded-full" />}
          <ViewButton />
          <Tuning muted={volume <= 0.01} />
          <LinkButton to="/dice/workshop" variant="ghost" size="md" icon={Palette} className="rounded-full max-lg:!px-3">
            <span className="max-lg:sr-only">Workshop</span>
          </LinkButton>
        </div>
      </div>

      {shown && (
        <div ref={card} className={cx('pointer-events-none absolute top-20 right-4 left-4 z-10 flex justify-center transition-[opacity,translate] duration-250 ease-out md:left-[21rem]', shown.still ? 'translate-y-0 opacity-100' : '-translate-y-4 opacity-0')}>
          <ResultCard
            key={`${shown.result.id}${String(shown.still)}`}
            result={shown.result}
            look={shown.look}
            who={shown.result.request.playerId ? session?.participants[shown.result.request.playerId]?.name : undefined}
            onClose={() => setShown(null)}
            className={cx('w-full max-w-[720px]', shown.still && 'pointer-events-auto')}
          />
        </div>
      )}

      <Panel ref={side} padded={false} className="cloth absolute top-4 bottom-4 left-4 z-10 flex w-[19rem] flex-col bg-panel/92 shadow-pop max-md:relative max-md:inset-auto max-md:order-3 max-md:m-3 max-md:w-auto">
        <div className="px-4 pt-4">
          <h1 className="font-display text-4xl">Dice</h1>
          <Tabs<Tab>
            compact
            label="Lists"
            value={tab}
            onChange={setTab}
            className="mt-2"
            tabs={[
              { value: 'rolls', label: 'Rolls', icon: ListTree },
              { value: 'saved', label: 'Saved', icon: Bookmark },
              { value: 'history', label: 'History', icon: History },
            ]}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2 pt-3">
          {tab === 'rolls' && <RollTypes types={types} tools={{ ...tools, pick: (id) => { tools.pick(id); setShown(null); } }} look={look} />}
          {tab === 'saved' && <SavedRolls gameId={gameId} look={look} onRoll={(m) => { load(m); roll(saved(m)); }} onEdit={load} />}
          {tab === 'history' && <RollHistory gameId={gameId} onReplay={(result) => void replayRoll(result)} />}
        </div>
      </Panel>

      <Panel ref={bar} padded={false} className="cloth absolute right-4 bottom-4 z-10 grid gap-3 bg-panel/92 p-4 shadow-pop md:left-[21rem] max-md:relative max-md:inset-auto max-md:m-3 max-md:mb-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <DiceButtons tools={{ ...tools, addDie: (die, by) => { tools.addDie(die, by); setShown(null); } }} look={look} dice={diceFor(gameMeta(gameId)?.dice ?? [])} />
          <span className="flex items-center gap-2">
            <span className="text-soft">Bonus</span>
            <NumberStepper compact label="Bonus" value={tools.bonus} min={-50} max={99} onChange={(n) => { tools.setBonus(n); setShown(null); }} />
          </span>
          <FormulaInput tools={{ ...tools, change: (part) => { tools.change(part); setShown(null); }, clear: () => { tools.clear(); setShown(null); } }} onEnter={rollDraft} className="min-w-44 flex-1" />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <EdgeControl tools={tools} size="sm" />
          <TargetControl tools={tools} />
          <span className="ml-auto flex items-center">
            <Popover
              place="top"
              align="end"
              label="Odds"
              trigger={(props) => (
                <Button {...props} variant="ghost" icon={Sigma} disabled={problem !== null}>
                  Odds
                </Button>
              )}
            >
              <OddsPanel request={request} rules={ruleset} />
            </Popover>
            <SaveRoll disabled={problem !== null} suggestion={draft.label ?? (draft.kind === 'formula' ? '' : (type?.label ?? ''))} onSave={(name) => void saveMacro(name, gameId, request).then(() => { setTab('saved'); toast(`${name} saved`); })} />
          </span>
          {!typing && (
            <Button variant="primary" size="lg" icon={Dices} onClick={rollDraft} disabled={problem !== null} className="min-w-34">
              Roll
            </Button>
          )}
        </div>
        {typing && <RealDice key={typed.map((d) => `${d.sides}${d.role ?? ''}`).join()} dice={typed} look={look} onDone={(values) => roll({ ...request, typed: values })} />}
      </Panel>
    </div>
  );
}

async function saveMacro(name: string, gameId: string, request: RollRequest) {
  const old = (await macros.list()).find((m) => m.gameId === gameId && m.name.toLowerCase() === name.toLowerCase());
  const now = Date.now();
  await macros.put({
    v: 1,
    id: old?.id ?? newId(),
    name,
    gameId,
    icon: old?.icon ?? 'sword',
    kind: request.kind,
    ...(request.formula ? { formula: request.formula } : {}),
    ...(request.advantage ? { advantage: request.advantage } : {}),
    ...(request.target ? { target: request.target } : {}),
    order: old?.order ?? now,
    createdAt: old?.createdAt ?? now,
    updatedAt: now,
  });
}

function SaveRoll({ suggestion, onSave, disabled }: { suggestion: string; onSave: (name: string) => void; disabled: boolean }) {
  const [name, setName] = useState<string | null>(null);
  const value = name ?? suggestion;
  return (
    <Popover
      place="top"
      align="end"
      label="Save this roll"
      trigger={(props) => (
        <Button {...props} variant="ghost" icon={Bookmark} disabled={disabled}>
          Save
        </Button>
      )}
    >
      {(close) => (
        <form
          className="grid w-72 gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!value.trim()) return;
            onSave(value.trim());
            setName(null);
            close();
          }}
        >
          <Field label="Name of this roll" hint="A name you know already is replaced.">
            <TextInput autoFocus value={value} maxLength={60} placeholder="Longsword" onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Button type="submit" variant="primary" disabled={!value.trim()}>
            Save
          </Button>
        </form>
      )}
    </Popover>
  );
}

function ViewButton() {
  const [top, setTop] = useTopView();
  return <IconButton icon={Orbit} label={top ? 'Look from your seat' : 'Look straight down'} active={top} onClick={() => setTop(!top)} className="rounded-full" />;
}

function Tuning({ muted }: { muted: boolean }) {
  const [motion, setMotion] = useMotion();
  const [volume, setVolume] = useVolume();
  const [place, setPlace] = useOverlayPlace();
  return (
    <Popover
      align="end"
      label="How dice are thrown"
      trigger={(props) => <IconButton {...props} icon={Settings2} label="How dice are thrown" className={cx('rounded-full', muted && 'text-warn')} />}
    >
      <div className="grid w-80 gap-5">
        <Field label="Throw" hint={motion === 'full' ? 'The whole tumble, about two seconds.' : motion === 'short' ? 'A quick one.' : 'No animation, only the result.'}>
          <Segmented
            label="Throw"
            value={motion}
            onChange={setMotion}
            options={[
              { value: 'full', label: 'Full' },
              { value: 'short', label: 'Short' },
              { value: 'off', label: 'Off' },
            ]}
          />
        </Field>
        <Field label="Sound">
          <Slider value={volume} onChange={setVolume} />
        </Field>
        <Field label="On other screens" hint="Where the tray appears when somebody rolls at the table.">
          <Segmented
            label="On other screens"
            value={place}
            onChange={setPlace}
            options={[
              { value: 'middle', label: 'In the middle' },
              { value: 'corner', label: 'In the corner' },
            ]}
          />
        </Field>
      </div>
    </Popover>
  );
}

/** Tells the camera which part of the view the panels leave free. */
function useFreeSpace(table: DiceTable | null, frame: RefObject<HTMLDivElement | null>, parts: Record<'side' | 'bar' | 'head' | 'card', RefObject<HTMLElement | null>>, shown: boolean) {
  const { side, bar, head, card } = parts;
  useEffect(() => {
    if (!table) return;
    const measure = () => {
      const all = frame.current?.getBoundingClientRect();
      if (!all) return;
      const small = all.width < 700;
      const s = side.current?.getBoundingClientRect();
      const b = bar.current?.getBoundingClientRect();
      const h = head.current?.getBoundingClientRect();
      const c = shown ? card.current?.offsetHeight : 0;
      table.padding = small
        ? { top: 70, right: 8, bottom: 8, left: 8 }
        : { top: (h?.height ?? 70) + (c ? c - 6 : 0), right: 24, bottom: b ? all.bottom - b.top + 14 : 20, left: s ? s.right - all.left + 20 : 20 };
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const ref of [frame, side, bar, head, card]) if (ref.current) watch.observe(ref.current);
    return () => watch.disconnect();
  }, [table, frame, side, bar, head, card, shown]);
}

/**
 * Pick up the dice with the mouse, shake them, and let go to throw them that way. A short click throws them as
 * usual. The right button turns the view, the wheel comes closer, a double click sets it back.
 */
function useThrowByHand(table: DiceTable | null, dice: () => ReturnType<typeof previewDice>, ready: boolean, onThrow: (gesture: ThrowGesture | null) => void) {
  const press = useRef<{ x: number; y: number; at: number; moved: boolean; holding: boolean; id: number; turn: { x: number; y: number; height: number } | null } | null>(null);
  const place = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top, w: box.width, h: box.height };
  };
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!table || press.current) return;
      const { x, y } = place(event);
      const turning = event.button === 2 || event.button === 1;
      if (!turning && (event.button !== 0 || !ready || table.busy)) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const now = { x, y, at: performance.now(), moved: false, holding: false, id: event.pointerId, turn: turning ? { x: table.view.turn, y: 0, height: table.view.height } : null };
      press.current = now;
      if (turning) return;
      void table.hold(dice(), x, y).then((held) => {
        if (!held) return;
        // The button may be up again by the time the dice are ready.
        if (press.current === now) now.holding = true;
        else if (!table.busy) table.dropHand();
      });
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (!table) return;
      const { x, y, w, h } = place(event);
      table.lean.x = (x / w) * 2 - 1;
      table.lean.y = 1 - (y / h) * 2;
      const now = press.current;
      if (!now) return;
      if (Math.hypot(x - now.x, y - now.y) > 7) now.moved = true;
      if (now.turn) {
        table.view.turn = now.turn.x - (x - now.x) * 0.3;
        table.view.height = Math.min(89, Math.max(28, now.turn.height + (y - now.y) * 0.25));
      } else table.moveHand(x, y);
    },
    onPointerUp() {
      const now = press.current;
      press.current = null;
      if (!table || !now || now.turn) return;
      const quick = !now.moved && performance.now() - now.at < 350;
      onThrow(quick || !now.holding ? null : table.letGo());
    },
    onPointerCancel() {
      press.current = null;
      table?.dropHand();
    },
    onContextMenu(event: { preventDefault(): void }) {
      event.preventDefault();
    },
    onDoubleClick() {
      if (table) Object.assign(table.view, { turn: 0, zoom: 1 });
    },
    onWheel(event: { deltaY: number }) {
      if (table) table.view.zoom = Math.min(2.2, Math.max(0.75, table.view.zoom * Math.exp(-event.deltaY * 0.0012)));
    },
  };
}
