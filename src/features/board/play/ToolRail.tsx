import { CircleDashed, CloudFog, Eraser, Hammer, MousePointer2, PenLine, Radio, Ruler, PawPrint, X } from 'lucide-react';
import { newId } from '@/core/ids';
import { dispatch } from '@/core/session';
import { openSessionTab } from '@/core/shell';
import { useShortcut } from '@/core/shortcuts';
import type { Ruleset } from '@/rules/types';
import { Button, Checkbox, ColorField, cx, IconButton, NumberStepper, Segmented, type IconType } from '@/ui';
import type { AreaLook, AreaShape } from '../model/types';
import { Tools } from '../editor/Tools';
import { draftSize, insideOf, openHarm } from './combat';
import { AddHero } from './AddHero';
import { director } from './director';
import { useBoard, type Now } from './now';
import { Float } from './parts';
import { boardUi, pickTool, setBoardUi, shapeArea, useBoardUi, type Tool } from './ui';
import { distanceWords, listWords } from './words';

interface ToolInfo {
  tool: Tool;
  label: string;
  help: string;
  keys: string;
  icon: IconType;
  gm?: boolean;
}

const TOOLS: ToolInfo[] = [
  { tool: 'move', label: 'Move', help: 'Choose figures and move them', keys: 'v', icon: MousePointer2 },
  { tool: 'measure', label: 'Measure', help: 'How far is it', keys: 'm', icon: Ruler },
  { tool: 'area', label: 'Area', help: 'Blasts, cones and lines: who is inside', keys: 'b', icon: CircleDashed },
  { tool: 'point', label: 'Point', help: 'Show everyone a place. Alt and click does the same', keys: 't', icon: Radio },
  { tool: 'draw', label: 'Draw', help: 'Draw on the board', keys: 'n', icon: PenLine },
  { tool: 'fog', label: 'Fog', help: 'Uncover what the players may see', keys: 'o', icon: CloudFog, gm: true },
  { tool: 'place', label: 'Creatures', help: 'Put creatures on the board', keys: 'k', icon: PawPrint, gm: true },
  { tool: 'build', label: 'Build', help: 'Change the board while you play', keys: 'x', icon: Hammer, gm: true },
];

function choose(tool: Tool) {
  if (tool === 'place') {
    // Creatures are chosen in the side panel and put down with a click.
    setBoardUi({ panel: 'add' });
    openSessionTab('board');
    if (!boardUi().placing) return;
  }
  pickTool(tool);
}

export function ToolRail({ ruleset }: { ruleset: Ruleset }) {
  const at = useBoard();
  const tool = useBoardUi((ui) => ui.tool);
  if (!at) return null;
  const mayDraw = at.isGm || at.encounter.rules.playersDraw;
  const tools = TOOLS.filter((one) => (at.isGm || !one.gm) && (one.tool !== 'draw' || mayDraw));
  return (
    <div className="pointer-events-none absolute top-20 bottom-24 left-3 z-10 flex flex-col items-start gap-2">
      <AddHero ruleset={ruleset} />
      <div className="flex min-h-0 flex-1 items-start gap-2">
        <Float role="toolbar" aria-label="Tools" aria-orientation="vertical" className="grid gap-1 p-1.5">
          {tools.map((one) => (
            <ToolButton key={one.tool} info={one} active={tool === one.tool || (one.tool === 'draw' && tool === 'erase')} />
          ))}
        </Float>
        {tool === 'build' && at.isGm && <Tools live ruleset={ruleset} onTurn={(back) => director()?.drafter.turn(back)} onFinish={() => director()?.drafter.finish()} />}
        <Options at={at} tool={tool} ruleset={ruleset} />
      </div>
    </div>
  );
}

function ToolButton({ info, active }: { info: ToolInfo; active: boolean }) {
  useShortcut(info.keys, info.help, () => choose(info.tool), { group: 'Board' });
  return <IconButton icon={info.icon} label={info.label} active={active} data-tip={`${info.label} (${info.keys.toUpperCase()}). ${info.help}`} data-tip-place="right" onClick={() => choose(info.tool)} />;
}

function Options({ at, tool, ruleset }: { at: Now; tool: Tool; ruleset: Ruleset }) {
  if (tool === 'area') return <AreaOptions at={at} ruleset={ruleset} />;
  if (tool === 'draw' || tool === 'erase') return <PenOptions at={at} erasing={tool === 'erase'} />;
  if (tool === 'fog') return <FogOptions at={at} />;
  if (tool === 'measure')
    return (
      <Box title="Measure" onClose={() => pickTool('move')}>
        <p className="text-sm text-soft">Drag from one place to another. Click to set corners. Everyone sees the ruler.</p>
      </Box>
    );
  if (tool === 'point')
    return (
      <Box title="Point" onClose={() => pickTool('move')}>
        <p className="text-sm text-soft">Click a place to show it to everyone.{at.isGm && ' Hold Shift to turn their cameras there too.'}</p>
      </Box>
    );
  return null;
}

