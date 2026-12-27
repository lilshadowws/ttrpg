import { group, live, plainDice, respec, rollType, spec, sumDice } from '../shared/roll';
import type { DiceGroup, RolledDie, RollOutcome, RollSpec, RollType } from '../types';

export const GAME = 'twilight-sword';

export const ABILITIES = [
  { id: 'strength', label: 'Strength', short: 'STR', help: 'Hit hard, lift, push and parry. It also decides how much you can carry.' },
  { id: 'agility', label: 'Agility', short: 'AGI', help: 'Dodge, climb, jump and fight with light weapons.' },
  { id: 'vitality', label: 'Vitality', short: 'VIT', help: 'Endure cold, heat, poison and long roads. It also gives you Hearts.' },
  { id: 'perception', label: 'Perception', short: 'PER', help: 'Notice what is hidden. Aim bows and everything you throw.' },
  { id: 'will', label: 'Will', short: 'WIL', help: 'Stay brave, and stay awake when you should be on the ground.' },
  { id: 'knowledge', label: 'Knowledge', short: 'KNO', help: 'Remember old stories, read strange signs and cast arcane spells.' },
  { id: 'charisma', label: 'Charisma', short: 'CHA', help: 'Talk, trade, sing and ask for blessings.' },
  { id: 'stealth', label: 'Stealth', short: 'STE', help: 'Move without being seen or heard.' },
] as const;

export type AbilityId = (typeof ABILITIES)[number]['id'];

export const abilityLabel = (id: string): string => ABILITIES.find((ability) => ability.id === id)?.label ?? id;

/** Rolls of one d12 where low is good. */
const UNDER = new Set(['test', 'attack', 'cast', 'dodge', 'parry', 'last-stand', 'durability', 'initiative']);

export const targets = [
  { label: 'You are bad at it', value: 5 },
  { label: 'So so', value: 6 },
  { label: 'Good', value: 7 },
  { label: 'Very good', value: 8 },
  { label: 'Great', value: 9 },
  { label: 'Nobody is better', value: 10 },
];

const under = { edge: 'keep-of-two' as const, compare: 'at-most' as const, targetLabel: 'Ability', targets };
const d12 = (): DiceGroup[] => [group(1, 12, 'main', { color: '#1fa79c' })];

export const ROLL_TYPES: RollType[] = [
  rollType('test', 'Core', 'Test', 'One d12. Roll your ability or lower. A 1 is perfect, a 12 always goes wrong.', d12(), under),
  rollType('attack', 'Combat', 'Attack', 'Strength for heavy weapons, Agility for light ones, Perception for bows. Roll it or lower to hit.', d12(), under),
  rollType('dodge', 'Combat', 'Dodge', 'Your reaction. Roll your Agility or lower and the attack misses you.', d12(), under),
  rollType('parry', 'Combat', 'Parry', 'Your reaction with a weapon or a shield. Roll your Strength or lower.', d12(), under),
  rollType('cast', 'Combat', 'Cast a spell', 'Knowledge for arcane spells, Charisma for blessings and songs. Roll it or lower.', d12(), under),
  rollType('last-stand', 'Combat', 'Stay awake', 'When you have no Hearts left. Roll your Will or lower to stay on your feet.', d12(), under),
  rollType('initiative', 'Combat', 'Who goes first', 'Everyone rolls a d12 at the start of a fight. The lowest goes first.', d12(), { edge: 'keep-of-two', compare: 'none' }),
  rollType('damage', 'Combat', 'Damage', 'The die of your weapon or spell. The target takes off its Armour.', [group(1, 8, 'damage')]),
  rollType('heal', 'Rest', 'Hearts back', 'How many Hearts come back.', [group(1, 12, 'heal')]),
  rollType('durability', 'Rest', 'Does it break?', 'When something could break, roll a d12. Higher than its number and it breaks. Otherwise the number goes down by 1.', d12(), under),
  rollType('monster-action', 'Game Master', 'What does it do? (4)', 'Most foes have four numbered actions. Roll a d4 and use the one with that number.', [group(1, 4, 'gm', { color: '#6d4bd8' })]),
  rollType('guardian-action', 'Game Master', 'What does it do? (6)', 'Big foes have six numbered actions. Roll a d6 and use the one with that number.', [group(1, 6, 'gm', { color: '#6d4bd8' })]),
  rollType('table', 'Game Master', 'Ideas', 'A d12 for the lists of weather, treasure and surprises.', d12()),
  ...plainDice(GAME, [2, 4, 6, 8, 10, 12, 20]),
];

