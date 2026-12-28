import { BookOpen } from 'lucide-react';
import { referenceOf } from '@/rules';
import type { Reference, RuleOption, Ruleset } from '@/rules/types';
import { cx } from '@/ui';

/** Which rulebook something stands in, in one line. What we made up says so. */
export const sourceLine = (reference: Reference) => (reference.kind === 'original' ? 'Made for this app' : reference.line);

export const sourceOf = (ruleset: Ruleset, collection: string, option: RuleOption) => referenceOf(ruleset, collection, option);

export function SourceNote({ reference, full, className }: { reference: Reference | undefined; /** With the small print. */ full?: boolean; className?: string }) {
  if (!reference) return null;
  return (
    <span className={cx('flex items-start gap-1.5 text-sm leading-snug text-soft', className)} data-tip={full ? undefined : reference.note}>
      <BookOpen size={14} className="mt-0.75 shrink-0" aria-hidden />
      <span>
        <span className="font-medium">{sourceLine(reference)}</span>
        {full && reference.kind !== 'original' && reference.note && <span className="block">{reference.note}</span>}
      </span>
    </span>
  );
}
