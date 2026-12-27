import type { RollSpec, RollTable } from '../types';
import { group, spec } from '../shared/roll';
import { slug } from '../shared/packs';
import { EXPEDITION_NAMES, TOOL_NAMES, TRINKET_NAMES } from './gear';
import { BACKGROUNDS, TRAIT_KINDS, traitId } from './people';
import { GAME } from './rolls';
import { SPELLS } from './spells';

/** For rolling up a hero at a real table, and for the Warden. The hero tables and the scars are adapted from Cairn, CC BY-SA 4.0. */

type Row = RollTable['rows'][number];
const dice = (label: string, count: number, sides: number): RollSpec => spec({ label, gameId: GAME, rollType: `d${sides}`, dice: [group(count, sides)] });

const even = (id: string, heading: string, name: string, help: string, rows: (string | Omit<Row, 'from' | 'to'>)[]): RollTable => ({
  id,
  name,
  help,
  group: heading,
  roll: dice(name, 1, rows.length),
  rows: rows.map((row, index) => ({ from: index + 1, to: index + 1, ...(typeof row === 'string' ? { text: row } : row) })),
});

const ranges = (id: string, heading: string, name: string, help: string, roll: RollSpec, rows: [from: number, to: number, text: string][]): RollTable => ({ id, name, help, group: heading, roll, rows: rows.map(([from, to, text]) => ({ from, to, text })) });

const gear = (names: string[]) => names.map((name) => ({ text: name, ref: { collection: 'gear', id: slug(name) } }));
const split = (text: string) => text.trim().split('\n');

