import { Ban, RefreshCw } from 'lucide-react';
import { useSlice } from '@/core/session/hooks';
import { dispatch } from '@/core/session';
import { Button, confirm, Dialog, Notice, Switch, toast } from '@/ui';
import { inviteLink, linksWorkElsewhere } from './config';
import { CodePlate, CopyButton, Dot, QrCode } from './parts';
import { useOnline, useRelayCount } from './state';

/** Shows the game master how others get to the table, and who may come in. */
export function InviteDialog() {
  const host = useOnline((state) => state.host);
  const inviting = useOnline((state) => state.inviting);
  if (!host || !inviting) return null;
  const close = () => useOnline.setState({ inviting: false });
  const link = inviteLink(host.invite);
  return (
    <Dialog
      open
      onClose={close}
      title="Invite your players"
      description="They open the link, or type the code under “Play online”. Nobody needs an account."
    >
      <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid content-start gap-3">
          <CodePlate code={host.table.code} />
          <CopyButton text={link} variant="primary" full>
            Copy the invite link
          </CopyButton>
          <Reach />
        </div>
        <QrCode text={link} size={184} className="justify-self-center" />
      </div>
      {!linksWorkElsewhere() && (
        <Notice tone="warn" className="mt-5">
          You opened the app from this computer, so the link only works here. Players on other devices can open the
          app themselves and type the code.
        </Notice>
      )}
      <DoorRules className="mt-6" />
      <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5">
        <Button size="sm" icon={RefreshCw} variant="ghost" onClick={() => void renew()}>
          Make a new code
        </Button>
        <Button size="sm" icon={Ban} variant="ghost" onClick={() => void stop()}>
          Stop playing online
        </Button>
      </div>
    </Dialog>
  );
}

/** Can players get here at all right now? */
export function Reach() {
  const relays = useRelayCount();
  if (relays === null) return null;
  return (
    <p className="flex items-center gap-2 text-sm text-soft" role="status">
      <Dot tone={relays > 0 ? 'good' : 'warn'} />
      {relays > 0 ? 'The table is open. Keep this window open while you play.' : 'Opening the table…'}
    </p>
  );
}

/** Who may come in, and what players may do on their own. */
export function DoorRules({ className }: { className?: string }) {
  const room = useSlice('room');
  if (!room) return null;
  const set = (payload: Partial<Pick<typeof room, 'locked' | 'askFirst' | 'freeCharacters'>>) =>
    void dispatch({ type: 'room/settings', payload });
  return (
    <div className={className}>
      <Switch
        label="Ask me before someone comes in"
        hint="People who were here before come back without asking."
        checked={room.askFirst}
        onChange={(askFirst) => set({ askFirst })}
      />
      <Switch
        label="Let nobody new in"
        checked={room.locked}
        onChange={(locked) => set({ locked })}
      />
      <Switch
        label="Players may take characters that nobody plays"
        checked={room.freeCharacters}
        onChange={(freeCharacters) => set({ freeCharacters })}
      />
    </div>
  );
}

async function renew(): Promise<void> {
  const sure = await confirm({
    title: 'Make a new code?',
    body: 'Everyone at the table is sent home, and the old code and link stop working. They can come back with the new one.',
    action: 'Make a new code',
  });
  if (!sure) return;
  const { changeCode } = await import('./hosting');
  const verdict = await changeCode();
  if (verdict.ok) useOnline.setState({ inviting: true });
  else toast({ text: verdict.reason, tone: 'bad' });
}

export async function stop(): Promise<void> {
  const sure = await confirm({
    title: 'Stop playing online?',
    body: 'Everyone on another device is sent home. The game stays open here, and you can invite them again with the same code.',
    action: 'Stop playing online',
  });
  if (!sure) return;
  const { stopOnline } = await import('./hosting');
  await stopOnline();
}
