import { CopyPlus, RotateCw, Trash2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { newId } from '@/core/ids';
import type { Ruleset } from '@/rules/types';
import { Button, ColorField, Field, IconButton, NumberStepper, Segmented, Select, Slider, Switch, TextArea, TextInput } from '@/ui';
import { OPENING_KINDS, OPENINGS, propDefOr, WALL_KINDS, WALLS } from '../model/catalog';
import type { Board, BoardLight, OpeningKind, Prop, RosterEntry, Wall } from '../model/types';
import { PinForm } from '../play/Pages';
import { Sheet } from '../play/parts';
import { change, pick, removePicked, useDraft } from './draft';
import { LIGHT_COLORS, Reach } from './Tools';

type Turn = (back?: boolean) => void;

/** The chosen thing and everything that can be changed about it. */
export function Chosen({ ruleset, onTurn }: { ruleset: Ruleset; onTurn: Turn }) {
  const picked = useDraft((now) => now.picked);
  const board = useDraft((now) => now.board);
  if (!picked || !board) return null;
  const { kind, id } = picked;
  if (kind === 'prop' && board.props[id]) return <PropCard key={id} prop={board.props[id]} onTurn={onTurn} />;
  if (kind === 'light' && board.lights[id]) return <LightCard key={id} light={board.lights[id]} feet={board.grid.cellFeet} />;
  if (kind === 'creature' && board.roster[id]) return <CreatureCard key={id} entry={board.roster[id]} ruleset={ruleset} onTurn={onTurn} />;
  if (kind === 'wall' && board.walls[id]) return <WallCard key={id} edge={id} wall={board.walls[id]} />;
  if (kind === 'pin' && board.pins[id])
    return (
      <Frame key={id} title={board.pins[id].title}>
        <PinForm
          pin={board.pins[id]}
          put={(next) => {
            if (!next) return removePicked();
            // Leaving a field may come after the note was moved, so its place is taken from now.
            const now = useDraft.getState().board?.pins[id];
            if (now) change({ pins: { [id]: { ...next, x: now.x, z: now.z } } });
          }}
        />
      </Frame>
    );
  return null;
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Sheet aria-label={title} className="max-h-full w-84">
      <header className="flex items-start gap-2 px-5 pt-4">
        <h2 className="min-w-0 flex-1 font-display text-2xl leading-tight">{title}</h2>
        <IconButton icon={X} label="Close" size="sm" onClick={() => pick(null)} className="-mr-2" />
      </header>
      <div className="grid gap-4 overflow-y-auto px-5 pt-2 pb-5">{children}</div>
    </Sheet>
  );
}

function Actions({ onTurn, onCopy }: { onTurn?: Turn; onCopy?: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {onTurn && (
        <Button size="sm" icon={RotateCw} data-tip="R turns it too" onClick={() => onTurn()}>
          Turn
        </Button>
      )}
      {onCopy && (
        <Button size="sm" icon={CopyPlus} onClick={onCopy}>
          Another one
        </Button>
      )}
      <Button size="sm" variant="ghost" icon={Trash2} onClick={removePicked}>
        Take it away
      </Button>
    </div>
  );
}

function Private({ value, onChange }: { value: string | undefined; onChange: (text: string | undefined) => void }) {
  return (
    <Field label="Only you read this">
      <TextArea rows={3} defaultValue={value ?? ''} onBlur={(event) => event.target.value !== (value ?? '') && onChange(event.target.value || undefined)} />
    </Field>
  );
}

/** A little to the side, but still on the board. */
const beside = (board: Board, p: { x: number; z: number }) => ({ x: p.x + 1 < board.width ? p.x + 1 : p.x - 1, z: p.z });

const TINTS = ['#8a5a34', '#a33b32', '#3f6f9e', '#4d7f46', '#7a5aa0', '#d8c39a'];

function PropCard({ prop, onTurn }: { prop: Prop; onTurn: Turn }) {
  const def = propDefOr(prop.kind);
  const put = (patch: Partial<Prop>) => {
    const now = useDraft.getState().board?.props[prop.id];
    if (now) change({ props: { [prop.id]: { ...now, ...patch } } });
  };
  const copy = () => {
    const { board } = useDraft.getState();
    const id = newId();
    if (!board) return;
    change({ props: { [id]: { ...prop, id, ...beside(board, prop) } } });
    pick({ kind: 'prop', id });
  };
  return (
    <Frame title={prop.label || def.name}>
      <Actions onTurn={onTurn} onCopy={copy} />
      {def.states && def.states.length > 1 && (
        <Field label="How it is">
          <Select value={prop.state ?? def.states[0]} onChange={(state) => put({ state })} options={def.states.map((state) => ({ value: state, label: state[0].toUpperCase() + state.slice(1) }))} />
        </Field>
      )}
      <Field label="Size">
        <Slider min={0.4} max={2.5} step={0.05} value={prop.scale} onChange={(scale) => put({ scale })} />
      </Field>
      <Field label="Colour" group>
        <ColorField label="Colour" value={prop.tint ?? '#ffffff'} swatches={TINTS} onChange={(tint) => put({ tint })} />
        {prop.tint && (
          <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => put({ tint: undefined })}>
            Its own colours again
          </Button>
        )}
      </Field>
      <Field label="Name" hint="Players see it when they point at it.">
        <TextInput placeholder={def.name} defaultValue={prop.label ?? ''} onBlur={(event) => event.target.value !== (prop.label ?? '') && put({ label: event.target.value || undefined })} />
      </Field>
      <div>
        <Switch label="Hidden from the players" checked={prop.hidden === true} onChange={(on) => put({ hidden: on || undefined })} />
        <Switch label="Hold it in place" hint="It can’t be pulled away by accident" checked={prop.locked === true} onChange={(on) => put({ locked: on || undefined })} />
      </div>
      <Private value={prop.notes} onChange={(notes) => put({ notes })} />
    </Frame>
  );
}

