import { Ban, Flower2, Snowflake, Sparkles, Star, Waves, Wind } from 'lucide-react';
import { Button, cx, Segmented, Switch, Tabs, type IconType } from '@/ui';
import type { CollectionLook } from '../../design/clean';
import { mix } from '../../design/color';
import { FITTING, PALETTES } from '../../design/suggest';
import { FONTS, FRAMES, LANDINGS, MATERIALS, NUMERALS, PATTERNS, type DiceCollection, type DieDesign, type FaceMark, type FontId, type FrameId, type LandingId, type NumeralId } from '../../design/types';
import { cutsFor, type CutId } from '../../geometry/shapes';
import { facePrint } from '../../render/labels';
import { glyphColors } from '../controls';
import { DieGlyph } from '../DieGlyph';
import { MarkPicker } from './MarkPicker';
import { ColorWell, FontSample, MarkGlyph, Range, Section, Swatches, Tile } from './parts';
import { designOf, type Scope } from './scopes';
import type { Bench } from './useBench';

export type DieTab = 'body' | 'numbers' | 'faces' | 'shape' | 'effects';

const SAMPLES: Record<NumeralId, string> = { digits: '7', roman: 'VII', runes: 'ᚼ', pips: '⁙', words: 'Seven' };
const LANDING_ICONS: Record<LandingId, IconType> = { none: Ban, sparks: Sparkles, dust: Wind, ripple: Waves, frost: Snowflake, petals: Flower2, stars: Star };
const CUTS: Record<CutId, string> = { classic: 'Classic', crystal: 'Crystal', rhombic: 'Diamond', ball: 'Ball' };
const CLEAR = new Set(['resin', 'gem', 'glass', 'pearl']);

