import type { DamageHit, DamageResult, DamageTarget, DiceGroup, EncounterRating, Entity, GameId, RolledDie, RollOutcome, RollSpec, RollType } from '../types';
import { group, live, parseDice, plainDice, respec, rollType, signed, spec, sumDice } from '../shared/roll';

/** What both editions of the fifth edition rules have in common: abilities, skills and how the dice are read. */

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';

export const ABILITIES: { id: Ability; label: string; short: string; help: string }[] = [
  { id: 'str', label: 'Strength', short: 'STR', help: 'Lift, break, climb, and hit with heavy weapons.' },
  { id: 'dex', label: 'Dexterity', short: 'DEX', help: 'Sneak, balance, dodge, and hit with bows and light blades.' },
  { id: 'con', label: 'Constitution', short: 'CON', help: 'How much you can take. More Hit Points for everybody.' },
  { id: 'int', label: 'Intelligence', short: 'INT', help: 'Know, remember and work things out. Wizards cast with it.' },
  { id: 'wis', label: 'Wisdom', short: 'WIS', help: 'Notice, sense and understand. Clerics, druids and rangers cast with it.' },
  { id: 'cha', label: 'Charisma', short: 'CHA', help: 'Convince, charm, deceive. Bards, sorcerers, warlocks and paladins cast with it.' },
];
export const ABILITY_IDS = ABILITIES.map((ability) => ability.id);
export const abilityName = (id: string) => ABILITIES.find((ability) => ability.id === id)?.label ?? id;

export const SKILLS: { id: string; label: string; ability: Ability; help: string }[] = [
  { id: 'acrobatics', label: 'Acrobatics', ability: 'dex', help: 'Keep your balance, tumble, land on your feet.' },
  { id: 'animal-handling', label: 'Animal Handling', ability: 'wis', help: 'Calm, train or read an animal.' },
  { id: 'arcana', label: 'Arcana', ability: 'int', help: 'What you know about spells, magic items and other worlds.' },
  { id: 'athletics', label: 'Athletics', ability: 'str', help: 'Climb, jump, swim, wrestle.' },
  { id: 'deception', label: 'Deception', ability: 'cha', help: 'Lie with a straight face.' },
  { id: 'history', label: 'History', ability: 'int', help: 'What you know about old kingdoms, wars and legends.' },
  { id: 'insight', label: 'Insight', ability: 'wis', help: 'Sense what somebody feels, and whether they lie.' },
  { id: 'intimidation', label: 'Intimidation', ability: 'cha', help: 'Scare somebody into doing what you want.' },
  { id: 'investigation', label: 'Investigation', ability: 'int', help: 'Search for clues and work out what they mean.' },
  { id: 'medicine', label: 'Medicine', ability: 'wis', help: 'Tell what somebody suffers from, and keep the dying alive.' },
  { id: 'nature', label: 'Nature', ability: 'int', help: 'What you know about plants, animals, weather and land.' },
  { id: 'perception', label: 'Perception', ability: 'wis', help: 'See, hear or smell what others miss. The roll you will make most.' },
  { id: 'performance', label: 'Performance', ability: 'cha', help: 'Sing, act, dance, tell a story.' },
  { id: 'persuasion', label: 'Persuasion', ability: 'cha', help: 'Win somebody over, honestly.' },
  { id: 'religion', label: 'Religion', ability: 'int', help: 'What you know about gods, rites and holy signs.' },
  { id: 'sleight-of-hand', label: 'Sleight of Hand', ability: 'dex', help: 'Pick a pocket, palm a coin, do a trick.' },
  { id: 'stealth', label: 'Stealth', ability: 'dex', help: 'Move without being seen or heard.' },
  { id: 'survival', label: 'Survival', ability: 'wis', help: 'Follow tracks, find food, do not get lost.' },
];
export const skillName = (id: string) => SKILLS.find((skill) => skill.id === id)?.label ?? id;

export const modifierOf = (score: number) => Math.floor((score - 10) / 2);
export const proficiencyAt = (level: number) => 2 + Math.floor((Math.max(1, level) - 1) / 4);

/** What each score costs when you buy your abilities with 27 points. */
export const POINT_COST: Record<string, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

export const DAMAGE_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/* ------------------------------------------------------------------------------------------ rolls */

export const d20 = (extra: Partial<DiceGroup> = {}): DiceGroup => group(1, 20, 'main', extra);
export type Part = { label: string; value: number };