function Box({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <Float className="grid w-72 animate-rise gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{title}</h3>
        <IconButton icon={X} label="Put away" size="sm" onClick={onClose} className="-mr-2" />
      </div>
      {children}
    </Float>
  );
}

/* ------------------------------------------------------------------- areas */

const SHAPES: { value: AreaShape; label: string }[] = [
  { value: 'circle', label: 'Circle' },
  { value: 'cone', label: 'Cone' },
  { value: 'line', label: 'Line' },
  { value: 'square', label: 'Square' },
];

const LOOKS: { value: AreaLook; label: string; color: string }[] = [
  { value: 'plain', label: 'Plain', color: '#ffd166' },
  { value: 'fire', label: 'Fire', color: '#ff8a3c' },
  { value: 'ice', label: 'Ice', color: '#8fdcff' },
  { value: 'lightning', label: 'Lightning', color: '#a9c8ff' },
  { value: 'poison', label: 'Poison', color: '#9be22f' },
  { value: 'holy', label: 'Light', color: '#ffe59a' },
  { value: 'dark', label: 'Darkness', color: '#a06bff' },
  { value: 'mist', label: 'Mist', color: '#cfd8e3' },
  { value: 'web', label: 'Web', color: '#e8e8e8' },
  { value: 'magic', label: 'Magic', color: '#b99bff' },
];

function AreaOptions({ at, ruleset }: { at: Now; ruleset: Ruleset }) {
  const area = useBoardUi((ui) => ui.area);
  const chosen = useBoardUi((ui) => ui.selected);
  const feet = at.scene.board.grid.cellFeet;
  const inside = area.at ? insideOf(at.scene) : [];
  const names = inside.map((id) => at.scene.tokens[id]?.name ?? '');
  const caster = chosen.length === 1 ? at.scene.tokens[chosen[0]] : undefined;
  const spell = area.deedId !== undefined;

  const leave = () => {
    if (!area.at) return;
    void dispatch({
      type: 'encounter/addEffect',
      payload: {
        sceneId: at.scene.id,
        effect: {
          id: newId(),
          name: area.name,
          shape: area.shape,
          size: draftSize(at.scene),
          width: area.width,
          color: area.color,
          look: area.look,
          ...area.at,
          byId: at.viewer.id,
          ...(area.difficult ? { effect: { difficult: true } } : {}),
          ...(area.anchored && area.from && area.shape === 'circle' ? { attachedTo: area.from } : {}),
        },
      },
    });
    pickTool('move');
  };

  return (
    <Box title={spell ? area.name : 'Area'} onClose={() => pickTool('move')}>
      {!area.at && (
        <p className="text-sm text-soft">
          {area.anchored
            ? 'Point where it goes and click.'
            : area.shape === 'circle'
              ? 'Click where the middle is.'
              : area.shape === 'square'
                ? 'Press where the middle is and pull to turn it.'
                : 'Press where it starts and pull to turn it.'}
        </p>
      )}
      {!spell && (
        <>
          <Segmented size="sm" full label="Shape" options={SHAPES} value={area.shape} onChange={(shape) => shapeArea({ shape, at: undefined })} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm">{area.shape === 'circle' ? 'Radius' : area.shape === 'square' ? 'Side' : 'Length'}</span>
            <div className="flex items-center gap-2">
              <NumberStepper compact label="Size" value={area.size * feet} min={feet} max={feet * 40} step={feet} onChange={(value) => shapeArea({ size: Math.max(0.5, value / feet) })} />
              <span className="w-5 text-sm text-soft">ft</span>
            </div>
          </div>
          <p className="-mt-2 text-sm text-faint">{distanceWords(area.size * feet, ruleset)}</p>
          {area.shape === 'line' && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm">Width</span>
              <NumberStepper compact label="Width" value={area.width * feet} min={feet} max={feet * 12} step={feet} onChange={(value) => shapeArea({ width: Math.max(1, value / feet) })} />
            </div>
          )}
          {caster && (
            <Checkbox checked={area.anchored} onChange={(anchored) => shapeArea({ anchored, at: undefined, ...(anchored ? { from: caster.id } : { from: undefined }) })} className="text-sm">
              Starts at {caster.name}
            </Checkbox>
          )}
        </>
      )}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Look">
        {LOOKS.map((look) => (
          <button
            key={look.value}
            type="button"
            data-tip={look.label}
            aria-label={look.label}
            aria-pressed={area.look === look.value}
            onClick={() => shapeArea({ look: look.value, color: look.color })}
            className={cx('size-7 rounded-full outline-offset-2', area.look === look.value ? 'outline-3 outline-accent' : 'hover:scale-110')}
            style={{ background: look.color }}
          />
        ))}
      </div>
      {area.at && (
        <>
          <p className="text-sm">
            {names.length ? (
              <>
                <b>{names.length} inside:</b> {listWords(names)}
              </>
            ) : (
              'Nobody is inside.'
            )}
          </p>
          <div className="grid gap-2">
            {!spell && names.length > 0 && (
              <Button variant="primary" size="sm" onClick={() => openHarm(ruleset, { title: area.name, targets: inside })}>
                Deal damage to {names.length === 1 ? names[0] : `all ${names.length}`}
              </Button>
            )}
            <Button size="sm" onClick={leave}>
              Leave it on the board
            </Button>
            <Checkbox checked={area.difficult === true} onChange={(difficult) => shapeArea({ difficult })} className="text-sm">
              Hard to walk through
            </Checkbox>
          </div>
        </>
      )}
    </Box>
  );
}

