import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { dispatch, useSlice } from '@/core/session';
import { Button } from '@/ui';
import { useTable } from './context';

export const pauseGame = () => void dispatch({ type: 'table/pause', payload: { paused: true } });

/**
 * Anyone can stop the scene for everyone, and the table is never told who it was. It lies above everything, open
 * dialogs too, because it matters more than what somebody is doing right now.
 */
export function Pause() {
  const paused = useSlice('table')?.paused ?? false;
  return paused ? <PauseScreen /> : null;
}

function PauseScreen() {
  const { viewer } = useTable();
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="pause-title"
      // Escape must not start the game again for the whole table.
      onCancel={(event) => event.preventDefault()}
      onClose={(event) => event.currentTarget.isConnected && event.currentTarget.showModal()}
      className="cloth weave m-0 h-dvh max-h-none w-screen max-w-none animate-fade bg-table p-8 text-ink"
    >
      <div className="grid h-full place-items-center">
        <div className="grid max-w-xl justify-items-center gap-6 text-center">
          <h2 id="pause-title" className="font-display text-8xl">
            Pause
          </h2>
          <p className="text-lg text-soft">The scene stops here, and nobody has to say why. Change what happens, skip ahead, or take a break.</p>
          {viewer.role !== 'spectator' && (
            <div className="mt-2 flex gap-3">
              <Button variant="ghost" size="lg" onClick={() => void navigate('/play')}>
                Leave the table
              </Button>
              <Button variant="primary" size="lg" onClick={() => void dispatch({ type: 'table/pause', payload: { paused: false } })}>
                Go on
              </Button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
