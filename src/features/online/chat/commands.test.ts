import { describe, expect, it } from 'vitest';
import { readLine, type Reader } from './commands';

const readers: Reader[] = [
  { id: 'gm', isGm: true, names: ['Greta'] },
  { id: 'ana', isGm: false, names: ['Ana', 'Brom Ironfoot'] },
  { id: 'anton', isGm: false, names: ['Anton', 'Zoë'] },
  { id: 'annabel', isGm: false, names: ['Ana Belle'] },
];
const read = (line: string, isGm = false) => readLine(line, readers, isGm);

describe('lines in the chat box', () => {
  it('are plain talk most of the time', () => {
    expect(read('  Hello there ')).toEqual({ do: 'talk', text: 'Hello there' });
    expect(read('/ maybe')).toEqual({ do: 'talk', text: '/ maybe' });
    expect(read('1/2 of it')).toEqual({ do: 'talk', text: '1/2 of it' });
    expect(read('   ').do).toBe('nothing');
  });

  it('describe what somebody does', () => {
    expect(read('/me opens the door')).toEqual({ do: 'say', kind: 'act', text: 'opens the door' });
    expect(read('/me').do).toBe('nothing');
  });

  it('tell the story, for the game master only', () => {
    expect(read('/story The candles go out.', true)).toEqual({
      do: 'say',
      kind: 'story',
      text: 'The candles go out.',
    });
    expect(read('/story The candles go out.').do).toBe('nothing');
  });

  it('whisper to people by any of their names', () => {
    const to = (id: string, text: string) => ({ do: 'say', kind: 'say', text, to: [id] });
    expect(read('/w Ana I have the key')).toEqual(to('ana', 'I have the key'));
    expect(read('/w ana: I have the key')).toEqual(to('ana', 'I have the key'));
    expect(read('/w Ana Belle I have the key')).toEqual(to('annabel', 'I have the key'));
    expect(read('/w brom ironfoot run')).toEqual(to('ana', 'run'));
    expect(read('/w brom run')).toEqual(to('ana', 'run'));
    expect(read('/whisper zoe run')).toEqual(to('anton', 'run'));
    expect(read('/w "Brom Ironfoot" run')).toEqual(to('ana', 'run'));
    expect(read('/gm Can I hide?')).toEqual(to('gm', 'Can I hide?'));
  });

  it('ask when a name is not clear', () => {
    expect(read('/w an hello')).toEqual({ do: 'nothing', problem: 'Do you mean Ana or Anton or Ana Belle?' });
    expect(read('/w bob hello')).toEqual({ do: 'nothing', problem: 'Nobody here is called “bob”.' });
  });

  it('choose who to write to when there is no text yet', () => {
    expect(read('/w Anton')).toEqual({ do: 'address', to: ['anton'] });
    expect(read('/gm')).toEqual({ do: 'address', to: ['gm'] });
  });

  it('roll dice, with what they are for', () => {
    expect(read('/r 2d6+3')).toEqual({ do: 'roll', formula: '2d6+3', secret: false });
    expect(read('/r 2d6 + 3 Fall damage')).toEqual({
      do: 'roll',
      formula: '2d6 + 3',
      label: 'Fall damage',
      secret: false,
    });
    expect(read('/roll 1d20 # to hit')).toEqual({
      do: 'roll',
      formula: '1d20',
      label: 'to hit',
      secret: false,
    });
    expect(read('/sr d20')).toEqual({ do: 'roll', formula: 'd20', secret: true });
    expect(read('/r hello').do).toBe('nothing');
    expect(read('/r').do).toBe('nothing');
  });

  it('say when a command does not exist', () => {
    expect(read('/dance').do).toBe('nothing');
    expect(read('/help')).toEqual({ do: 'help' });
  });
});
