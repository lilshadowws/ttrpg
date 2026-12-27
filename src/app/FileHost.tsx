import { FileDown } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { openFile, useIncomingFile } from '@/core/files';
import { gameMeta, type SavedPack } from '@/core/game';
import { packContents, packs, readPack } from '@/core/packs';
import { getBackend, setBackend } from '@/core/session';
import { compareBackup, looksLikeBackup, readBackup, restoreBackup, type Backup, type OnConflict } from '@/core/storage/backup';
import { ago, Button, Dialog, GameTag, Notice, Segmented, Spinner, toast } from '@/ui';

type Reading =
  | { state: 'reading' }
  | { state: 'failed'; notes: string[] }
  | { state: 'backup'; backup: Backup; counts: Awaited<ReturnType<typeof compareBackup>> }
  | { state: 'pack'; pack: SavedPack; notes: string[]; known: SavedPack | undefined };

async function read(file: File): Promise<Reading> {
  try {
    if (await looksLikeBackup(file)) {
      const backup = await readBackup(file);
      if (!backup.docs.length) return { state: 'failed', notes: ['There is nothing in this file.'] };
      return { state: 'backup', backup, counts: await compareBackup(backup) };
    }
    if (file.size > 40 * 1024 * 1024) return { state: 'failed', notes: ['This file is too large to be a content pack.'] };
    const { pack, notes } = readPack(await file.text());
    if (!pack) return { state: 'failed', notes };
    return { state: 'pack', pack, notes, known: await packs().get(pack.id) };
  } catch (error) {
    return { state: 'failed', notes: [error instanceof Error ? error.message : 'This file can’t be opened.'] };
  }
}

/** Shows what is in a file before anything is saved, wherever in the app it was opened or dropped. */
export function FileHost() {
  const file = useIncomingFile((state) => state.file);
  return (
    <>
      <DropTarget />
      {file && <Incoming key={`${file.name}:${file.size}:${file.lastModified}`} file={file} onClose={() => useIncomingFile.setState({ file: null })} />}
    </>
  );
}

