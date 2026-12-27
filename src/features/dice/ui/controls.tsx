import { Minus, X } from 'lucide-react';
import { useMemo, type MouseEvent } from 'react';
import type { RollType } from '@/rules/types';
import { cx, NumberStepper, Segmented, Select, TextInput } from '@/ui';
import { formulaProblem } from '../engine/notation';
import { countsOf } from '../engine/pool';
import type { CollectionLook } from '../design/clean';
import { brightness, contrast, mix } from '../design/color';
import { designFor } from '../design/collection';
import type { DraftTools } from '../draft';
import { DieGlyph } from './DieGlyph';

const sidesOf = (die: string) => (die === 'd%' ? 100 : die === 'dF' ? 3 : Number(die.slice(1)));
const nameOf = (die: string) => (die === 'dF' ? 'Fate die' : die === 'd100' ? 'd100, two ten-sided dice' : die === 'd2' ? 'd2, a coin' : die);

/** The colours of a die of the chosen set, for buttons and lists. */
export function glyphColors(look: CollectionLook, sides: number, role?: string): { fill: string; ink: string } {
  const design = designFor(look, sides, role);
  const fill = mix(design.colors[0], design.colors[1], 0.35);
  return { fill, ink: contrast(design.ink, fill) >= 3 ? design.ink : brightness(fill) > 0.35 ? '#16110d' : '#ffffff' };
}

/** One button for each die. A click adds one, the small minus or a right click takes one away. */
export function DiceButtons({ tools, look, dice, size = 46, className }: { tools: DraftTools; look: CollectionLook; dice: readonly string[]; size?: number; className?: string }) {
  const counts = useMemo(() => countsOf(tools.draft.formula), [tools.draft.formula]);
  return (
    <div className={cx('flex flex-wrap items-center gap-1', className)} role="group" aria-label="Dice">
      {dice.map((die) => {
        const count = counts[die] ?? 0;
        const { fill, ink } = glyphColors(look, sidesOf(die));
        const less = (event: MouseEvent) => {
          event.preventDefault();
          event.stopPropagation();
          tools.addDie(die, -1);
        };
        return (
          <span key={die} className="group relative">
            <button
              type="button"
              aria-label={`Add a ${nameOf(die)}${count ? `, ${count} so far` : ''}`}
              data-tip={`Add a ${nameOf(die)}`}
              onClick={() => tools.addDie(die, 1)}
              onContextMenu={less}
              className={cx('grid justify-items-center rounded-control p-1.5 transition-[background-color,translate] duration-150 hover:-translate-y-0.5 hover:bg-raised active:translate-y-0', count > 0 && 'bg-raised')}
            >
              <DieGlyph sides={sidesOf(die)} text={die === 'dF' ? '±' : die === 'd100' || die === 'd%' ? '%' : sidesOf(die)} size={size} fill={fill} ink={ink} />
            </button>
            {count > 0 && (
              <>
                <span className="nums pointer-events-none absolute -top-1 -right-0.5 grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1 text-sm font-bold text-accent-ink">{count}</span>
                <button
                  type="button"
                  aria-label={`One ${nameOf(die)} less`}
                  onClick={less}
                  className="absolute -right-0.5 -bottom-1 grid size-6 place-items-center rounded-full bg-panel text-soft opacity-0 shadow-card transition-opacity group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"
                >
                  <Minus size={14} strokeWidth={3} />
                </button>
              </>
            )}
          </span>
        );
      })}
    </div>
  );
}

