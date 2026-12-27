import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { RolledDie, RollResult } from '@/core/dice';
import { cx, IconButton } from '@/ui';
import type { CollectionLook } from '../design/clean';
import { brightness, contrast, mix } from '../design/color';
import { designFor } from '../design/collection';
import { DieGlyph } from './DieGlyph';

type Tone = RollResult['outcome']['tone'];

const TITLE: Record<Tone, string> = {
  triumph: 'text-good',
  good: 'text-good',
  hope: 'text-second-text',
  neutral: 'text-ink',
  bad: 'text-bad',
  fear: 'text-accent-text',
  disaster: 'text-bad',
};

/** Parts that are worth a word under the die. */
const PARTS: Record<string, string> = { hope: 'Hope', fear: 'Fear', advantage: 'Advantage', disadvantage: 'Disadvantage' };

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** What a roll changes, in words: "You gain 1 Hope". */
export function effectLines(result: RollResult): string[] {
  const who = { actor: result.request.actorName ?? 'You', gm: 'The game master', party: 'The party', target: 'The target' };
  return result.outcome.effects
    .filter((e) => e.delta !== 0)
    .map((e) => {
      const name = who[e.on];
      const verb = e.delta > 0 ? (name === 'You' ? 'gain' : 'gains') : name === 'You' ? 'lose' : 'loses';
      return `${name} ${verb} ${Math.abs(e.delta)} ${capital(e.resource)}`;
    });
}

function colorsOf(die: RolledDie, look: CollectionLook | null | undefined): { fill: string; ink: string } {
  if (!look) return { fill: 'var(--ui-accent)', ink: 'var(--ui-accent-ink)' };
  const design = designFor(look, die.sides, die.role === 'tens' ? 'tens' : die.role);
  const fill = mix(design.colors[0], design.colors[1], 0.35);
  return { fill, ink: contrast(design.ink, fill) >= 3 ? design.ink : brightness(fill) > 0.35 ? '#16110d' : '#ffffff' };
}

/** Every die of a roll as a small drawing in its own colours, then the bonuses. */
export function DiceLine({ result, look, size = 40, most = 16, center }: { result: RollResult; look?: CollectionLook | null; size?: number; most?: number; center?: boolean }) {
  const { dice, request } = result;
  const named = dice.some((d) => d.role && PARTS[d.role]);
  const parts = (request.spec?.parts ?? request.modifiers ?? []).filter((p) => p.value !== 0);
  return (
    <div className={cx('flex flex-wrap items-center gap-x-2 gap-y-1.5', center && 'justify-center')}>
      {dice.slice(0, most).map((die) => {
        const { fill, ink } = colorsOf(die, look);
        const part = die.role ? PARTS[die.role] : undefined;
        const note = [part ?? (die.tag ? capital(die.tag) : ''), `d${die.sides}`, die.kept ? '' : 'does not count', die.marks?.includes('exploded') ? 'rolls again' : '', die.marks?.includes('rerolled') ? 'rolled again' : ''].filter(Boolean).join(', ');
        return (
          <span key={die.id} className="grid justify-items-center" data-tip={note}>
            <span className="flex items-center">
              {die.sign === -1 && <span className="mr-1 text-xl font-bold text-soft">−</span>}
              <DieGlyph sides={die.role === 'tens' || die.role === 'ones' ? 10 : die.sides} text={die.face ?? die.value} fill={fill} ink={ink} size={size} dim={!die.kept} />
            </span>
            {named && <span className="text-sm leading-tight text-soft">{part ?? '\u00a0'}</span>}
          </span>
        );
      })}
      {dice.length > most && <span className="text-soft">and {dice.length - most} more</span>}
      {parts.map((p, i) => (
        <span key={`${p.label}${i}`} className={cx('nums text-lg', named && 'pb-4')}>
          <span className="font-semibold">
            {p.value < 0 ? '−' : dice.length || i ? '+' : ''} {Math.abs(p.value)}
          </span>
          {p.label && p.label !== 'Modifier' && <span className="ml-1.5 text-base text-soft">{p.label}</span>}
        </span>
      ))}
    </div>
  );
}

/** What was rolled and what it means, on a card of paper. */
export function ResultCard({ result, look, who, color, onClose, children, className }: { result: RollResult; look?: CollectionLook | null; who?: string; color?: string; onClose?: () => void; children?: ReactNode; className?: string }) {
  const { outcome, request } = result;
  const name = who ?? request.actorName;
  const label = request.label ?? (request.kind === 'formula' ? result.formula : capital(request.kind));
  if (result.hidden) {
    return (
      <div className={cx('paper plaque bg-panel px-6 py-4 shadow-pop', className)}>
        <p className="text-lg">
          <strong>{name ?? 'Someone'}</strong> rolls in secret.
        </p>
      </div>
    );
  }
  // A plain roll has no title of its own: the total says it all.
  const title = outcome.title === String(result.total) ? '' : outcome.title.replace(new RegExp(`^${result.total} `), '');
  // Often the sentence already says what changes.
  const effects = effectLines(result).filter((line) => !outcome.detail?.includes(line.split(' ').at(-1)!));
  // A few dice stand beside the words, many get a line of their own.
  const parts = (request.spec?.parts ?? request.modifiers ?? []).filter((p) => p.value !== 0).length;
  const beside = result.dice.length > 0 && result.dice.length + parts <= 4;
  const dice = <DiceLine result={result} look={look} size={beside ? 52 : title ? 36 : 42} />;
  return (
    <div className={cx('paper plaque plaque-frame relative bg-panel shadow-pop', className)}>
      <div className="flex items-center gap-6 px-7 py-5">
        <div className="grid min-w-20 content-center justify-items-center">
          <span className={cx('nums text-7xl leading-none font-extrabold tracking-tight', TITLE[outcome.tone])}>{result.total}</span>
          {request.target !== undefined && (
            <span className="mt-1 text-sm whitespace-nowrap text-soft">
              against <strong className="nums text-ink">{request.target}</strong>
            </span>
          )}
        </div>
        <div className="grid min-w-0 flex-1 content-center gap-1.5">
          <p className={cx('flex items-center gap-2 text-soft', !beside && 'pr-9')}>
            {color && <span className="size-3 shrink-0 rounded-full" style={{ background: color }} />}
            {name && <strong className="truncate font-semibold text-ink">{name}</strong>}
            <span className="truncate">{label}</span>
            {result.typed && <span className="rounded-full bg-raised px-2 text-sm whitespace-nowrap">Real dice</span>}
          </p>
          {title && <h2 className={cx('font-display text-4xl', TITLE[outcome.tone])}>{title}</h2>}
          {!beside && result.dice.length + parts > 0 && dice}
          {(outcome.detail || effects.length > 0) && (
            <p className="max-w-[60ch] text-soft">
              {outcome.detail}
              {effects.length > 0 && <strong className="font-semibold text-ink">{outcome.detail ? ' ' : ''}{effects.join('. ')}.</strong>}
            </p>
          )}
          {children}
        </div>
        {beside && <div className="shrink-0 pr-7">{dice}</div>}
      </div>
      {onClose && <IconButton icon={X} label="Put the dice away" size="sm" onClick={onClose} className="absolute top-2 right-2" />}
    </div>
  );
}