export const DIFFICULTIES = [
  { label: 'Very easy', value: 5 },
  { label: 'Easy', value: 10 },
  { label: 'Medium', value: 15 },
  { label: 'Hard', value: 20 },
  { label: 'Very hard', value: 25 },
  { label: 'Nearly impossible', value: 30 },
];

export function d20Roll(gameId: GameId, type: 'check' | 'save' | 'attack' | 'initiative' | 'death-save', label: string, parts: Part[], extra: { die?: Partial<DiceGroup>; critical?: number; target?: Part } = {}): RollSpec {
  const roll = spec({ label, gameId, rollType: type, dice: [d20(extra.die)], parts, ...(extra.target ? { target: extra.target } : {}) });
  return extra.critical && extra.critical < 20 ? { ...roll, critical: extra.critical } : roll;
}

/** "2d6+3" with a name and a damage type. */
export function diceRoll(gameId: GameId, type: string, label: string, dice: string, parts: Part[] = [], damageType?: string, die: Partial<DiceGroup> = {}): RollSpec {
  const read = parseDice(dice, type === 'damage' || type === 'critical' ? 'damage' : 'main');
  return spec({
    label,
    gameId,
    rollType: type,
    dice: read.dice.map((entry) => ({ ...entry, ...die })),
    parts: [...(read.modifier ? [{ label: 'Fixed', value: read.modifier }] : []), ...parts],
    ...(damageType ? { damageType } : {}),
  });
}

/** A critical hit rolls all dice twice and adds the modifier once. */
export function critical(roll: RollSpec): RollSpec {
  return respec(roll, { label: `${roll.label}, critical hit`, rollType: 'critical', dice: roll.dice.map((dice) => ({ ...dice, count: dice.count * 2 })) });
}

export function rollTypes(gameId: GameId): RollType[] {
  return [
    rollType('check', 'Core', 'Ability check', 'Roll a d20, add your ability or skill. Reach the difficulty and it works.', [d20()], { edge: 'keep-of-two-d20', compare: 'total-at-least', targetLabel: 'DC', targets: DIFFICULTIES }),
    rollType('save', 'Core', 'Saving throw', 'Something happens to you: a trap, a spell, poison. Roll to get away with less.', [d20()], { edge: 'keep-of-two-d20', compare: 'total-at-least', targetLabel: 'DC', targets: DIFFICULTIES }),
    rollType('attack', 'Fighting', 'Attack roll', 'Reach the Armor Class of your target and you hit. A 20 on the die always hits and doubles the damage dice.', [d20()], { edge: 'keep-of-two-d20', compare: 'total-at-least', targetLabel: 'AC' }),
    rollType('damage', 'Fighting', 'Damage', 'After a hit. Your weapon or spell says which dice.', [group(1, 8, 'damage')]),
    rollType('critical', 'Fighting', 'Critical damage', 'After a critical hit: all damage dice twice, the modifier once.', [group(2, 8, 'damage')]),
    rollType('initiative', 'Fighting', 'Initiative', 'Who acts first? Add your Dexterity. The highest number begins.', [d20()], { edge: 'keep-of-two-d20' }),
    rollType('death-save', 'Fighting', 'Death saving throw', 'At 0 Hit Points, at the start of your turn. 10 or more is a success. Three successes and you are stable, three failures and you die.', [d20()], { edge: 'keep-of-two-d20', compare: 'total-at-least', targetLabel: 'DC', targets: [{ label: 'Always', value: 10 }] }),
    rollType('heal', 'Healing', 'Healing', 'The spell or potion says which dice.', [group(2, 4)]),
    rollType('recover', 'Healing', 'Healing yourself', 'What you roll is added to your Hit Points.', [group(1, 8)]),
    rollType('hit-die', 'Healing', 'Hit Die', 'In a short rest: roll it, add your Constitution, and get that many Hit Points back.', [group(1, 8)]),
    rollType('stats', 'New hero', 'Ability score', 'Four six-sided dice, the lowest one does not count. Six times, once for each ability.', [group(4, 6, 'main', { keep: { mode: 'highest', count: 3 } })]),
    rollType('bonus', 'Core', 'Extra die', 'A die from a feature, such as Bardic Inspiration. Add it to a roll, or use it as the text says.', [group(1, 6)]),
    rollType('percent', 'Chance', 'Percent', 'A number from 1 to 100, for tables and pure chance.', [group(1, 100)]),
    ...plainDice(gameId, [4, 6, 8, 10, 12, 20]),
  ];
}

const natural = (dice: readonly RolledDie[]) => live(dice, 'main').find((die) => die.sides === 20)?.value;
const none = { effects: [] };