export function test(label: string, ability: string, value: number, rest: { rollType?: string; edge?: number } = {}): RollSpec {
  const base = spec({ label, gameId: GAME, rollType: rest.rollType ?? 'test', dice: d12(), target: { label: ability, value } });
  return withEdge(base, rest.edge ?? 0);
}

export function dice(label: string, groups: DiceGroup[], rest: { rollType?: string; bonus?: { label: string; value: number }[]; type?: string } = {}): RollSpec {
  return spec({ label, gameId: GAME, rollType: rest.rollType ?? 'damage', dice: groups, ...(rest.bonus ? { parts: rest.bonus } : {}), ...(rest.type ? { damageType: rest.type } : {}) });
}

const edgeOf = (die: DiceGroup) => (die.keep ? (die.keep.mode === 'lowest' ? 1 : -1) : 0);

/** Two d12: keep the lower one with advantage, the higher one with disadvantage. One of each cancels out. */
export function withEdge(base: RollSpec, edge: number): RollSpec {
  const [die, ...rest] = base.dice;
  if (!die || !UNDER.has(base.rollType)) return base;
  const next = Math.max(-1, Math.min(1, edgeOf(die) + edge));
  const plain = { ...die, count: next ? 2 : 1 };
  delete plain.keep;
  return respec(base, { dice: [next ? { ...plain, keep: { mode: next > 0 ? 'lowest' : 'highest', count: 1 } } : plain, ...rest] });
}

/** Titles for: perfect, good, bad, very bad. */
const WORDS: Record<string, [string, string, string, string]> = {
  test: ['A perfect moment', 'It works', 'It does not work', 'It goes badly wrong'],
  attack: ['A perfect hit', 'You hit', 'You miss', 'You miss, and it costs you'],
  cast: ['The spell sings', 'The spell works', 'The spell fades', 'The spell turns on you'],
  dodge: ['Not even close', 'You dodge', 'It hits you', 'You run right into it'],
  parry: ['You turn it back', 'You parry', 'It gets through', 'It knocks your guard aside'],
  'last-stand': ['You rise as if nothing happened', 'You stay on your feet', 'You are knocked out', 'You are knocked out'],
  durability: ['It holds', 'It holds', 'It breaks', 'It breaks'],
};

export function interpret(base: RollSpec, rolled: RolledDie[]): RollOutcome {
  const kept = live(rolled);
  const total = sumDice(rolled) + base.modifier;
  if (base.rollType === 'monster-action' || base.rollType === 'guardian-action') {
    return { tone: 'neutral', total, title: `Action ${total}`, detail: 'Use the action with this number. If it makes no sense right now, take the one that does.', effects: [] };
  }
  if (base.rollType === 'initiative') {
    return { tone: 'neutral', total, title: String(total), detail: 'The lowest number goes first. Champions go before foes when it is a tie.', effects: [] };
  }
  if (base.rollType === 'heal') {
    return { tone: 'success', total, title: total === 1 ? '1 back' : `${total} back`, detail: '', effects: [] };
  }
  if (!UNDER.has(base.rollType)) {
    return { tone: 'neutral', total, title: String(total), detail: '', effects: [] };
  }

  const value = kept[0]?.value ?? 0;
  const words = WORDS[base.rollType] ?? WORDS.test;
  const lasting = base.rollType === 'durability';
  if (!base.target) {
    if (value === 1) return { tone: 'critical', total: value, title: '1, a perfect roll', detail: 'It works, whatever the ability.', effects: [] };
    if (value === 12) return { tone: 'fumble', total: value, title: '12, the worst roll', detail: 'It never works, whatever the ability.', effects: [] };
    return { tone: 'neutral', total: value, title: String(value), detail: 'It works if your ability is this high or higher.', effects: [] };
  }
  // Bonuses and penalties move the number you have to stay under, never the die.
  const goal = base.target.value + base.modifier;
  const against = `${base.target.label} ${goal}`;
  if (value === 1 && !lasting) {
    return { tone: 'critical', total: value, title: words[0], detail: 'A 1 is the best there is. The Game Master adds something good on top.', effects: [] };
  }
  if (value === 12 && !lasting) {
    return { tone: 'fumble', total: value, title: words[3], detail: 'A 12 never works, and it brings some trouble with it.', effects: [] };
  }
  const good = value <= goal;
  return {
    tone: good ? 'success' : 'failure',
    total: value,
    title: words[good ? 1 : 2],
    detail: good ? `${value} is not higher than ${against}.${lasting ? ' Lower the number by 1.' : ''}` : `${value} is higher than ${against}.`,
    effects: [],
  };
}