function Incoming({ file, onClose }: { file: File; onClose: () => void }) {
  const [reading, setReading] = useState<Reading>({ state: 'reading' });
  useEffect(() => {
    let live = true;
    void read(file).then((result) => live && setReading(result));
    return () => {
      live = false;
    };
  }, [file]);
  if (reading.state === 'backup') return <BackupDialog {...reading} onClose={onClose} />;
  if (reading.state === 'pack') return <PackDialog {...reading} onClose={onClose} />;
  return (
    <Dialog open onClose={onClose} size="sm" title={reading.state === 'reading' ? 'Opening the file' : 'This file can’t be opened'} actions={<Button onClick={onClose}>Close</Button>}>
      {reading.state === 'reading' ? (
        <Spinner label={file.name} />
      ) : (
        <ul className="grid gap-2">
          {reading.notes.slice(0, 6).map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

const KINDS: Record<string, [one: string, many: string]> = {
  characters: ['character', 'characters'],
  boards: ['board', 'boards'],
  sessions: ['table', 'tables'],
  packs: ['content pack', 'content packs'],
  'dice.dies': ['die', 'dice'],
  'dice.collections': ['dice set', 'dice sets'],
  'dice.trays': ['dice tray', 'dice trays'],
  'dice.macros': ['saved roll', 'saved rolls'],
};

function BackupDialog({ backup, counts, onClose }: { backup: Backup; counts: Awaited<ReturnType<typeof compareBackup>>; onClose: () => void }) {
  const [choice, setChoice] = useState<OnConflict>('newest');
  const [busy, setBusy] = useState(false);
  const known = counts.newer + counts.older + counts.same;
  const single = backup.docs.length === 1 ? backup.docs[0] : undefined;
  const kinds = new Map<string, string[]>();
  for (const { kind, doc } of backup.docs) kinds.set(kind, [...(kinds.get(kind) ?? []), doc.name]);

  const save = async () => {
    setBusy(true);
    try {
      // An open table would write its own state over the one from the file.
      const openId = getBackend()?.getState().id;
      if (choice !== 'keep' && openId && backup.docs.some((record) => record.kind === 'sessions' && record.id === openId)) setBackend(null);
      const written = await restoreBackup(backup, choice);
      toast({ text: written === 0 ? 'Everything in it was here already' : single ? `${single.doc.name} is saved here` : `${written} things are saved here`, tone: 'good' });
      onClose();
    } catch (error) {
      console.error(error);
      toast({ text: 'There is not enough room on this device to save it.', tone: 'bad' });
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={single ? single.doc.name : 'Add these to your things?'}
      description={backup.createdAt ? `Saved ${ago(backup.createdAt)}` : undefined}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Save on this device
          </Button>
        </>
      }
    >
      <ul className="grid gap-3">
        {[...kinds].map(([kind, names]) => (
          <li key={kind} className="flex gap-3">
            <span className="nums w-8 shrink-0 text-right text-lg leading-6 font-bold">{names.length}</span>
            <span className="min-w-0">
              <span className="font-semibold">{KINDS[kind]?.[names.length === 1 ? 0 : 1] ?? 'other things'}</span>
              <span className="line-clamp-2 text-sm text-soft">{names.slice(0, 8).join(', ')}</span>
            </span>
          </li>
        ))}
      </ul>
      {known > 0 && (
        <div className="mt-6 border-t border-line pt-5">
          <p className="mb-3 font-medium">{known === backup.docs.length ? 'You have this already. Which one do you want to keep?' : `${known} of these are on this device already. Which ones do you want to keep?`}</p>
          <Segmented
            label="Which version to keep"
            value={choice}
            onChange={setChoice}
            options={[
              { value: 'newest', label: 'The newest' },
              { value: 'file', label: 'From the file' },
              { value: 'keep', label: 'Mine' },
            ]}
          />
        </div>
      )}
    </Dialog>
  );
}

function PackDialog({ pack, notes, known, onClose }: { pack: SavedPack; notes: string[]; known: SavedPack | undefined; onClose: () => void }) {
  const game = gameMeta(pack.gameId);
  const save = async () => {
    await packs().save({ ...pack, createdAt: known?.createdAt ?? pack.createdAt });
    toast({ text: `${pack.name} is ready to use`, tone: 'good' });
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={pack.name}
      description={pack.author ? `By ${pack.author}` : undefined}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            {known ? 'Replace the old one' : 'Add to the game'}
          </Button>
        </>
      }
    >
      <Row label="Game">{game ? <GameTag gameId={game.id} /> : pack.gameId}</Row>
      <Row label="Holds">{packContents(pack)}</Row>
      {pack.licence?.name && <Row label="Licence">{pack.licence.name}</Row>}
      <p className="mt-4 text-soft">It stays on this device. People who join your online table can read the options in it while they play with you.</p>
      {!game && (
        <Notice tone="warn" className="mt-4">
          This app does not know that game yet, so nothing will show up.
        </Notice>
      )}
      {notes.length > 0 && (
        <Notice tone="warn" className="mt-4">
          <span className="font-semibold">Some entries were left out:</span>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {notes.slice(0, 5).map((note) => (
              <li key={note}>{note}</li>
            ))}
            {notes.length > 5 && <li>and {notes.length - 5} more</li>}
          </ul>
        </Notice>
      )}
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 py-1.5">
      <span className="w-20 shrink-0 text-soft">{label}</span>
      <span className="min-w-0 font-medium">{children}</span>
    </div>
  );
}

/* ----------------------------------------------------------------- dropping a file */

const useHover = create<{ over: boolean }>(() => ({ over: false }));

/** Pictures belong to the screen under the pointer, such as the board editor. Everything else is for the app. */
function forTheApp(transfer: DataTransfer | null): boolean {
  if (!transfer?.types.includes('Files')) return false;
  const items = [...transfer.items].filter((item) => item.kind === 'file');
  return items.length === 1 && !/^(image|audio|video)\//.test(items[0]!.type);
}

function DropTarget() {
  const over = useHover((state) => state.over);
  useEffect(() => {
    const drag = (event: DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
      // Without this the browser would leave the app and show the file.
      event.preventDefault();
      const mine = forTheApp(event.dataTransfer);
      event.dataTransfer.dropEffect = mine ? 'copy' : 'none';
      useHover.setState({ over: mine });
    };
    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) useHover.setState({ over: false });
    };
    const drop = (event: DragEvent) => {
      useHover.setState({ over: false });
      if (event.defaultPrevented || !event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      const file = forTheApp(event.dataTransfer) ? event.dataTransfer.files[0] : undefined;
      if (file) openFile(file);
    };
    window.addEventListener('dragover', drag);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', drag);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);
  if (!over) return null;
  return (
    <div className="pointer-events-none fixed inset-4 z-50 grid animate-fade place-items-center rounded-panel border-4 border-dashed border-accent bg-table/85">
      <p className="flex items-center gap-4 font-display text-4xl">
        <FileDown size={40} /> Let go to open the file
      </p>
    </div>
  );
}
