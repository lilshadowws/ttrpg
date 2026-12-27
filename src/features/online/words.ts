import type { LinkStatus } from '@/core/sync/net/link';
import type { Farewell } from './state';

/** The sentences about connections, in one place, so that every screen says the same thing. */

export interface ConnectionWords {
  text: string;
  tone: 'good' | 'warn' | 'bad';
  /** Longer, for a tooltip. */
  detail: string;
}

export function connectionWords(status: LinkStatus | null): ConnectionWords {
  if (!status || !status.via) {
    return { text: 'Connecting', tone: 'warn', detail: 'Looking for a way through.' };
  }
  if (status.quiet) {
    return {
      text: 'No answer',
      tone: 'bad',
      detail: 'Nothing has arrived for some seconds. The app keeps trying.',
    };
  }
  const delay = status.delay === null ? '' : `, ${Math.max(1, Math.round(status.delay))} ms`;
  if (status.via === 'tab') {
    return { text: 'Same computer', tone: 'good', detail: 'A window of this browser.' };
  }
  if (status.via === 'direct') {
    return { text: `Direct${delay}`, tone: 'good', detail: 'Connected straight to each other.' };
  }
  return {
    text: `Relay${delay}`,
    tone: (status.delay ?? 0) > 1_500 ? 'warn' : 'good',
    detail: 'A direct connection was not possible, so a relay passes the encrypted messages on.',
  };
}

export function farewellWords(farewell: Farewell): { title: string; body: string } {
  switch (farewell.why) {
    case 'moved':
      return {
        title: 'This table moved',
        body: 'It is open in another window of this browser now. Everything is saved there.',
      };
    case 'replaced':
      return {
        title: 'You moved to another window',
        body: 'You opened this table a second time. Go on in the other window.',
      };
    case 'closed':
      return {
        title: 'The table is closed',
        body: 'The game master ended the online game. The same code works again when they open it next time.',
      };
    case 'removed':
      return {
        title: 'You are no longer at this table',
        body: 'The game master removed you. Talk to them if this was a mistake.',
      };
    case 'declined':
      return {
        title: 'You were not let in',
        body: 'The game master turned the request down. Talk to them if this was a mistake.',
      };
    case 'locked':
      return {
        title: 'This table lets nobody new in',
        body: 'Ask the game master to unlock it, then try again.',
      };
    case 'full':
      return { title: 'This table is full', body: 'There is no free seat left.' };
    case 'impostor':
      return {
        title: 'This is not the table from your invite',
        body: 'Someone else answered for this code. Ask the game master for a new link.',
      };
    case 'newer-app':
      return {
        title: 'The game master has an older version',
        body: 'Ask them to reload the app in their browser, then try again.',
      };
    case 'older-app':
      return {
        title: 'Your app is out of date',
        body: 'Reload this page to get the version that the table uses.',
      };
  }
}
