import type { DiceGroup, RolledDie, RollOutcome, RollSpec, RollType } from '../types';
import { group, parseDice, plainDice, respec, rollType, signed, spec, sumDice } from '../shared/roll';

/** How dice work in Basic Fantasy: a d20 for attacks and saving throws, percent for thieves, a d6 for the dungeon. */

export const GAME = 'basic-fantasy';

export const ABILITIES = [
  { id: 'str', label: 'Strength', short: 'STR', help: 'Hitting in close combat and hurting with it, forcing doors, carrying treasure.' },
  { id: 'int', label: 'Intelligence', short: 'INT', help: 'Languages, seeing through illusions, and the magic of Magic-Users.' },
  { id: 'wis', label: 'Wisdom', short: 'WIS', help: 'Standing firm against charms, and the prayers of Clerics.' },
  { id: 'dex', label: 'Dexterity', short: 'DEX', help: 'Shooting, dodging, acting first, and the tricks of Thieves.' },
  { id: 'con', label: 'Constitution', short: 'CON', help: 'More hit points with every level, and standing poison.' },
  { id: 'cha', label: 'Charisma', short: 'CHA', help: 'How strangers feel about you, and how long hired hands stay.' },
] as const;
export type AbilityId = (typeof ABILITIES)[number]['id'];

/** 13 and more helps, 8 and less hurts. */
export const bonusOf = (score: number) => (score <= 3 ? -3 : score <= 5 ? -2 : score <= 8 ? -1 : score <= 12 ? 0 : score <= 15 ? 1 : score <= 17 ? 2 : 3);

/** What the d20 and the ability bonus must reach. It gets easier with every second level. */
export const abilityTarget = (level: number) => 17 - Math.floor(Math.max(1, Math.min(20, level)) / 2);

export const SAVES = [
  { id: 'death', label: 'Death Ray or Poison', help: 'Poison, and magic that kills at once.' },
  { id: 'wands', label: 'Magic Wands', help: 'Everything that comes out of a wand.' },
  { id: 'paralysis', label: 'Paralysis or Petrify', help: 'Being frozen, or turned to stone.' },
  { id: 'breath', label: 'Dragon Breath', help: 'Fire, frost and gas over a whole area.' },
  { id: 'spells', label: 'Spells', help: 'All other magic.' },
] as const;

const BLUE = '#3f78df';
const d20 = (): DiceGroup[] => [group(1, 20, 'main', { color: BLUE })];
type Parts = { label: string; value: number }[];

export const abilityRoll = (id: AbilityId, bonus: number, level: number, label?: string): RollSpec => {
  const ability = ABILITIES.find((entry) => entry.id === id)!;
  return spec({ label: label ?? ability.label, gameId: GAME, rollType: 'ability', dice: d20(), parts: [{ label: ability.short, value: bonus }], target: { label: 'Target', value: abilityTarget(level) } });
};
export const saveRoll = (label: string, target: number, parts: Parts = []): RollSpec => spec({ label: `Save against ${label}`, gameId: GAME, rollType: 'save', dice: d20(), parts, target: { label: 'Save', value: target } });
export const attackRoll = (label: string, parts: Parts): RollSpec => spec({ label: `${label}, attack`, gameId: GAME, rollType: 'attack', dice: d20(), parts });
export const percentRoll = (label: string, chance: number): RollSpec => spec({ label, gameId: GAME, rollType: 'percent', dice: [group(1, 100)], target: { label: 'Chance', value: chance } });
export const chanceRoll = (label: string, upTo: number): RollSpec => spec({ label, gameId: GAME, rollType: 'chance', dice: [group(1, 6)], target: { label: 'Up to', value: upTo } });
export function damageRoll(label: string, dice: string, parts: Parts = [], rollKind = 'damage'): RollSpec {
  const read = parseDice(dice, rollKind === 'damage' ? 'damage' : 'bonus');
  return spec({ label: rollKind === 'damage' ? `${label}, damage` : label, gameId: GAME, rollType: rollKind, dice: read.dice, parts: [{ label: 'Dice', value: read.modifier }, ...parts] });
}
export const initiativeRoll = (bonus: number): RollSpec => spec({ label: 'Initiative', gameId: GAME, rollType: 'initiative', dice: [group(1, 6)], parts: [{ label: 'DEX', value: bonus }] });

export const ROLL_TYPES: RollType[] = [
  rollType('attack', 'Combat', 'Attack', 'Roll a d20 and add your attack bonus. You hit when the total is at least the Armor Class of the target. A 20 always hits, a 1 never does.', d20(), { edge: 'plus-minus', compare: 'total-at-least', targetLabel: 'Armor Class' }),
  rollType('damage', 'Combat', 'Damage', 'The dice of your weapon. A hit always does at least 1 point.', [group(1, 8, 'damage')]),
  rollType('initiative', 'Combat', 'Initiative', 'Everybody rolls a d6 at the beginning of each round. High numbers go first.', [group(1, 6)]),
  rollType('save', 'Core', 'Saving throw', 'To avoid the worst. Roll a d20: the number on your sheet or more, and you make it.', d20(), { edge: 'plus-minus', compare: 'total-at-least', targetLabel: 'Save' }),
  rollType('ability', 'Core', 'Ability roll', 'For everything the rules don’t cover. A d20 and your ability bonus against a number that gets lower as you rise in level.', d20(), { edge: 'plus-minus', compare: 'total-at-least', targetLabel: 'Target', targets: [1, 4, 8, 12, 16, 20].map((level) => ({ label: `Level ${level}`, value: abilityTarget(level) })) }),
  rollType('chance', 'Exploring', 'Chance on a d6', 'Stuck doors, noises, traps and secret doors. Low numbers are good here.', [group(1, 6)], { compare: 'at-most', targetLabel: 'Up to' }),
  rollType('percent', 'Exploring', 'Thief ability', 'Roll percent. The number on your sheet or less, and it works.', [group(1, 100)], { compare: 'at-most', targetLabel: 'Chance' }),
  rollType('turn', 'Combat', 'Turn undead', 'A Cleric holds up the holy symbol. The number for the kind of undead or more, and they run.', d20(), { compare: 'total-at-least', targetLabel: 'Number' }),
  rollType('healing', 'Combat', 'Healing', 'Hit points that come back.', [group(1, 6, 'bonus')]),
  rollType('reaction', 'Game Master', 'Reaction', 'How a creature feels about the heroes when it is not clear. Add the CHA bonus of whoever speaks.', [group(2, 6)], { compare: 'bands' }),
  rollType('morale', 'Game Master', 'Morale', 'More than the morale of the foes, and they run or give up. Roll when the first of them falls, and when half are down.', [group(2, 6)], { compare: 'at-most', targetLabel: 'Morale' }),
  rollType('score', 'New hero', 'Ability score', 'Three d6 for each ability, in order.', [group(3, 6)]),
  ...plainDice(GAME, [4, 6, 8, 10, 12, 20, 100]),
];

