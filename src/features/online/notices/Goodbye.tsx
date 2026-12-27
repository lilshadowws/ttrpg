import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { setBackend } from '@/core/session';
import { Button, Dialog, toast } from '@/ui';
import { useOnline, type Farewell } from '../state';
import { farewellWords } from '../words';

/** The table ended for this person without them asking for it. It stays visible behind this until they have read it. */
export function Goodbye() {
  const farewell = useOnline((state) => state.farewell);
  if (!farewell) return null;
  if (farewell.why === 'moved') return <Moved farewell={farewell} />;
  // Someone who never got in is told on the page where they are waiting.
  if (!farewell.playing) return null;
  return farewell.visit.as === 'spectator' ? (
    <ScreenOff farewell={farewell} />
  ) : (
    <Over farewell={farewell} />
  );
}

function Moved({ farewell }: { farewell: Extract<Farewell, { why: 'moved' }> }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { title, body } = farewellWords(farewell);
  const close = () => {
    useOnline.setState({ farewell: null });
    setBackend(null);
    void navigate('/play');
  };
  const bringBack = async () => {
    setBusy(true);
    const { reopen } = await import('../hosting');
    const done = await reopen(farewell.table.id);
    setBusy(false);
    if (done) useOnline.setState({ farewell: null });
    else toast({ text: 'The table could not be opened here.', tone: 'bad' });
  };
  return (
    <Dialog
      open
      size="sm"
      title={title}
      onClose={close}
      actions={
        <>
          <Button variant="ghost" onClick={close}>
            Close it here
          </Button>
          <Button variant="primary" data-first disabled={busy} onClick={() => void bringBack()}>
            Bring it back here
          </Button>
        </>
      }
    >
      {body}
    </Dialog>
  );
}

type Ended = Exclude<Farewell, { why: 'moved' }>;

function Over({ farewell }: { farewell: Ended }) {
  const navigate = useNavigate();
  const { title, body } = farewellWords(farewell);
  const elsewhere = farewell.why === 'replaced';
  const played = !elsewhere && Object.keys(farewell.visit.synced ?? {}).length > 0;
  const close = () => {
    useOnline.setState({ farewell: null });
    setBackend(null);
    void navigate('/online');
  };
  const comeBack = async () => {
    const { join } = await import('../joining');
    void join(farewell.visit);
  };
  return (
    <Dialog
      open
      size="sm"
      title={title}
      onClose={close}
      actions={
        elsewhere ? (
          <>
            <Button variant="ghost" onClick={close}>
              Close it here
            </Button>
            <Button variant="primary" data-first onClick={() => void comeBack()}>
              Play here instead
            </Button>
          </>
        ) : (
          <Button variant="primary" data-first onClick={close}>
            Go home
          </Button>
        )
      }
    >
      <p>{body}</p>
      {played && (
        <p className="mt-3 text-soft">
          Your character is saved in your library, with everything that happened to them.
        </p>
      )}
    </Dialog>
  );
}

/** On a TV nobody clicks anything. A window that the table opened itself closes again. */
function ScreenOff({ farewell }: { farewell: Ended }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { title, body } = farewellWords(farewell);
  const own = Boolean(farewell.visit.here);
  useEffect(() => {
    if (own && farewell.why === 'closed') window.close();
  }, [own, farewell.why]);
  if (!pathname.startsWith('/play/')) return null;
  return (
    <div className="weave fixed inset-0 z-50 grid place-items-center bg-table p-8 text-center">
      <div className="grid max-w-2xl justify-items-center gap-4">
        <h1 className="font-display text-6xl">{title}</h1>
        <p className="text-xl text-soft">{body}</p>
        <Button
          variant="ghost"
          onClick={() => {
            useOnline.setState({ farewell: null });
            setBackend(null);
            void navigate('/watch');
          }}
        >
          Show another table
        </Button>
      </div>
    </div>
  );
}
