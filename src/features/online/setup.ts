/** Registers online play with the app. Light on purpose: everything else loads when it is needed. */
import { MessageCircle, Scroll, Users } from 'lucide-react';
import { lazy } from 'react';
import { registerSessionOpener } from '@/core/session';
import { registerShellSlot } from '@/core/shell';
import { useUnreadCount } from './chat/state';
import { useNewHandouts } from './handouts/state';
import { useGuests, useOnline } from './state';

// After a reload, a hosted table opens for everyone again, and a player sits down where they were.
registerSessionOpener(async (id) => (await import('./returning')).openOnline(id));

registerShellSlot('status', {
  id: 'hand',
  order: 40,
  component: lazy(() => import('./notices/RaisedHands')),
});
registerShellSlot('status', { id: 'online', component: lazy(() => import('./OnlineBadge')) });
registerShellSlot('root', { id: 'online', component: lazy(() => import('./OnlineOverlays')) });

registerShellSlot('session', {
  id: 'handouts',
  label: 'Handouts',
  icon: Scroll,
  order: 60,
  useCount: useNewHandouts,
  component: lazy(() => import('./handouts/HandoutsPanel')),
});

const ChatPanel = lazy(() => import('./chat/ChatPanel'));
const PeoplePanel = lazy(() => import('./people/PeoplePanel'));
const usePeopleAtTheDoor = () => useGuests().filter((guest) => guest.stage === 'waiting').length;

/** At one device people talk to each other. So the chat, and the list of who is connected, only come with online play. */
const removers = new Map<string, () => void>();
function follow(id: string, wanted: boolean, add: () => () => void) {
  if (wanted === removers.has(id)) return;
  if (wanted) removers.set(id, add());
  else {
    removers.get(id)?.();
    removers.delete(id);
  }
}
useOnline.subscribe(({ host, guest }) => {
  const hosting = host?.table.reach === 'everyone';
  const playing = guest?.visit.as === 'player' && ['in', 'lost'].includes(guest.phase.at);
  follow('chat', hosting || playing, () =>
    registerShellSlot('session', {
      id: 'chat',
      label: 'Chat',
      icon: MessageCircle,
      order: 40,
      useCount: useUnreadCount,
      component: ChatPanel,
    }),
  );
  follow('people', hosting, () =>
    registerShellSlot('session', {
      id: 'people',
      label: 'People',
      icon: Users,
      order: 70,
      useCount: usePeopleAtTheDoor,
      component: PeoplePanel,
    }),
  );
});