/** Which dice the changes are for. */
export function ScopePicker({ look, scopes, value, onChange }: { look: CollectionLook; scopes: readonly Scope[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Which dice" className="flex flex-wrap gap-1">
      <button type="button" role="radio" aria-checked={value === 'all'} onClick={() => onChange('all')} className={cx('h-12 rounded-control px-3 text-sm font-semibold', value === 'all' ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:text-ink')}>
        All dice
      </button>
      {scopes.map((s) => {
        const { fill, ink } = glyphColors(look, s.sides, s.role);
        const on = s.id === value;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={s.label}
            data-tip={look.slots[s.id] ? `${s.label}, with a look of its own` : `Only the ${s.label}`}
            onClick={() => onChange(s.id)}
            className={cx('relative grid size-12 place-items-center rounded-control', on ? 'bg-accent' : 'hover:bg-raised')}
          >
            <DieGlyph sides={s.sides} text={s.role === 'tens' ? '00' : s.sides === 100 ? '%' : s.sides} size={36} fill={fill} ink={ink} />
            {look.slots[s.id] && <span className="absolute top-0.5 right-0.5 size-2.5 rounded-full bg-second" />}
          </button>
        );
      })}
    </div>
  );
}

export function DieControls({ bench, scope, tab, onTab, face, onFace }: { bench: Bench<DiceCollection>; scope: Scope | null; tab: DieTab; onTab: (tab: DieTab) => void; face: { die: number; value: number }; onFace: (face: { die: number; value: number }) => void }) {
  const { doc } = bench;
  const design = designOf(doc, scope);
  /** Writes a change where it belongs: into the set, or into the one die that is chosen. */
  const set = (part: Partial<DieDesign>, tag = Object.keys(part).join()) =>
    bench.change((old) => {
      if (!scope) return { ...old, design: { ...old.design, ...part } };
      // Hope, Fear and their like start from the look they have now, which differs from the rest already.
      const start = old.slots[scope.id] ?? (scope.role && scope.role !== 'tens' ? designOf(old, scope) : {});
      return { ...old, slots: { ...old.slots, [scope.id]: { ...start, ...part } } };
    }, `${scope?.id ?? 'all'}${tag}`);
  const color = (i: 0 | 1 | 2) => (hex: string) => set({ colors: design.colors.map((c, k) => (k === i ? hex : c)) as DieDesign['colors'] }, `color${i}`);

  return (
    <div className="grid gap-5">
      <Tabs<DieTab>
        compact
        label="What to change"
        value={tab}
        onChange={onTab}
        tabs={[
          { value: 'body', label: 'Body' },
          { value: 'numbers', label: 'Numbers' },
          { value: 'faces', label: 'Faces' },
          { value: 'shape', label: 'Shape' },
          { value: 'effects', label: 'Effects' },
        ]}
      />

      {tab === 'body' && (
        <>
          <Section title="Colours">
            <div className="grid grid-cols-3 gap-2">
              <ColorWell label="Main" value={design.colors[0]} onChange={color(0)} />
              <ColorWell label="Second" value={design.colors[1]} onChange={color(1)} />
              <ColorWell label="Accent" value={design.colors[2]} onChange={color(2)} />
            </div>
            <div className="grid grid-cols-10 gap-1.5">
              {PALETTES.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  aria-label={`${p.name} colours`}
                  data-tip={p.name}
                  onClick={() => set({ colors: p.colors, ink: p.ink, frameColor: p.colors[2] }, 'palette')}
                  className="aspect-square rounded-full border-2 border-ink/20 transition-transform hover:scale-115"
                  style={{ background: `conic-gradient(from 200deg, ${p.colors[0]} 0 45%, ${p.colors[1]} 45% 80%, ${p.colors[2]} 80%)` }}
                />
              ))}
            </div>
          </Section>
          <Section title="Material">
            <Swatches
              label="Material"
              sheet="dice"
              options={MATERIALS}
              value={design.material}
              onChange={(material) =>
                set({
                  material,
                  // Clear stones are clear from the start, and wood without grain looks like plastic.
                  ...((material === 'gem' || material === 'glass') && design.clarity < 0.5 ? { clarity: 0.8 } : {}),
                  ...(FITTING[material].includes(design.pattern) ? {} : { pattern: FITTING[material][0] }),
                })
              }
            />
          </Section>
          <Section title="Pattern">
            <Swatches label="Pattern" sheet="dice" first={8} options={PATTERNS} value={design.pattern} onChange={(pattern) => set({ pattern })} />
          </Section>
          <Section title="Finish">
            <Range label="Pattern" low="Fine" high="Large" value={design.patternSize} onChange={(patternSize) => set({ patternSize })} />
            {CLEAR.has(design.material) && <Range label="Clear" low="Solid" high="See-through" value={design.clarity} onChange={(clarity) => set({ clarity })} />}
            <Range label="Shine" low="Matte" high="Polished" value={design.polish} onChange={(polish) => set({ polish })} />
            <Range label="Glow" low="None" high="Bright" value={design.glow} onChange={(glow) => set({ glow })} />
          </Section>
        </>
      )}

      {tab === 'numbers' && (
        <>
          <Section title="Lettering">
            <div role="radiogroup" aria-label="Lettering" className="grid grid-cols-4 gap-x-1.5 gap-y-2">
              {(Object.keys(FONTS) as FontId[]).map((font) => (
                <Tile key={font} on={design.font === font} label={FONTS[font]} onClick={() => set({ font })} className="h-13">
                  <FontSample font={font} className={cx('leading-none', font === 'pixel' ? 'text-lg' : 'text-2xl')}>
                    20
                  </FontSample>
                </Tile>
              ))}
            </div>
          </Section>
          <Section title="Written as">
            <div role="radiogroup" aria-label="Written as" className="grid grid-cols-5 gap-1.5">
              {(Object.keys(NUMERALS) as NumeralId[]).map((id) => (
                <Tile key={id} on={design.numerals === id} label={id === 'roman' ? 'Roman' : NUMERALS[id]} onClick={() => set({ numerals: id })} className="h-12">
                  <span className={cx('font-semibold', id === 'words' ? 'text-sm' : 'text-xl')}>{SAMPLES[id]}</span>
                </Tile>
              ))}
            </div>
          </Section>
          <Section title="Ink">
            <div className="grid grid-cols-[5rem_1fr] items-start gap-3">
              <ColorWell label="Colour" value={design.ink} onChange={(ink) => set({ ink })} />
              <Segmented
                full
                label="Ink"
                value={design.inkStyle}
                onChange={(inkStyle) => set({ inkStyle })}
                options={[
                  { value: 'paint', label: 'Paint' },
                  { value: 'metal', label: 'Metal' },
                  { value: 'glow', label: 'Glow' },
                ]}
              />
            </div>
            <Range label="Depth" low="Printed" high="Carved" value={design.inkDepth} onChange={(inkDepth) => set({ inkDepth })} />
            <Range label="Size" low="Small" high="Large" min={0.6} max={1.3} value={design.printSize} onChange={(printSize) => set({ printSize })} />
            <Switch label="Outline" checked={design.outline !== null} onChange={(on) => set({ outline: on ? mix(design.colors[0], '#000000', 0.6) : null })} />
            {design.outline && <ColorWell label="Colour of the outline" value={design.outline} onChange={(outline) => set({ outline })} />}
          </Section>
          <Section title="Frame">
            <div role="radiogroup" aria-label="Frame" className="grid grid-cols-5 gap-1.5">
              {(Object.keys(FRAMES) as FrameId[]).map((id) => (
                <Tile key={id} on={design.frame === id} label={id === 'double' ? 'Double' : FRAMES[id]} onClick={() => set({ frame: id })} className="h-13">
                  <FrameSample frame={id} color={design.frameColor} />
                </Tile>
              ))}
            </div>
            {design.frame !== 'none' && <ColorWell label="Colour of the frame" value={design.frameColor} onChange={(frameColor) => set({ frameColor })} />}
          </Section>
        </>
      )}

      {tab === 'faces' && <Faces design={design} scope={scope} face={face} onFace={onFace} onChange={(faces) => set({ faces }, `faces${face.value}`)} />}

      {tab === 'shape' && (
        <>
          <Section title="Body">
            <Range label="Edges" low="Sharp" high="Round" value={design.edge} onChange={(edge) => set({ edge })} />
            <Range label="Size" low="Small" high="Large" min={0.8} max={1.25} value={design.size} onChange={(size) => set({ size })} />
          </Section>
          <Section title="Cut">
            <Cuts bench={bench} scope={scope} />
          </Section>
          <Section title="Metal edges">
            <Switch label="Metal along the edges" checked={design.trim !== null} onChange={(on) => set({ trim: on ? '#d8b25a' : null })} />
            {design.trim && (
              <div className="grid grid-cols-4 gap-2">
                <ColorWell label="Colour" value={design.trim} onChange={(trim) => set({ trim })} />
                {([['Gold', '#d8b25a'], ['Silver', '#c4c9d0'], ['Copper', '#c77a3a']] as const).map(([name, hex]) => (
                  <button key={name} type="button" onClick={() => set({ trim: hex })} className="group grid gap-1 text-sm text-soft hover:text-ink">
                    <span className="block h-11 rounded-control border-2 border-ink/25 transition-transform group-hover:scale-[1.03]" style={{ background: `linear-gradient(135deg, ${mix(hex, '#ffffff', 0.5)}, ${hex} 45%, ${mix(hex, '#000000', 0.35)})` }} />
                    {name}
                  </button>
                ))}
              </div>
            )}
          </Section>
        </>
      )}

      {tab === 'effects' && (
        <>
          <Section title="When it lands">
            <div role="radiogroup" aria-label="When it lands" className="grid grid-cols-4 gap-x-1.5 gap-y-2">
              {(Object.keys(LANDINGS) as LandingId[]).map((id) => {
                const Icon = LANDING_ICONS[id];
                return (
                  <Tile key={id} on={design.landing === id} label={id === 'ripple' ? 'Ripple' : LANDINGS[id]} onClick={() => set({ landing: id })} className="h-13">
                    <Icon size={22} />
                  </Tile>
                );
              })}
            </div>
          </Section>
          <Section title="In the air">
            <Switch label="Leaves a trail of light" checked={design.trail} onChange={(trail) => set({ trail })} />
          </Section>
          <p className="text-sm text-soft">Press Throw under the tray to see it.</p>
        </>
      )}

      {scope && doc.slots[scope.id] && (
        <Button
          size="sm"
          onClick={() =>
            bench.change((old) => {
              const { [scope.id]: _, ...slots } = old.slots;
              return { ...old, slots };
            })
          }
        >
          Make it like the others again
        </Button>
      )}
    </div>
  );
}

