import { group, live, rollType, spec, respec, plainDice } from '../shared/roll';
import type { DiceGroup, RolledDie, RollOutcome, RollSpec, RollType } from '../types';

export const GAME = 'daggerheart';

export const HOPE = '#f2b134';
export const FEAR = '#6d4bd8';

export const duality = (): DiceGroup[] => [
  group(1, 12, 'hope', { label: 'Hope', color: HOPE }),
  group(1, 12, 'fear', { label: 'Fear', color: FEAR }),
];

const advantage = (sides = 6): DiceGroup => group(1, sides, 'advantage', { label: 'Advantage', color: '#3fa66b' });
const disadvantage = (): DiceGroup => group(1, 6, 'disadvantage', { label: 'Disadvantage', color: '#c0483f', sign: -1 });

export const DIFFICULTIES = [
  { label: 'Very easy', value: 5 },
  { label: 'Easy', value: 10 },
  { label: 'Average', value: 15 },
  { label: 'Hard', value: 20 },
  { label: 'Very hard', value: 25 },
  { label: 'Nearly impossible', value: 30 },
];

const difficulty = { compare: 'total-at-least' as const, targetLabel: 'Difficulty', targets: DIFFICULTIES };

export const ROLL_TYPES: RollType[] = [
  rollType('action', 'Core', 'Action roll', 'Two twelve-sided dice plus a trait. The higher die decides whether it comes with Hope or with Fear.', duality(), {
    edge: 'add-d6',
    ...difficulty,
  }),
  rollType('reaction', 'Core', 'Reaction roll', 'Dodge or resist something. It never gives Hope or Fear.', duality(), { edge: 'add-d6', ...difficulty }),
  rollType('help', 'Core', 'Help an ally', 'Spend a Hope and roll a d6. Your friend adds the best helping die to their roll.', [advantage()]),
  rollType('group', 'Core', 'Lead a group action', 'The leader makes the action roll. Every friend makes a reaction roll first: +1 for each success, −1 for each failure.', duality(), {
    edge: 'add-d6',
    ...difficulty,
  }),
  rollType('tag-team', 'Core', 'Tag team', 'Spend 3 Hope, once per session. Two players roll, and you use the better roll for both.', duality(), { edge: 'add-d6', ...difficulty }),
  rollType('attack', 'Combat', 'Attack', 'An action roll against the Difficulty of the enemy.', duality(), {
    edge: 'add-d6',
    compare: 'total-at-least',
    targetLabel: 'Difficulty',
  }),
  rollType('damage', 'Combat', 'Damage', 'Roll as many weapon dice as your Proficiency, then add the bonus once.', [group(1, 8, 'damage')]),
  rollType('critical-damage', 'Combat', 'Critical damage', 'Roll damage as usual and add the highest result the dice could show.', [group(1, 8, 'damage')]),
  rollType('risk-it-all', 'Death', 'Risk it all', 'Hope higher: you stand up and heal that much. Fear higher: your story ends. Equal: you are back in full strength.', duality()),
  rollType('scar', 'Death', 'Avoid death', 'Roll the Hope Die. On your level or lower you get a scar and lose a Hope slot for good.', [group(1, 12, 'hope', { label: 'Hope', color: HOPE })], {
    compare: 'at-most',
    targetLabel: 'Your level',
  }),
  rollType('rest', 'Rest', 'Short rest move', 'Clear this many Hit Points, Stress or Armor Slots. Add your tier.', [group(1, 4, 'main')]),
  rollType('rest-fear', 'Rest', 'Fear from a rest', 'The Game Master gains this much Fear when the party rests. Add the number of players on a long rest.', [group(1, 4, 'fear', { color: FEAR })]),
  rollType('rally', 'Class dice', 'Rally Die', 'From a Bard. Add it to a roll or to damage, or clear that much Stress. It grows at level 5.', [group(1, 6, 'bonus')]),
  rollType('unstoppable', 'Class dice', 'Unstoppable Die', 'For a Guardian. Starts at 1 and goes up with every hit. It grows at level 5.', [group(1, 4, 'bonus')]),
  rollType('prayer', 'Class dice', 'Prayer Dice', 'For a Seraph, at the start of a session: one die for each point of your Spellcast trait.', [group(2, 4, 'bonus')]),
  rollType('slayer', 'Class dice', 'Slayer Dice', 'For a Warrior. Saved up with Hope, added to an attack or to damage.', [group(1, 6, 'bonus')]),
  rollType('sneak', 'Class dice', 'Extra damage dice', 'For a Rogue or an Assassin: one die for each tier.', [group(1, 6, 'damage')]),
  rollType('combo', 'Class dice', 'Combo Die', 'For a Brawler: keep rolling until a die shows less than the one before.', [group(1, 4, 'damage')]),
  rollType('patron', 'Class dice', 'Patron Die', 'For a Warlock who spends Favor. It grows at level 5.', [group(1, 6, 'bonus')]),
  rollType('commune', 'Class dice', 'Commune', 'For a Witch: one die for each point of your Spellcast trait. Choose one of them.', [group(2, 6, 'main')]),
  rollType('gm', 'Game master', 'Adversary roll', 'One d20 plus the attack bonus against the Evasion of the hero. A natural 20 always hits, and hits harder.', [group(1, 20, 'gm')], {
    edge: 'keep-of-two-d20',
    compare: 'total-at-least',
    targetLabel: 'Evasion',
  }),
  rollType('fate-hope', 'Game master', 'Leave it to fate: Hope', 'One Hope Die. High is good news.', [group(1, 12, 'hope', { label: 'Hope', color: HOPE })]),
  rollType('fate-fear', 'Game master', 'Leave it to fate: Fear', 'One Fear Die. High is bad news.', [group(1, 12, 'fear', { label: 'Fear', color: FEAR })]),
  ...plainDice(GAME, [4, 6, 8, 10, 12, 20]),
];

