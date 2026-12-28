import { ArrowUpFromLine, Brush, Copy, DoorOpen, Eraser, Fence, Flame, MapPin, MousePointer2, RotateCw, Route, Square, SquareDashed, Trees, X } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { GiMonsterGrasp } from 'react-icons/gi';
import { useShortcut } from '@/core/shortcuts';
import { PackNotice } from '@/features/settings/PackNotice';
import type { Ruleset } from '@/rules/types';
import { Button, Checkbox, ColorField, cx, IconButton, NumberStepper, SearchInput, Segmented, Select, Slider, Switch, TextInput, type IconType } from '@/ui';
import { OPENING_KINDS, OPENINGS, PROP_GROUPS, propDefOr, PROPS, WALL_KINDS, WALLS } from '../model/catalog';
import { PATH_KINDS, PATH_SIDES, pathKind, type PathGroup, type PathKindId } from '../model/paths';
import { TERRAINS, terrainByCode, terrainCode, type TerrainDef, type TerrainId } from '../model/terrain';
import type { Id, Zone } from '../model/types';
import { CREATURE_ICONS } from '../panel/icons';
import { Float } from '../play/parts';
import { change, draft, pickTool, set, useDraft, type DraftTool } from './draft';

interface ToolInfo {
  tool: DraftTool;
  label: string;
  help: string;
  keys: string;
  icon: IconType;
}

const TOOLS: readonly ToolInfo[] = [
  { tool: 'choose', label: 'Choose', help: 'Choose things, move and turn them', keys: '1', icon: MousePointer2 },
  { tool: 'ground', label: 'Ground', help: 'Paint grass, stone, water and more', keys: '2', icon: Brush },
  { tool: 'path', label: 'Paths', help: 'Roads, rivers, corridors and ravines along a smooth line', keys: 'p', icon: Route },
  { tool: 'height', label: 'Height', help: 'Hills, hollows and pits', keys: '3', icon: ArrowUpFromLine },
  { tool: 'room', label: 'Room', help: 'Pull up a room or a cave with walls and a floor', keys: '4', icon: Square },
  { tool: 'wall', label: 'Walls', help: 'Draw walls, fences and hedges', keys: '5', icon: Fence },
  { tool: 'door', label: 'Doors', help: 'Put doors and windows into walls', keys: '6', icon: DoorOpen },
  { tool: 'thing', label: 'Things', help: 'Trees, furniture, traps, treasure', keys: '7', icon: Trees },
  { tool: 'creature', label: 'Creatures', help: 'Who waits here when play begins', keys: '8', icon: GiMonsterGrasp },
  { tool: 'light', label: 'Light', help: 'Light without a lamp', keys: '9', icon: Flame },
  { tool: 'note', label: 'Notes and places', help: 'Notes, areas and where the heroes start', keys: '0', icon: MapPin },
  { tool: 'copy', label: 'Stamp', help: 'Copy a part of the board', keys: 'b', icon: Copy },
  { tool: 'erase', label: 'Eraser', help: 'Take things away', keys: 'e', icon: Eraser },
];

/** The tools at the left edge and the settings of the one in hand. */
export function Tools({ ruleset, live, onTurn, onFinish }: { ruleset: Ruleset; live?: boolean; onTurn: (back?: boolean) => void; onFinish: () => void }) {
  const tool = useDraft((now) => now.tool);
  const tools = live ? TOOLS.filter((one) => one.tool !== 'creature') : TOOLS;
  return (
    <>
      <Float role="toolbar" aria-label="Drawing tools" aria-orientation="vertical" className="grid max-h-full shrink-0 gap-0.5 overflow-y-auto p-1.5">
        {tools.map((one) => (
          <Tool key={one.tool} info={one} active={one.tool === tool} live={live} />
        ))}
      </Float>
      {tool !== 'choose' && <Options info={TOOLS.find((one) => one.tool === tool)!} ruleset={ruleset} live={live} onTurn={onTurn} onFinish={onFinish} />}
    </>
  );
}

function Tool({ info, active, live }: { info: ToolInfo; active: boolean; live?: boolean }) {
  // At a table the letters belong to the tools for playing.
  const works = !live || /\d/.test(info.keys);
  useShortcut(info.keys, info.help, () => pickTool(info.tool), { group: 'Drawing', enabled: works });
  return <IconButton icon={info.icon} label={info.label} active={active} data-tip={`${info.label}${works ? ` (${info.keys.toUpperCase()})` : ''}. ${info.help}`} data-tip-place="right" onClick={() => pickTool(info.tool)} />;
}