/* --------------------------------------------------------------------- pen */

const INKS = ['#ffd166', '#ff6b5e', '#6bd6ff', '#7be08a', '#ffffff', '#1c1a22'];

function PenOptions({ at, erasing }: { at: Now; erasing: boolean }) {
  const pen = useBoardUi((ui) => ui.pen);
  const change = (patch: Partial<typeof pen>) => setBoardUi({ pen: { ...pen, ...patch } });
  const own = Object.values(at.scene.board.strokes).filter((stroke) => at.isGm || stroke.by === at.viewer.id);
  return (
    <Box title={erasing ? 'Rub out' : 'Draw'} onClose={() => setBoardUi({ tool: 'move' })}>
      <Segmented
        size="sm"
        full
        label="Pen or eraser"
        value={erasing ? 'erase' : 'draw'}
        onChange={(tool) => setBoardUi({ tool })}
        options={[
          { value: 'draw', label: 'Pen', icon: PenLine },
          { value: 'erase', label: 'Eraser', icon: Eraser },
        ]}
      />
      {!erasing && (
        <>
          <ColorField label="Ink" value={pen.color} swatches={INKS} onChange={(color) => change({ color })} />
          <Segmented
            size="sm"
            full
            label="Width"
            value={String(pen.width)}
            onChange={(width) => change({ width: Number(width) })}
            options={[
              { value: '0.06', label: 'Thin' },
              { value: '0.12', label: 'Medium' },
              { value: '0.3', label: 'Thick' },
            ]}
          />
          {at.isGm && (
            <Checkbox checked={pen.secret} onChange={(secret) => change({ secret })} className="text-sm">
              Only I see it
            </Checkbox>
          )}
        </>
      )}
      {own.length > 0 && (
        <Button size="sm" onClick={() => void dispatch({ type: 'encounter/erase', payload: { sceneId: at.scene.id, ids: own.map((stroke) => stroke.id) } })}>
          Rub out {at.isGm ? 'everything' : 'all of mine'}
        </Button>
      )}
    </Box>
  );
}

/* --------------------------------------------------------------------- fog */

function FogOptions({ at }: { at: Now }) {
  const fog = useBoardUi((ui) => ui.fog);
  const change = (patch: Partial<typeof fog>) => setBoardUi({ fog: { ...fog, ...patch } });
  const { board, fog: state, id } = at.scene;
  const all = () => Array.from({ length: board.width * board.depth }, (_, i) => i);
  return (
    <Box title="Fog" onClose={() => pickTool('move')}>
      <Segmented
        size="sm"
        full
        label="Fog on this board"
        value={!state.enabled ? 'off' : state.mode}
        onChange={(mode) => void dispatch({ type: 'encounter/fog', payload: { sceneId: id, patch: mode === 'off' ? { enabled: false } : { enabled: true, mode } } })}
        options={[
          { value: 'off', label: 'Off' },
          { value: 'sight', label: 'Sight' },
          { value: 'manual', label: 'By hand' },
        ]}
      />
      <p className="text-sm text-soft">
        {!state.enabled ? 'The players see the whole board.' : state.mode === 'sight' ? 'The board uncovers itself where the party looks. You can help by hand.' : 'The players see what you uncover.'}
      </p>
      <Segmented
        size="sm"
        full
        label="What the brush does"
        value={fog.reveal ? 'reveal' : 'hide'}
        onChange={(value) => change({ reveal: value === 'reveal' })}
        options={[
          { value: 'reveal', label: 'Uncover' },
          { value: 'hide', label: 'Cover' },
        ]}
      />
      <Segmented
        size="sm"
        full
        label="Shape"
        value={fog.shape}
        onChange={(shape) => change({ shape })}
        options={[
          { value: 'brush', label: 'Brush' },
          { value: 'rect', label: 'Box' },
          { value: 'room', label: 'Room' },
        ]}
      />
      {fog.shape === 'brush' && (
        <Segmented
          size="sm"
          full
          label="Size of the brush"
          value={String(fog.radius)}
          onChange={(radius) => change({ radius: Number(radius) })}
          options={[
            { value: '0', label: 'Small' },
            { value: '1.5', label: 'Medium' },
            { value: '3', label: 'Large' },
          ]}
        />
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" onClick={() => void dispatch({ type: 'encounter/reveal', payload: { sceneId: id, cells: all(), on: true } })}>
          Uncover all
        </Button>
        <Button size="sm" onClick={() => void dispatch({ type: 'encounter/reveal', payload: { sceneId: id, cells: all(), on: false } })}>
          Cover all
        </Button>
      </div>
    </Box>
  );
}