export function interpret(roll: RollSpec, dice: RolledDie[]): RollOutcome {
  const total = sumDice(dice) + roll.modifier;
  const face = natural(dice);
  const target = roll.target?.value;
  const versus = target === undefined ? '' : ` against ${roll.target?.label ?? 'DC'} ${target}`;
  switch (roll.rollType) {
    case 'attack': {
      if (face !== undefined && face >= (roll.critical ?? 20)) {
        return { tone: 'critical', total, title: 'Critical hit', detail: 'It hits, whatever the Armor Class. Roll all damage dice twice.', ...none };
      }
      if (face === 1) return { tone: 'fumble', total, title: 'Miss', detail: 'A 1 on the die always misses.', ...none };
      if (target === undefined) return { tone: 'neutral', total, title: `${total} to hit`, detail: `Hits everything with an Armor Class of ${total} or less.`, ...none };
      return total >= target
        ? { tone: 'success', total, title: 'Hit', detail: `${total}${versus}. Roll the damage.`, ...none }
        : { tone: 'failure', total, title: 'Miss', detail: `${total}${versus}. ${target - total} short.`, ...none };
    }
    case 'check':
    case 'save': {
      if (target === undefined) return { tone: 'neutral', total, title: String(total), detail: 'Compare it with the DC. The same or more is a success.', ...none };
      const works = total >= target;
      if (works) {
        return { tone: face === 20 ? 'critical' : 'success', total, title: face === 20 ? 'Success, and a 20 on the die' : 'Success', detail: `${total}${versus}.`, ...none };
      }
      return { tone: face === 1 ? 'fumble' : 'failure', total, title: 'Failure', detail: `${total}${versus}. ${target - total} short.`, ...none };
    }
    case 'death-save': {
      if (face === 20) {
        return { tone: 'critical', total, title: 'Back on your feet', detail: 'A 20: you wake up with 1 Hit Point.', effects: [{ resource: 'hp', amount: 1, who: 'roller' }] };
      }
      if (face === 1) {
        return { tone: 'fumble', total, title: 'Two failures', detail: 'A 1 counts twice. At three failures you die.', effects: [{ resource: 'death-failures', amount: 2, who: 'roller' }] };
      }
      return total >= 10
        ? { tone: 'success', total, title: 'You hold on', detail: 'One success. At three you are stable.', effects: [{ resource: 'death-successes', amount: 1, who: 'roller' }] }
        : { tone: 'failure', total, title: 'You slip away', detail: 'One failure. At three you die.', effects: [{ resource: 'death-failures', amount: 1, who: 'roller' }] };
    }
    case 'initiative':
      return { tone: 'neutral', total, title: `Initiative ${total}`, detail: 'The highest number acts first.', ...none };
    case 'damage':
    case 'critical': {
      const amount = Math.max(0, total);
      return { tone: 'neutral', total: amount, title: `${amount} ${roll.damageType ? `${roll.damageType} ` : ''}damage`, detail: 'Take it off the target’s Hit Points.', ...none };
    }
    case 'heal':
      return { tone: 'success', total, title: `${total} Hit Points back`, detail: 'Add them, up to the maximum.', ...none };
    case 'recover':
      return { tone: 'success', total, title: `${total} Hit Points back`, detail: 'They are added to yours, up to your maximum.', effects: [{ resource: 'hp', amount: Math.max(0, total), who: 'roller' }] };
    case 'hit-die': {
      const amount = Math.max(0, total);
      return { tone: 'success', total: amount, title: `${amount} Hit Points back`, detail: 'You feel better after a breather.', ...none };
    }
    case 'stats':
      return { tone: total >= 15 ? 'success' : 'neutral', total, title: String(total), detail: `As an ability score that is a modifier of ${signed(modifierOf(total))}.`, ...none };
    default:
      return { tone: 'neutral', total, title: String(total), detail: roll.notation, ...none };
  }
}

/** Advantage and disadvantage never add up, and one of each cancels out. */
export function withEdge(roll: RollSpec, edge: number): RollSpec {
  const at = roll.dice.findIndex((dice) => dice.sides === 20 && dice.role === 'main');
  if (at < 0) return roll;
  const { keep, ...die } = roll.dice[at];
  const now = keep ? (keep.mode === 'highest' ? 1 : -1) : 0;
  const wanted = Math.sign(edge);
  const next = now && wanted && now !== wanted ? 0 : now || wanted;
  const dice = roll.dice.map((entry, index) => {
    if (index !== at) return entry;
    return next === 0 ? { ...die, count: 1 } : { ...die, count: 2, keep: { mode: next > 0 ? ('highest' as const) : ('lowest' as const), count: 1 } };
  });
  return respec(roll, { dice });
}

