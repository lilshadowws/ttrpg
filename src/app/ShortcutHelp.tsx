import { useState } from 'react';
import { keyNames, useActiveShortcuts, useShortcut } from '@/core/shortcuts';
import { Dialog, Kbd } from '@/ui';

/** The keys that work on this screen, behind the ? key. */
export function ShortcutHelp() {
  const [open, setOpen] = useState(false);
  const shortcuts = useActiveShortcuts();
  useShortcut('?', 'Show these keys', () => setOpen(true));
  const groups = new Map<string, typeof shortcuts>();
  for (const shortcut of shortcuts) groups.set(shortcut.group, [...(groups.get(shortcut.group) ?? []), shortcut]);
  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Keys for this screen" size="sm">
      <div className="grid gap-6">
        {[...groups].reverse().map(([group, all]) => (
          <section key={group}>
            <h3 className="font-semibold text-soft">{group}</h3>
            <dl className="mt-2 grid gap-2">
              {all.map((shortcut) => (
                <div key={shortcut.id} className="flex items-center justify-between gap-6">
                  <dt>{shortcut.label}</dt>
                  <dd className="flex gap-1">
                    {keyNames(shortcut.keys).map((key) => (
                      <Kbd key={key}>{key}</Kbd>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
