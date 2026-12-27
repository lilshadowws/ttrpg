import { useLocation } from 'react-router';
import { useIsGm } from '@/core/session/hooks';
import { cx } from '@/ui';
import { ShownHandout } from '../handouts/ShownHandout';
import { AtTheDoor } from '../people/PeoplePanel';
import { useGuests } from '../state';
import { ChatBubbles } from './ChatBubbles';
import { OwnCharacters } from './OwnCharacters';
import { RaisedHands } from './RaisedHands';

/** What can appear on top of the screen while a table is open, wherever the person is in the app. */
export default function AtTable() {
  const { pathname } = useLocation();
  return (
    <>
      {/* Beside the board while playing, and away from the navigation everywhere else. */}
      <div
        className={cx(
          'pointer-events-none fixed z-30 grid w-88 max-w-[92vw] gap-2.5',
          pathname.startsWith('/play/') ? 'top-19 left-4' : 'top-4 right-4',
        )}
      >
        <Door />
        <RaisedHands />
        <OwnCharacters />
      </div>
      <ShownHandout />
      <ChatBubbles />
    </>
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