const DUALITY = new Set(['action', 'attack', 'reaction', 'group', 'tag-team', 'risk-it-all']);
export const isDuality = (type: string) => DUALITY.has(type);

/** A duality roll with a trait. */
export function traitRoll(
  label: string,
  parts: { label: string; value: number }[],
  rest: { rollType?: string; target?: RollSpec['target']; extra?: DiceGroup[] } = {},
): RollSpec {
  return spec({
    label,
    gameId: GAME,
    rollType: rest.rollType ?? 'action',
    dice: [...duality(), ...(rest.extra ?? [])],
    parts,
    ...(rest.target ? { target: rest.target } : {}),
  });
}

/** Net advantage gives one extra d6 to add, net disadvantage one to subtract. The Game Master rolls two d20 instead. */
export function withEdge(base: RollSpec, edge: number): RollSpec {
  const plain = base.dice.filter((dice) => dice.role !== 'advantage' && dice.role !== 'disadvantage');
  if (isDuality(base.rollType)) {
    if (edge === 0) return respec(base, { dice: plain });
    return respec(base, { dice: [...plain, edge > 0 ? advantage() : disadvantage()] });
  }
  if (base.rollType === 'gm') {
    const dice = base.dice.map((die) =>
      die.sides === 20 && die.role === 'gm'
        ? group(edge === 0 ? 1 : 2, 20, 'gm', edge === 0 ? {} : { keep: { mode: edge > 0 ? 'highest' : 'lowest', count: 1 } })
        : die,
    );
    return respec(base, { dice });
  }
  return base;
}

/** Highest possible result of the damage dice: what a critical hit adds. */
export function criticalBonus(dice: readonly DiceGroup[]): number {
  return dice.reduce((sum, die) => sum + (die.role === 'damage' ? die.count * die.sides : 0), 0);
}

/** The same damage roll, for a critical hit. */
export function critical(base: RollSpec): RollSpec {
  const bonus = criticalBonus(base.dice);
  return respec(base, {
    label: `${base.label} (critical)`,
    rollType: 'critical-damage',
    modifier: base.modifier + bonus,
    parts: [...(base.parts ?? (base.modifier ? [{ label: 'Bonus', value: base.modifier }] : [])), { label: 'Critical', value: bonus }],
  });
}

const subtract = new Set(['disadvantage']);

export function total(base: RollSpec, dice: readonly RolledDie[]): number {
  return live(dice).reduce((sum, die) => sum + (subtract.has(die.role) ? -die.value : die.value), base.modifier);
}

function dualityDice(dice: readonly RolledDie[]): [number, number] {
  const twelve = live(dice).filter((die) => die.sides === 12 || die.role === 'hope' || die.role === 'fear');
  const hope = twelve.find((die) => die.role === 'hope') ?? twelve[0];
  const fear = twelve.find((die) => die.role === 'fear') ?? twelve.find((die) => die !== hope);
  return [hope?.value ?? 0, fear?.value ?? 0];
}

const gain = {
  hope: { resource: 'hope', amount: 1, who: 'roller' as const },
  fear: { resource: 'fear', amount: 1, who: 'game-master' as const },
  calm: { resource: 'stress', amount: -1, who: 'roller' as const },
};

