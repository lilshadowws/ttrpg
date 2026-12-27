import { useSlice } from '@/core/session';
import { Button } from '@/ui';
import { openPage, writePage } from './journal';
import { GM_PAGE } from './journalSlice';
import { LinkedText } from './LinkedText';
import { useTable } from './context';
import { useDraft } from './useDraft';

/** The game master's own page, always at hand beside the story. */
export function Notes() {
  const { setTab } = useTable();
  const saved = useSlice('journal')?.[GM_PAGE]?.text ?? '';
  const [text, setText] = useDraft(saved, (next) => writePage(GM_PAGE, { text: next }));
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xl">Notes</h3>
        <span className="flex gap-1">
          {text.includes('[[') && (
            <Button size="sm" variant="ghost" onClick={() => openPage(GM_PAGE)}>
              Read with links
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setTab('notes')}>
            All notes
          </Button>
        </span>
      </div>
      <LinkedText label="Your own notes" className="mt-2" rows={9} value={text} onChange={setText} placeholder="What the players don't know yet: who lies, what waits behind the door, how it could end." />
    </section>
  );
}
