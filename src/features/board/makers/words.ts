/** Names for places that nobody has been to yet. */
import type { Sketch } from '../presets/sketch';

const LISTS = {
  dungeon: [
    ['Vault', 'Halls', 'Cellars', 'Prison', 'Archive', 'Undercroft', 'Maze'],
    ['of the Patient King', 'of Salt', 'of the Ninth Key', 'under Crow Street', 'of Whispers', 'of the Drowned Clock', 'of the Last Locksmith', 'without a Door'],
  ],
  cave: [
    ['Dripping', 'Hungry', 'Old', 'Crooked', 'Singing', 'Blind', 'Shivering'],
    ['Hollow', 'Gullet', 'Grotto', 'Burrow', 'Deep', 'Warren'],
  ],
  forest: [
    ['Fox', 'Bramble', 'Needle', 'Owl', 'Moth', 'Thistle', 'Grey', 'Antler'],
    ['Wood', 'Thicket', 'Glade', 'Dell', 'Copse', 'Weald'],
  ],
  village: [
    ['Ash', 'Barley', 'Goose', 'Mill', 'Stone', 'Apple', 'Low', 'Nettle', 'Candle'],
    ['ford', 'ham', 'wick', 'stead', 'brook', 'field', 'cross'],
  ],
} as const;

export function nameOf(s: Sketch, kind: keyof typeof LISTS): string {
  const [first, second] = LISTS[kind];
  const [a, b] = [s.one<string>(first), s.one<string>(second)];
  return kind === 'village' ? a + b : kind === 'dungeon' ? `${a} ${b}` : `The ${a} ${b}`;
}
