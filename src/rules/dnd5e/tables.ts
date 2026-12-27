import { group, spec } from '../shared/roll';
import type { GameId, NameList, RollTable } from '../types';

/** Ideas for whoever runs the game. All of them made for this app. One row for each side of the die. */
const LISTS: [id: string, heading: string, name: string, help: string, rows: string][] = [
  ['weather', 'Travel', 'What is the weather like?', 'Roll in the morning.', `
Clear and still. You can see for miles, and so can everybody else.
Sunny, with a wind that steals hats.
Warm rain. It smells of earth, and tracks are fresh and deep.
Grey all day. The light never quite arrives.
Fog. Nobody sees farther than 60 feet.
Cold and dry. Voices carry far.
Heavy rain. Fires go out, and arrows fly badly beyond 60 feet.
Burning heat. Without shade and water: Constitution save, DC 12, or one level of exhaustion.
Snow or hail. Everything takes twice as long.
Thunderstorm. Who is the tallest? Who wears metal?
Strong wind. Ranged attacks have Disadvantage, and tents have opinions.
Wrong weather: warm snow, green lightning, rain that falls up. Someone is doing this.`],
  ['road', 'Travel', 'What happens on the road?', 'Once for each day of travel.', `
A quiet day. Everyone tells one thing about where they come from.
A broken wagon. The driver is in a hurry and will not say why.
Fresh graves at the side of the road. One is empty.
A toll at a bridge that nobody built.
Pilgrims who sing beautifully and know nothing about where they are going.
A trail of small, wet footprints that begins in the middle of the road.
Somebody has painted your faces on a wanted poster. Badly.
Wolves, as many as you are. They are not hungry. They are running from something.
Bandits, one more than you are. One of them would rather be somewhere else.
A ruin with smoke coming from its chimney.
A merchant who buys memories and pays well.
A dragon flies over, very high. It turns its head.`],
  ['tavern', 'People and places', 'What is special about this tavern?', 'The name can wait. This is what they will remember.', `
It moves. Last week it stood on the other side of the river.
The soup has been on the fire for ninety years.
All the furniture is nailed to the ceiling. Nobody talks about it.
You can pay with stories. The landlady decides what they are worth.
A knight has been asleep in the corner since autumn.
There are three doors. The regulars never use the middle one.
The cat runs it. The people only carry the plates.
Every table has a crime carved into it, and a name.`],
  ['person', 'People and places', 'Who is this?', 'For people you did not plan.', `
A baker who used to be a spy and misses only the letters.
A guard on their first day, with a helmet much too large.
A healer who faints when they see blood.
A noble in borrowed clothes who has never bought bread before.
A grandmother with a crossbow and a system.
A bard who has lost their voice and writes everything on slates.
A thief who only steals things that were stolen before.
A priest who bets on everything and prays afterwards.
A hunter who apologizes to the trees.
Twins who are not twins, but nobody dares to say so.
A wizard who has forgotten how to turn the cat back.
A child who gives orders, and people follow them.`],
  ['wants', 'People and places', 'What do they want?', 'Together with “Who is this?” you have a person.', `
To be home before dark.
Somebody who will listen for once.
Their name cleared.
A letter delivered, unopened.
To see the sea, or whatever is farthest away.
Revenge, but not too much of it.
Their old sword back.
That nobody finds out about the cellar.`],
  ['rumour', 'People and places', 'What are people saying?', 'Half of it is true. You decide which half.', `
The miller’s wheel turns at night, against the river.
The new captain never takes off their gloves.
There is a door in the well.
Everyone who slept at the crossroads had the same dream.
The duke is dead. The person on the balcony is somebody else.
The wolves have a new leader, and it walks on two legs.
A ship came in without a crew. The table was set.
The old temple is hiring. Good pay, no questions.
You can hear singing under the frozen lake.
Somebody pays in gold for teeth.`],
  ['room', 'Dungeon', 'What is in this room?', 'For the next door.', `
A long table, set for a feast. The food is warm.
A well without a bottom. Things you drop come back a minute later, wet.
Forty statues, all looking at the door you came through.
A garden under the ground, with a lamp for a sun.
A stair that ends in the ceiling. There are scratches around it.
Bones in neat rows, sorted by size.
A library where every book has the same first page.
A bridge over nothing. It has a toll box.
A bedroom. Somebody has made the bed this morning.
A mirror that shows the room without you.
A workshop full of half-finished hands.
Nothing at all. That is what the last people here thought too.`],
  ['trap', 'Dungeon', 'What is the catch?', 'Give a sign first. A trap that nobody could see coming is no fun.', `
A floor plate and darts. Sign: tiny holes in the wall. Dexterity save, DC 12, 1d10 piercing damage.
A pit under old rushes, 20 feet deep. Sign: the rushes are newer than the rest. Dexterity save, DC 12, 2d6 bludgeoning damage.
A chest with a needle. Sign: somebody has polished only the lock. Constitution save, DC 13, or poisoned for an hour.
A door that says what you fear most. Sign: it hums. Wisdom save, DC 13, or frightened until you leave the room.
A room that slowly fills with sand. Sign: sand in every corner. The lever is on the outside, but a small hand fits through the gap.
A rune that burns. Sign: the dust avoids it. Dexterity save, DC 14, 3d6 fire damage, half if it works.
A net from above, and a bell. Sign: the ceiling is too dark. Dexterity save, DC 12, or restrained. The bell is the worse part.
A treasure on a scale. Sign: grooves where the walls have moved before. Whatever you take, put back the same weight.`],
  ['twist', 'Dungeon', 'What makes this fight different?', 'Roll it before you roll initiative.', `
The ground gives way in round three.
One of them wants to change sides.
It is much too dark, and only they are used to it.
Something bigger is woken up by the noise.
There is somebody here who must not get hurt.
They are only holding you up. The real thing happens next door.
Everything is wet, and somebody has brought lightning.
The leader carries what you came for, and runs.`],
  ['trinket', 'Treasure', 'What is in their pockets?', 'Worth nothing, and everybody will keep it.', `
A key that is always a little warm.
A tooth with a tiny door in it.
A map of a town that you don’t know, drawn by a child.
Half a coin. The other half is somewhere to the north.
A button that belongs to a uniform nobody wears any more.
A whistle that only birds can hear. They are annoyed.
A list of names. The last one is yours.
A music box with one wrong note.
A pebble that rolls uphill.
A spoon from a very good inn.
A glass eye that looks at you when you lie.
A love letter, never sent.
A candle that burns blue when somebody is thinking of you.
Dice that always show a 3. Both of them.
A ribbon that can’t be cut.
A tiny book with recipes for tiny cakes.
A ticket for a ship that sails tomorrow. It has said tomorrow for years.
A feather that falls like a stone.
A ring with an engraving: “Sorry about the goat.”
A small jar with a storm in it.`],
  ['hoard-small', 'Treasure', 'A small treasure', 'For levels 1 to 4.', `
2d6 × 10 silver pieces in a boot.
3d6 gold pieces and a very ugly vase worth 25 more, if you find somebody who likes it.
4d6 gold pieces in a locked box. The key is on the dog.
A silver ring worth 25 gold pieces, with a name in it.
5d6 gold pieces and a Potion of Healing.
Two Potions of Healing, wrapped in a flag.
A scroll with a level 1 spell. Roll or choose.
A bag of 50 gold pieces that belongs to somebody who is still looking for it.
A fine cloak worth 40 gold pieces and a letter of credit from a bank that burned down.
6d6 gold pieces, a gem worth 50, and a curse. Just a small one.
A common or uncommon magic item. Ask them what they always wanted.
A weapon +1 with a history. Somebody will recognize it.`],
  ['hoard-large', 'Treasure', 'A large treasure', 'For levels 5 to 10.', `
4d6 × 10 gold pieces and a crown that fits nobody.
Six gems worth 50 gold pieces each, in a jar of pickles.
A painting worth 750 gold pieces. It is four feet wide.
2d4 × 100 gold pieces and an uncommon magic item.
A scroll with a level 3 spell and a Potion of Greater Healing.
An uncommon wondrous item and the person who is looking for it.
A chest with 1,000 gold pieces, stamped with the head of a king who never existed.
The deed to a house. It has a cellar.
Armor or a shield +1, made for somebody famous.
A rare magic item, and a guardian who is tired of the job.`],
  ['magic-side', 'Magic', 'What else does this item do?', 'Makes any magic item one of a kind.', `
It hums when it likes somebody.
It smells of rain.
It is always a bit too heavy for others.
It shows the way home, if you ask politely.
Small animals trust whoever carries it.
It was made for a left hand.
It has a name and wants to be called by it.
It glows faintly near graves.
It tells you the time, but of another place.
It remembers its last owner, and now and then so do you.`],
  ['what-now', 'Rescue', 'Nothing is happening. What now?', 'When everybody looks at you.', `
Somebody knocks. Three times, then once.
The ground shakes, just a little.
A bird brings a message for one of them. It is a warning.
They hear a voice that they know.
Somebody they helped before comes running, out of breath.
A light goes out that should not go out.
The thing they are carrying starts to move.
The bad news arrives early.`],
];

