import type { RollSpec, RollTable } from '../types';
import { group, spec } from '../shared/roll';
import { slug } from '../shared/packs';
import { FOES } from './foes';
import { MAGIC } from './gear';
import { GAME } from './rolls';
import { SPELLS } from './spells';

/** For the Game Master. Reactions and morale follow Basic Fantasy, CC BY-SA 4.0. The ideas are our own. */

type Row = RollTable['rows'][number];
const dice = (label: string, count: number, sides: number): RollSpec => spec({ label, gameId: GAME, rollType: sides === 6 && count === 2 ? 'reaction' : `d${sides}`, dice: [group(count, sides)] });
const even = (id: string, heading: string, name: string, help: string, rows: (string | Omit<Row, 'from' | 'to'>)[]): RollTable => ({
  id, name, help, group: heading, roll: dice(name, 1, rows.length),
  rows: rows.map((row, index) => ({ from: index + 1, to: index + 1, ...(typeof row === 'string' ? { text: row } : row) })),
});
const ranges = (id: string, heading: string, name: string, help: string, roll: RollSpec, rows: [from: number, to: number, text: string][]): RollTable => ({ id, name, help, group: heading, roll, rows: rows.map(([from, to, text]) => ({ from, to, text })) });
const split = (text: string) => text.trim().split('\n');
const nameOf = (id: string) => FOES.find((foe) => foe.id === id)?.name ?? id;
const meet = (list: string) => list.split(', ').map((entry) => { const [, count, id] = /^(\S+) (.+)$/.exec(entry)!; return `${count === '1' ? 'One' : count} ${nameOf(slug(id))}`.replace('One ', 'One: ').replace(/^(\d+d\d+(?:\+\d+)?) /, '$1: '); });

const kinds = (kind: string) => MAGIC.filter((item) => item.facets.kind === kind).map(({ id, name }) => ({ text: name, ref: { collection: 'magic-items', id } }));
const book = (who: string) => SPELLS.filter((spell) => spell.data?.[who] === 1).map(({ id, name }) => ({ text: name, ref: { collection: 'spells', id } }));

export const MEETINGS = {
  1: '1d8 giant-bee, 1d6 goblin, 1 green-jelly, 2d6 kobold, 1 bandit-captain, 2d4 orc, 2d4 stirge, 3d6 skeleton, 1d4 cave-bear, 2d6 giant-rat, 1d4 giant-gecko, 2d4 bandit',
  2: '1d8 giant-bombardier-beetle, 1d6 hobgoblin, 2d4 gnoll, 1 gray-jelly, 1d6 zombie, 1d4 giant-draco-lizard, 1d6 ghoul, 1d4 giant-crab-spider, 1d6 pit-viper-snake, 1d4 doppleganger, 1d4 wererat, 1d6 common-lizard-man',
  3: '1d4 ogre, 1d6 bugbear, 1 gargoyle, 1 glass-jelly, 1d4 wight, 1d4 giant-black-widow-spider, 1d4 werewolf, 1 ochre-jelly, 1d4 owlbear, 1d4 rust-monster, 1 medusa, 1 minotaur',
  6: '1 common-basilisk, 1d4 troll, 1d3 mummy, 1 manticore, 1 spectre, 1d4 hill-giant, 1 hydra, 1d3 hellhound, 1 stone-golem, 1 vampire, 1 chimera, 1 black-jelly',
};

