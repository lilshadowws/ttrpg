import { Eye } from 'lucide-react';
import { useLocation } from 'react-router';
import { useIsGm, useSessionValue, useViewer } from '@/core/session/hooks';
import { useSessionTab } from '@/core/shell';
import { usePref } from '@/core/storage';
import { cx } from '@/ui';
import { HeldUp, ShownHandout } from '../handouts/ShownHandout';
import { AtTheDoor } from '../people/PeoplePanel';
import { useGuests } from '../state';
import { BigScreen } from './BigScreen';
import { ChatBubbles, Narration } from './ChatBubbles';
import { OwnCharacters } from './OwnCharacters';
import { RaisedHands } from './RaisedHands';

/**
 * What can appear on top of the screen while a table is open, wherever the person is in the app. On the table it
 * stays on the board: --side is the width of the side panel, --low its height on a phone.
 */
export default function AtTable() {
  const { pathname } = useLocation();
  const viewer = useViewer();
  const [panel] = usePref('play.panel', true);
  const tab = useSessionTab();
  const playing = pathname.startsWith('/play/');
  const beside = playing && panel && viewer?.role !== 'spectator';
  return (
    <div
      className={cx('contents', beside && 'max-md:[--low:calc((100dvh-3.75rem)*0.55)] md:[--side:25rem]')}
    >
      <div
        className={cx(
          'pointer-events-none fixed z-30 flex w-88 max-w-[92vw] flex-col gap-2.5',
          playing ? 'bottom-[calc(var(--low,0px)+1.25rem)] left-4' : 'top-4 right-4',
        )}
      >
        {!(beside && tab === 'people') && <Door />}
        <RaisedHands />
        <OnlyWatching />
        <HeldUp />
        <OwnCharacters />
        <ChatBubbles />
      </div>
      <Narration />
      <ShownHandout />
      <BigScreen />
    </div>
  );
}

/** So that nobody wonders why their figure doesn't move. */
function OnlyWatching() {
  const phase = useSessionValue((session) => session.phase);
  const role = useViewer()?.role;
  if (phase !== 'paused' || role !== 'player') return null;
  return (
    <div
      role="status"
      className="paper pointer-events-auto flex animate-rise items-center gap-3 rounded-card bg-panel px-4 py-3 shadow-pop"
    >
      <Eye size={22} className="shrink-0 text-accent-text" />
      <p>
        <strong className="font-semibold">Watch and chat for now</strong>
        <span className="block text-sm text-soft">The game master is setting something up.</span>
      </p>
    </div>
  );
}

function Door() {
  const isGm = useIsGm();
  const waiting = useGuests().filter((guest) => guest.stage === 'waiting');
  if (!isGm) return null;
  return waiting.map((guest) => (
    <AtTheDoor key={guest.key} guest={guest} className="pointer-events-auto animate-rise !shadow-pop" />
  ));
}
