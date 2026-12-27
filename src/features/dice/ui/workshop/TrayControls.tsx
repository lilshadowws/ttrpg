import { useMemo } from 'react';
import { cx, Segmented, Switch, Tabs } from '@/ui';
import { mix } from '../../design/color';
import { trayOutline } from '../../design/trayShapes';
import { FLOOR_COLORS, RIM_COLORS } from '../../design/suggest';
import { AIRS, FLOORS, MOODS, ORNAMENTS, RIMS, TRAY_SHAPES, type AirId, type DiceTray, type FaceMark, type MoodId, type OrnamentId, type TrayDesign, type TrayShapeId } from '../../design/types';
import { MarkPicker } from './MarkPicker';
import { ColorWell, MarkGlyph, Range, Section, Swatches, Tile } from './parts';
import type { Bench } from './useBench';

export type TrayTab = 'shape' | 'floor' | 'picture' | 'rim' | 'light';

/** The light of each mood as a small sky. */
const SKIES: Record<MoodId, [string, string]> = {
  hearth: ['#2a0f04', '#ffb060'],
  daylight: ['#8fc0ea', '#fff4d6'],
  moon: ['#0a1433', '#a9c4ff'],
  twilight: ['#3b2a55', '#ffb08a'],
  arcane: ['#1b0b38', '#c08bff'],
  forest: ['#16301a', '#d9e89a'],
  inferno: ['#2a0704', '#ff7a3a'],
  frost: ['#7fb2d6', '#ffffff'],
};

/** Colours that suit an ornament when it is put on. */
const ORNAMENT_COLORS: Partial<Record<OrnamentId, string>> = { candles: '#ffb24a', rope: '#d9c08a', gems: '#d8344f', runes: '#7fb4ff', crystals: '#a77bff' };

