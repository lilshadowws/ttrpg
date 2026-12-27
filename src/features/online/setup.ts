/** Registers online play with the app. Light on purpose: everything else loads when it is needed. */
import { MessageCircle, Scroll, Users } from 'lucide-react';
import { lazy } from 'react';
import { registerSessionOpener } from '@/core/session';
import { registerShellSlot } from '@/core/shell';

// After a reload, a hosted table opens for everyone again, and a player sits down where they were.
registerSessionOpener(async (id) => (await import('./returning')).openOnline(id));

registerShellSlot('status', { id: 'online', component: lazy(() => import('./OnlineBadge')) });
registerShellSlot('root', { id: 'online', component: lazy(() => import('./OnlineOverlays')) });

registerShellSlot('session', {
  id: 'chat',
  label: 'Chat',
  icon: MessageCircle,
  order: 40,
  component: lazy(() => import('./chat/ChatPanel')),
});
registerShellSlot('session', {
  id: 'handouts',
  label: 'Handouts',
  icon: Scroll,
  order: 60,
  component: lazy(() => import('./handouts/HandoutsPanel')),
});
registerShellSlot('session', {
  id: 'people',
  label: 'People',
  icon: Users,
  order: 70,
  component: lazy(() => import('./people/PeoplePanel')),
});
