import { useEffect, useMemo, useState } from 'react';
import type { RollRequest } from '@/core/dice';
import { Spinner } from '@/ui';
import { oddsOf, type Odds } from '../engine/odds';
import type { DiceRules } from '../engine/resolve';

const percent = (chance: number) => {
  const p = chance * 100;
  return p >= 99.5 && chance < 1 ? 'over 99%' : p > 0 && p < 1 ? 'under 1%' : `${Math.round(p)}%`;
};

const BAR: Record<string, string> = {
  triumph: 'var(--ui-good)',
  good: 'var(--ui-good)',
  hope: 'var(--ui-second)',
  neutral: 'var(--ui-accent)',
  bad: 'var(--ui-bad)',
  fear: 'var(--ui-accent)',
  disaster: 'var(--ui-bad)',
};

/** Works the odds out a little at a time, so that the page does not stand still. */
function useOdds(request: RollRequest | null, rules: DiceRules): Odds | null {
  const key = request ? JSON.stringify(request) : '';
  const [found, setFound] = useState<{ key: string; odds: Odds } | null>(null);
  useEffect(() => {
    if (!key) return;
    let work: ReturnType<typeof oddsOf>;
    let id = 0;
    const go = () => {
      const until = performance.now() + 9;
      try {
        while (performance.now() < until) {
          const { done, value } = work.next();
          if (value && done) setFound({ key, odds: value });
          if (done) return;
        }
      } catch {
        return;
      }
      id = window.setTimeout(go, 0);
    };
    id = window.setTimeout(() => {
      work = oddsOf(JSON.parse(key) as RollRequest, rules, 100);
      go();
    }, 120);
    return () => clearTimeout(id);
  }, [key, rules]);
  return found?.key === key ? found.odds : null;
}

/** How likely each result of the roll is. */
export function OddsPanel({ request, rules }: { request: RollRequest; rules: DiceRules }) {
  const odds = useOdds(request, rules);
  if (!odds) return <Spinner label="Counting" className="p-4" />;
  const { totals, outcomes, success, average } = odds;
  return (
    <div className="grid w-80 gap-4">
      {success !== null && (
        <p>
          <span className="nums text-5xl leading-none font-extrabold">{percent(success)}</span> <span className="text-soft">chance of success</span>
        </p>
      )}
      {outcomes.length > 0 && (
        <ul className="grid gap-2">
          {outcomes.slice(0, 7).map((line) => (
            <li key={line.title} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3">
              <span className="truncate">{line.title}</span>
              <span className="nums font-semibold">{percent(line.chance)}</span>
              <span className="col-span-2 mt-0.5 h-2 rounded-r-[4px] bg-sunken">
                <span className="block h-full rounded-r-[4px]" style={{ width: `${Math.max(0.8, line.chance * 100)}%`, background: BAR[line.tone] }} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {totals.length > 1 && <Totals odds={odds} target={request.target} />}
      <p className="text-sm text-soft">
        On average <strong className="nums text-ink">{average.toLocaleString('en', { maximumFractionDigits: 1 })}</strong>, from <span className="nums">{totals[0].total}</span> to{' '}
        <span className="nums">{totals.at(-1)!.total}</span>.{!odds.exact && ' Tried out with 12,000 rolls.'}
      </p>
    </div>
  );
}

/** Chance of each total as thin columns. Totals that reach the target stand out. */
function Totals({ odds, target }: { odds: Odds; target?: number }) {
  const [at, setAt] = useState<number | null>(null);
  const columns = useMemo(() => {
    const from = odds.totals[0].total;
    const to = odds.totals.at(-1)!.total;
    // Neighbours share a column when there are more totals than room.
    const width = Math.max(1, Math.ceil((to - from + 1) / 44));
    const out = Array.from({ length: Math.ceil((to - from + 1) / width) }, (_, i) => ({ from: from + i * width, to: Math.min(to, from + (i + 1) * width - 1), chance: 0 }));
    for (const t of odds.totals) out[Math.floor((t.total - from) / width)].chance += t.chance;
    return out;
  }, [odds]);
  const high = Math.max(...columns.map((c) => c.chance));
  const shown = at === null ? null : columns[at];
  return (
    <div>
      <div className="flex h-24 items-end gap-0.5" onPointerLeave={() => setAt(null)} role="img" aria-label={`Chances of the totals from ${columns[0].from} to ${columns.at(-1)!.to}`}>
        {columns.map((c, i) => (
          <span key={c.from} className="flex h-full min-w-0 flex-1 items-end" onPointerEnter={() => setAt(i)}>
            <span
              className="block w-full rounded-t-[4px] transition-opacity"
              style={{
                height: `${Math.max(1.5, (c.chance / high) * 100)}%`,
                background: target !== undefined && c.to < target ? 'var(--ui-line-strong)' : 'var(--ui-accent)',
                opacity: at === null || at === i ? 1 : 0.5,
              }}
            />
          </span>
        ))}
      </div>
      <p className="nums mt-1 flex justify-between border-t border-line pt-1 text-sm text-soft">
        <span>{columns[0].from}</span>
        <span className="text-ink">{shown ? `${shown.from === shown.to ? shown.from : `${shown.from} to ${shown.to}`}: ${percent(shown.chance)}` : target === undefined ? '' : `${target} or more counts`}</span>
        <span>{columns.at(-1)!.to}</span>
      </p>
    </div>
  );
}