export const TABLES: RollTable[] = [
  ranges('reaction', 'Meetings', 'What do they think of you?', 'Roll before anybody attacks. Add the CHA bonus of whoever speaks.', dice('Reaction', 2, 6), [[2, 2, 'They attack at once.'], [3, 7, 'Unfriendly. They may attack or send you away.'], [8, 11, 'Friendly. They listen, and may let you pass.'], [12, 12, 'Very friendly. They like you, and may even help.']]),
  even('meet-1', 'Meetings', 'Who is there? Level 1', 'For the first floor under the ground. Roll the number, too.', meet(MEETINGS[1])),
  even('meet-2', 'Meetings', 'Who is there? Level 2', 'For the second floor.', meet(MEETINGS[2])),
  even('meet-3', 'Meetings', 'Who is there? Level 3 to 5', 'For the floors below.', meet(MEETINGS[3])),
  even('meet-6', 'Meetings', 'Who is there? Level 6 and more', 'Where nobody has been for a long time, and for good reasons.', meet(MEETINGS[6])),
  even('doing', 'Meetings', 'What are they doing?', 'So that they were not just waiting for the heroes.', split(`
Sleeping. One of them should be on watch, and isn’t.
Eating. It smells better than it looks.
Arguing about something that lies on the floor between them.
Looking for one of their own who has not come back.
Running from something larger.
Following the light of your torch, and not for the first time today.
Digging. They have been at it for days.
Burying somebody. Quietly, and with care.
Counting. They have lost a coin, and don’t trust each other.
Building a trap. It is not finished.
Singing. Badly.
Waiting for somebody who looks a bit like you.`)),
  even('room', 'The dungeon', 'What was this room for?', 'When you need a room quickly.', split(`
A guard room with a game still on the table. It is somebody’s turn.
A chapel. All the faces have been scratched away except one.
A kitchen. The knives are clean.
A cistern. The water is black, and does not move when it should.
A store for candles, thousands of them, none ever lit.
A workshop for locks. Every lock is open.
A nursery with very small, very heavy furniture.
A library where only the last pages are left.
A cell. The bars are bent outwards.
A dining hall laid for twelve. Eleven of them are still here.
A stable for something with three toes.
A wine cellar. One barrel is breathing.
A well with a rope that goes on and on.
A burial chamber. The lid lies next to the coffin.
A smithy. The coals are still warm.
A room that looks exactly like the last one.
A theater with one seat.
A pantry, swept clean, with a small bed behind the shelf.
A stair that ends at the ceiling.
A treasure chamber, empty except for a polite note.`)),
  even('sign', 'The dungeon', 'What do they notice?', 'A small thing before something bigger.', split(`
A draft that comes from a wall.
Fresh candle wax on the floor.
Scratches on the inside of the door.
A single coin, warm.
Far away, somebody hammers on iron. It stops when they listen.
Water drips upwards.
A row of boots, in order of size.
Chalk marks. Somebody has counted to forty and stopped.
A smell like rain.
The torch leans to one side.
Bones, stacked neatly.
A spider web without a single fly in it.`)),
  even('trap', 'The dungeon', 'What kind of trap?', 'Each one leaves something to see for somebody who looks.', split(`
A pit under a carpet that is too clean. 10 ft deep, 1d6 damage.
A dart from the wall when the chest opens. 1d4 damage, and a save against Poison.
A step that gives way. The whole stair turns into a slide.
A stone that comes down behind you. It takes a turn to lift it.
A bell that wakes everybody in the next three rooms.
A net from above. Cutting yourself free takes three rounds.
Gas out of a statue’s mouth. A save against Poison, or you sleep for an hour.
A blade across the corridor, at the height of a Human. 1d8 damage. Halflings walk under it.
A door that is painted on. The wall behind it is a lever.
A cage around something shiny. It locks when you lift it.
Oil on the floor, and a spark. 1d8 damage for everybody who stands in it.
A mirror that shows the room without you. The Game Master knows what it means.`)),
  even('coins', 'Treasure', 'What do they carry?', 'For each foe who might have something.', split(`
2d6 copper, and a button.
3d6 silver, sewn into the belt.
1d6 gold, and a tooth in a cloth.
A letter that was never sent, and 1d4 gold.
A ring of keys. One fits something nearby.
Nothing. The boots are new, though: 5 gold.
A silver whistle, 10 gold. No one hears it but dogs.
Half a map. The other half is somewhere below.
2d6 gold, and a list of names. One is crossed out.
Dried meat for three days, and a very good knife.`)),
  even('hoard', 'Treasure', 'What lies in the hoard?', 'Two or three rolls make a good treasure for level 1 to 3. More, and heavier, for later.', split(`
A chest with 3d6 times 100 copper. It weighs as much as a Halfling.
2d6 times 100 silver, in a bathtub.
2d6 times 10 gold, stamped with a king nobody knows.
A gem for 50 gold. If you look into it long enough, it looks back.
Three gems for 10 gold each, and one made of glass.
A necklace for 1d6 times 100 gold. It belongs to somebody.
A silver mirror for 80 gold. Heavy, and easily broken.
A carpet for 200 gold. Two people have to carry it.
A potion. Roll for the kind.
A scroll. Roll for the spell.
A sword +1. It hums near running water.
Something wonderful. Roll for a wondrous thing.`)),
  even('potion', 'Treasure', 'Which potion is it?', 'One small sip shows what it does. Usually.', kinds('Potion')),
  even('ring', 'Treasure', 'Which ring is it?', 'It fits every finger. That alone is suspicious.', kinds('Ring')),
  even('wand', 'Treasure', 'Which wand or staff is it?', 'Not everybody can use each of them.', kinds('Wand or staff')),
  even('wondrous', 'Treasure', 'Which wondrous thing is it?', 'What it can do. What it looks like is up to you: a cloak, a cup, a hat.', kinds('Wondrous')),
  even('first-magic', 'Treasure', 'Which first spell is it? Magic-User', 'For a new spellbook or a small scroll.', book('magic-user')),
  even('first-prayer', 'Treasure', 'Which first spell is it? Cleric', 'For a small scroll.', book('cleric')),
  even('rumor', 'In town', 'What do they say in the inn?', 'Half of it is true. You decide which half.', split(`
The old mine is not empty. It is only closed.
The miller pays for rats. He pays too well.
There is a door under the river, and it opens when it is dry.
Somebody buys bones. Any bones.
The last group that went up there came back with one more than before.
The ferryman takes no coins any more. He wants names.
A Dwarf has been asking for a map that was burned a hundred years ago.
The bell of the drowned chapel rang last night.
The baron’s daughter was not taken. She left.
There is a treasure under the inn. The innkeeper gets angry when you ask.`)),
  even('helper', 'In town', 'Who will come along for coins?', 'Hired hands carry a torch, hold a rope and run when their morale of 7 fails.', split(`
A torch bearer who is afraid of the dark and won’t say so.
Two brothers with one good pair of boots between them.
An old soldier who has been everywhere, and talks about it.
A mule driver. The mule makes the decisions.
A cook who has heard that there are mushrooms.
A student who wants to draw it all.
Somebody who has been down there before, and doesn’t want to say when.
A strong girl who lifts more than your Fighter.`)),
];
