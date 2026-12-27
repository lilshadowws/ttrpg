import type { Id } from '@/core/session/types';
import type { ChatMessage } from '@/core/sync/slices/chat';
import { formulaProblem } from '@/features/dice/engine/notation';

/** What a line in the chat box means: plain talk, or a command such as "/w Ana I have the key". */

/** Somebody at the table, with every name they go by: their own and those of their characters. */
export interface Reader {
  id: Id;
  isGm: boolean;
  names: readonly string[];
}

export type Meaning =
  /** No command. Said in the way that is set beside the box. */
  | { do: 'talk'; text: string }
  | { do: 'say'; kind: ChatMessage['kind']; text: string; to?: Id[] }
  | { do: 'roll'; formula: string; label?: string; secret: boolean }
  /** From now on, write to these people. */
  | { do: 'address'; to: Id[] }
  | { do: 'help' }
  | { do: 'nothing'; problem: string };

export interface Command {
  use: string;
  help: string;
  gmOnly?: boolean;
}

/** For the help next to the chat box. */
export const COMMANDS: readonly Command[] = [
  { use: '/me opens the door', help: 'Say what you do' },
  { use: '/w Ana I have the key', help: 'Whisper to one person' },
  { use: '/gm Can I hide here?', help: 'Whisper to the game master' },
  { use: '/r 2d6+3 Fall damage', help: 'Roll dice' },
  { use: '/sr 1d20', help: 'Roll so that only you and the game master see it' },
  { use: '/story The candles go out.', help: 'Tell the story', gmOnly: true },
];

const WORDS: Record<string, 'act' | 'whisper' | 'gm' | 'roll' | 'secret' | 'story' | 'help'> = {
  me: 'act',
  act: 'act',
  em: 'act',
  w: 'whisper',
  whisper: 'whisper',
  tell: 'whisper',
  gm: 'gm',
  dm: 'gm',
  r: 'roll',
  roll: 'roll',
  sr: 'secret',
  gr: 'secret',
  gmroll: 'secret',
  story: 'story',
  narrate: 'story',
  help: 'help',
  '?': 'help',
};

const nothing = (problem: string): Meaning => ({ do: 'nothing', problem });

export function readLine(line: string, readers: readonly Reader[], isGm: boolean): Meaning {
  const text = line.trim();
  if (!text) return nothing('Write something first.');
  const command = /^\/([\p{L}?]+)(?:\s+([\s\S]*))?$/u.exec(text);
  // "/" alone or in front of something else is just talk, such as "/ maybe".
  if (!command) return { do: 'talk', text };
  const word = command[1].toLowerCase();
  const rest = (command[2] ?? '').trim();
  switch (WORDS[word]) {
    case 'act':
      return rest
        ? { do: 'say', kind: 'act', text: rest }
        : nothing('Write what you do after it, such as “/me opens the door”.');
    case 'story':
      if (!isGm) return nothing('Only the game master tells the story. Use “/me” for what you do.');
      return rest
        ? { do: 'say', kind: 'story', text: rest }
        : nothing('Write the text after it, such as “/story The candles go out.”');
    case 'gm': {
      const to = readers.filter((reader) => reader.isGm).map((reader) => reader.id);
      if (to.length === 0) return nothing('You are the game master yourself.');
      return rest ? { do: 'say', kind: 'say', text: rest, to } : { do: 'address', to };
    }
    case 'whisper':
      return whisper(rest, readers);
    case 'roll':
      return roll(rest, false);
    case 'secret':
      return roll(rest, true);
    case 'help':
      return { do: 'help' };
    default:
      return nothing(`There is no command “/${word}”. Type “/help” to see them all.`);
  }
}

const fold = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Finds who is meant, even when only the beginning of the name is there: "/w an hello". */
function whisper(rest: string, readers: readonly Reader[]): Meaning {
  if (!rest) return nothing('Write a name after it, such as “/w Ana I have the key”.');
  const quoted = /^["“']([^"”']+)["”'][\s,:]*([\s\S]*)$/.exec(rest);
  const text = quoted ? quoted[1] : rest;
  const whole = readers
    .flatMap((reader) => reader.names.map((name) => ({ reader, name })))
    .filter(({ name }) => {
      const next = text[name.length];
      return fold(text.slice(0, name.length)) === fold(name) && (!next || /[\s,:]/.test(next));
    })
    .sort((a, b) => b.name.length - a.name.length)[0];
  let to: Id[];
  let message: string;
  if (whole) {
    to = [whole.reader.id];
    message = quoted ? quoted[2] : rest.slice(whole.name.length).replace(/^[\s,:]+/, '');
  } else {
    const [first] = text.split(/[\s,:]/);
    const start = fold(first);
    const found = readers.filter((reader) => reader.names.some((name) => fold(name).startsWith(start)));
    if (found.length === 0) return nothing(`Nobody here is called “${first}”.`);
    if (found.length > 1) {
      return nothing(`Do you mean ${found.map((reader) => reader.names[0]).join(' or ')}?`);
    }
    to = [found[0].id];
    message = quoted ? quoted[2] : rest.slice(first.length).replace(/^[\s,:]+/, '');
  }
  return message.trim() ? { do: 'say', kind: 'say', text: message.trim(), to } : { do: 'address', to };
}

/** The longest beginning that is a formula. What follows is what the roll is for. */
function roll(rest: string, secret: boolean): Meaning {
  if (!rest) return nothing('Write the dice after it, such as “/r 2d6+3”.');
  const words = rest.split(/\s+/);
  for (let count = words.length; count > 0; count--) {
    const formula = words.slice(0, count).join(' ');
    if (formulaProblem(formula) !== null) continue;
    const label = words
      .slice(count)
      .join(' ')
      .replace(/^[#:,-]+\s*/, '');
    return { do: 'roll', formula, secret, ...(label && { label }) };
  }
  return nothing(`These dice can’t be read. Write them such as “2d6+3”.`);
}
