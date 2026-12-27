import type { Entity, EntityAction } from '../types';
import { CREATURES } from '../freeform/foes';
import { foe } from '../shared/bestiary';
import { slug } from '../shared/packs';
import { group, signed, spec } from '../shared/roll';
import { GAME } from './rolls';

/**
 * Our own creatures with numbers for this game, so that a Game Master has something to put on the board without the book.
 * Names, words and numbers are made for this app.
 *
 * id | role | tier | reach in feet | damage | features: "name: text", more of them with " / ". A star costs a Fear, a plus is a reaction.
 */
const TABLE = `
villager|Minion|1|5|physical|Behind the door: While another villager is near, attacks against it have disadvantage.
guard|Standard|1|5|physical|*Shield wall: Two guards who stand side by side raise their shields. Until one of them moves, attacks against them have disadvantage.
bandit|Skulk|1|5|physical|Easy target: Against somebody who is Restrained or Vulnerable it does 1d6 more damage. / *Dirty trick: Sand, a cloak, a kick. One hero who is close enough to touch is Vulnerable until they clear a Stress or move away.
archer|Ranged|1|60|physical|*Pin down: It shoots at the feet. The target is Restrained until somebody pulls out the arrow.
knight|Leader|2|5|physical|*Follow me: It moves up to Close, and one ally there gets the spotlight as well. / +Point of honor: When a hero spares it, it lowers the sword and listens for one question.
mage|Ranged|2|60|magic|*Wall of light: A bright wall as wide as a room stands until the scene ends or the mage is hit hard. Nobody walks through it without marking a Stress.
cultist|Minion|1|5|physical|Glad to go: When it falls, the Game Master may move the countdown of a ritual one step on.
pirate|Standard|1|5|physical|*On the ropes: It swings to any place within Far and attacks when it lands, with advantage.
assassin|Skulk|2|5|physical|Out of nowhere: While nobody knows where it is, its attack does double damage. / *Smoke: It drops something that hisses, and it is Hidden.
champion|Solo|2|5|physical|Relentless: It can have the spotlight twice before it goes back to the players. / *One at a time: It points at a hero. Until one of them falls or gives up, its attacks against anybody else have disadvantage.
goblin|Minion|1|5|physical|Run: After an attack it moves away, up to Close, and nobody can stop it.
kobold|Minion|1|30|physical|*It is a trap: Of course there is one. One hero makes an Agility reaction roll (12) or falls into a hole.
orc|Bruiser|1|5|physical|*Charge: It runs up to Far in a straight line and attacks. When it hits, the target flies back to Very Close.
ogre|Bruiser|2|10|physical|*Big swing: One attack against everybody within Very Close.
troll|Solo|2|10|physical|Relentless: It can have the spotlight twice before it goes back to the players. / Wounds close: When it gets the spotlight, it clears a Hit Point, unless fire or acid has hurt it since the last time.
giant|Solo|3|10|physical|Relentless: It can have the spotlight twice before it goes back to the players. / *Stamp: Everybody within Close makes an Agility reaction roll (15) or falls down and is Vulnerable until they stand up.
rat|Minion|1|5|physical|All of them: Three rats next to the same hero attack as one, and their damage is added up.
wolf|Skulk|1|5|physical|The pack: When another wolf is next to the target, the attack does 1d6 more damage. / *Pull down: When it hits, the target is on the ground and Vulnerable until they get up.
bear|Bruiser|1|5|physical|*Hug: When it hits, the target is Restrained until they get out with a Strength roll.
boar|Bruiser|1|5|physical|+Even angrier: When it has only one Hit Point left, it attacks at once.
giant-spider|Skulk|1|5|physical|*Web: One hero within Close makes an Agility reaction roll (12) or is Restrained until somebody cuts them free. / Eight legs: It walks on walls and ceilings.
giant-snake|Bruiser|1|10|physical|Squeeze: Whoever it holds marks a Stress each time it gets the spotlight.
giant-eagle|Standard|1|5|physical|*Up we go: When it hits, it carries the target up to Far away. Getting loose up there is a bad idea.
crocodile|Bruiser|1|5|physical|*Death roll: Under water it turns around with whoever it holds. They mark 2 Stress.
giant-toad|Bruiser|1|10|physical|*Gulp: When it hits, it swallows the target. Inside it is warm and slimy, and they mark a Stress whenever the toad gets the spotlight. They can still attack, and everybody inside comes out when it falls or takes Severe damage.
hippogriff|Solo|1|5|physical|Relentless: It can have the spotlight twice before it goes back to the players. / *Dive: It drops from the sky on somebody within Far, attacks with advantage and is up in the air again. / +Not a hair on its head: When its young is in danger, it lets go of everything else and flies there.
shark|Bruiser|1|5|physical|Blood in the water: Against somebody who has marked Hit Points its attacks have advantage.
skeleton|Minion|1|5|physical|Not finished: At the end of the scene the bones begin to move again, unless somebody buries them or says a kind word.
zombie|Bruiser|1|5|physical|Slow: It moves only when it has the spotlight, and never farther than Close.
ghost|Support|2|5|magic|Through the wall: Walls and doors don’t stop it, and ordinary weapons do half damage. / *Cold breath: Everybody within Close marks a Stress.
vampire|Leader|3|5|physical|*Look at me: One hero within Close makes a Presence reaction roll (17) or does one harmless thing that it asks for. / +Mist: When it takes Severe damage, it turns into mist and is Far away.
lich|Solo|4|60|magic|Relentless: It can have the spotlight three times before it goes back to the players. / *Unmake: One spell or one magic thing within Far simply stops. / Somewhere else: As long as its box is safe, it comes back.
slime|Horde|1|5|physical|*Split: When it takes Major damage or more, it becomes two smaller ones with half the Hit Points each.
living-armor|Bruiser|1|5|physical|Nobody inside: Fear, sleep and poison do nothing to it. / +Loose parts: When it takes Severe damage, a glove goes on fighting on its own.
stone-golem|Bruiser|3|10|physical|One order: It follows its order to the letter. Whoever finds a gap in the words can walk past it.
chest-with-teeth|Skulk|1|5|physical|Just a chest: Until it moves, nobody can tell it from a real one. / *Sticky: Whoever touches it is Restrained.
walking-tree|Bruiser|3|15|physical|*Roots: Everybody within Close makes a Strength reaction roll (15) or is Restrained. / Dry wood: Fire always does Severe damage to it.
fire-spirit|Standard|2|5|magic|Burning: Whoever ends a move next to it takes 1d6 magic damage. / *Jump over: It vanishes in one flame and steps out of another within Far.
demon|Solo|3|15|magic|Relentless: It can have the spotlight twice before it goes back to the players. / *A small offer: It offers a hero something they really want. Whoever says no marks a Stress. Whoever says yes gains 3 Hope, and the Game Master 3 Fear.
griffin|Solo|2|5|physical|Relentless: It can have the spotlight twice before it goes back to the players. / *Lift: When it hits, it carries the target up to Far into the air.
unicorn|Support|2|5|magic|Healing horn: When it touches somebody, they clear 2 Hit Points. It decides whom. / +Not here: When somebody attacks it, it stands somewhere else within Far.
hydra|Solo|3|15|physical|Heads: It has five heads, and it can have the spotlight as many times as it has heads. / +Two for one: When it marks a Hit Point, it loses a head. When it gets the spotlight, two grow back for each, unless fire touched the stump.
young-dragon|Solo|3|10|physical|Relentless: It can have the spotlight twice before it goes back to the players. / *Fire: Everybody in front of it within Close makes an Agility reaction roll (16) or takes 3d10 magic damage. On a success it is half.
old-dragon|Solo|4|15|physical|Relentless: It can have the spotlight three times before it goes back to the players. / *Fire: Everybody in front of it within Far makes an Agility reaction roll (19) or takes 5d10 magic damage. On a success it is half. / *Boredom: It names the price for which it lets everybody go. It keeps its word.
`;

