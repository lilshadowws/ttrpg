import { ArrowRight, ClipboardCopy, Copy, Dices, Download, Ellipsis, Lock, Redo2, Shuffle, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useSearchParams } from 'react-router';
import { lessMotion } from '@/core/comfort';
import type { RolledDie, RollResult } from '@/core/dice';
import { exportRecords } from '@/core/files';
import { gameMeta } from '@/core/game';
import { newId } from '@/core/ids';
import { randomSeed, rollDie } from '@/core/random';
import { useShortcut } from '@/core/shortcuts';
import { StageView, type Stage } from '@/three';
import { Button, Dialog, IconButton, LinkButton, Menu, Panel, Segmented, TextArea, toast, type MenuItem } from '@/ui';
import { wakeSound } from '../../audio/sounds';
import { diceCode, trayCode, type Shared } from '../../design/code';
import type { TrayDie } from '../../design/collection';
import { chanceDie, chanceTray } from '../../design/suggest';
import type { DiceCollection, DiceTray, MoodId } from '../../design/types';
import { copyOf, makeDice, makeTray, ownDice, ownTrays, stableLook, stableTray, useChosen, useDiceSets, useTrays } from '../../designs';
import { getMotion } from '../../prefs';
import { DiceTable } from '../../render/table';
import { useFreeSpace } from '../freeSpace';
import { DieControls, ScopePicker, type DieTab } from './DieControls';
import { Library } from './Library';
import { sampleOf, scopesFor } from './scopes';
import { TrayControls, type TrayTab } from './TrayControls';
import { useBench } from './useBench';

type Part = 'dice' | 'tray';

/** Some trays stand in the dark. A lamp over the workbench shows the colours of the dice on them. */
const LAMPS: Record<MoodId, number> = { hearth: 10, daylight: 0, moon: 30, twilight: 18, arcane: 42, forest: 12, inferno: 26, frost: 0 };

/** The newest value, but not more often than this. With `rest`, only once the changes stop. */
function useCalm<T>(value: T, ms: number, rest = false): T {
  const [shown, setShown] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const id = setTimeout(
      () => {
        last.current = performance.now();
        setShown(value);
      },
      rest ? ms : Math.max(0, last.current + ms - performance.now()),
    );
    return () => clearTimeout(id);
  }, [value, ms, rest]);
  return shown;
}

