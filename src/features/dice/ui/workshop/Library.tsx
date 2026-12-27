import { ClipboardPaste, FolderOpen, Plus, Shuffle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { OPENABLE, openFile, pickFile } from '@/core/files';
import { Badge, Button, cx, Dialog, Field, Menu, TextArea } from '@/ui';
import { readCode, type Shared } from '../../design/code';
import type { DiceCollection, DiceTray } from '../../design/types';
import { DiceThumb, TrayThumb } from '../Thumbs';

type Design = DiceCollection | DiceTray;

/** All sets or trays as pictures, the own ones first. */
export function Library<T extends Design>({ kind, all, current, used, gameId, onOpen, onNew, onChance, onCode }: { kind: 'dice' | 'tray'; all: readonly T[]; current: T; used: string; gameId: string; onOpen: (doc: T) => void; onNew: () => void; onChance: () => void; onCode: (shared: Shared) => void }) {
  const [pasting, setPasting] = useState(false);
  // The bench knows the newest state of the open design.
  const own = all.filter((d) => !d.builtIn).map((d) => (d.id === current.id ? current : d));
  if (!current.builtIn && !own.some((d) => d.id === current.id)) own.unshift(current);
  const rank = (d: T) => (d.gameId === gameId ? 0 : d.gameId ? 2 : 1);
  const ready = all.filter((d) => d.builtIn).sort((a, b) => rank(a) - rank(b));
  return (
    <div className="grid gap-5 pb-3">
      <section className="grid gap-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-semibold">Yours</h2>
          <Menu
            label={kind === 'dice' ? 'New dice' : 'New tray'}
            icon={Plus}
            size="sm"
            items={[
              { label: kind === 'dice' ? 'Simple dice' : 'Simple tray', icon: Plus, onSelect: onNew },
              { label: 'Surprise me', icon: Shuffle, onSelect: onChance },
              'line',
              { label: 'From a code', icon: ClipboardPaste, onSelect: () => setPasting(true) },
              { label: 'From a file', icon: FolderOpen, onSelect: () => void pickFile(OPENABLE).then((file) => file && openFile(file)) },
            ]}
          />
        </div>
        {own.length ? (
          <Shelf>
            {own.map((doc) => (
              <Item key={doc.id} doc={doc} on={doc.id === current.id} used={doc.id === used} onOpen={() => onOpen(doc)} />
            ))}
          </Shelf>
        ) : (
          <p className="rounded-control border-2 border-dashed border-line px-3 py-3 text-sm text-soft">Change any {kind === 'dice' ? 'dice' : 'tray'}, and your own copy lands here.</p>
        )}
      </section>
      <section className="grid gap-2">
        <h2 className="px-1 font-semibold">Ready-made</h2>
        <Shelf>
          {ready.map((doc) => (
            <Item key={doc.id} doc={doc} on={doc.id === current.id} used={doc.id === used} onOpen={() => onOpen(doc)} />
          ))}
        </Shelf>
      </section>
      {pasting && (
        <PasteCode
          kind={kind}
          onClose={() => setPasting(false)}
          onDone={(shared) => {
            setPasting(false);
            onCode(shared);
          }}
        />
      )}
    </div>
  );
}

const Shelf = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-1 gap-1.5 min-[1700px]:grid-cols-2 max-lg:grid-cols-[repeat(auto-fill,minmax(8rem,1fr))]">{children}</div>;

function Item({ doc, on, used, onOpen }: { doc: Design; on: boolean; used: boolean; onOpen: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onOpen} className={cx('relative grid content-start gap-1 rounded-control p-1.5 text-left outline-3 outline-transparent transition-[background-color,outline-color]', on ? 'bg-raised !outline-second' : 'hover:bg-raised')}>
      {'slots' in doc ? <DiceThumb look={doc} className="aspect-[16/10] w-full rounded-[0.5rem]" /> : <TrayThumb design={doc.design} className="aspect-[16/10] w-full rounded-[0.5rem]" />}
      <span className="truncate px-0.5 text-sm font-medium">{doc.name}</span>
      {used && (
        <span className="absolute top-2.5 left-2.5">
          <Badge tone="accent">In use</Badge>
        </span>
      )}
    </button>
  );
}

function PasteCode({ kind, onClose, onDone }: { kind: 'dice' | 'tray'; onClose: () => void; onDone: (shared: Shared) => void }) {
  const [text, setText] = useState('');
  const shared = readCode(text);
  return (
    <Dialog
      open
      onClose={onClose}
      title="Paste a code"
      description="Somebody made dice or a tray and sent you a line that starts with DICE1 or TRAY1."
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!shared} onClick={() => shared && onDone(shared)}>
            {shared ? `Add ${shared.name}` : kind === 'dice' ? 'Add the dice' : 'Add the tray'}
          </Button>
        </>
      }
    >
      <Field label="Code" error={text.trim() && !shared ? 'This is not a whole code. Copy the line again from start to end.' : undefined}>
        <TextArea rows={5} value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} autoFocus />
      </Field>
      {shared && <span className="mt-4 block">{shared.kind === 'dice' ? <DiceThumb look={shared.look} className="aspect-[16/10] w-60 rounded-control" /> : <TrayThumb design={shared.design} className="aspect-[16/10] w-60 rounded-control" />}</span>}
    </Dialog>
  );
}
