import type { Verdict } from '@/core/session';
import type { Character } from '@/core/types/character';
import { toast } from '@/ui';
import { useOnline } from './state';

/** What other parts of the app may use from online play. The engines load on the first call. */
export { PickCharacter } from './people/PickCharacter';
export { useOnline } from './state';

/** Lets others join the open session with a code, and shows that code. For the game master. */
export async function hostOnline(): Promise<Verdict> {
  const { hostOnline: open } = await import('./hosting');
  const verdict = await open();
  if (verdict.ok) useOnline.setState({ inviting: true });
  else toast({ text: verdict.reason, tone: 'bad' });
  return verdict;
}

/** Sends everyone on other devices home. The session goes on here. */
export async function stopOnline(): Promise<void> {
  await (await import('./hosting')).stopOnline();
}

/** A player gets up from the table. */
export async function leaveTable(): Promise<void> {
  (await import('./joining')).leave();
}

/**
 * Brings a character from this device's library to the open table, with its picture and the homebrew it needs.
 * It goes to whoever holds the device, to the given person, or with null to nobody yet.
 */
export async function bringCharacter(character: Character, ownerId?: string | null): Promise<Verdict> {
  return (await import('./bringing')).bringCharacter(character, ownerId);
}

const SECOND_WINDOW = 'tabletop-second-window';

/**
 * Shows the table in its own window, without anything that only the game master may know. For a second screen or a
 * TV. Call it directly in a click handler, otherwise the browser blocks the window.
 */
export function openSecondWindow(): void {
  const address = `${location.href.replace(/#.*$/, '')}#/watch`;
  const opened = window.open(address, SECOND_WINDOW, 'popup,width=1280,height=800');
  if (!opened) {
    toast({ text: 'The browser blocked the window. Allow pop-ups for this page.', tone: 'bad' });
    return;
  }
  opened.focus();
  void import('./hosting')
    .then(({ showTableIn }) => showTableIn(opened))
    .then((verdict) => {
      if (!verdict.ok) toast({ text: verdict.reason, tone: 'bad' });
    });
}