const REACTIONS: [upTo: number, title: string, detail: string][] = [
  [2, 'They attack at once', 'Something about you makes them very angry.'],
  [7, 'Unfriendly', 'They don’t like you, and may attack or send you away.'],
  [11, 'Friendly', 'They listen, and may let you pass.'],
  [99, 'Very friendly', 'They like you, and may even help.'],
];

export function interpret(roll: RollSpec, dice: RolledDie[]): RollOutcome {
  const total = sumDice(dice) + roll.modifier;
  const face = dice.find((die) => !die.dropped && die.sides === 20)?.value;
  const base = { total, effects: [] };
  const { target } = roll;
  switch (roll.rollType) {
    case 'attack':
      if (face === 20) return { ...base, tone: 'critical', title: 'A sure hit', detail: 'A 20 always hits. There is no extra damage for it in this game.' };
      if (face === 1) return { ...base, tone: 'fumble', title: 'Miss', detail: 'A 1 never hits.' };
      if (!target) return { ...base, tone: 'neutral', title: `Hits Armor Class ${total}`, detail: `Everything with Armor Class ${total} or less is hit.` };
      return total >= target.value ? { ...base, tone: 'success', title: 'Hit', detail: `${total} reaches ${target.label} ${target.value}. Roll the damage.` } : { ...base, tone: 'failure', title: 'Miss', detail: `${total} does not reach ${target.label} ${target.value}.` };
    case 'save':
    case 'ability': {
      if (roll.rollType === 'save' && face === 20) return { ...base, tone: 'critical', title: 'You make it', detail: 'A 20 always works.' };
      if (roll.rollType === 'save' && face === 1) return { ...base, tone: 'fumble', title: 'It hits you', detail: 'A 1 never works.' };
      if (!target) return { ...base, tone: 'neutral', title: String(total), detail: 'You make it when your number is not higher than this.' };
      return total >= target.value ? { ...base, tone: 'success', title: 'You make it', detail: `${total} reaches ${target.value}.` } : { ...base, tone: 'failure', title: 'It doesn’t work', detail: `${total} does not reach ${target.value}.` };
    }
    case 'chance':
    case 'percent':
      if (!target) return { ...base, tone: 'neutral', title: String(total), detail: 'It works when your chance is this number or more.' };
      return total <= target.value ? { ...base, tone: 'success', title: 'It works', detail: `${total} is not more than ${target.value}.` } : { ...base, tone: 'failure', title: 'It doesn’t work', detail: `${total} is more than ${target.value}. Low numbers are good here.` };
    case 'morale':
      if (!target) return { ...base, tone: 'neutral', title: String(total), detail: 'Foes whose morale is lower than this run or give up.' };
      return total <= target.value ? { ...base, tone: 'neutral', title: 'They fight on', detail: `${total} is not more than morale ${target.value}.` } : { ...base, tone: 'success', title: 'They have had enough', detail: `${total} is more than morale ${target.value}. They run or give up.` };
    case 'turn':
      return { ...base, tone: 'neutral', title: `Turns up to ${total}`, detail: 'Every kind of undead with this number or less in your list runs. Then roll 2d6: that many Hit Dice of them are affected.' };
    case 'reaction': {
      const [, title, detail] = REACTIONS.find(([upTo]) => total <= upTo) ?? REACTIONS[3];
      return { ...base, tone: total <= 7 ? 'failure' : 'success', title, detail };
    }
    case 'damage': {
      const hurt = Math.max(1, total);
      return { ...base, total: hurt, tone: 'neutral', title: `${hurt} damage`, detail: 'Take it off the hit points of the target.' };
    }
    case 'healing':
      return { ...base, tone: 'success', title: `${Math.max(1, total)} hit points back`, detail: 'Never more than you had at the beginning.' };
    case 'initiative':
      return { ...base, tone: 'neutral', title: `Initiative ${total}`, detail: 'High numbers go first. The same number acts at the same time.' };
    default:
      return { ...base, tone: 'neutral', title: String(total), detail: '' };
  }
}

/** This game has no second d20. A good or bad position is worth 2 points, like an attack from behind. */
export function withEdge(roll: RollSpec, edge: number): RollSpec {
  if (!edge || !['attack', 'save', 'ability'].includes(roll.rollType)) return roll;
  const value = edge > 0 ? 2 : -2;
  return respec(roll, { modifier: roll.modifier + value, parts: [...(roll.parts ?? []), { label: `Position ${signed(value)}`, value }] });
}
