import { DoorOpen, Maximize, Minimize } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { useComfort } from '@/core/comfort';
import { formatRoomCode } from '@/core/sync/net/roomCode';
import { Button, cx } from '@/ui';
import { useOnline } from '../state';

/** How long the controls stay after the last touch or movement. */
const LINGER = 3_500;

/** People look at a TV from the sofa. All sizes in the app are in rem, so this makes every part of it larger at once. */
export function LargeType() {
  const { text } = useComfort();
  return <style>{`:root{font-size:calc(clamp(100%,2.1vmin,300%)*${text})!important}`}</style>;
}

/**
 * A TV or a second window that only shows the table. The controls and the mouse pointer only appear when somebody
 * moves the mouse or touches the screen.
 */
export function BigScreen() {
  const visit = useOnline((state) => state.guest?.visit);
  const awake = useAwake();
  const full = useSyncExternalStore(onFullscreen, isFull);
  const navigate = useNavigate();
  if (visit?.as !== 'spectator') return null;
  const stop = async () => {
    const { leave } = await import('../joining');
    leave();
    // Only works in a window that the app opened itself.
    if (visit.here) window.close();
    void navigate('/watch');
  };
  return (
    <>
      <LargeType />
      {!awake && <style>{'*{cursor:none!important}'}</style>}
      <div
        className={cx(
          'cloth fixed top-3 left-3 z-40 flex items-center gap-1.5 rounded-card bg-panel p-1.5 text-ink shadow-pop transition-opacity duration-300',
          awake ? 'opacity-100' : 'opacity-0 focus-within:opacity-100',
        )}
      >
        {!visit.here && (
          <span className="nums px-2.5 text-soft">
            Code <strong className="text-ink">{formatRoomCode(visit.code)}</strong>
          </span>
        )}
        {document.fullscreenEnabled && (
          <Button
            size="sm"
            icon={full ? Minimize : Maximize}
            onClick={() =>
              void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})
            }
          >
            {full ? 'Leave full screen' : 'Full screen'}
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={DoorOpen} onClick={() => void stop()}>
          Stop showing it
        </Button>
      </div>
    </>
  );
}

const isFull = () => document.fullscreenElement !== null;
function onFullscreen(listener: () => void) {
  document.addEventListener('fullscreenchange', listener);
  return () => document.removeEventListener('fullscreenchange', listener);
}

function useAwake(): boolean {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let timer = setTimeout(() => setAwake(false), LINGER);
    const wake = () => {
      setAwake(true);
      clearTimeout(timer);
      timer = setTimeout(() => setAwake(false), LINGER);
    };
    window.addEventListener('pointermove', wake);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);
  return awake;
}