function Options({ info, ruleset, live, onTurn, onFinish }: { info: ToolInfo; ruleset: Ruleset; live?: boolean; onTurn: (back?: boolean) => void; onFinish: () => void }) {
  return (
    <Float className="flex max-h-full w-76 animate-rise flex-col" role="group" aria-label={info.label}>
      <div className="flex items-center justify-between gap-2 pt-3 pr-2 pl-4">
        <h2 className="text-lg font-semibold">{info.label}</h2>
        <IconButton icon={X} label="Put away" size="sm" onClick={() => pickTool('choose')} />
      </div>
      <div className="grid min-h-0 content-start gap-4 overflow-y-auto px-4 pt-2 pb-4">
        {info.tool === 'ground' && <Ground />}
        {info.tool === 'path' && <Paths onFinish={onFinish} />}
        {info.tool === 'height' && <Height />}
        {info.tool === 'room' && <Room />}
        {info.tool === 'wall' && <Walls />}
        {info.tool === 'door' && <Doors />}
        {info.tool === 'thing' && <Things onTurn={onTurn} />}
        {info.tool === 'creature' && <Creatures ruleset={ruleset} />}
        {info.tool === 'light' && <Lights />}
        {info.tool === 'note' && <Notes />}
        {info.tool === 'copy' && <Stamps onTurn={onTurn} />}
        {info.tool === 'erase' && <Erase live={live} />}
      </div>
    </Float>
  );
}

const Help = ({ children }: { children: ReactNode }) => <p className="text-sm text-soft">{children}</p>;

function Size({ value, onChange }: { value: number; onChange: (size: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span>Size of the brush</span>
      <NumberStepper compact label="Size of the brush" value={value} min={1} max={15} onChange={onChange} />
    </div>
  );
}

/** A list of kinds, each with a dab of its colour. */
function Kinds<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { id: T; name: string; color?: string }[]; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-1">
      {options.map((one) => (
        <button
          key={one.id}
          type="button"
          aria-pressed={one.id === value}
          onClick={() => onChange(one.id)}
          className={cx('flex min-h-9 min-w-0 items-center gap-2 rounded-control px-2 py-1 text-left text-sm leading-tight', one.id === value ? 'bg-accent text-accent-ink' : 'hover:bg-raised')}
        >
          {one.color && <span aria-hidden="true" className="size-5 shrink-0 rounded-full border border-line-strong/50" style={{ background: one.color }} />}
          {one.name}
        </button>
      ))}
    </div>
  );
}

const GROUND_GROUPS: { id: TerrainDef['group']; name: string }[] = [
  { id: 'nature', name: 'Nature' },
  { id: 'built', name: 'Floors' },
  { id: 'water', name: 'Water' },
  { id: 'danger', name: 'Dangerous' },
  { id: 'strange', name: 'Strange' },
];

function Terrains({ value, onChange }: { value: TerrainId; onChange: (id: TerrainId) => void }) {
  return (
    <div className="grid gap-3">
      {GROUND_GROUPS.map((group) => (
        <div key={group.id} className="grid gap-1">
          <h3 className="text-sm text-faint">{group.name}</h3>
          <Kinds label={group.name} value={value} onChange={onChange} options={TERRAINS.filter((one) => one.group === group.id)} />
        </div>
      ))}
    </div>
  );
}

function Ground() {
  const { terrain, shape, size } = useDraft((now) => now.ground);
  return (
    <>
      <Segmented
        full
        size="sm"
        label="How to paint"
        value={shape}
        onChange={(next) => set('ground', { shape: next })}
        options={[
          { value: 'brush', label: 'Brush' },
          { value: 'box', label: 'Box' },
          { value: 'round', label: 'Round' },
          { value: 'fill', label: 'Fill' },
        ]}
      />
      {shape === 'brush' && <Size value={size} onChange={(next) => set('ground', { size: next })} />}
      <Terrains value={terrain} onChange={(next) => set('ground', { terrain: next })} />
    </>
  );
}

const PATH_GROUPS: { id: PathGroup; name: string }[] = [
  { id: 'way', name: 'Ways' },
  { id: 'water', name: 'Rivers' },
  { id: 'land', name: 'Land' },
];
const PATHS = PATH_KINDS.map((one) => ({ ...one, color: one.ground ? terrainByCode(terrainCode(one.ground)).color : '#6f8f4a' }));

