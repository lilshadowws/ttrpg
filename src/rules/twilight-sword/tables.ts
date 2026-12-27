import { group, spec } from '../shared/roll';
import type { NameList, RollTable } from '../types';
import { GAME } from './rolls';

const LISTS: [id: string, heading: string, name: string, help: string, rows: string][] = [
  ['weather', 'Travel', 'What is the weather like?', 'Roll in the morning.', `
Blue sky. Everyone is in a good mood.
Blue sky, and it stays like that.
A few clouds that look like animals. Everyone says which.
Soft wind in your back. You arrive earlier than planned.
Grey and quiet. You hear things from far away.
Light rain. Tracks are easy to follow.
Heavy rain. Fires go out, and rivers get wider.
Fog. Nobody sees farther than Near.
Heat. Without water or shade everyone loses 1 Stamina.
Cold. Without something warm everyone loses 1 Stamina.
Storm. Find shelter, or make a Vitality test and lose 1d6 Hearts if it fails.
Strange. Green light, warm snow or two suns. Something big is awake.`],
  ['road', 'Travel', 'What happens on the road?', 'Once for each day of travel.', `
Nothing, and it is wonderful. Everyone tells one thing about home.
A bridge with a hole in it, and somebody on the other side who waves.
A cart stands in the ditch. Two people argue about whose fault it is.
Fresh tracks. Something big, something small, and only one of them came back.
A merchant with exactly one thing to sell, and a reason to be rid of it.
A shrine at the side of the road. Whoever leaves something gets something.
Somebody is following you. Not very well.
Small foes, half as many as you are, and they are hungry.
A foe for each of you, and they have been waiting for a while.
A tower that is not on the map.
A child who is on the way to save the world. Alone. With a stick.
Night comes much too early today.`],
  ['bronze', 'Treasure', 'Bronze chest', 'For small hiding places and beaten foes.', `
2d6 Zin and a button.
3d6 Zin.
3d6 Zin in a sock.
A jar of berry jam.
Two honey cakes, still good.
A firecracker with a very short fuse.
Three torches and a love letter.
A key. It does not fit anything here.
A green tonic.
Half of a map.
A smoke egg.
The chest bites. It is a small foe with 6 Hearts, and it has 4d6 Zin in its belly.`],
  ['silver', 'Treasure', 'Silver chest', 'For hard-won rooms and grateful towns.', `
5d6 Zin.
6d6 Zin and a ring with a name in it.
A red tonic and a blue tonic.
A tool that one of you has been missing. Ask them which.
A round bomb. Better not drop it.
A warm cloak in exactly the right size.
A pinch of star dust.
A weapon of good quality: +1 to hit until it breaks.
The other half of a map.
An instrument that hums when danger is near.
A page with a spell, a blessing or a song. Whoever reads it can use it once.
Someone is in there. They say thank you, and they know a secret.`],
  ['gold', 'Treasure', 'Golden chest', 'Behind a guardian, and nowhere else.', `
The Moon sickle.
The Bow of the sun.
The Hammer of the first storm.
The Leaf blade.
The Glass sword.
The Spear of the long winter.
The Mirror shield.
Bark mail.
The Cloak of the evening star.
A golden tonic for each of you.
A Boon. You feel it before you see it.
A letter, addressed to one of you, in very old writing.`],
  ['people', 'People', 'Who is that?', 'Somebody you did not plan for.', `
A baker who used to be a pirate.
A guard who writes poems and would like to read one to you.
Twins who finish each other’s sentences, wrongly.
A postman with a letter that is forty years late.
A fisherwoman who has a feud with one single fish.
A knight without a horse, who will explain that it was the horse’s idea.
A girl who collects monsters’ names, and only the names.
An old thief who wants to give everything back.
A scholar who has proved that you don’t exist.
A cook in search of the last ingredient.
Somebody who has been waiting here for you, and is a little annoyed.
A cat. It has a small hat, and it does not explain it.`],
  ['wants', 'People', 'What do they want?', 'Together with the list before this one, you have a whole scene.', `
Company until the next village.
Something to eat, and somebody to eat it with.
An honest opinion. They will not like it.
Their hat back. It is on top of something dangerous.
A message brought to somebody who does not want it.
To know what is behind the door.
A lie told for them, just once.
To come with you. They have already packed.
You to leave, quietly and tonight.
A name for their boat, child or goat.
To pay an old debt.
To be beaten at a game, for the first time in years.`],
  ['trouble', 'Villages', 'What is wrong in the village?', 'The start of a quest.', `
The well has been singing since yesterday.
Every night one door is painted blue. Behind it, everybody sleeps and does not wake up.
The harvest walked away.
Nobody remembers the name of the village.
Two villages have the same mayor, and neither knows about the other.
The bell rings by itself. Each time, someone is one year older.
All the shadows point in the wrong direction.
A guardian came down from the mountain and just sits on the square.
The children play a new game, and nobody taught it to them.
The river runs uphill, and with it come things from the sea.
Something eats the light in the lamps.
Nothing is wrong. Everybody says so, at the same time, with the same smile.`],
  ['rooms', 'Dungeons', 'What is in the next room?', 'For a dungeon that you make up while you play.', `
A big block, a plate in the floor and a locked gate.
Four statues that look at each other. One looks away.
A bridge with a missing part. The part lies at the bottom.
Torches that must burn at the same time, for as long as one breath.
A foe that guards nothing at all, and is embarrassed about it.
A door with a riddle, and scratches from everybody who got it wrong.
Water up to your knees, and something that swims in it.
A mirror in which the room has one more door.
A chest in the middle of an empty room. Of course.
Sand that runs through a hole in the ceiling. There is not much left.
Two levers and a note: not the left one. The note is upside down.
Somebody’s camp. The soup is still warm.`],
  ['names-places', 'Villages', 'What is this place called?', 'Read it out loud, with confidence.', `
Lower Puddle.
Lastlight.
Three Chimneys.
Muttering Bridge.
Goosewell.
Saltmother.
Old New Town.
Hollowmere.
Upside.
Bellfoot.
Candlewick Landing.
Where-the-Road-Ends.`],
];