function LightCard({ light, feet }: { light: BoardLight; feet: number }) {
  const put = (patch: Partial<BoardLight>) => {
    const now = useDraft.getState().board?.lights[light.id];
    if (now) change({ lights: { [light.id]: { ...now, ...patch } } });
  };
  return (
    <Frame title="Light">
      <ColorField label="Colour" value={light.color} swatches={LIGHT_COLORS} onChange={(color) => put({ color })} />
      <Reach bright={light.bright} dim={light.dim} feet={feet} onChange={put} />
      <div>
        <Switch label="It shines" checked={light.on} onChange={(on) => put({ on })} />
        <Switch label="Flickers like a flame" checked={light.flicker === true} onChange={(flicker) => put({ flicker })} />
      </div>
      <Actions />
    </Frame>
  );
}

function CreatureCard({ entry, ruleset, onTurn }: { entry: RosterEntry; ruleset: Ruleset; onTurn: Turn }) {
  const entity = ruleset.entities.find((one) => one.id === entry.entityId);
  const put = (patch: Partial<RosterEntry>) => {
    const now = useDraft.getState().board?.roster[entry.id];
    if (now) change({ roster: { [entry.id]: { ...now, ...patch } } });
  };
  const copy = () => {
    const { board } = useDraft.getState();
    const id = newId();
    if (!board) return;
    change({ roster: { [id]: { ...entry, id, ...beside(board, entry) } } });
    pick({ kind: 'creature', id });
  };
  return (
    <Frame title={entry.name || entity?.name || 'Creature'}>
      {entity?.summary && <p className="text-soft">{entity.summary}</p>}
      <Actions onTurn={onTurn} onCopy={copy} />
      <Segmented
        full
        size="sm"
        label="Which side it is on"
        value={entry.side === 'party' ? 'ally' : entry.side}
        onChange={(side) => put({ side })}
        options={[
          { value: 'foe', label: 'Foe' },
          { value: 'ally', label: 'Ally' },
          { value: 'neutral', label: 'Neither' },
        ]}
      />
      <Field label="Name">
        <TextInput placeholder={entity?.name} defaultValue={entry.name ?? ''} onBlur={(event) => event.target.value !== (entry.name ?? '') && put({ name: event.target.value.trim() || undefined })} />
      </Field>
      <Switch label="Hidden from the players at first" checked={entry.hidden === true} onChange={(on) => put({ hidden: on || undefined })} />
      <Private value={entry.notes} onChange={(notes) => put({ notes })} />
    </Frame>
  );
}

function WallCard({ edge, wall }: { edge: string; wall: Wall }) {
  const put = (patch: Partial<Wall>) => change({ walls: { [edge]: { ...wall, ...patch } } });
  const opening = wall.opening ? OPENINGS[wall.opening] : null;
  const setOpening = (next: OpeningKind | '') =>
    put(next ? { opening: next, state: OPENINGS[next].moves ? (wall.state ?? 'closed') : undefined } : { opening: undefined, state: undefined, secret: undefined, dc: undefined });
  return (
    <Frame title={opening?.name ?? WALLS[wall.kind].name}>
      <Field label="Made of">
        <Select value={wall.kind} onChange={(kind) => put({ kind })} options={WALL_KINDS.map((id) => ({ value: id, label: WALLS[id].name }))} />
      </Field>
      <Field label="Way through">
        <Select value={wall.opening ?? ''} onChange={setOpening} options={[{ value: '', label: 'None' }, ...OPENING_KINDS.map((id) => ({ value: id, label: OPENINGS[id].name }))]} />
      </Field>
      {opening?.moves && (
        <Segmented
          full
          size="sm"
          label="Open or shut"
          value={wall.state ?? 'closed'}
          onChange={(state) => put({ state })}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'closed', label: 'Shut' },
            { value: 'locked', label: 'Locked' },
            { value: 'broken', label: 'Broken' },
          ]}
        />
      )}
      {opening?.passable && <Switch label="Secret" hint="Looks like plain wall until somebody finds it" checked={wall.secret === true} onChange={(on) => put({ secret: on || undefined })} />}
      {(wall.secret || wall.state === 'locked') && (
        <div className="flex items-center justify-between gap-2">
          <span>Difficulty to {wall.secret ? 'find' : 'open'} it</span>
          <NumberStepper compact label="Difficulty" value={wall.dc ?? 15} min={1} max={40} onChange={(dc) => put({ dc })} />
        </div>
      )}
      <Actions />
    </Frame>
  );
}