function Paths({ onFinish }: { onFinish: () => void }) {
  const { kind, width, winding, closed, even, bridge, side } = useDraft((now) => now.path);
  const points = useDraft((now) => now.course.length);
  const chosen = pathKind(kind);
  const choose = (id: PathKindId) => {
    const next = pathKind(id);
    set('path', { kind: id, width: next.width, side: next.side ?? (chosen.side ? 'none' : side) });
  };
  return (
    <>
      {points ? (
        <div className="grid gap-2 rounded-control bg-raised p-3">
          <p className="text-sm">{points === 1 ? 'Click where it goes next.' : 'Click on, or finish with a double click or Enter. Backspace takes the last point back.'}</p>
          <div className="flex gap-2">
            <Button size="sm" variant="primary" className="flex-1" disabled={points < 2} onClick={onFinish}>
              Finish
            </Button>
            <Button size="sm" variant="ghost" onClick={() => useDraft.setState({ course: [] })}>
              Never mind
            </Button>
          </div>
        </div>
      ) : (
        <Help>Draw it in one go, or click from point to point.</Help>
      )}
      <div className="flex items-center justify-between gap-2">
        <span>Width in squares</span>
        <NumberStepper compact label="Width in squares" value={width} min={1} max={15} onChange={(next) => set('path', { width: next })} />
      </div>
      <div className="flex items-center gap-3">
        <span>Winding</span>
        <Slider label="How much it winds" min={0} max={1} step={0.1} value={winding} onChange={(next) => set('path', { winding: next })} />
      </div>
      <div>
        <Switch label="Join both ends" checked={closed} onChange={(next) => set('path', { closed: next })} />
        {chosen.group === 'way' && <Switch label="Bridges over water" checked={bridge} onChange={(next) => set('path', { bridge: next })} />}
        {chosen.group === 'way' && <Switch label="Level out bumps" checked={even} onChange={(next) => set('path', { even: next })} />}
      </div>
      {PATH_GROUPS.map((group) => (
        <div key={group.id} className="grid gap-1">
          <h3 className="text-sm text-faint">{group.name}</h3>
          <Kinds label={group.name} value={kind} onChange={choose} options={PATHS.filter((one) => one.group === group.id)} />
        </div>
      ))}
      <div className="grid gap-1">
        <h3 className="text-sm text-faint">On both sides</h3>
        <Kinds label="On both sides" value={side} onChange={(next) => set('path', { side: next })} options={PATH_SIDES} />
      </div>
    </>
  );
}

function Height() {
  const { mode, size, steps } = useDraft((now) => now.height);
  const mound = mode === 'hill' || mode === 'hollow';
  return (
    <>
      <Kinds
        label="What to do"
        value={mode}
        onChange={(next) => set('height', { mode: next })}
        options={[
          { id: 'raise', name: 'Raise' },
          { id: 'lower', name: 'Lower' },
          { id: 'level', name: 'Level off' },
          { id: 'smooth', name: 'Smooth' },
          { id: 'roughen', name: 'Roughen' },
          { id: 'hill', name: 'Whole hill' },
          { id: 'hollow', name: 'Whole hollow' },
        ]}
      />
      {mound ? (
        <div className="flex items-center justify-between gap-2">
          <span>{mode === 'hill' ? 'Steps high' : 'Steps deep'}</span>
          <NumberStepper compact label="Steps" value={steps} min={1} max={8} onChange={(next) => set('height', { steps: next })} />
        </div>
      ) : (
        <Size value={size} onChange={(next) => set('height', { size: next })} />
      )}
      <Help>{mound ? 'Pull from one corner to the other. It rises or falls in terraces that can be walked.' : mode === 'level' ? 'Everything you paint becomes as high as the place where you start.' : 'Each stroke goes one step, half as high as a square is wide.'}</Help>
    </>
  );
}

const WALL_LIST = WALL_KINDS.map((id) => WALLS[id]);

function Room() {
  const { floor, wall, shape } = useDraft((now) => now.room);
  return (
    <>
      <Segmented
        full
        size="sm"
        label="Shape"
        value={shape}
        onChange={(next) => set('room', { shape: next })}
        options={[
          { value: 'box', label: 'Box' },
          { value: 'round', label: 'Round' },
          { value: 'cave', label: 'Cave' },
          { value: 'cross', label: 'Cross' },
        ]}
      />
      <Help>Pull from one corner to the other. Rooms that touch share their wall.</Help>
      <Kinds label="Walls" value={wall} onChange={(next) => set('room', { wall: next })} options={WALL_LIST} />
      <Terrains value={floor} onChange={(next) => set('room', { floor: next })} />
    </>
  );
}