/* ----------------------------------------------------------------------------------- hits and fights */

function named(list: string | undefined, type: string | undefined): boolean {
  if (!list || !type) return false;
  return list.toLowerCase().split(/[,;]/).some((entry) => entry.includes(type.toLowerCase()));
}

export function takeDamage(target: DamageTarget, hit: DamageHit): DamageResult {
  const because: string[] = [];
  let amount = Math.max(0, Math.floor(hit.amount));
  const { stats } = target;
  if (hit.adjust === 'none' || named(stats?.immunities, hit.type)) {
    amount = 0;
    because.push(hit.type ? `${capital(hit.type)} does nothing here.` : 'It does nothing here.');
  } else {
    if (hit.adjust === 'half') amount = Math.floor(amount / 2);
    if (named(stats?.resistances, hit.type)) {
      amount = Math.floor(amount / 2);
      because.push(`Resistance to ${hit.type}: half.`);
    }
    if (named(stats?.vulnerabilities, hit.type)) {
      amount *= 2;
      because.push(`Vulnerable to ${hit.type}: double.`);
    }
    if (hit.adjust === 'double') amount *= 2;
  }
  const now = target.vitals.hp ?? 0;
  const spare = target.vitals['temp-hp'] ?? 0;
  const fromSpare = Math.min(spare, amount);
  const lost = Math.min(now, amount - fromSpare);
  const beyond = amount - fromSpare - lost;
  const left = now - lost;
  const changes = [
    ...(fromSpare ? [{ vital: 'temp-hp', delta: -fromSpare }] : []),
    ...(lost ? [{ vital: 'hp', delta: -lost }] : []),
  ];
  const down = left <= 0 && amount > 0;
  if (fromSpare) because.push(`${fromSpare} off the temporary Hit Points.`);
  if (down && beyond >= (target.max.hp ?? Infinity)) because.push('That much damage kills at once.');
  else if (down) because.push('A hero at 0 Hit Points is unconscious and rolls death saves. Most monsters just die.');
  else if (amount > 0) because.push(`Holding a spell? Constitution save, DC ${Math.min(30, Math.max(10, Math.floor(amount / 2)))}.`);
  return { changes, title: amount ? `${amount} damage` : 'No damage', detail: because.join(' '), down };
}

/** Experience points a hero of each level is worth in an easy, a fair and a hard fight. */
const BUDGET: [number, number, number][] = [
  [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700],
  [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400],
  [2900, 4900, 6200], [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200],
  [6400, 13200, 22000],
];

const XP: Record<string, number> = {
  0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400,
  13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 30: 155000,
};
export const xpOf = (challenge: number) => XP[String(challenge)] ?? 10;

export function encounter(party: { level: number }[], foes: Entity[]): EncounterRating {
  const [low, fair, high] = [0, 1, 2].map((column) => party.reduce((sum, { level }) => sum + BUDGET[Math.min(20, Math.max(1, level)) - 1][column], 0));
  const points = foes.reduce((sum, foe) => sum + xpOf(foe.challenge.value), 0);
  const between = (from: number, to: number, start: number, end: number) => start + ((points - from) / Math.max(1, to - from)) * (end - start);
  const ratio = !high ? 0 : points <= low ? between(0, low, 0, 0.5) : points <= fair ? between(low, fair, 0.5, 0.75) : points <= high ? between(fair, high, 0.75, 1) : points / high;
  const label = !foes.length ? 'Nobody here yet' : points <= low / 2 ? 'A warm-up' : points <= low ? 'Easy' : points <= fair ? 'A fair fight' : points <= high ? 'Hard' : points <= high * 1.5 ? 'Deadly' : 'Far too much';
  const level = party.length ? Math.round(party.reduce((sum, hero) => sum + hero.level, 0) / party.length) : 0;
  const strongest = Math.max(0, ...foes.map((foe) => foe.challenge.value));
  const notes = [
    `${points.toLocaleString('en')} XP of foes. For this group ${low.toLocaleString('en')} is easy, ${fair.toLocaleString('en')} is fair and ${high.toLocaleString('en')} is hard.`,
    ...(party.length && strongest > level ? ['The strongest one is above your heroes’ level. It may take somebody down in a single turn.'] : []),
    ...(party.length && foes.length > party.length * 2 ? ['Many foes mean many attacks. Let some of them come later.'] : []),
  ];
  return { label, detail: notes.join(' '), points, budget: high, ratio: Math.round(ratio * 100) / 100 };
}