/** "My dice", or "My dice 2" when that is taken. */
function freeName(base: string, docs: readonly { name: string }[]): string {
  const taken = new Set(docs.map((d) => d.name));
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base} ${i}`;
  return name;
}

/** Dice and trays of your own. Everything lies on the table while you change it, and saves itself. */
export function Workshop({ gameId, seat }: { gameId: string | null; seat: string | null }) {
  const [query, setQuery] = useSearchParams();
  const part: Part = query.get('part') === 'tray' ? 'tray' : 'dice';
  const [wanted] = useState(() => query.get('id'));
  const sets = useDiceSets();
  const trays = useTrays();
  const used = useChosen(gameId, seat);
  const dice = useBench<DiceCollection>(sets.find((d) => d.id === wanted) ?? used.dice, ownDice);
  const tray = useBench<DiceTray>(trays.find((d) => d.id === wanted) ?? used.tray, ownTrays);
  const doc = part === 'dice' ? dice.doc : tray.doc;
  const bench = part === 'dice' ? dice : tray;

  const [scopeId, setScopeId] = useState('all');
  const [dieTab, setDieTab] = useState<DieTab>('body');
  const [trayTab, setTrayTab] = useState<TrayTab>('shape');
  const [face, setFace] = useState({ die: 20, value: 0 });
  const [table, setTable] = useState<DiceTable | null>(null);
  const [thrown, setThrown] = useState(0);
  const [code, setCode] = useState<string | null>(null);

  const game = gameId ?? 'freeform';
  const newest = useMemo(() => stableLook({ design: dice.doc.design, slots: dice.doc.slots, cuts: dice.doc.cuts, percentile: dice.doc.percentile }), [dice.doc]);
  const look = useCalm(newest, 70);
  const scopes = useMemo(() => scopesFor(look, game), [look, game]);
  const scope = scopes.find((s) => s.id === scopeId) ?? null;

  const frame = useRef<HTMLDivElement>(null);
  const left = useRef<HTMLElement>(null);
  const right = useRef<HTMLElement>(null);
  const top = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLElement>(null);
  useFreeSpace(table, frame, { left, right, top, bottom }, 1024);

  // A reload opens the same design again.
  useEffect(() => {
    if (query.get('id') !== doc.id || query.get('part') !== part) setQuery({ part, id: doc.id }, { replace: true });
  }, [doc.id, part, query, setQuery]);

  /* ------------------------------------------------------------------------------- what lies there */

  const trayDesign = useCalm(
    useMemo(() => stableTray(tray.doc.design), [tray.doc]),
    160,
  );
  useEffect(() => {
    void table?.setTray(trayDesign);
  }, [table, trayDesign]);

  // One die alone when only that die is changed, all of them otherwise.
  const hero = scope ?? (dieTab === 'faces' && face.value > 0 ? (scopes.find((s) => s.id === `d${face.die}`) ?? null) : null);
  const heroValue = hero && dieTab === 'faces' && face.die === hero.sides && face.value > 0 ? face.value : undefined;
  const lying = useMemo<TrayDie[]>(() => (part === 'tray' ? [] : hero ? [sampleOf(look, hero, heroValue)] : scopes.map((s) => sampleOf(look, s))), [part, look, hero, heroValue, scopes]);
  const shownKind = useRef('');
  useEffect(() => {
    if (!table) return;
    const kind = `${part}${lying.map((d) => d.dice[0].id).join()}`;
    // The tray keeps the dice of a throw until its shape changes.
    const place = part === 'tray' ? `${kind}${trayDesign.shape}${String(trayDesign.size)}` : kind;
    if (part === 'tray' && place === shownKind.current && !thrown) return;
    const live = place === shownKind.current;
    shownKind.current = place;
    void table.show(lying, live);
  }, [table, part, lying, thrown, trayDesign.shape, trayDesign.size]);

  const near = part === 'dice' && hero !== null;
  useEffect(() => {
    if (table) table.view.zoom = near ? 2.3 : 1;
  }, [table, near]);
  useEffect(() => {
    if (table) table.lamp = part === 'dice' ? LAMPS[trayDesign.mood] : 0;
  }, [table, part, trayDesign.mood]);

  /* ------------------------------------------------------------------------------------- the throw */

  const back = useRef(0);
  useEffect(() => () => clearTimeout(back.current), []);
  const throwDice = async () => {
    if (!table || table.busy) return;
    clearTimeout(back.current);
    wakeSound();
    const list = hero && part === 'dice' ? [hero] : scopes;
    const rolled = list.map((s): RolledDie => ({ ...sampleOf(look, s, rollDie(s.sides)).dice[0], id: s.id }));
    const zoom = table.view.zoom;
    if (near) table.view.zoom = 1.25;
    await table.play(trial(rolled, game), { look, motion: getMotion() });
    table.view.zoom = zoom;
    if (part === 'dice') back.current = window.setTimeout(() => setThrown((n) => n + 1), 2600);
  };
  useShortcut('r', 'Throw the dice', () => void throwDice(), { group: 'Workshop' });
  useShortcut('mod+z', 'Take back the last change', bench.undo, { group: 'Workshop' });
  useShortcut('mod+shift+z', 'Do it again', bench.redo, { group: 'Workshop' });

  /* ----------------------------------------------------------------------------------- the actions */

  const setPart = (next: Part) => setQuery({ part: next }, { replace: true });
  const surprise = () => {
    if (part === 'tray') tray.change((old) => ({ ...old, design: chanceTray() }));
    else if (scope) dice.change((old) => ({ ...old, slots: { ...old.slots, [scope.id]: chanceDie() } }));
    else dice.change((old) => ({ ...old, design: chanceDie(), slots: {} }));
  };
  const add = (shared: Shared) => {
    if (shared.kind === 'dice') dice.add(makeDice(freeName(shared.name, sets), shared.look));
    else tray.add(makeTray(freeName(shared.name, trays), shared.design));
    setPart(shared.kind);
  };
  const duplicate = () => {
    if (part === 'dice') dice.add(copyOf(dice.doc, freeName(dice.doc.builtIn ? `My ${dice.doc.name}` : `${dice.doc.name} copy`, sets)));
    else tray.add(copyOf(tray.doc, freeName(tray.doc.builtIn ? `My ${tray.doc.name}` : `${tray.doc.name} copy`, trays)));
  };
  const copyCode = async () => {
    const text = part === 'dice' ? diceCode(dice.doc) : trayCode(tray.doc);
    try {
      await navigator.clipboard.writeText(text);
      toast(`Code copied. Others add it in their workshop with New, From a code.`);
    } catch {
      setCode(text);
    }
  };
  const save = async () => {
    await bench.flush();
    await exportRecords([{ kind: part === 'dice' ? 'dice.collections' : 'dice.trays', id: doc.id }], doc.name);
  };
  const remove = async () => {
    await bench.flush();
    if (part === 'dice') {
      const gone = dice.doc;
      dice.open(sets.find((d) => d.id === used.dice.id && d.id !== gone.id) ?? sets.find((d) => d.builtIn)!);
      await ownDice.remove(gone.id);
      toast({ text: `${gone.name} deleted`, action: { label: 'Undo', run: () => dice.add(gone) } });
    } else {
      const gone = tray.doc;
      tray.open(trays.find((d) => d.id === used.tray.id && d.id !== gone.id) ?? trays.find((d) => d.builtIn)!);
      await ownTrays.remove(gone.id);
      toast({ text: `${gone.name} deleted`, action: { label: 'Undo', run: () => tray.add(gone) } });
    }
  };
  const meta = gameId ? gameMeta(gameId) : undefined;
  const items: MenuItem[] = [
    { label: 'Make a copy', icon: Copy, onSelect: duplicate },
    { label: 'Copy as code', icon: ClipboardCopy, hint: 'One line of text to send to a friend', onSelect: () => void copyCode() },
    ...(doc.builtIn
      ? []
      : [
          { label: 'Save as a file', icon: Download, onSelect: () => void save() },
          ...(meta
            ? [
                {
                  label: `Only for ${meta.name}`,
                  icon: Lock,
                  checked: doc.gameId === gameId,
                  onSelect: () => {
                    const own = doc.gameId === gameId ? undefined : gameId!;
                    if (part === 'dice') dice.change((old) => ({ ...old, gameId: own }));
                    else tray.change((old) => ({ ...old, gameId: own }));
                  },
                },
              ]
            : []),
          'line' as const,
          { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void remove() },
        ]),
  ];
  const rename = (name: string) => {
    if (part === 'dice') dice.change((old) => ({ ...old, name }), 'name');
    else tray.change((old) => ({ ...old, name }), 'name');
  };
  const inUse = doc.id === (part === 'dice' ? used.dice.id : used.tray.id);

  /* --------------------------------------------------------------------------------------- the view */

  const pickDie = useCallback((id: string) => setScopeId((old) => (old === id ? old : id)), []);
  const hand = useTurning(table, part === 'dice' ? pickDie : null);
  const onStage = useCallback((stage: Stage) => {
    const made = new DiceTable(stage, { table: true, detail: 2, lamp: true });
    made.calm = lessMotion();
    setTable(made);
    if (import.meta.env.DEV) Object.assign(globalThis, { diceTable: made });
    return () => {
      setTable(null);
      made.dispose();
    };
  }, []);

  const diceShelf = useCalm(dice.doc, 600, true);
  const trayShelf = useCalm(tray.doc, 600, true);

  return (
    <div ref={frame} className="relative h-full min-h-0 overflow-hidden max-lg:flex max-lg:flex-col max-lg:overflow-y-auto">
      <div {...hand} className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing max-lg:relative max-lg:h-[52vh] max-lg:shrink-0">
        <StageView shadowArea={14} fov={30} label="The dice and the tray you are making. Drag a die to turn it, drag beside it to walk around the table." className="!absolute inset-0" onStage={onStage} />
      </div>

      <Panel ref={left} padded={false} className="cloth absolute top-4 bottom-4 left-4 z-10 flex w-[9.75rem] flex-col bg-panel/92 shadow-pop min-[1700px]:w-[17.5rem] max-lg:relative max-lg:inset-auto max-lg:order-4 max-lg:m-3 max-lg:w-auto">
        <div className="grid gap-2.5 px-2.5 pt-3.5 pb-3">
          <h1 className="px-1 font-display text-2xl min-[1700px]:text-4xl">Workshop</h1>
          <Segmented
            full
            size="sm"
            label="What to make"
            value={part}
            onChange={setPart}
            options={[
              { value: 'dice', label: 'Dice' },
              { value: 'tray', label: 'Trays' },
            ]}
          />
        </div>
        <div key={part} className="min-h-0 flex-1 overflow-y-auto px-2.5">
          {part === 'dice' ? (
            <Library
              kind="dice"
              all={sets}
              current={diceShelf.id === dice.doc.id ? diceShelf : dice.doc}
              used={used.dice.id}
              gameId={game}
              onOpen={dice.open}
              onNew={() => dice.add(makeDice(freeName('My dice', sets)))}
              onChance={() => dice.add(makeDice(freeName('Lucky find', sets), { design: chanceDie(), slots: {}, cuts: {}, percentile: 'pair' }))}
              onCode={add}
            />
          ) : (
            <Library kind="tray" all={trays} current={trayShelf.id === tray.doc.id ? trayShelf : tray.doc} used={used.tray.id} gameId={game} onOpen={tray.open} onNew={() => tray.add(makeTray(freeName('My tray', trays)))} onChance={() => tray.add(makeTray(freeName('Lucky find', trays), chanceTray()))} onCode={add} />
          )}
        </div>
      </Panel>

      <Panel ref={top} padded={false} className="cloth absolute top-4 right-[24.5rem] left-[11.75rem] z-10 min-[1700px]:left-[19.5rem] mx-auto flex max-w-[44rem] items-center gap-0.5 bg-panel/92 py-2 pr-2 pl-5 shadow-pop max-lg:relative max-lg:inset-auto max-lg:order-1 max-lg:m-3 max-lg:mb-0">
        <input
          aria-label={part === 'dice' ? 'Name of these dice' : 'Name of this tray'}
          value={doc.name}
          maxLength={60}
          spellCheck={false}
          onChange={(event) => rename(event.target.value)}
          onBlur={() => !doc.name.trim() && rename(part === 'dice' ? 'My dice' : 'My tray')}
          className="mr-2 min-w-0 flex-1 truncate rounded-control bg-transparent font-display text-3xl outline-offset-4"
        />
        <IconButton icon={Undo2} label="Take back" disabled={!bench.canUndo} onClick={bench.undo} />
        <IconButton icon={Redo2} label="Do it again" disabled={!bench.canRedo} onClick={bench.redo} />
        <IconButton icon={Shuffle} label={part === 'tray' ? 'Surprise me' : scope ? `A surprise for the ${scope.label}` : 'Surprise me'} onClick={surprise} />
        <Menu label="More" icon={Ellipsis} items={items} />
      </Panel>

      <Panel ref={right} padded={false} className="cloth absolute top-4 right-4 bottom-4 z-10 flex w-[22.5rem] flex-col bg-panel/92 shadow-pop max-lg:relative max-lg:inset-auto max-lg:order-3 max-lg:m-3 max-lg:mb-0 max-lg:w-auto">
        {part === 'dice' ? <DieControls bench={dice} scope={scope} tab={dieTab} onTab={setDieTab} face={face} onFace={setFace} /> : <TrayControls bench={tray} tab={trayTab} onTab={setTrayTab} />}
      </Panel>

      <Panel ref={bottom} padded={false} className="cloth absolute right-[24.5rem] bottom-4 left-[11.75rem] z-10 min-[1700px]:left-[19.5rem] mx-auto grid max-w-[44rem] gap-3 bg-panel/92 p-3 shadow-pop max-lg:relative max-lg:inset-auto max-lg:order-2 max-lg:m-3 max-lg:mb-0">
        {part === 'dice' && <ScopePicker look={look} scopes={scopes} value={scope ? scope.id : 'all'} onChange={setScopeId} />}
        <div className="flex items-center gap-2">
          <p className="mr-auto pl-1 text-sm text-soft">{doc.builtIn ? 'Comes with the app. Your changes make a copy.' : inUse ? 'In use. Every change is saved.' : 'Every change is saved.'}</p>
          <Button icon={Dices} onClick={() => void throwDice()}>
            Throw
          </Button>
          {inUse ? (
            <LinkButton to="/dice" variant="primary" iconRight={ArrowRight}>
              Go and roll
            </LinkButton>
          ) : (
            <Button variant="primary" onClick={() => used.choose(part === 'dice' ? { collection: doc.id } : { tray: doc.id })}>
              {part === 'dice' ? 'Use these dice' : 'Use this tray'}
            </Button>
          )}
        </div>
      </Panel>

      {code !== null && (
        <Dialog open onClose={() => setCode(null)} title="Your code" description="Copy this line and send it. Others add it in their workshop with New, From a code.">
          <TextArea aria-label="Code" readOnly rows={6} value={code} onFocus={(event) => event.target.select()} autoFocus />
        </Dialog>
      )}
    </div>
  );
}

/** A throw that means nothing, only to see how the dice fall. */
const trial = (dice: RolledDie[], gameId: string): RollResult => ({
  v: 1,
  id: newId(),
  request: { gameId, kind: 'formula', label: 'Trial' },
  formula: '',
  dice,
  total: 0,
  breakdown: '',
  outcome: { key: 'total', title: '', tone: 'neutral', effects: [] },
  seed: randomSeed(),
  at: Date.now(),
});

/** Turn a die in your fingers, click it to change only that one, or walk around the table. */
function useTurning(table: DiceTable | null, onPick: ((id: string) => void) | null) {
  const press = useRef<{ x: number; y: number; lastX: number; lastY: number; moved: boolean; die: TrayDie | null; turn: number; height: number } | null>(null);
  const place = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!table || press.current) return;
      const { x, y } = place(event);
      event.currentTarget.setPointerCapture(event.pointerId);
      const die = event.button === 0 ? table.grab(x, y) : null;
      press.current = { x, y, lastX: x, lastY: y, moved: false, die, turn: table.view.turn, height: table.view.height };
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const now = press.current;
      if (!table || !now) return;
      const { x, y } = place(event);
      if (!now.moved && Math.hypot(x - now.x, y - now.y) < 5) return;
      now.moved = true;
      if (now.die) table.turnGrabbed(x - now.lastX, y - now.lastY);
      else {
        table.view.turn = now.turn - (x - now.x) * 0.3;
        table.view.height = Math.min(89, Math.max(22, now.height + (y - now.y) * 0.25));
      }
      now.lastX = x;
      now.lastY = y;
    },
    onPointerUp() {
      const now = press.current;
      press.current = null;
      table?.releaseGrabbed();
      if (now?.die && !now.moved) onPick?.(now.die.dice[0].id);
    },
    onPointerCancel() {
      press.current = null;
      table?.releaseGrabbed();
    },
    onContextMenu(event: { preventDefault(): void }) {
      event.preventDefault();
    },
    onDoubleClick() {
      if (table) Object.assign(table.view, { turn: 0, height: 60 });
    },
    onWheel(event: { deltaY: number }) {
      if (table) table.view.zoom = Math.min(3.4, Math.max(0.75, table.view.zoom * Math.exp(-event.deltaY * 0.0012)));
    },
  };
}

