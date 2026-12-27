import type { LogEntry, SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';

export interface Roller {
  name: string;
  color?: string;
  rolls: number;
  triumphs: number;
  disasters: number;
}

export interface Recap {
  /** When the evenings began and how long they lasted, newest last. A break of three hours starts a new one. */
  evenings: { from: number; to: number; rolls: number }[];
  rollers: Roller[];
  highest: LogEntry | null;
  events: LogEntry[];
}

const BREAK = 3 * 60 * 60 * 1000;

/** What the log says about the story so far. */
export function recapOf(session: SessionState): Recap {
  const log = sliceOf(session, 'log');
  const evenings: Recap['evenings'] = [];
  const rollers = new Map<string, Roller>();
  let highest: LogEntry | null = null;
  for (const entry of log) {
    const last = evenings.at(-1);
    const evening = last && entry.at - last.to < BREAK ? last : null;
    if (evening) evening.to = Math.max(evening.to, entry.at);
    else evenings.push({ from: entry.at, to: entry.at, rolls: 0 });
    if (!entry.roll || entry.roll.hidden) continue;
    evenings.at(-1)!.rolls++;
    const name = entry.name || session.participants[entry.byId]?.name || 'Somebody';
    const roller = rollers.get(name) ?? { name, color: entry.color, rolls: 0, triumphs: 0, disasters: 0 };
    roller.rolls++;
    if (entry.roll.outcome.critical && entry.roll.outcome.success !== false && entry.roll.outcome.tone !== 'disaster') roller.triumphs++;
    else if (entry.roll.outcome.tone === 'disaster') roller.disasters++;
    rollers.set(name, roller);
    // Damage and free rolls are left out, because more dice always win there.
    if (entry.roll.outcome.success !== undefined && (!highest?.roll || entry.roll.total > highest.roll.total)) highest = entry;
  }
  return { evenings, rollers: [...rollers.values()].sort((a, b) => b.rolls - a.rolls), highest, events: log.filter((entry) => entry.kind === 'event' && entry.text) };
}

const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' });
const hour = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false });

export const formatDay = (at: number) => day.format(at);
export const formatTime = (at: number) => hour.format(at);
/** "19:30 to 22:15", or one time when hardly anything happened. */
export const span = ({ from, to }: { from: number; to: number }) => (formatTime(from) === formatTime(to) ? formatTime(from) : `${formatTime(from)} to ${formatTime(to)}`);

/** The recap as text, to send to the group or keep in a notebook. */
export function recapText(session: SessionState, recap: Recap): string {
  const lines = [`# ${session.name}`, ''];
  for (const evening of recap.evenings) {
    lines.push(`## ${formatDay(evening.from)}, ${span(evening)}`, '');
    for (const event of recap.events) if (event.at >= evening.from && event.at <= evening.to) lines.push(`- ${event.name ? `${event.name}: ` : ''}${event.text}`);
    lines.push('');
  }
  if (recap.rollers.length) {
    lines.push('## Dice', '');
    for (const one of recap.rollers) lines.push(`- ${one.name}: ${one.rolls} ${one.rolls === 1 ? 'roll' : 'rolls'}${one.triumphs ? `, ${one.triumphs} critical` : ''}${one.disasters ? `, ${one.disasters} disastrous` : ''}`);
    lines.push('');
  }
  return lines.join('\n');
}
