import { Dices, Drama, HeartPlus, Minus, Plus, Shield, Skull, Swords, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Ruleset } from '@/rules/types';
import { Button, Checkbox, cx, IconButton, Notice, NumberStepper, Segmented, Select } from '@/ui';
import { armorLeft, healthVital } from '../encounter/health';
import { valuesOf } from '../encounter/people';
import { allowed } from '@/core/session';
import { boardProfile } from '../model/games';
import { amountOf, applyHarm, previewOf, rollHarm, rollSaves, setShare, toggleRow } from './combat';
import { ConditionDialog } from './Conditions';
import { director } from './director';
import { useBoard, type Now } from './now';
import { Sheet } from './parts';
import { changeResolve, setBoardUi, useBoardUi, type HitRow, type Resolve, type Save, type Share } from './ui';

const SHARES: { value: Share; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'half', label: 'Half' },
  { value: 'full', label: 'Full' },
  { value: 'double', label: 'Double' },
];

/** Every kind of harm the creatures and gear of a game know, for the picker. */
function kindsOf(ruleset: Ruleset): string[] {
  const kinds = new Set<string>();
  for (const entity of ruleset.entities) for (const action of entity.actions) for (const spec of action.damage ?? []) if (spec.damageType) kinds.add(spec.damageType.replace(/^direct /, ''));
  return [...kinds].filter((kind) => !kind.includes(' or ')).sort();
}

/** Who takes how much: roll it, share it out with one click each, apply it to everybody at once. */
export function HarmCard({ ruleset }: { ruleset: Ruleset }) {
  const at = useBoard();
  const resolve = useBoardUi((ui) => ui.resolve);
  if (!at || !resolve) return null;
  return <Card key={resolve.id} at={at} resolve={resolve} ruleset={ruleset} />;
}

