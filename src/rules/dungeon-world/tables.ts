import type { RollSpec, RollTable } from '../types';
import { group, spec } from '../shared/roll';
import { GAME } from './rolls';

/** For the Game Master, in our own words. */

type Row = RollTable['rows'][number];
const even = (id: string, heading: string, name: string, help: string, rows: (string | Omit<Row, 'from' | 'to'>)[]): RollTable => ({
  id, name, help, group: heading,
  roll: spec({ label: name, gameId: GAME, rollType: `d${rows.length}`, dice: [group(1, rows.length)] }) as RollSpec,
  rows: rows.map((row, index) => ({ from: index + 1, to: index + 1, ...(typeof row === 'string' ? { text: row } : row) })),
});
const split = (text: string) => text.trim().split('\n');

export const TABLES: RollTable[] = [
  even('trouble', 'When it goes wrong', 'What happens now?', 'For a roll of 6 or less, when nothing comes to mind.', split(`
Hurt them. The danger that was there does what it does.
Split them up. A door falls shut, a floor gives way.
Something they brought is lost, broken or used up.
Show them something worse that is on its way.
Turn their own move back on them.
Give them what they wanted, with somebody else paying for it.
The light goes out.
Somebody they trust does something they don’t like.
It makes a noise. Something heard it.
Ask them: “How bad is it?” Then make it a little worse.
Put somebody innocent in the middle of it.
Tell them what it will cost, and ask if they still want it.`)),
  even('price', 'When it goes wrong', 'What does it cost?', 'For 7 to 9, when the move leaves the price to you.', split(`
It takes longer, and time is short.
You get it, but it makes a mess.
You have to let go of something to hold on to it.
You are standing in a bad place now.
Somebody has seen you.
It works, but only for a short while.
You owe somebody for this.
You are out of breath. Take −1 forward.
It works for you, but not for the friend behind you.
You learn something you didn’t want to know.`)),
  even('question', 'Making the world', 'What do you ask the players?', 'Ask one hero by name. Whatever the answer is, it is true now.', split(`
What do people here never talk about in front of strangers?
Who taught you that, and why did you leave?
What did this place look like the last time you were here?
What does your god think of what you just did?
Who in this town would hide you?
Which of the others do you worry about, and why?
What have you heard about the thing that lives here?
What are you carrying that you haven’t told anybody about?
What is the worst thing about the road to the north?
Why can’t you go home?
Who wears that sign, and what did they do to you?
What does your people do with their dead?`)),
  even('danger', 'Making the world', 'What is coming?', 'A danger that moves by itself. Decide what happens if nobody stops it.', split(`
A cult that wants to wake something, and has nearly found all the names.
A warlord who has united three hordes, and is running out of food.
A plague that only spares people who lie.
A mage who is quietly replacing the council.
A river that rises a hand every night, without rain.
An old queen who isn’t dead, and wants her land back.
A gate that opens wider each time somebody uses magic nearby.
A dragon that has begun to buy land.
A saint whose miracles cost somebody else’s years.
A wood that has started to walk.`)),
  even('portent', 'Making the world', 'How does it show?', 'The first sign that something bad is on its way.', split(`
The animals leave. All of them, in one night.
Bells ring in a tower that has none.
People dream the same dream, and it goes on the next night.
Milk turns black.
A child draws somebody it can’t have seen.
Soldiers march through, and nobody knows whose they are.
All the wells taste of iron.
The dead are found sitting up.
A star is missing.
Somebody pays with a coin that will be made next year.`)),
  even('place', 'Places', 'What is this place?', 'For a ruin, a cave or a tower that you did not plan.', split(`
A temple turned upside down. You walk on the ceiling.
A prison for one, with a very comfortable cell.
A mine where they stopped digging for a reason.
A tower that is larger the further you climb.
A graveyard for ships, far from any water.
A library where the books are chained, and pull at their chains.
A bridge with a village on it. The village is asleep.
A dwarven workshop that is still running.
A garden under the ground, with its own small sun.
A battlefield where the battle hasn’t ended.
A hall with a table for giants, laid for tonight.
A door in the middle of a field. Only the door.`)),
  even('detail', 'Places', 'What do they notice?', 'For Discern realities, or just for the mood.', split(`
The dust has been swept from one chair.
There are handprints on the wall, at a height nobody can reach.
Somebody has put flowers here, and they are fresh.
The echo answers a little too late.
There is a warm draft from below.
The floor slopes toward the middle.
Something has eaten the candles.
All the mirrors have been turned around.
A line of salt, broken in one place.
The torches burn with their flames pointing at the door.`)),
  even('person', 'People', 'Who is this?', 'Give everybody a name, and something they want.', split(`
A toll keeper who takes stories instead of coins.
A deserter in a coat that is too good.
A midwife who knows everybody’s real age.
A priest who has lost faith, and is good at the job anyway.
A smuggler looking for honest work, just this once.
A noble on foot, who won’t say why.
A monster hunter with a trembling hand.
A cook who has poisoned nobody. Everybody keeps asking.
A young mage with singed eyebrows and a big plan.
A gravedigger who digs one grave more than needed.
A bard who sings about you, and gets it wrong.
An old thief who wants to give something back.`)),
  even('want', 'People', 'What do they want?', 'With that, heroes can parley.', split(`
A letter that must not be read.
A proper burial for somebody.
To be left alone, and paid for it.
The name of the person who did it.
A way out of town before the morning.
An apology, in public.
Their brother back, whatever is left of him.
Something to eat, and somebody to eat with.
To see the dragon. Only once.
That you fail, and nobody notices they helped.`)),
  even('treasure', 'Treasure', 'What did they find?', 'Magic things should be strange, not just strong.', split(`
2d6 coins, and the finger that was still holding them.
A purse with 1d10 times 10 coins, stamped with two faces.
A gem worth 100 coins. It hums when somebody lies nearby.
A map of this very place. One room is missing on it.
A key that fits every lock, once a day, and then forgets how.
A cloak that is always a little wet, and never burns.
A lantern that only shows what is not there.
A blade that is sharper the less you want to use it.
A crown for a much larger head, 300 coins, and very hard to hide.
A bottle with a voice in it. It gives good advice, in return for secrets.
A horn. Something answers it, from far away.
A book with your names in it. The last page is torn out.`)),
];
