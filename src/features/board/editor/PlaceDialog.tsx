import { ImageUp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { pickFile } from '@/core/files';
import { Button, Chip, Dialog, Field, NumberStepper, Segmented, Select, Slider, Switch, TextArea, TextInput } from '@/ui';
import { PictureBoard } from '../library/PictureBoard';
import { resizeBoard } from '../model/board';
import { cutOut, shapeCells, type Shape } from '../model/paths';
import { randomSeed } from '@/core/random';
import { MAX_BOARD, MIN_BOARD, type Ambience, type Backdrop, type Board, type GridSettings, type TableStyle } from '../model/types';
import { TIMES, WEATHERS } from '../panel/PlacePart';
import { change, useDraft } from './draft';

const TABLES: { value: TableStyle; label: string }[] = [
  { value: 'wood', label: 'A wooden table' },
  { value: 'slate', label: 'A slate table' },
  { value: 'felt', label: 'A cloth' },
  { value: 'sky', label: 'Clouds' },
  { value: 'sea', label: 'The sea' },
  { value: 'stars', label: 'Stars' },
  { value: 'void', label: 'Darkness' },
];

type Edge = 'west' | 'east' | 'north' | 'south';
const EDGES: { edge: Edge; label: string }[] = [
  { edge: 'west', label: 'Left' },
  { edge: 'east', label: 'Right' },
  { edge: 'north', label: 'Top' },
  { edge: 'south', label: 'Bottom' },
];

/** Name, size, light, weather, grid and the picture under the board. */
export function PlaceDialog({ onClose }: { onClose: () => void }) {
  const board = useDraft((now) => now.board);
  const [picture, setPicture] = useState<File | null>(null);
  if (!board) return null;
  const { ambience, grid, backdrop } = board;
  const setAmbience = (patch: Partial<Ambience>) => change({ meta: { ambience: { ...ambience, ...patch } } });
  const setGrid = (patch: Partial<GridSettings>) => change({ meta: { grid: { ...grid, ...patch } } });
  const setBackdrop = (patch: Partial<Backdrop>) => backdrop && change({ meta: { backdrop: { ...backdrop, ...patch } } });

  if (picture)
    return (
      <PictureBoard
        file={picture}
        gameId={board.gameId}
        action="Lay it on the board"
        onClose={() => setPicture(null)}
        onDone={(made) => {
          setPicture(null);
          const width = Math.max(board.width, made.width);
          const depth = Math.max(board.depth, made.depth);
          // The board grows to hold the picture, and what is drawn on it stays.
          const larger = width > board.width || depth > board.depth ? resizeBoard(board, width, depth) : board;
          change({ replace: { ...larger, backdrop: made.backdrop } });
        }}
      />
    );

  return (
    <Dialog
      open
      size="lg"
      onClose={onClose}
      title="The place"
      actions={
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="grid gap-7">
        <div className="grid gap-4">
          <Field label="Name">
            <TextInput defaultValue={board.name} maxLength={60} onBlur={(event) => event.target.value.trim() && event.target.value !== board.name && change({ meta: { name: event.target.value.trim() } })} />
          </Field>
          <Field label="What is this place?" hint="Shown in your list of boards. The search finds these words.">
            <TextArea rows={2} defaultValue={board.description ?? ''} onBlur={(event) => event.target.value !== (board.description ?? '') && change({ meta: { description: event.target.value } })} />
          </Field>
        </div>

        <section>
          <h3 className="font-semibold">Light</h3>
          <Segmented full size="sm" label="Time of day" className="mt-2" value={ambience.time} onChange={(time) => setAmbience({ time })} options={TIMES} />
          <h3 className="mt-5 font-semibold">In the air</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WEATHERS.map((one) => (
              <Chip key={one.value} selected={ambience.weather === one.value} onClick={() => setAmbience({ weather: one.value })}>
                {one.label}
              </Chip>
            ))}
          </div>
        </section>

        <SizePart board={board} />

        <section className="grid gap-4 md:grid-cols-2">
          <Field label="Grid">
            <Select
              value={grid.kind}
              onChange={(kind) => setGrid({ kind })}
              options={[
                { value: 'square', label: 'Squares' },
                { value: 'hex', label: 'Hexagons' },
                { value: 'none', label: 'None, figures stand anywhere' },
              ]}
            />
          </Field>
          <Field label="Around the board">
            <Select value={ambience.table} onChange={(table) => setAmbience({ table })} options={TABLES} />
          </Field>
          <Switch label="Lines of the grid" checked={grid.visible} onChange={(visible) => setGrid({ visible })} />
        </section>

        <section>
          <h3 className="font-semibold">Picture of a map</h3>
          <p className="mt-1 text-sm text-soft">Lay a map you have over the ground and build on top of it.</p>
          {backdrop && (
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <Field label="How strong">
                <Slider min={0.1} max={1} step={0.05} value={backdrop.opacity} onChange={(opacity) => setBackdrop({ opacity })} />
              </Field>
              <Field label="From the left">
                <NumberStepper value={backdrop.x} step={0.25} min={-MAX_BOARD} max={MAX_BOARD} onChange={(x) => setBackdrop({ x })} />
              </Field>
              <Field label="From the top">
                <NumberStepper value={backdrop.z} step={0.25} min={-MAX_BOARD} max={MAX_BOARD} onChange={(z) => setBackdrop({ z })} />
              </Field>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <Button size="sm" icon={ImageUp} onClick={() => void pickFile('image/*').then((file) => file && setPicture(file))}>
              {backdrop ? 'Another picture' : 'Choose a picture'}
            </Button>
            {backdrop && (
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => change({ meta: { backdrop: null } })}>
                Take the picture away
              </Button>
            )}
          </div>
        </section>
      </div>
    </Dialog>
  );
}

/** Adds rows at an edge, or cuts them off, so that the drawing keeps its place. */
function SizePart({ board }: { board: Board }) {
  const grow = (edge: Edge, by: number) => {
    const flat = edge === 'west' || edge === 'east';
    change({ replace: resizeBoard(board, board.width + (flat ? by : 0), board.depth + (flat ? 0 : by), edge === 'west' ? by : 0, edge === 'north' ? by : 0) });
  };
  // The drawing stays in the middle when the whole size is chosen.
  const resize = (width: number, depth: number) => change({ replace: resizeBoard(board, width, depth, Math.floor((width - board.width) / 2), Math.floor((depth - board.depth) / 2)) });
  const cut = (shape: Shape) => change(cutOut(board, shapeCells(board, { x: 0, z: 0, width: board.width, depth: board.depth }, shape, randomSeed())));
  const feet = board.grid.cellFeet;
  return (
    <section>
      <h3 className="font-semibold">Size and shape</h3>
      <p className="nums mt-1 text-sm text-soft">
        {board.width} by {board.depth} squares, {board.width * feet} by {board.depth * feet} feet. One board can have up to {MAX_BOARD} by {MAX_BOARD}.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <Field label="Width">
          <NumberStepper value={board.width} min={MIN_BOARD} max={MAX_BOARD} onChange={(width) => resize(width, board.depth)} />
        </Field>
        <Field label="Depth">
          <NumberStepper value={board.depth} min={MIN_BOARD} max={MAX_BOARD} onChange={(depth) => resize(board.width, depth)} />
        </Field>
      </div>
      <p className="mt-4 text-sm text-soft">Add rows on one side, or cut them off.</p>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {EDGES.map(({ edge, label }) => {
          const size = edge === 'west' || edge === 'east' ? board.width : board.depth;
          return (
            <div key={edge} className="flex items-center justify-between gap-2 rounded-control bg-raised py-1 pr-1 pl-3">
              <span>{label}</span>
              <span className="flex">
                <Button size="sm" variant="ghost" className="nums" aria-label={`${label}: five rows less`} disabled={size - 5 < MIN_BOARD} onClick={() => grow(edge, -5)}>
                  −5
                </Button>
                <Button size="sm" variant="ghost" className="nums" aria-label={`${label}: one row less`} disabled={size <= MIN_BOARD} onClick={() => grow(edge, -1)}>
                  −1
                </Button>
                <Button size="sm" variant="ghost" className="nums" aria-label={`${label}: one row more`} disabled={size >= MAX_BOARD} onClick={() => grow(edge, 1)}>
                  +1
                </Button>
                <Button size="sm" variant="ghost" className="nums" aria-label={`${label}: five rows more`} disabled={size + 5 > MAX_BOARD} onClick={() => grow(edge, 5)}>
                  +5
                </Button>
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-soft">Cut off the corners. What lay there goes with them, and Undo brings it back.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => cut('round')}>
          Round board
        </Button>
        <Button size="sm" onClick={() => cut('cave')}>
          Ragged coast
        </Button>
      </div>
    </section>
  );
}