export function TrayControls({ bench, tab, onTab }: { bench: Bench<DiceTray>; tab: TrayTab; onTab: (tab: TrayTab) => void }) {
  const { design } = bench.doc;
  const set = (part: Partial<TrayDesign>, tag = Object.keys(part).join()) => bench.change((old) => ({ ...old, design: { ...old.design, ...part } }), tag);
  const emblem: FaceMark | null = design.emblem.kind === 'none' ? null : design.emblem;
  return (
    <div className="grid gap-5">
      <Tabs<TrayTab>
        compact
        label="What to change"
        value={tab}
        onChange={onTab}
        tabs={[
          { value: 'shape', label: 'Shape' },
          { value: 'floor', label: 'Floor' },
          { value: 'picture', label: 'Picture' },
          { value: 'rim', label: 'Rim' },
          { value: 'light', label: 'Light' },
        ]}
      />

      {tab === 'shape' && (
        <>
          <Section title="Outline">
            <div role="radiogroup" aria-label="Outline" className="grid grid-cols-4 gap-x-1.5 gap-y-2">
              {(Object.keys(TRAY_SHAPES) as TrayShapeId[]).map((shape) => (
                <Tile key={shape} on={design.shape === shape} label={TRAY_SHAPES[shape]} onClick={() => set({ shape })} className="aspect-square">
                  <OutlineDrawing shape={shape} floor={design.floorColor} rim={design.rimColor} />
                </Tile>
              ))}
            </div>
          </Section>
          <Section title="Measures">
            <Range label="Size" low="Small" high="Large" min={0.8} max={1.4} value={design.size} onChange={(size) => set({ size })} />
            <Range label="Rim height" low="Low" high="High" value={design.rimHeight} onChange={(rimHeight) => set({ rimHeight })} />
            <Range label="Rim width" low="Slim" high="Wide" value={design.rimWidth} onChange={(rimWidth) => set({ rimWidth })} />
            <Range label="Dice are" low="Calm" high="Lively" value={design.bounce} onChange={(bounce) => set({ bounce })} />
          </Section>
        </>
      )}

      {tab === 'floor' && (
        <>
          <Section title="Floor">
            <Swatches label="Floor" sheet="tray" options={FLOORS} value={design.floor} onChange={(floor) => set({ floor, floorColor: FLOOR_COLORS[floor][0], floorAccent: FLOOR_COLORS[floor][1] })} />
          </Section>
          <Section title="Colours">
            <div className="grid grid-cols-2 gap-2">
              <ColorWell label="Main" value={design.floorColor} onChange={(floorColor) => set({ floorColor })} />
              <ColorWell label={design.floor === 'lava' ? 'Glow' : 'Second'} value={design.floorAccent} onChange={(floorAccent) => set({ floorAccent })} />
            </div>
            <Range label="Shine" low="Dull" high="Mirror" value={design.shine} onChange={(shine) => set({ shine })} />
          </Section>
        </>
      )}

      {tab === 'picture' && (
        <>
          <Section title="In the middle">
            <div className="flex items-center gap-3">
              <MarkPicker value={emblem} none="No picture" label="Picture in the middle" longText={40} onChange={(mark) => set({ emblem: mark ?? { kind: 'none' } }, 'emblem')}>
                <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-control bg-raised hover:bg-line" style={{ color: design.emblemColor }}>
                  {emblem ? <MarkGlyph mark={emblem} size={54} /> : <span className="text-sm text-soft">None</span>}
                </span>
              </MarkPicker>
              <p className="text-sm text-soft">Click to choose a picture, a word or an own image.</p>
            </div>
          </Section>
          <Section title="Around it">
            <Segmented
              full
              size="sm"
              label="Around it"
              value={design.emblemRing}
              onChange={(emblemRing) => set({ emblemRing })}
              options={[
                { value: 'none', label: 'Nothing' },
                { value: 'line', label: 'Line' },
                { value: 'runes', label: 'Runes' },
                { value: 'rays', label: 'Rays' },
              ]}
            />
          </Section>
          {(emblem !== null || design.emblemRing !== 'none') && (
            <Section title="Made of">
              <Segmented
                full
                size="sm"
                label="Made of"
                value={design.emblemStyle}
                onChange={(emblemStyle) => set({ emblemStyle })}
                options={[
                  { value: 'print', label: 'Paint' },
                  { value: 'gold', label: 'Metal' },
                  { value: 'glow', label: 'Light' },
                  { value: 'stitch', label: 'Thread' },
                ]}
              />
              <div className="grid grid-cols-[5rem_1fr] items-center gap-3">
                <ColorWell label="Colour" value={design.emblemColor} onChange={(emblemColor) => set({ emblemColor })} />
                <Range label="Size" low="Small" high="Large" min={0.3} max={1} value={design.emblemSize} onChange={(emblemSize) => set({ emblemSize })} />
              </div>
            </Section>
          )}
        </>
      )}

      {tab === 'rim' && (
        <>
          <Section title="Rim">
            <Swatches label="Rim" sheet="tray" first={15} options={RIMS} value={design.rim} onChange={(rim) => set({ rim, rimColor: RIM_COLORS[rim] })} />
            <ColorWell label="Colour of the rim" value={design.rimColor} onChange={(rimColor) => set({ rimColor })} />
          </Section>
          <Section title="Metal line">
            <Switch label="A line of metal in the rim" checked={design.trim !== null} onChange={(on) => set({ trim: on ? '#e2b04a' : null })} />
            {design.trim && <ColorWell label="Colour of the line" value={design.trim} onChange={(trim) => set({ trim })} />}
          </Section>
          <Section title="Ornament">
            <div role="radiogroup" aria-label="Ornament" className="grid grid-cols-2 gap-1.5">
              {(Object.keys(ORNAMENTS) as OrnamentId[]).map((ornament) => (
                <button
                  key={ornament}
                  type="button"
                  role="radio"
                  aria-checked={design.ornament === ornament}
                  onClick={() => set({ ornament, ornamentColor: ORNAMENT_COLORS[ornament] ?? design.trim ?? '#e2b04a' })}
                  className={cx('h-10 rounded-control px-3 text-left text-sm font-medium transition-colors', design.ornament === ornament ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:text-ink')}
                >
                  {ORNAMENTS[ornament]}
                </button>
              ))}
            </div>
            {design.ornament !== 'none' && <ColorWell label={design.ornament === 'candles' ? 'Colour of the flames' : 'Colour of the ornament'} value={design.ornamentColor} onChange={(ornamentColor) => set({ ornamentColor })} />}
          </Section>
        </>
      )}

      {tab === 'light' && (
        <>
          <Section title="Light">
            <div role="radiogroup" aria-label="Light" className="grid grid-cols-4 gap-x-1.5 gap-y-2">
              {(Object.keys(MOODS) as MoodId[]).map((id) => (
                <Tile key={id} on={design.mood === id} label={id === 'hearth' ? 'Hearth' : id === 'forest' ? 'Forest' : MOODS[id]} onClick={() => set({ mood: id })}>
                  <span className="block aspect-square w-full" style={{ background: `radial-gradient(circle at 68% 26%, ${SKIES[id][1]}, ${mix(SKIES[id][1], SKIES[id][0], 0.55)} 34%, ${SKIES[id][0]} 82%)` }} />
                </Tile>
              ))}
            </div>
            <Range label="Light shafts" low="None" high="Strong" value={design.shafts} onChange={(shafts) => set({ shafts })} />
          </Section>
          <Section title="In the air">
            <div role="radiogroup" aria-label="In the air" className="grid grid-cols-2 gap-1.5">
              {(Object.keys(AIRS) as AirId[]).map((air) => (
                <button key={air} type="button" role="radio" aria-checked={design.air === air} onClick={() => set({ air })} className={cx('h-10 rounded-control px-3 text-left text-sm font-medium transition-colors', design.air === air ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:text-ink')}>
                  {AIRS[air]}
                </button>
              ))}
            </div>
          </Section>
        </>
      )}
    </div>
  );
}

function OutlineDrawing({ shape, floor, rim }: { shape: TrayShapeId; floor: string; rim: string }) {
  const path = useMemo(() => {
    const points = trayOutline(shape, 1, true);
    const reach = Math.max(...points.flat().map(Math.abs));
    return `M${points.map(([x, z]) => `${((x / reach) * 16 + 20).toFixed(1)} ${((z / reach) * 16 + 20).toFixed(1)}`).join('L')}Z`;
  }, [shape]);
  return (
    <svg viewBox="0 0 40 40" className="size-[78%]" aria-hidden>
      <path d={path} fill={floor} stroke={rim} strokeWidth={3.4} strokeLinejoin="round" />
      <path d={path} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.6} transform="translate(-1.9 -1.9) scale(1.095)" />
    </svg>
  );
}
