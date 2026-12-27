import { FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { fileName, saveFile } from '@/core/files';
import { useSession } from '@/core/session';
import { Button, Dialog, EmptyState, Markdown } from '@/ui';
import { formatDay, formatTime, recapOf, recapText, span } from './recap';

/** What happened so far: for the beginning of the next evening, and for whoever missed one. */
export function RecapDialog({ onClose }: { onClose: () => void }) {
  const session = useSession()!;
  const recap = recapOf(session);
  const lucky = recap.rollers.filter((one) => one.triumphs > 0).sort((a, b) => b.triumphs - a.triumphs)[0];
  const unlucky = recap.rollers.filter((one) => one.disasters > 0).sort((a, b) => b.disasters - a.disasters)[0];
  const busy = recap.rollers[0];
  return (
    <Dialog
      open
      size="lg"
      onClose={onClose}
      title="The story so far"
      actions={
        <Button icon={FileText} disabled={!recap.evenings.length} onClick={() => saveFile(recapText(session, recap), fileName(`${session.name}, the story so far`, 'md'), 'text/markdown')}>
          Save as text
        </Button>
      }
    >
      {recap.evenings.length === 0 ? (
        <EmptyState title="Nothing has happened yet">Rolls, rests and what you write into the log show up here.</EmptyState>
      ) : (
        <div className="grid gap-8">
          {busy && (
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Fact label="Threw the most dice" name={busy.name}>
                {busy.rolls} {busy.rolls === 1 ? 'roll' : 'rolls'}
              </Fact>
              {recap.highest?.roll && (
                <Fact label="Highest roll" name={recap.highest.name || session.participants[recap.highest.byId]?.name || 'Somebody'}>
                  {recap.highest.roll.total} on {recap.highest.roll.request.label}
                </Fact>
              )}
              {lucky && (
                <Fact label="Luckiest" name={lucky.name}>
                  {lucky.triumphs} critical {lucky.triumphs === 1 ? 'roll' : 'rolls'}
                </Fact>
              )}
              {unlucky && (
                <Fact label="Hated by the dice" name={unlucky.name}>
                  {unlucky.disasters} {unlucky.disasters === 1 ? 'disaster' : 'disasters'}
                </Fact>
              )}
            </dl>
          )}
          {recap.evenings.toReversed().map((evening) => {
            const events = recap.events.filter((event) => event.at >= evening.from && event.at <= evening.to);
            return (
              <section key={evening.from}>
                <h3 className="font-display text-2xl">{formatDay(evening.from)}</h3>
                <p className="nums text-sm text-soft">
                  {[span(evening), evening.rolls > 0 && `${evening.rolls} ${evening.rolls === 1 ? 'roll' : 'rolls'}`].filter(Boolean).join(', ')}
                </p>
                <ul className="mt-3 grid gap-2">
                  {events.map((event) => (
                    <li key={event.id} className="flex gap-4">
                      <span className="nums w-12 shrink-0 text-sm leading-6 text-faint">{formatTime(event.at)}</span>
                      <div className="min-w-0">
                        {event.name && <span className="font-semibold">{event.name} </span>}
                        <Markdown className="inline">{event.text ?? ''}</Markdown>
                      </div>
                    </li>
                  ))}
                  {events.length === 0 && <li className="text-soft">Only dice, no words. Write into the log what you want to remember.</li>}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}

function Fact({ label, name, children }: { label: string; name: string; children: ReactNode }) {
  return (
    <div className="rounded-card bg-raised p-4">
      <dt className="text-sm text-soft">{label}</dt>
      <dd className="mt-1 font-display text-2xl">{name}</dd>
      <dd className="nums text-soft">{children}</dd>
    </div>
  );
}
