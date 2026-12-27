import { ArrowLeft, DoorOpen, Plus } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { GiRadioTower } from 'react-icons/gi';
import { useLocation, useNavigate } from 'react-router';
import { formatRoomCode } from '@/core/sync/net/roomCode';
import { Avatar, Button, confirm, cx, Popover } from '@/ui';
import { inviteLink } from './config';
import { stop } from './InviteDialog';
import { Connection, CopyButton, Dot } from './parts';
import { seatedAs } from './records';
import { useGuests, useOnline, useRelayCount, type OnlineState } from './state';

/** The connection in one small button, on every screen while this window is online. */
export default function OnlineBadge() {
  const host = useOnline((state) => state.host);
  const guest = useOnline((state) => state.guest);
  if (host?.table.reach === 'everyone') return <HostBadge host={host} />;
  if (guest) return <GuestBadge guest={guest} />;
  return null;
}

/** In the bar on top of an open table there is only room below. Everywhere else the badge is at the left edge. */
const useSide = () => (useLocation().pathname.startsWith('/play/') ? 'bottom' : 'right');

function BadgeButton({
  tone,
  label,
  children,
  ref,
  ...rest
}: {
  tone: 'good' | 'warn' | 'bad';
  label: string;
  children: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}) {
  const atTable = useSide() === 'bottom';
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cx(
        'flex h-11 max-w-50 items-center gap-3 rounded-control px-3 font-semibold transition-colors hover:bg-white/14',
        'max-md:h-auto max-md:flex-col max-md:gap-0.5 max-md:py-1.5 max-md:text-xs',
      )}
      {...rest}
    >
      <span className="relative shrink-0">
        <GiRadioTower size={24} />
        <Dot tone={tone} className="absolute -right-1 -bottom-0.5 ring-2 ring-black/30" />
      </span>
      <span className={cx('truncate', atTable ? 'max-lg:sr-only' : 'md:max-lg:sr-only')}>{children}</span>
    </button>
  );
}

function HostBadge({ host }: { host: NonNullable<OnlineState['host']> }) {
  const relays = useRelayCount() ?? 0;
  const guests = useGuests();
  const side = useSide();
  const waiting = guests.filter((guest) => guest.stage === 'waiting').length;
  const inside = guests.filter((guest) => guest.stage === 'in');
  const tone = relays === 0 ? 'bad' : waiting > 0 ? 'warn' : 'good';
  const words =
    waiting > 0 ? `${waiting} waiting` : inside.length === 1 ? '1 connected' : `${inside.length} connected`;
  return (
    <Popover
      label="Online table"
      place={side}
      align="end"
      className="w-88"
      trigger={(props) => (
        <BadgeButton {...props} tone={tone} label={`Online table, ${words}`}>
          {words}
        </BadgeButton>
      )}
    >
      {(close) => (
        <div className="grid gap-4">
          <div>
            <h2 className="font-display text-3xl">Online table</h2>
            <p className="mt-1 text-sm text-soft">
              {relays > 0
                ? 'Open to everyone with the code. Keep this window open while you play.'
                : 'No connection at the moment. The app keeps trying, and players come back by themselves.'}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-control bg-sunken py-1.5 pr-1.5 pl-3">
            <span className="nums flex-1 text-xl font-bold tracking-wide">
              {formatRoomCode(host.table.code)}
            </span>
            <CopyButton text={inviteLink(host.invite)} size="sm">
              Copy link
            </CopyButton>
          </div>
          {inside.length > 0 && (
            <ul className="grid gap-2">
              {inside.map((guest) => (
                <li key={guest.key} className="flex items-center gap-2.5">
                  <Avatar name={guest.name} color={guest.color} size={28} />
                  <span className="min-w-0 flex-1 truncate font-medium">{guest.name}</span>
                  <Connection status={guest.status} />
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              icon={Plus}
              onClick={() => {
                close();
                useOnline.setState({ inviting: true });
              }}
            >
              Invite players
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                close();
                void stop();
              }}
            >
              Stop
            </Button>
          </div>
        </div>
      )}
    </Popover>
  );
}

const PHASE: Record<string, string> = {
  calling: 'Looking for the table',
  entering: 'Coming in',
  waiting: 'Waiting at the door',
  lost: 'Reconnecting',
};

function GuestBadge({ guest }: { guest: NonNullable<OnlineState['guest']> }) {
  const { visit, phase, status } = guest;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const side = useSide();
  const inside = phase.at === 'in';
  const atTable = visit.sessionId !== undefined && pathname === `/play/${visit.sessionId}`;
  const tone = inside ? (status?.quiet ? 'bad' : 'good') : phase.at === 'lost' ? 'bad' : 'warn';
  // On the table screen its name is right beside this button.
  const words = inside ? (atTable ? 'Connected' : visit.name) : (PHASE[phase.at] ?? 'Online');
  return (
    <Popover
      label="Your seat at the online table"
      place={side}
      align="end"
      className="w-80"
      trigger={(props) => (
        <BadgeButton {...props} tone={tone} label={`Online table: ${words}`}>
          {words}
        </BadgeButton>
      )}
    >
      {(close) => (
        <div className="grid gap-4">
          <div>
            <h2 className="font-display text-3xl">{visit.name}</h2>
            <p className="mt-1 text-sm text-soft">
              {visit.hostName ? `${visit.hostName} runs this table. ` : ''}
              You are here as {seatedAs(visit).name}.
            </p>
          </div>
          {inside ? <Connection status={status} /> : <p className="text-sm">{PHASE[phase.at]}…</p>}
          <div className="flex flex-wrap gap-2">
            {!atTable && visit.sessionId && (
              <Button
                size="sm"
                variant="primary"
                icon={ArrowLeft}
                onClick={() => {
                  close();
                  void navigate(`/play/${visit.sessionId}`);
                }}
              >
                Back to the table
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={DoorOpen}
              onClick={() => {
                close();
                void confirm({
                  title: 'Leave the table?',
                  body: 'Your character stays at the table, and your copy at home is up to date. You can come back with the same code.',
                  action: 'Leave the table',
                }).then(async (sure) => {
                  if (!sure) return;
                  const { leave } = await import('./joining');
                  leave();
                  void navigate('/online');
                });
              }}
            >
              Leave the table
            </Button>
          </div>
        </div>
      )}
    </Popover>
  );
}