/** The formula itself, for those who like to type. */
export function FormulaInput({ tools, onEnter, className }: { tools: DraftTools; onEnter: () => void; className?: string }) {
  const { draft } = tools;
  const problem = draft.formula.trim() ? formulaProblem(draft.formula) : null;
  return (
    <div className={cx('relative', className)}>
      <TextInput
        aria-label="Dice formula"
        aria-invalid={problem !== null}
        placeholder="2d6 + 3"
        spellCheck={false}
        autoComplete="off"
        value={draft.formula}
        onChange={(event) => tools.change({ formula: event.target.value, label: undefined })}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onEnter();
        }}
        className="nums pr-10 font-medium"
      />
      {draft.formula && (
        <button type="button" aria-label="Start with an empty tray" data-tip="Start with an empty tray" onClick={tools.clear} className="absolute top-0 right-0 grid h-11 w-10 place-items-center rounded-control text-soft hover:text-ink">
          <X size={17} />
        </button>
      )}
      {problem && <p className="paper absolute top-full left-0 z-10 mt-1 max-w-full rounded-control bg-bad-soft px-3 py-1 text-sm text-bad shadow-card">{problem}</p>}
    </div>
  );
}

/** Advantage or disadvantage, in the words of the game. */
export function EdgeControl({ tools, size = 'md' }: { tools: DraftTools; size?: 'sm' | 'md' }) {
  const { draft, type } = tools;
  if (type?.edge === 'none' && type.dice.length > 0) return null;
  const value = draft.edge > 0 ? 'more' : draft.edge < 0 ? 'less' : 'none';
  return (
    <Segmented
      size={size}
      label="Advantage"
      value={value}
      onChange={(next) => tools.change({ edge: next === 'more' ? 1 : next === 'less' ? -1 : 0 })}
      options={[
        { value: 'less', label: 'Disadvantage' },
        { value: 'none', label: 'Normal' },
        { value: 'more', label: 'Advantage' },
      ]}
    />
  );
}

/** The number to beat, with the ladder of the game where it has one. */
export function TargetControl({ tools, className }: { tools: DraftTools; className?: string }) {
  const { draft, type } = tools;
  const word = type?.targetLabel ?? 'Target';
  const ladder = type?.targets ?? [];
  if (type && type.compare === 'none' && type.dice.length > 0) return null;
  const set = (target: number | null) => tools.change({ target });
  return (
    <div className={cx('flex items-center gap-2', className)}>
      {ladder.length > 0 ? (
        <span className="w-44 shrink-0">
        <Select
          aria-label={word}
          value={draft.target === null ? 'open' : ladder.some((t) => t.value === draft.target) ? String(draft.target) : 'own'}
          onChange={(value) => set(value === 'open' ? null : value === 'own' ? (draft.target ?? 12) : Number(value))}
          options={[
            { value: 'open', label: `${word} not set` },
            ...ladder.map((t) => ({ value: String(t.value), label: `${t.label} (${t.value})` })),
            { value: 'own', label: 'Other number' },
          ]}
        />
        </span>
      ) : (
        <button type="button" onClick={() => set(draft.target === null ? 12 : null)} aria-pressed={draft.target !== null} className={cx('h-11 rounded-control px-3.5 font-medium transition-colors', draft.target === null ? 'bg-raised text-soft hover:text-ink' : 'bg-accent-soft text-accent-text')}>
          {word}
        </button>
      )}
      {draft.target !== null && (ladder.length === 0 || !ladder.some((t) => t.value === draft.target)) && <NumberStepper compact label={word} value={draft.target} min={1} max={60} onChange={set} />}
    </div>
  );
}

/** The dice a game uses most, in order of size. */
export function diceFor(dice: readonly string[]): string[] {
  const names = dice.map((d) => (d === 'fate' ? 'dF' : d));
  const usual = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'];
  const extra = names.filter((d) => !usual.includes(d) && /^d(\d+|F)$/.test(d));
  return [...extra, ...usual].sort((a, b) => sidesOf(a) - sidesOf(b));
}

export const groupTypes = (types: readonly RollType[]): [string, RollType[]][] => {
  const groups = new Map<string, RollType[]>();
  for (const type of types) groups.set(type.group, [...(groups.get(type.group) ?? []), type]);
  return [...groups];
};