function Card({ at, resolve, ruleset }: { at: Now; resolve: Resolve; ruleset: Ruleset }) {
  const profile = boardProfile(at.session.gameId);
  const kinds = useMemo(() => kindsOf(ruleset), [ruleset]);
  const heals = resolve.kind === 'heal';
  const amount = amountOf(resolve);
  const rows = resolve.rows.filter((row) => at.scene.tokens[row.id]);
  // Only a save, no harm: who fails gets a condition, or whatever the spell says.
  const harmless = resolve.parts.length === 0;
  const failed = rows.filter((row) => row.saved === false).map((row) => row.id);
  const [conditions, setConditions] = useState(false);
  const waiting = resolve.parts.some((part) => part.on && part.spec && part.amount === null);
  const change = (patch: Partial<Resolve>) => changeResolve(resolve.id, () => patch);
  const open = rows.filter((row) => row.saved === undefined && !row.missed);
  const takers = rows.filter((row) => row.share !== 'none').length;
  const from = resolve.from ? at.scene.tokens[resolve.from] : undefined;
  const may = heals
    ? allowed({ type: 'encounter/heal', payload: { ids: rows.map((row) => row.id), amount: 1 } })
    : allowed({ type: 'encounter/damage', payload: { hits: rows.map((row) => ({ id: row.id, amount: 1 })), ...(resolve.from ? { from: resolve.from } : {}) } });

  return (
    <Sheet aria-label={resolve.title} className="absolute top-24 right-24 bottom-4 z-20 h-fit max-h-[calc(100%-7rem)] w-[26rem] max-md:inset-x-2 max-md:w-auto">
      <header className="flex items-start gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl leading-tight">{resolve.title}</h2>
          {from && <p className="text-sm text-soft">from {from.name}</p>}
        </div>
        <IconButton icon={X} label="Put away" size="sm" onClick={() => setBoardUi({ resolve: null })} className="-mr-2" />
      </header>

      <div className="grid gap-4 overflow-y-auto px-5 pb-4">
        {!harmless && (
          <div className="grid gap-2">
            {resolve.parts.map((part) => (
              <div key={part.id} className={cx('flex flex-wrap items-center gap-2 rounded-control bg-raised px-3 py-2', !part.on && 'opacity-55')}>
                {resolve.parts.length > 1 && (
                  <Checkbox checked={part.on} onChange={(on) => change({ parts: resolve.parts.map((one) => (one.id === part.id ? { ...one, on } : one)) })}>
                    <span className="sr-only">Counts</span>
                  </Checkbox>
                )}
                <NumberStepper
                  compact
                  label="How much"
                  value={part.amount ?? 0}
                  min={0}
                  max={999}
                  onChange={(value) => change({ parts: resolve.parts.map((one) => (one.id === part.id ? { ...one, amount: value, breakdown: undefined } : one)) })}
                />
                {part.amount === null && part.spec ? (
                  <span className="nums text-sm text-soft">{part.spec.notation}</span>
                ) : (
                  part.breakdown && <span className="nums min-w-0 flex-1 truncate text-sm text-soft">{part.breakdown}</span>
                )}
                {!heals &&
                  (part.spec
                    ? part.type && <span className="ml-auto text-sm font-medium">{part.type}</span>
                    : kinds.length > 0 && (
                        <Select
                          aria-label="Kind of damage"
                          className="ml-auto !h-9 w-32 text-sm"
                          value={part.type ?? ''}
                          onChange={(type) => change({ parts: resolve.parts.map((one) => (one.id === part.id ? { ...one, type: type || undefined } : one)) })}
                          options={[{ value: '', label: 'Any kind' }, ...kinds.map((kind) => ({ value: kind, label: kind }))]}
                        />
                      ))}
              </div>
            ))}
            {waiting && (
              <Button variant="primary" icon={Dices} disabled={resolve.rolling} onClick={() => void rollHarm(ruleset, resolve.id)}>
                {resolve.rolling ? 'Rolling' : heals ? 'Roll healing' : 'Roll damage'}
              </Button>
            )}
            {!heals && (
              <div className="flex flex-wrap gap-x-5">
                {waiting && at.session.gameId !== 'twilight-sword' && (
                  <Checkbox checked={resolve.critical} onChange={(critical) => change({ critical })} className="text-sm">
                    Critical hit
                  </Checkbox>
                )}
                {(rows.some((row) => at.scene.tokens[row.id].stats.soak) || profile.oneHit) && (
                  <Checkbox checked={resolve.direct} onChange={(direct) => change({ direct })} className="text-sm">
                    Goes through armour
                  </Checkbox>
                )}
              </div>
            )}
          </div>
        )}

        {resolve.saves.length > 0 && open.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {resolve.saves.map((save) => (
              <Button key={save.label} size="sm" icon={Dices} onClick={() => void rollSaves(ruleset, resolve.id, save, open.length === 1 ? open[0].id : undefined)}>
                {save.target ? `${save.label}, ${save.target}` : save.label}
                {open.length > 1 && ` for all ${open.length}`}
              </Button>
            ))}
            {!harmless && <span className="text-sm text-soft">{resolve.saves[0].good === 'half' ? 'Half on a success' : 'Nothing on a success'}</span>}
          </div>
        )}

        {rows.length === 0 ? (
          <Notice tone="info">Click the figures on the board that {heals ? 'are healed' : 'take it'}.</Notice>
        ) : (
          <ul className="grid gap-2">
            {rows.map((row) => (
              <Row key={row.id} at={at} resolve={resolve} row={row} ruleset={ruleset} saves={resolve.saves} harmless={harmless} />
            ))}
          </ul>
        )}
        {rows.length > 2 && !harmless && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-soft">Everyone</span>
            {SHARES.slice(0, 3).map((share) => (
              <Button key={share.value} size="sm" variant="ghost" onClick={() => change({ rows: resolve.rows.map((row) => ({ ...row, share: share.value })) })}>
                {share.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      <footer className="flex items-center gap-3 border-t border-line px-5 py-3">
        <p className="min-w-0 flex-1 text-sm text-soft">{!may.ok ? may.reason : rows.length ? 'Click a figure to add it or take it off.' : ''}</p>
        {harmless ? (
          <>
            <Button icon={Drama} disabled={!rows.length} onClick={() => setConditions(true)}>
              Condition
            </Button>
            <Button variant="primary" onClick={() => setBoardUi({ resolve: null, targets: [], tool: 'move' })}>
              Done
            </Button>
          </>
        ) : (
          <Button variant={waiting ? 'secondary' : 'primary'} icon={heals ? HeartPlus : Swords} disabled={!may.ok || amount === null || takers === 0} onClick={() => void applyHarm(resolve)}>
            {heals ? 'Heal' : 'Apply'}
          </Button>
        )}
      </footer>
      {conditions && <ConditionDialog ids={failed.length ? failed : rows.map((row) => row.id)} ruleset={ruleset} onClose={() => setConditions(false)} />}
    </Sheet>
  );
}

function Row({ at, resolve, row, ruleset, saves, harmless }: { at: Now; resolve: Resolve; row: HitRow; ruleset: Ruleset; saves: readonly Save[]; harmless: boolean }) {
  const token = at.scene.tokens[row.id];
  const preview = previewOf(at.session, token, resolve, row);
  const vital = healthVital(token.stats);
  const slots = resolve.kind === 'damage' && boardProfile(at.session.gameId).oneHit ? armorLeft(token.stats, valuesOf(at.session, token)) : 0;
  const armor = (value: number) => changeResolve(resolve.id, (card) => ({ rows: card.rows.map((one) => (one.id === row.id ? { ...one, armor: value } : one)) }));
  return (
    <li className="grid gap-1.5 rounded-control bg-raised px-3 py-2.5" onMouseEnter={() => director()?.view.figures.flash(row.id, '#ffffff', 0.4)}>
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate font-semibold">{token.name}</span>
        {row.note && <span className={cx('nums text-sm', row.saved === true || row.missed ? 'text-good' : row.saved === false ? 'text-bad' : 'text-soft')}>{row.missed ? `Missed with ${row.note}` : row.note}</span>}
        <button type="button" aria-label={`Leave ${token.name} out`} onClick={() => toggleRow(row.id)} className="text-faint hover:text-ink">
          <X size={16} />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {harmless && row.saved !== undefined && <span className="text-sm">{row.saved ? 'Gets away' : 'Is caught by it'}</span>}
        {!harmless && <Segmented size="sm" label={`Share of ${token.name}`} value={row.share} onChange={(share) => setShare(resolve.id, row.id, share)} options={SHARES} />}
        {saves.length > 0 && row.saved === undefined && !row.missed && resolve.rows.length > 1 && (
          <IconButton size="sm" icon={Dices} label={`Roll for ${token.name}`} onClick={() => void rollSaves(ruleset, resolve.id, saves[0], row.id)} />
        )}
        {slots > 0 && row.share !== 'none' && (
          <span className="flex items-center gap-1 text-sm" data-tip={`Mark an armour slot to take one ${vital?.label.replace(/s$/, '') ?? 'point'} less. ${slots} left.`}>
            <Shield size={16} className="text-soft" />
            <IconButton size="sm" icon={Minus} label="One armour slot less" disabled={row.armor === 0} onClick={() => armor(row.armor - 1)} className="!size-7" />
            <b className="nums w-3 text-center">{row.armor}</b>
            <IconButton size="sm" icon={Plus} label="Mark an armour slot" disabled={row.armor >= Math.min(slots, 3)} onClick={() => armor(row.armor + 1)} className="!size-7" />
          </span>
        )}
      </div>
      {preview && (
        <p className="nums flex flex-wrap items-center gap-x-2 text-sm">
          <b className={resolve.kind === 'heal' ? 'text-good' : preview.text === 'no harm' ? 'text-soft' : 'text-bad'}>{preview.text}</b>
          <span className="text-soft">
            {preview.left} {vital?.label} left
          </span>
          {preview.falls && (
            <span className="flex items-center gap-1 font-semibold text-bad">
              <Skull size={15} /> goes down
            </span>
          )}
          {preview.because.length > 0 && <span className="text-faint">{preview.because.join(', ')}</span>}
        </p>
      )}
    </li>
  );
}