export function tablesFor(gameId: GameId): RollTable[] {
  return LISTS.map(([id, heading, name, help, text]) => {
    const rows = text.trim().split('\n');
    return {
      id,
      name,
      help,
      group: heading,
      roll: spec({ label: name, gameId, rollType: `d${rows.length}`, dice: [group(1, rows.length)] }),
      rows: rows.map((row, index) => ({ from: index + 1, to: index + 1, text: row })),
    };
  });
}

const list = (id: string, label: string, of: string[], first: string, last = ''): NameList => ({
  id,
  label,
  ...(of.length ? { for: of } : {}),
  first: first.split(' '),
  ...(last ? { last: last.split(' ') } : {}),
});

/** Invented for this app, so nobody has to think of a name on the spot. */
export const NAMES: NameList[] = [
  list('dragonborn', 'Dragonborn', ['dragonborn'], 'Arvosh Brassik Drazzel Ezzara Ghorim Haskaar Iskra Kethrin Morvax Nizzra Orsaan Pyrrha Rhozek Sszaren Thuvar Vexira', 'Ashmantle Coldscale Emberjaw Stormcrest Stonewing'),
  list('dwarf', 'Dwarf', ['dwarf'], 'Bofrim Brunna Dagmar Dorrin Eldgrim Freda Gundrik Hilda Korgan Magda Norrick Orla Rurik Sigrun Torvald Ylva', 'Anvilhand Barrelstone Coalbeard Deepmantle Goldvein Hearthforge'),
  list('elf', 'Elf', ['elf', 'half-elf'], 'Aelith Belanor Caerwyn Daelis Eiravel Faelar Ilyana Isendil Lirael Maelis Naevys Orindel Rhosyn Sylvar Thaelen Vaelora', 'Dawnwhisper Leafsong Moonbrook Silverbough Starfall'),
  list('gnome', 'Gnome', ['gnome'], 'Bixby Clickett Dabble Fizwick Gimlet Jinny Loppy Mirabel Nackle Pim Quill Rosie Sprocket Tamsin Wimble Zanna', 'Copperkettle Fiddlewick Nutwhistle Tinderspark'),
  list('goliath', 'Goliath', ['goliath'], 'Aukar Brega Dorn Eglath Gaven Ilka Kavaki Lohar Maveth Nala Orrun Peka Tharn Uthal Vaunea Yorga', 'Bearfriend Cliffstrider Longstride Rockbreaker Skywatcher'),
  list('halfling', 'Halfling', ['halfling'], 'Alfie Bramble Cora Dilly Eldon Finch Hattie Jasper Lidda Merrin Nell Osgood Poppy Rufus Tansy Wilf', 'Applebottom Goodbarrel Greenhill Thistledown Underbough'),
  list('human', 'Human', ['human', 'half-elf', 'half-orc'], 'Adela Bastian Corin Darya Emeric Farah Gareth Helena Idris Jorin Katya Leontes Mirela Nadim Oswin Petra Roswitha Samir Tilda Viktor', 'Ashford Blackwood Calloway Fairweather Holt Marsh Rook Varga'),
  list('orc', 'Orc', ['orc', 'half-orc'], 'Azgra Brakka Dorza Garrosk Hruna Kazgar Lurga Mokra Nargol Ogra Rukka Shagrim Thokk Urzul Vola Zarga', 'Bonecarver Ironhide Redtusk Wolfrunner'),
  list('tiefling', 'Tiefling', ['tiefling'], 'Azarel Calyx Damaris Ember Hesper Iados Kallista Lucan Malachai Nyx Orianna Phaedra Ravel Sorrow Verity Zephyr'),
  list('villagers', 'People in a village', [], 'Agnes Barnaby Clemence Dunstan Edda Fergus Gerta Hobb Ida Jory Kester Lotte Milo Nessa Odo Prudence', 'Baker Cooper Fletcher Miller Shepherd Thatcher'),
  list('inns', 'Taverns', [], 'The_Crooked_Lantern The_Last_Goose The_Sleeping_Giant The_Copper_Mermaid The_Quiet_Drum The_Second_Moon The_Honest_Fox The_Broken_Wheel The_Laughing_Widow The_Warm_Boot'),
].map((entry) => ({ ...entry, first: entry.first.map((name) => name.replace(/_/g, ' ')) }));
