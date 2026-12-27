import { lazy, Suspense } from 'react';
import { useBackendKind } from '@/core/session/hooks';
import { ConnectionBanner } from './notices/ConnectionBanner';
import { Goodbye } from './notices/Goodbye';
import { useOnline } from './state';

const AtTable = lazy(() => import('./notices/AtTable'));
const InviteDialog = lazy(() => import('./InviteDialog').then((module) => ({ default: module.InviteDialog })));

/** Everything about online play that can appear on top of any screen. */
export default function OnlineOverlays() {
  const open = useBackendKind() !== null;
  const inviting = useOnline((state) => state.inviting);
  return (
    <>
      <ConnectionBanner />
      <Goodbye />
      <Suspense fallback={null}>{open && <AtTable />}</Suspense>
      <Suspense fallback={null}>{inviting && <InviteDialog />}</Suspense>
    </>
  );
}
