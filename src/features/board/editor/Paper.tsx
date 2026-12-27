import { Printer } from 'lucide-react';
import { useState } from 'react';
import { Button, Dialog, Switch, toast } from '@/ui';
import type { Board } from '../model/types';
import { printMap, saveMap, sheetsOf } from './print';

/** The map for a table without screens: on paper for miniatures, or as a picture. */
export function PaperDialog({ board, onClose }: { board: Board; onClose: () => void }) {
  const [plain, setPlain] = useState(false);
  const [secrets, setSecrets] = useState(false);
  const [busy, setBusy] = useState(false);
  const sheets = sheetsOf(board);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      toast({ text: 'The map could not be drawn. Try again with a smaller board.', tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open size="md" onClose={onClose} title={`${board.name} on paper`}>
      <div className="grid gap-7">
        <section>
          <h3 className="font-semibold">Print it for miniatures</h3>
          <p className="mt-1 text-soft">
            One square is one inch, the size of usual miniatures. That makes {sheets} {sheets === 1 ? 'sheet' : 'sheets'}, on A4 or Letter. Print at 100 percent, not fitted to the page.
          </p>
          <Switch label="Save ink" hint="White ground and black lines" checked={plain} onChange={setPlain} />
          <Button variant="primary" icon={Printer} className="mt-2" disabled={busy} onClick={() => void run(() => printMap(board, plain))}>
            {busy ? 'Drawing the map' : 'Print'}
          </Button>
        </section>
        <section>
          <h3 className="font-semibold">Save it as a picture</h3>
          <Switch label="With your secrets" hint="Notes, hidden things, secret doors and creatures" checked={secrets} onChange={setSecrets} />
          <Button className="mt-2" disabled={busy} onClick={() => void run(() => saveMap(board, secrets))}>
            Save the picture
          </Button>
        </section>
      </div>
    </Dialog>
  );
}