function Walls() {
  const { kind, shape, remove } = useDraft((now) => now.wall);
  return (
    <>
      <Segmented
        full
        size="sm"
        label="Shape"
        value={shape}
        onChange={(next) => set('wall', { shape: next })}
        options={[
          { value: 'line', label: 'Line' },
          { value: 'free', label: 'By hand' },
          { value: 'box', label: 'Box' },
        ]}
      />
      <Help>{shape === 'free' ? 'The wall follows your pointer along the lines of the grid.' : 'Pull along the lines of the grid.'}{shape === 'line' && ' Hold Shift for a straight wall.'}</Help>
      <Switch label="Take walls away" checked={remove} onChange={(next) => set('wall', { remove: next })} />
      {!remove && <Kinds label="Kind of wall" value={kind} onChange={(next) => set('wall', { kind: next })} options={WALL_LIST} />}
    </>
  );
}

function Doors() {
  const { opening, locked, secret } = useDraft((now) => now.door);
  return (
    <>
      <Kinds label="Opening" value={opening} onChange={(next) => set('door', { opening: next })} options={OPENING_KINDS.map((id) => OPENINGS[id])} />
      <Help>Click a wall. Where there is none, a piece of wall comes with it. A second click takes it out.</Help>
      <div>
        {OPENINGS[opening].moves && <Switch label="Locked" checked={locked} onChange={(next) => set('door', { locked: next })} />}
        {OPENINGS[opening].passable && <Switch label="Secret" hint="Looks like plain wall until somebody finds it" checked={secret} onChange={(next) => set('door', { secret: next })} />}
      </div>
    </>
  );
}

function Things({ onTurn }: { onTurn: (back?: boolean) => void }) {
  const { kind, many, size, scale } = useDraft((now) => now.thing);
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const groups = PROP_GROUPS.map((group) => ({
    ...group,
    list: PROPS.filter((one) => one.group === group.id && words.every((word) => `${one.name} ${one.tags} ${group.name}`.toLowerCase().includes(word))),
  })).filter((group) => group.list.length);
  const own = propDefOr(kind).group;
  const [open, setOpen] = useState<string | null>(own);
  return (
    <>
      <Segmented
        full
        size="sm"
        label="How many"
        value={many ? 'many' : 'one'}
        onChange={(next) => set('thing', { many: next === 'many' })}
        options={[
          { value: 'one', label: 'One by one' },
          { value: 'many', label: 'Scatter' },
        ]}
      />
      {many ? (
        <Size value={size} onChange={(next) => set('thing', { size: next })} />
      ) : (
        <div className="flex items-center gap-2">
          <span className="text-sm">Size</span>
          <Slider label="Size" min={0.5} max={2} step={0.05} value={scale} onChange={(next) => set('thing', { scale: next })} />
          <IconButton icon={RotateCw} size="sm" label="Turn it (R)" onClick={() => onTurn()} />
        </div>
      )}
      <SearchInput value={query} onChange={setQuery} placeholder="Chest, tree, altar" />
      <div className="grid gap-1">
        {groups.map((group) => {
          const wide = words.length > 0 || open === group.id;
          return (
            <section key={group.id}>
              <button type="button" aria-expanded={wide} onClick={() => setOpen(wide ? null : group.id)} className="flex min-h-9 w-full items-center justify-between rounded-control px-2 text-left font-semibold hover:bg-raised">
                {group.name}
                <span className="nums text-sm font-normal text-faint">{group.list.length}</span>
              </button>
              {wide && <Kinds label={group.name} value={kind} onChange={(next) => set('thing', { kind: next, rot: 0 })} options={group.list} />}
            </section>
          );
        })}
        {!groups.length && <Help>Nothing is called that. Try another word.</Help>}
      </div>
    </>
  );
}

const STEP = 30;

