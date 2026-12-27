import { Bookmark, History, MoreHorizontal, Pencil, Play, Trash2 } from 'lucide-react';
import { useMemo } from 'react';
import type { RollResult } from '@/core/dice';
import { useCollection } from '@/core/storage';
import type { RollType } from '@/rules/types';
import { ago, confirm, cx, EmptyState, IconButton, Menu, toast } from '@/ui';
import type { CollectionLook } from '../design/clean';
import type { DiceMacro } from '../design/types';
import type { DraftTools } from '../draft';
import { countsOf } from '../engine/pool';
import { forgetAll, macros, rollLog, type RollRecord } from '../history';
import { glyphColors, groupTypes } from './controls';
import { DieGlyph } from './DieGlyph';

/** Small drawings of the dice of a roll. */
function Pool({ type, look }: { type: RollType; look: CollectionLook }) {
  const dice = type.dice.flatMap((g) => Array.from({ length: Math.min(3, g.count) }, () => g));
  return (
    <span className="flex shrink-0 -space-x-1.5">
      {dice.slice(0, 4).map((g, i) => {
        const { fill, ink } = glyphColors(look, g.sides, g.role);
        return <DieGlyph key={i} sides={g.sides} text={g.sides === 100 ? '%' : g.sides} size={28} fill={fill} ink={ink} />;
      })}
    </span>
  );
}

/** Every kind of roll the game knows, by group. The chosen one explains itself. */
export function RollTypes({ types, tools, look }: { types: readonly RollType[]; tools: DraftTools; look: CollectionLook }) {
  const groups = useMemo(() => groupTypes(types), [types]);
  return (
    <div className="grid gap-5">
      {groups.map(([group, list]) => (
        <section key={group} className="grid gap-0.5">
          <h3 className="px-3 pb-1 text-sm font-semibold text-soft">{group}</h3>
          {list.map((type) => {
            const on = tools.draft.kind === type.id && !tools.draft.label;
            return (
              <button
                key={type.id}
                type="button"
                aria-pressed={on}
                onClick={() => tools.pick(type.id)}
                className={cx('rounded-control px-3 py-2 text-left transition-colors', on ? 'paper bg-panel' : 'hover:bg-raised')}
              >
                <span className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate font-medium">{type.label}</span>
                  <Pool type={type} look={look} />
                </span>
                {on && type.help && <span className="mt-1 block text-sm text-soft">{type.help}</span>}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

const describe = (m: DiceMacro) => [m.formula, m.advantage ? (m.advantage > 0 ? 'with advantage' : 'with disadvantage') : '', m.target ? `against ${m.target}` : ''].filter(Boolean).join(' ');

/** Rolls the player gave a name. One click rolls them. */
export function SavedRolls({ gameId, look, onRoll, onEdit }: { gameId: string; look: CollectionLook; onRoll: (macro: DiceMacro) => void; onEdit: (macro: DiceMacro) => void }) {
  const all = useCollection<DiceMacro>('dice.macros');
  const mine = useMemo(() => (all ?? []).filter((m) => m.gameId === gameId).sort((a, b) => a.order - b.order || a.createdAt - b.createdAt), [all, gameId]);
  if (!all) return null;
  if (!mine.length) {
    return (
      <EmptyState icon={Bookmark} title="No saved rolls" className="!border-0 !px-3">
        Put a roll together below and press Save. Your sword, your best spell, your sneak attack: one click each from then on.
      </EmptyState>
    );
  }
  const remove = (macro: DiceMacro) => {
    void macros.remove(macro.id);
    toast({ text: `${macro.name} removed`, action: { label: 'Undo', run: () => void macros.put(macro) } });
  };
  return (
    <ul className="grid gap-1.5">
      {mine.map((macro) => {
        const main = Object.keys(countsOf(macro.formula ?? '')).map((d) => Number(d.slice(1)) || 6);
        const sides = main.length ? Math.max(...main) : 20;
        const { fill, ink } = glyphColors(look, sides);
        return (
          <li key={macro.id} className="flex items-center gap-1 rounded-control bg-raised pr-1">
            <button type="button" onClick={() => onRoll(macro)} className="flex min-w-0 flex-1 items-center gap-3 rounded-control px-3 py-2 text-left hover:bg-line" data-tip="Roll">
              <DieGlyph sides={sides} text={sides} size={34} fill={fill} ink={ink} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{macro.name}</span>
                <span className="nums block truncate text-sm text-soft">{describe(macro)}</span>
              </span>
            </button>
            <Menu
              label={`More for ${macro.name}`}
              icon={MoreHorizontal}
              size="sm"
              items={[
                { label: 'Change', icon: Pencil, onSelect: () => onEdit(macro) },
                { label: 'Delete', icon: Trash2, onSelect: () => remove(macro) },
              ]}
            />
          </li>
        );
      })}
    </ul>
  );
}

const TONE: Record<RollResult['outcome']['tone'], string> = { triumph: 'text-good', good: 'text-good', hope: 'text-second-text', neutral: 'text-soft', bad: 'text-bad', fear: 'text-accent-text', disaster: 'text-bad' };

/** The last rolls of this device. */
export function RollHistory({ gameId, onReplay }: { gameId: string; onReplay: (result: RollResult) => void }) {
  const all = useCollection<RollRecord>('dice.log');
  const mine = useMemo(() => (all ?? []).filter((r) => r.gameId === gameId).sort((a, b) => b.result.at - a.result.at).slice(0, 60), [all, gameId]);
  if (!all) return null;
  if (!mine.length) {
    return (
      <EmptyState icon={History} title="Nothing rolled yet" className="!border-0 !px-3">
        Your last rolls show up here. A click throws the same dice again.
      </EmptyState>
    );
  }
  const clear = async () => {
    if (!(await confirm({ title: 'Empty the history?', body: 'Your last rolls of this game are removed from this device.', action: 'Empty the history', danger: true }))) return;
    const old = await forgetAll(gameId);
    toast({ text: 'History emptied', action: { label: 'Undo', run: () => old.forEach((r) => void rollLog.put(r)) } });
  };
  return (
    <div className="grid gap-2">
      <ol className="paper grid divide-y divide-line rounded-card bg-panel px-1">
        {mine.map(({ id, result }) => {
          const title = result.outcome.title.replace(new RegExp(`^${result.total}\\b\\s*`), '');
          return (
            <li key={id} className="group flex items-center gap-2 px-2 py-2">
              <span className="nums w-11 shrink-0 text-right text-2xl leading-none font-bold">{result.total}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{result.request.label ?? result.formula}</span>
                <span className="block truncate text-sm">
                  {title && <span className={cx('font-semibold', TONE[result.outcome.tone])}>{title}, </span>}
                  <span className="text-soft">{ago(result.at)}</span>
                </span>
              </span>
              <IconButton icon={Play} label="Throw the same dice again" size="sm" onClick={() => onReplay(result)} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" />
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={() => void clear()} className="justify-self-start rounded-control px-2 py-1 text-sm text-soft hover:text-ink">
        Empty the history
      </button>
    </div>
  );
}