export function interpret(base: RollSpec, dice: RolledDie[]): RollOutcome {
  const sum = total(base, dice);
  const target = base.target?.value;

  if (base.rollType === 'risk-it-all') {
    const [hope, fear] = dualityDice(dice);
    if (hope === fear) {
      return { tone: 'critical', total: hope + fear, title: 'Back in full strength', detail: 'Equal dice: clear all your Hit Points and all your Stress.', effects: [] };
    }
    return hope > fear
      ? { tone: 'success', total: hope, title: 'You hold on', detail: `Clear ${hope} in total, shared between Hit Points and Stress as you like.`, effects: [] }
      : { tone: 'fumble', total: fear, title: 'Your story ends here', detail: 'Fear was higher. Your hero passes through the veil of death.', effects: [] };
  }

  if (isDuality(base.rollType)) {
    const [hope, fear] = dualityDice(dice);
    const reaction = base.rollType === 'reaction';
    const attack = base.rollType === 'attack';
    if (hope === fear && hope > 0) {
      return {
        tone: 'critical',
        total: sum,
        title: 'Critical success',
        detail: reaction
          ? 'Equal dice always succeed, and you ignore whatever a success would still have done to you.'
          : `Equal dice always succeed. You get a Hope and lose a Stress.${attack ? ' Your damage is critical.' : ''}`,
        effects: reaction ? [] : [gain.hope, gain.calm],
      };
    }
    const withHope = hope > fear;
    const feeling = withHope ? 'with Hope' : 'with Fear';
    const effects = reaction ? [] : [withHope ? gain.hope : gain.fear];
    if (target === undefined) {
      return {
        tone: reaction ? 'neutral' : withHope ? 'success' : 'mixed',
        total: sum,
        title: reaction ? String(sum) : `${sum} ${feeling}`,
        detail: reaction
          ? 'Tell the Game Master the total.'
          : withHope
            ? 'Tell the Game Master the total. You gain a Hope.'
            : 'Tell the Game Master the total. The Game Master gains a Fear.',
        effects,
      };
    }
    const success = sum >= target;
    if (reaction) {
      return {
        tone: success ? 'success' : 'failure',
        total: sum,
        title: success ? 'Success' : 'Failure',
        detail: success ? 'You resist it, or get out of the way in time.' : 'It hits you with full force.',
        effects,
      };
    }
    const hit = attack ? (success ? 'Hit' : 'Miss') : success ? 'Success' : 'Failure';
    const detail = success
      ? withHope
        ? 'You get what you want, and a Hope on top. The players keep the spotlight.'
        : 'You get what you want, but it costs you something. The Game Master gains a Fear and makes a move.'
      : withHope
        ? 'It does not work, but you gain a Hope. The Game Master makes a small move.'
        : 'It goes wrong, and then it gets worse. The Game Master gains a Fear and makes a move.';
    return {
      tone: success ? (withHope ? 'success' : 'mixed') : 'failure',
      total: sum,
      title: `${hit} ${feeling}`,
      detail,
      effects,
    };
  }

  if (base.rollType === 'gm') {
    const natural = live(dice).find((die) => die.sides === 20)?.value ?? 0;
    if (natural === 20) {
      return { tone: 'critical', total: sum, title: 'Critical hit', detail: 'A natural 20 always hits. Add the highest possible dice result to the damage.', effects: [] };
    }
    if (target === undefined) {
      return { tone: 'neutral', total: sum, title: String(sum), detail: 'It hits a hero whose Evasion is this number or lower.', effects: [] };
    }
    const hit = sum >= target;
    return { tone: hit ? 'success' : 'failure', total: sum, title: hit ? 'Hit' : 'Miss', detail: hit ? 'Roll damage. The hero may mark an Armor Slot.' : 'The hero gets out of the way.', effects: [] };
  }

  if (base.rollType === 'scar') {
    const scar = target !== undefined && sum <= target;
    if (target === undefined) return { tone: 'neutral', total: sum, title: String(sum), detail: 'On your level or lower you get a scar.', effects: [] };
    return scar
      ? { tone: 'failure', total: sum, title: 'You get a scar', detail: 'Cross out one Hope slot for good, and decide together what the scar means.', effects: [{ resource: 'hope-max', amount: -1, who: 'roller' }] }
      : { tone: 'success', total: sum, title: 'No scar', detail: 'You are unconscious, but you will be all right.', effects: [] };
  }

  if (base.rollType === 'rest-fear') {
    return { tone: 'neutral', total: sum, title: `${sum} Fear`, detail: 'The Game Master gains this much Fear.', effects: [{ resource: 'fear', amount: sum, who: 'game-master' }] };
  }

  const isDamage = base.rollType === 'damage' || base.rollType === 'critical-damage';
  return {
    tone: base.rollType === 'critical-damage' ? 'critical' : 'neutral',
    total: Math.max(0, sum),
    title: isDamage ? `${Math.max(0, sum)} damage` : String(sum),
    detail: isDamage ? 'Compare it with the damage thresholds: below Major is 1 Hit Point, Major is 2, Severe is 3.' : '',
    effects: [],
  };
}