function Creatures({ ruleset }: { ruleset: Ruleset }) {
  const { id, side, hidden } = useDraft((now) => now.creature);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [shown, setShown] = useState(STEP);
  const text = useDeferredValue(query);
  const categories = useMemo(() => [...new Set(ruleset.entities.map((entity) => entity.category))].sort(), [ruleset]);
  const list = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return ruleset.entities
      .filter((entity) => !category || entity.category === category)
      .filter((entity) => words.every((word) => `${entity.name} ${entity.category} ${entity.role ?? ''} ${entity.tags.join(' ')}`.toLowerCase().includes(word)))
      .sort((a, b) => a.challenge.value - b.challenge.value || a.name.localeCompare(b.name));
  }, [ruleset, text, category]);
  return (
    <>
      <PackNotice ruleset={ruleset} />
      <Help>{id ? 'Click on the board to put it there.' : 'Choose who waits here. They come to the table together with the board.'}</Help>
      <SearchInput value={query} onChange={(next) => (setQuery(next), setShown(STEP))} placeholder="Find a creature" />
      <Select aria-label="Kind" value={category} onChange={(next) => (setCategory(next), setShown(STEP))} options={[{ value: '', label: 'Every kind' }, ...categories.map((one) => ({ value: one, label: one }))]} />
      <Segmented
        full
        size="sm"
        label="Which side it is on"
        value={side}
        onChange={(next) => set('creature', { side: next })}
        options={[
          { value: 'foe', label: 'Foe' },
          { value: 'ally', label: 'Ally' },
          { value: 'neutral', label: 'Neither' },
        ]}
      />
      <Checkbox checked={hidden} onChange={(next) => set('creature', { hidden: next })} className="text-sm">
        Hidden from the players at first
      </Checkbox>
      <ul className="grid gap-0.5">
        {list.slice(0, shown).map((entity) => {
          const Icon = CREATURE_ICONS[entity.model.archetype] ?? CREATURE_ICONS.humanoid;
          return (
            <li key={entity.id}>
              <button
                type="button"
                aria-pressed={entity.id === id}
                title={entity.summary}
                onClick={() => set('creature', { id: entity.id })}
                className={cx('flex w-full items-center gap-3 rounded-control px-2 py-1.5 text-left', entity.id === id ? 'bg-accent text-accent-ink' : 'hover:bg-raised')}
              >
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full text-white" style={{ background: entity.model.colors.primary }}>
                  <Icon size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{entity.name}</span>
                  <span className={cx('block truncate text-sm', entity.id !== id && 'text-soft')}>
                    {entity.challenge.label} {entity.challenge.text}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!list.length && <Help>{ruleset.entities.length ? 'Nothing fits. Try fewer words.' : 'This game has no creatures in the app yet.'}</Help>}
      {list.length > shown && (
        <Button size="sm" onClick={() => setShown(shown + STEP * 2)}>
          Show more ({list.length - shown})
        </Button>
      )}
    </>
  );
}

export const LIGHT_COLORS = ['#ffb066', '#ffe9c4', '#8fd0ff', '#a9ff9b', '#c79bff', '#ff6b5e'];

function Lights() {
  const { color, bright, dim, flicker } = useDraft((now) => now.light);
  const feet = useDraft((now) => now.board?.grid.cellFeet ?? 5);
  return (
    <>
      <Help>Click where it shines. Torches, lamps and fires under Things bring their own light.</Help>
      <ColorField label="Colour" value={color} swatches={LIGHT_COLORS} onChange={(next) => set('light', { color: next })} />
      <Reach bright={bright} dim={dim} feet={feet} onChange={(next) => set('light', next)} />
      <Switch label="Flickers like a flame" checked={flicker === true} onChange={(next) => set('light', { flicker: next })} />
    </>
  );
}

export function Reach({ bright, dim, feet, onChange }: { bright: number; dim: number; feet: number; onChange: (next: { bright: number; dim: number }) => void }) {
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span>Bright, in feet</span>
        <NumberStepper compact label="Bright light in feet" value={bright * feet} min={0} max={24 * feet} step={feet} onChange={(next) => onChange({ bright: next / feet, dim: Math.max(dim, next / feet) })} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>Dim, in feet</span>
        <NumberStepper compact label="Dim light in feet" value={dim * feet} min={feet} max={30 * feet} step={feet} onChange={(next) => onChange({ bright: Math.min(bright, next / feet), dim: next / feet })} />
      </div>
    </div>
  );
}

const ZONE_COLORS = ['#ff8a5b', '#6bd6ff', '#7be08a', '#c79bff', '#ffd166', '#ff6b9d'];

function Notes() {
  const { what, zone, size, color } = useDraft((now) => now.note);
  const zones = useDraft((now) => now.board?.zones ?? NONE);
  const chosen = zone ? zones[zone] : undefined;
  return (
    <>
      <Segmented
        full
        size="sm"
        label="What to put down"
        value={what}
        onChange={(next) => set('note', { what: next })}
        options={[
          { value: 'note', label: 'Note' },
          { value: 'zone', label: 'Area' },
          { value: 'start', label: 'Start' },
        ]}
      />
      {what === 'note' && <Help>Click where the note belongs. Only you see it until you show it to the players.</Help>}
      {what === 'start' && <Help>Click the squares where the heroes stand when play begins. A second click takes one away.</Help>}
      {what === 'zone' && (
        <>
          <Help>{chosen ? 'Paint to make it larger. Start inside of it to make it smaller.' : 'Paint an area that means something: a trap, thick smoke, holy ground.'}</Help>
          <Size value={size} onChange={(next) => set('note', { size: next })} />
          {!chosen && <ColorField label="Colour" value={color} swatches={ZONE_COLORS} onChange={(next) => set('note', { color: next })} />}
          {Object.keys(zones).length > 0 && (
            <div className="grid gap-1">
              <Kinds label="Areas on this board" value={zone ?? ''} onChange={(next) => set('note', { zone: next })} options={Object.values(zones)} />
              {chosen && (
                <Button size="sm" variant="ghost" onClick={() => set('note', { zone: null })}>
                  Begin a new area
                </Button>
              )}
            </div>
          )}
          {chosen && <ZoneForm key={chosen.id} zone={chosen} />}
        </>
      )}
    </>
  );
}

const NONE: Record<Id, Zone> = {};

function ZoneForm({ zone }: { zone: Zone }) {
  const put = (patch: Partial<Zone>) => {
    const now = draft().board?.zones[zone.id];
    if (now) change({ zones: { [zone.id]: { ...now, ...patch } } });
  };
  return (
    <div className="grid gap-3 border-t border-line pt-3">
      <TextInput aria-label="Name of the area" defaultValue={zone.name} onBlur={(event) => event.target.value.trim() && event.target.value !== zone.name && put({ name: event.target.value.trim() })} />
      <ColorField label="Colour" value={zone.color} swatches={ZONE_COLORS} onChange={(next) => put({ color: next })} />
      <TextInput
        aria-label="What happens to whoever enters"
        placeholder="What happens inside, such as 2d6 fire"
        defaultValue={zone.effect?.hazard ?? ''}
        onBlur={(event) => event.target.value !== (zone.effect?.hazard ?? '') && put({ effect: { ...zone.effect, hazard: event.target.value || undefined } })}
      />
      <div>
        <Switch label="Hard to walk through" checked={zone.effect?.difficult === true} onChange={(on) => put({ effect: { ...zone.effect, difficult: on || undefined } })} />
        <Switch label="Hidden from the players" checked={zone.hidden === true} onChange={(on) => put({ hidden: on || undefined })} />
      </div>
      <Button
        size="sm"
        onClick={() => {
          set('note', { zone: null });
          change({ zones: { [zone.id]: null } });
        }}
      >
        Take this area away
      </Button>
    </div>
  );
}

function Stamps({ onTurn }: { onTurn: (back?: boolean) => void }) {
  const stamp = useDraft((now) => now.stamp);
  if (!stamp) return <Help>Pull a box around the part you want to copy. Then click where else it should stand.</Help>;
  return (
    <>
      <Help>
        {stamp.width} by {stamp.depth} squares. Click to put it down, as often as you like.
      </Help>
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" icon={RotateCw} onClick={() => onTurn()}>
          Turn
        </Button>
        <Button size="sm" icon={SquareDashed} onClick={() => useDraft.setState({ stamp: null })}>
          Copy another
        </Button>
      </div>
    </>
  );
}

function Erase({ live }: { live?: boolean }) {
  const erase = useDraft((now) => now.erase);
  return (
    <>
      <Size value={erase.size} onChange={(size) => set('erase', { size })} />
      <div>
        <Switch label="Things and lights" checked={erase.props} onChange={(props) => set('erase', { props })} />
        <Switch label="Walls and doors" checked={erase.walls} onChange={(walls) => set('erase', { walls })} />
        {!live && <Switch label="Creatures" checked={erase.creatures} onChange={(creatures) => set('erase', { creatures })} />}
        <Switch label="Notes and areas" checked={erase.notes} onChange={(notes) => set('erase', { notes })} />
        <Switch label="The ground itself" hint="Leaves nothing but a hole" checked={erase.ground} onChange={(ground) => set('erase', { ground })} />
      </div>
    </>
  );
}