export const TABLES: RollTable[] = LISTS.map(([id, heading, name, help, text]) => ({
  id,
  group: heading,
  name,
  help,
  roll: spec({ label: name, gameId: GAME, rollType: 'table', dice: [group(1, 12)] }),
  rows: text
    .trim()
    .split('\n')
    .map((row, index) => ({ from: index + 1, to: index + 1, text: row })),
}));

const words = (text: string) => text.split(' ');

const people = (id: string, label: string, first: string, last?: string): NameList => ({ id, label, for: [id], first: words(first), ...(last ? { last: words(last) } : {}) });

export const NAMES: NameList[] = [
  people('huma', 'Huma', 'Ariel Benno Calla Dorrin Elsin Fenn Gale Hanno Ilse Joss Kiri Lorne Mirel Niko Orla Perrin Quill Rowan Sela Tamsin Ulric Vesper Wren Yara', 'Fairwind Hollis Marrow Oakes Tilling Underhill Weatherby Longstride'),
  people('kedi', 'Kedi', 'Miso Pasha Tikka Zuzu Marmar Kipper Bao Nimi Sable Fig Mochi Rrau Pim Tamtam Ziri Olive', 'Softstep Nine-Lives Windowsill Quickpaw Dawnstretch Cream-Thief'),
  people('pengu', 'Pengu', 'Gunnar Ondra Balto Hulda Sigge Torvik Inka Magnus Pip Solveig Ulla Wobbe Knut Freya', 'Ice-Walker Slowfoot Krillson Longwinter Broadbelly Southwind'),
  people('strix', 'Strix', 'Noctu Selu Oriel Vael Ishka Umbra Lumen Nyssa Corv Astra Duska Imri Ozan Tyra', 'of-the-First-Star Nightwell Halfmoon Stillwater Lanternless Afterglow'),
  people('toluna', 'Toluna', 'Karo Bruna Tegan Rasha Moro Ignar Sunna Dagan Orsa Vulka Tamru Helka Zarek Ember', 'Red-Ridge Two-Horns Coalhand Sunbreaker Stonecarrier Highpass'),
  people('aura', 'Aura', 'Liriel Saevi Anwen Thiel Ysolde Elowen Nuala Ciaran Faye Orin Sylvi Maelis', 'Whitethorn Morningdew Tallgrass Farwhisper'),
  people('dero', 'Dero', 'Grub Mok Dunna Pebb Orrik Tam Brok Hilde Nugget Gritta Smolt Vadd', 'Deepknock Copperhand Lastlamp Coldvein'),
  people('groda', 'Groda', 'Plip Ribbo Quorra Bubb Mirelle Hopkin Tadd Lilla Croake Pondra Gulp Zip', 'Rainsworth Lilypad Mudlark Longjump'),
  people('mallard', 'Mallard', 'Quentin Drakka Webbs Bill Peck Marigold Ducey Waddles Beatrix Barnaby Puddle Gander', 'Von-Pond Breadcrumb Ruffled Upstream'),
  { id: 'anyone', label: 'Somebody on the road', first: words('Alma Bertram Cosma Dodo Edda Faro Greta Hob Ivo Jette Klaas Lotte Moth Nell Otto Pippa Rufus Salka Till Wilma'), last: words('Baker Tanner Applegate Fishbone Lantern Potts Crumb Thimble Goodnight Barrow') },
];