interface Shape {
  difficulty: number;
  limits: number; // how high the thresholds are, 0 for none
  hp: number;
  stress: number;
  attack: number;
}
const SHAPES: Record<string, Shape> = {
  Minion: { difficulty: -1, limits: 0, hp: 1, stress: 1, attack: -1 },
  Standard: { difficulty: 0, limits: 1, hp: 5, stress: 3, attack: 0 },
  Bruiser: { difficulty: 1, limits: 1.2, hp: 6, stress: 3, attack: 0 },
  Skulk: { difficulty: 0, limits: 0.8, hp: 4, stress: 3, attack: 1 },
  Ranged: { difficulty: 0, limits: 0.8, hp: 3, stress: 3, attack: 1 },
  Horde: { difficulty: -1, limits: 0.8, hp: 6, stress: 2, attack: 0 },
  Leader: { difficulty: 1, limits: 1, hp: 6, stress: 4, attack: 1 },
  Support: { difficulty: 0, limits: 0.8, hp: 4, stress: 4, attack: 0 },
  Solo: { difficulty: 1, limits: 1.2, hp: 8, stress: 4, attack: 1 },
};
const DIFFICULTY = [12, 14, 17, 19];
const MAJOR = [7, 11, 19, 28];
/** Dice, bonus, and what a minion does without rolling. */
const HARM: [count: number, bonus: number, flat: number][] = [[1, 2, 2], [2, 3, 4], [3, 4, 7], [4, 8, 10]];