export const TABLES: RollTable[] = [
  even('background', 'New hero', 'What did you do before?', 'Your background.', BACKGROUNDS.map(({ id, name }) => ({ text: name, ref: { collection: 'backgrounds', id } }))),
  ...TRAIT_KINDS.map((kind) => even(kind.id, 'New hero', kind.label, kind.help, kind.names.split(' ').map((name) => ({ text: name, ref: { collection: 'character-traits', id: traitId(kind.id, name) } })))),
  ranges('armor', 'New hero', 'Armor', 'For a hero who takes one thing from each list.', dice('Armor', 1, 20), [[1, 3, 'None'], [4, 14, 'Brigandine (1 Armor, bulky)'], [15, 19, 'Chainmail (2 Armor, bulky)'], [20, 20, 'Plate (3 Armor, bulky)']]),
  ranges('shield', 'New hero', 'Helmet and shield', 'Each gives 1 more Armor.', dice('Helmet and shield', 1, 20), [[1, 13, 'None'], [14, 16, 'Helmet'], [17, 19, 'Shield'], [20, 20, 'Helmet and shield']]),
  ranges('weapon', 'New hero', 'Weapon', 'Choose one of the three.', dice('Weapon', 1, 20), [[1, 5, 'Dagger, cudgel or staff (d6)'], [6, 14, 'Sword, mace or axe (d8)'], [15, 19, 'Bow (d6), crossbow (d8) or sling (d4)'], [20, 20, 'Halberd, war hammer or battleaxe (d10, bulky)']]),
  even('expedition', 'New hero', 'For the road', 'One thing for the expedition.', gear(EXPEDITION_NAMES)),
  even('tool', 'New hero', 'Tool', 'One tool.', gear(TOOL_NAMES)),
  even('trinket', 'New hero', 'Trinket', 'One small thing.', gear(TRINKET_NAMES)),
  ranges('bonus', 'New hero', 'One more thing', 'Then roll on the table it names.', dice('One more thing', 1, 20), [[1, 5, 'A tool or a trinket'], [6, 13, 'Something for the road'], [14, 17, 'Armor or a weapon'], [18, 20, 'A spellbook']]),
  even('spellbook', 'Treasure', 'Which spell is in this book?', 'One of a hundred.', SPELLS.map(({ id, name }) => ({ text: name, ref: { collection: 'spells', id } }))),
  even('scars', 'Fights', 'What scar is left?', 'For a hit that takes a hero to exactly 0 HP. Don’t roll: look up how many HP this hit took.', split(`
Lasting scar. Roll a d6 for the place: neck, hands, eye, chest, legs or ear. Then roll a d6. If it is more than your highest HP, that is your new highest HP.
Rattling blow. You are shaken. Describe how you pull yourself together. Roll a d6. If it is more than your highest HP, take it.
Walloped. You fly through the air and land flat on your face. You are deprived until you have rested for a few hours. Then roll a d6 and add it to your highest HP.
Broken limb. Roll a d6: 1 or 2 leg, 3 or 4 arm, 5 rib, 6 skull. When it has healed, roll 2d6. If it is more than your highest HP, take it.
Diseased. A nasty infection. When you are over it, roll 2d6. If it is more than your highest HP, take it.
Head wound that changes you. Roll a d6: 1 or 2 STR, 3 or 4 DEX, 5 or 6 WIL. Roll 3d6. If it is more than that ability, take it.
Hamstrung. You can hardly move until you get real help and rest. Then roll 3d6. If it is more than your highest DEX, take it.
Deafened. You hear nothing until you find extraordinary help. Make a WIL save. If you make it, your highest WIL goes up by a d4.
Something in your head has come loose. Roll 3d6. If it is more than your highest WIL, take it.
Sundered. An arm, a leg or something else is torn off or useless. The Warden says what. Make a WIL save. If you make it, your highest WIL goes up by a d6.
Mortal wound. You are deprived and out of action. You die in one hour unless somebody heals you. When you are well again, roll 2d6. That is your new highest HP.
Doomed. Death was very close. If you fail your next save against critical damage, you die horribly. If you make it, roll 3d6. If it is more than your highest HP, take it.`)),
  ranges('reaction', 'People and places', 'How do they feel about you?', 'For a meeting that could go either way.', dice('Reaction', 2, 6), [[2, 2, 'Hostile. They want you gone, or worse.'], [3, 5, 'Wary. A hand stays on the knife.'], [6, 8, 'Curious. Who are you?'], [9, 11, 'Kind. They mean you well.'], [12, 12, 'Helpful. They go out of their way for you.']]),
  even('wood', 'Travel', 'What happens in the wood?', 'Once for each day, and once for each night.', split(`
Nothing. It is so quiet that you hear your own blood.
A path that was not on the map. It is well used, but only in one direction.
Rain that doesn’t reach the ground.
Smoke between the trees. Somebody is cooking, and it smells wonderful.
Shoes hang from every branch. They are all left shoes.
Something big has slept here. The grass is still warm.
You find your own footprints. They come from ahead.
A fox watches you eat, and seems to count you.
A tree falls, far away. Then another one, closer.
Someone calls one of you by name. It is not one of you.
A stone with a face. In the morning the face has turned.
The trail is gone. Everybody takes one Fatigue, or you lose the day.`)),
  even('ruin', 'Travel', 'What was this ruin once?', 'For a place in the wood that you did not plan.', split(`
A toll house. The ledger is open, and today’s date is in it.
A chapel to somebody whose name has been scratched out everywhere.
A school for children who never grew up.
A mill that ground something other than grain.
A watchtower. All its windows look inside.
The kitchen of a castle. There is no castle.
A prison with doors that lock from the inside.
A bath with warm, black water.
A theater. The seats are full of roots, sitting upright.
A tomb with six graves and seven names.`)),
  even('person', 'People and places', 'Who is this?', 'For people you did not plan.', split(`
A charcoal burner who hasn’t spoken for a year and now can’t stop.
A child with a lantern who says that the others are coming.
A knight without a horse who asks everybody about the horse.
A mushroom seller. She eats none of them herself.
A gravedigger looking for somebody who got up.
A tax collector who is lost and would rather not say so.
Two brothers who carry a door and can’t agree on which way is up.
An old woman who buys names. She pays well.
A hunter with an empty quiver and very wide eyes.
A pilgrim on the way to a place that you have just come from. It was not nice there.`)),
  even('treasure', 'Treasure', 'What is it worth?', 'Treasure is usually heavy, and that is the fun of it.', split(`
A silver bathtub, 200 gold. Bulky, and nobody sells it quietly.
A purse with 3d6 gold and a love letter.
A crown made for a much smaller head, 60 gold.
A painting of somebody who looks like one of you, 40 gold.
A barrel of honey that is a hundred years old, 50 gold. Bulky.
A scroll. Roll for the spell.
A spellbook. Roll for the spell. It smells of wet dog.
A sword with a name. It does a d8, and once a day it glows when somebody lies.
A chest full of teeth, 0 gold, or 100 to the right buyer. Bulky.
A relic.`)),
  even('omen', 'People and places', 'How does danger announce itself?', 'Something they can notice before it is too late.', split(`
Scratches at the height of a head, all in one direction.
Birds stop singing. One by one.
A smell of wet iron.
The dust on the floor has been swept, but only in the middle.
Something hums, and stops when you stop.
A boot stands in the way, neat and polished. There is a foot in it.
The torch burns lower, and there is no wind.
Somebody has written “not left” on the wall. The rest is gone.`)),
];
