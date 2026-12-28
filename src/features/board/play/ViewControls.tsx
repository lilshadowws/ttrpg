import { Box, Clapperboard, Eye, Map as MapIcon, Maximize, Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePref } from '@/core/storage';
import { useShortcut } from '@/core/shortcuts';
import { QUALITY_PREF, type QualityChoice } from '@/three/quality';
import { IconButton, Menu } from '@/ui';
import type { BoardView, WallMode } from '../engine/view';
import { Float } from './parts';
import { setBoardUi, useBoardUi } from './ui';

const GRAPHICS: readonly { value: QualityChoice; label: string; hint: string }[] = [
  { value: 'auto', label: 'Graphics: automatic', hint: 'As beautiful as your graphics card does with ease' },
  { value: 'low', label: 'Graphics: light', hint: 'Cool and quiet, for a laptop on battery' },
  { value: 'high', label: 'Graphics: beautiful', hint: 'Soft shadows and light in the air' },
  { value: 'ultra', label: 'Graphics: everything', hint: 'For a strong graphics card' },
];

/** Zoom, the map view from above, and what is written on the board. Right edge, above the dice button. */
export function ViewControls({ view, gridColor }: { view: BoardView; gridColor?: string }) {
  const [flat, setFlat] = useState(false);
  const [grid, setGrid] = usePref<'soft' | 'strong' | 'off'>('board.grid', 'soft');
  const [walls, setWalls] = usePref<WallMode>('board.walls', 'auto');
  const [quality, setQuality] = usePref<QualityChoice>(QUALITY_PREF, 'auto');
  const { names, follow } = useBoardUi();

  useEffect(() => view.rig.setFlat(flat), [view, flat]);
  useEffect(() => view.setGrid(grid === 'off' ? 0 : grid === 'soft' ? 0.4 : 0.85, gridColor ?? '#ffffff'), [view, grid, gridColor]);
  useEffect(() => {
    view.wallStyle = walls;
  }, [view, walls]);

  useShortcut('f', 'Map from above', () => setFlat(!flat), { group: 'Board' });
  useShortcut('h', 'Show the whole board', () => view.rig.fit(), { group: 'Board' });
  useShortcut('g', 'Grid lines', () => setGrid(grid === 'off' ? 'soft' : grid === 'soft' ? 'strong' : 'off'), { group: 'Board' });
  useShortcut('l', 'Names over figures', () => setBoardUi({ names: names === 'all' ? 'some' : 'all' }), { group: 'Board' });
  useShortcut('c', 'Cinema: only the picture', () => setBoardUi({ cinema: true }), { group: 'Board' });

  return (
    <Float role="toolbar" aria-label="View" aria-orientation="vertical" className="absolute right-3 bottom-24 z-10 grid gap-0.5 p-1">
      <IconButton size="sm" icon={Plus} label="Closer" data-tip-place="left" onClick={() => view.rig.zoom(-0.35)} />
      <IconButton size="sm" icon={Minus} label="Farther" data-tip-place="left" onClick={() => view.rig.zoom(0.35)} />
      <IconButton size="sm" icon={Maximize} label="Whole board (H)" data-tip-place="left" onClick={() => view.rig.fit()} />
      <IconButton size="sm" icon={flat ? Box : MapIcon} label={flat ? 'Look from the side (F)' : 'Map from above (F)'} active={flat} data-tip-place="left" onClick={() => setFlat(!flat)} />
      <Menu
        label="What to show"
        icon={Eye}
        size="sm"
        items={[
          { label: 'All names', checked: names === 'all', onSelect: () => setBoardUi({ names: names === 'all' ? 'some' : 'all' }) },
          { label: 'No names', checked: names === 'none', onSelect: () => setBoardUi({ names: names === 'none' ? 'some' : 'none' }) },
          { label: 'Grid lines', checked: grid !== 'off', onSelect: () => setGrid(grid === 'off' ? 'soft' : 'off') },
          { label: 'Strong grid lines', checked: grid === 'strong', onSelect: () => setGrid(grid === 'strong' ? 'soft' : 'strong') },
          'line',
          { label: 'Walls sink when in the way', checked: walls === 'auto', onSelect: () => setWalls(walls === 'auto' ? 'full' : 'auto') },
          { label: 'Low walls everywhere', checked: walls === 'low', onSelect: () => setWalls(walls === 'low' ? 'auto' : 'low') },
          { label: 'Camera follows the turns', checked: follow, onSelect: () => setBoardUi({ follow: !follow }) },
          'line',
          ...GRAPHICS.map(({ value, label, hint }) => ({ label, hint, checked: quality === value, onSelect: () => setQuality(value) })),
          'line',
          { label: 'Cinema', icon: Clapperboard, hint: 'Only the picture, for a screenshot or a big moment', onSelect: () => setBoardUi({ cinema: true }) },
        ]}
      />
    </Float>
  );
}