const pips = (id: string, label: string, max: number, color: string, help: string) => ({ id, label, max, start: 0, style: 'damage' as const, display: 'pips' as const, color, help });
const RANGE = (feet: number) => (feet <= 5 ? 'Melee' : feet <= 15 ? 'Very Close' : feet <= 30 ? 'Close' : 'Far');

export const OWN_FOES: Entity[] = TABLE.trim()
  .split('\n')
  .map((line) => {
    const [id, role, tierText, reachText, type, texts] = line.split('|');
    const plain = CREATURES.find((creature) => creature.id === id)!;
    const tier = Number(tierText);
    const reach = Number(reachText);
    const shape = SHAPES[role];
    const [count, bonus, flat] = HARM[tier - 1];
    const sides = role === 'Solo' || role === 'Bruiser' ? 10 : 8;
    const attack = tier + shape.attack;
    const major = Math.round(MAJOR[tier - 1] * shape.limits);
    const minion = role === 'Minion';
    const harm = spec({ label: `${plain.attack}, damage`, gameId: GAME, rollType: 'damage', dice: minion ? [] : [group(count, sides, 'damage')], parts: [{ label: 'Bonus', value: minion ? flat : bonus }], damageType: type });
    const actions: EntityAction[] = [
      {
        id: `${id}-attack`,
        name: plain.attack,
        kind: 'action',
        text: `Standard attack, ${RANGE(reach)} range, ${harm.notation} ${type} damage.`,
        attack: spec({ label: plain.attack, gameId: GAME, rollType: 'gm', dice: [group(1, 20, 'gm')], parts: [{ label: 'Attack', value: attack }] }),
        damage: [harm],
        ...(reach > 15 ? { rangeFeet: reach } : { reachFeet: reach }),
      },
      ...(minion ? [{ id: `${id}-many`, name: `Falls in heaps (${flat + 1})`, kind: 'passive' as const, text: `Any damage defeats it. For every ${flat + 1} points above that, one more of them falls.` }] : []),
      ...(role === 'Horde' ? [{ id: `${id}-half`, name: 'Thinned out', kind: 'passive' as const, text: 'When half of its Hit Points are marked, its attack does half damage.' }] : []),
      ...texts.split(' / ').map((entry): EntityAction => {
        const sign = /^[*+]/.exec(entry)?.[0];
        const [name, ...text] = entry.replace(/^[*+]/, '').split(': ');
        return {
          id: `${id}-${slug(name)}`,
          name,
          kind: sign === '+' ? 'reaction' : sign === '*' ? 'action' : 'passive',
          text: `${sign === '*' ? '**Spend a Fear.** ' : ''}${text.join(': ')}`,
          ...(sign === '*' ? { cost: { resource: 'fear', amount: 1 } } : {}),
        };
      }),
    ];
    return foe(GAME, id, plain, {
      category: role,
      role,
      challenge: { label: 'Tier', value: tier, text: String(tier) },
      tags: [role.toLowerCase(), `tier ${tier}`, plain.category.toLowerCase()],
      vitals: [
        pips('hp', 'Hit Points', shape.hp + (tier > 2 && !minion ? 1 : 0), '#d64545', 'Marked when it is hurt. When the last one is marked, it is defeated.'),
        pips('stress', 'Stress', shape.stress, '#8a6fd1', 'Marked to pay for its features. When all are marked, it is Vulnerable.'),
      ],
      stats: [
        { id: 'difficulty', label: 'Difficulty', value: String(DIFFICULTY[tier - 1] + shape.difficulty) },
        ...(major ? [{ id: 'major', label: 'Major', value: String(major) }, { id: 'severe', label: 'Severe', value: String(major * 2 - 1) }] : []),
        { id: 'attack', label: 'Attack', value: signed(attack) },
        ...(minion ? [{ id: 'minion', label: 'Damage per extra minion', value: String(flat + 1), detail: `For every ${flat + 1} damage beyond the first hit, one more of them falls.` }] : []),
      ],
      traits: [],
      speedFeet: 30,
      actions,
    });
  });