function FrameSample({ frame, color }: { frame: FrameId; color: string }) {
  const tri = (k: number) => [[0, -17], [16, 11], [-16, 11]].map(([x, y]) => `${20 + x * k},${22 + y * k}`).join(' ');
  return (
    <svg viewBox="0 0 40 40" width={38} height={38} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" aria-hidden>
      {frame === 'none' && <path d="M12 28 28 12" stroke="currentColor" opacity={0.5} />}
      {(frame === 'line' || frame === 'double') && <polygon points={tri(0.95)} />}
      {frame === 'double' && <polygon points={tri(0.62)} strokeWidth={1.5} />}
      {frame === 'corners' && <path d="M15.5 13.5 20 5.8l4.500 7.700M6.500 27.500 4.800 32h7.700M33.500 27.500 35.200 32h-7.700" />}
      {frame === 'inlay' && <polygon points={tri(1)} fill={color} fillOpacity={0.45} strokeWidth={1} />}
    </svg>
  );
}

function Cuts({ bench, scope }: { bench: Bench<DiceCollection>; scope: Scope | null }) {
  const { doc } = bench;
  const sizes = (scope ? [scope.sides] : [4, 6, 8, 10, 12]).filter((s) => cutsFor(s).length > 1);
  const cut = (sides: number, value: CutId) =>
    bench.change((old) => {
      const { [String(sides)]: _, ...rest } = old.cuts;
      return { ...old, cuts: value === 'classic' ? rest : { ...rest, [String(sides)]: value } };
    });
  return (
    <div className="grid gap-2">
      {sizes.map((sides) => (
        <div key={sides} className="grid grid-cols-[2.5rem_1fr] items-center gap-2">
          <span className="nums font-semibold">d{sides}</span>
          <Segmented full size="sm" label={`Cut of the d${sides}`} value={doc.cuts[String(sides)] ?? 'classic'} onChange={(value) => cut(sides, value)} options={cutsFor(sides).map((value) => ({ value, label: CUTS[value] }))} />
        </div>
      ))}
      {!scope && (
        <div className="grid grid-cols-[2.5rem_1fr] items-center gap-2">
          <span className="nums font-semibold">d100</span>
          <Segmented
            full
            size="sm"
            label="How a d100 is thrown"
            value={doc.percentile}
            onChange={(percentile) => bench.change((old) => ({ ...old, percentile }))}
            options={[
              { value: 'pair', label: 'Two d10' },
              { value: 'ball', label: 'One ball' },
            ]}
          />
        </div>
      )}
      {!sizes.length && scope && <p className="text-sm text-soft">The {scope.label} has only one cut.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------- faces */

function Faces({ design, scope, face, onFace, onChange }: { design: DieDesign; scope: Scope | null; face: { die: number; value: number }; onFace: (face: { die: number; value: number }) => void; onChange: (faces: DieDesign['faces']) => void }) {
  const die = scope ? scope.sides : face.die;
  const write = (key: string, name: string, mark: FaceMark | null) => {
    const { [name]: _, ...rest } = design.faces[key] ?? {};
    const marks = mark ? { ...rest, [name]: mark } : rest;
    const { [key]: __, ...others } = design.faces;
    onChange(Object.keys(marks).length ? { ...others, [key]: marks } : others);
  };
  const tens = scope?.role === 'tens';
  return (
    <>
      {!scope && (
        <Section title="On every die">
          {(
            [
              ['max', 'Highest number'],
              ['min', 'Lowest number'],
            ] as const
          ).map(([name, label]) => {
            const mark = design.faces.any?.[name] ?? null;
            return (
              <div key={name} className="flex items-center justify-between gap-3">
                <span>{label}</span>
                <MarkPicker value={mark} none="Back to the number" label={label} onChange={(next) => write('any', name, next)}>
                  <span className="grid h-11 min-w-20 place-items-center rounded-control bg-raised px-3 hover:bg-line">{mark ? <MarkGlyph mark={mark} /> : <span className="text-soft">Number</span>}</span>
                </MarkPicker>
              </div>
            );
          })}
        </Section>
      )}
      <Section title={scope ? `Faces of the ${scope.label}` : 'On one die'}>
        {!scope && (
          <Segmented full size="sm" label="Which die" value={String(die)} onChange={(d) => onFace({ die: Number(d), value: Number(d) })} options={[4, 6, 8, 10, 12, 20].map((d) => ({ value: String(d), label: `d${d}` }))} />
        )}
        {tens ? (
          <p className="text-sm text-soft">The tens die always shows 00 to 90.</p>
        ) : die > 20 ? (
          <p className="text-sm text-soft">There is no room for pictures on this one.</p>
        ) : (
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: die }, (_, i) => i + 1).map((value) => {
              const mark = design.faces[String(die)]?.[String(value)] ?? null;
              const general = value === die ? design.faces.any?.max : value === 1 ? design.faces.any?.min : undefined;
              const print = facePrint(value, { sides: die, kind: 'number', design: { ...design, faces: {} } });
              return (
                <MarkPicker key={value} value={mark} none="Back to the number" label={`Face ${value}`} onChange={(next) => write(String(die), String(value), next)}>
                  <span
                    onPointerDown={() => onFace({ die, value })}
                    onFocus={() => onFace({ die, value })}
                    className={cx('grid aspect-square place-items-center overflow-hidden rounded-control transition-colors', face.value === value && face.die === die ? 'bg-accent text-accent-ink' : 'bg-raised hover:bg-line', !mark && !general && 'text-soft')}
                  >
                    {mark ?? general ? <MarkGlyph mark={(mark ?? general)!} /> : <span className={cx('nums font-semibold', print.kind === 'text' && print.text.length > 4 ? 'text-sm' : 'text-lg')}>{print.kind === 'text' || print.kind === 'runes' ? print.text : value}</span>}
                  </span>
                </MarkPicker>
              );
            })}
          </div>
        )}
        <p className="text-sm text-soft">Click a face to put a picture, a word or an own image on it. The number still counts.</p>
      </Section>
    </>
  );
}
