import { FolderOpen } from 'lucide-react';
import { Link } from 'react-router';
import { OPENABLE, openFile, pickFile } from '@/core/files';
import type { Ruleset } from '@/rules/types';
import { Button, cx, Notice } from '@/ui';

/** Asks for the file from the person's computer, then shows what is in it. */
export async function choosePack() {
  const file = await pickFile(OPENABLE);
  if (file) openFile(file);
}

/** For games whose texts may not stand on a public website. Shows nothing when all options are there. */
export function PackNotice({ ruleset, className }: { ruleset: Ruleset; className?: string }) {
  if (!ruleset.needsPack) return null;
  return (
    <Notice tone="info" className={cx('flex flex-wrap items-center gap-x-6 gap-y-3', className)}>
      <div className="min-w-60 flex-1">
        <p className="font-semibold">Some options of {ruleset.meta.name} are missing</p>
        <p className="mt-0.5">
          {ruleset.meta.coverageNote} Open the content pack once and it stays on this device. You can also{' '}
          <Link to="/compendium" className="font-semibold underline underline-offset-3">
            write your own options
          </Link>
          .
        </p>
      </div>
      <Button icon={FolderOpen} onClick={() => void choosePack()}>
        Open the content pack
      </Button>
    </Notice>
  );
}
