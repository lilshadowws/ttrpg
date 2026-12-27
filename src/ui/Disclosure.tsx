import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx } from './cx';

/** A line that opens to show more: a feature on a sheet, a rule in a list. */
export function Disclosure({ title, aside, children, open, className }: { title: ReactNode; aside?: ReactNode; children: ReactNode; open?: boolean; className?: string }) {
  return (
    <details open={open} className={cx('group/open', className)}>
      <summary className="flex min-h-10 list-none items-center gap-2 rounded-control py-1.5 pr-2 pl-1 font-semibold hover:bg-raised [&::-webkit-details-marker]:hidden">
        <ChevronRight size={17} className="shrink-0 text-faint transition-transform duration-150 group-open/open:rotate-90" />
        <span className="min-w-0 flex-1">{title}</span>
        {aside && <span className="shrink-0 text-sm font-normal text-soft">{aside}</span>}
      </summary>
      <div className="pt-1 pr-2 pb-3 pl-7">{children}</div>
    </details>
  );
}
