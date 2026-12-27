import { readHint } from '../shared/bestiary';
import type { Story } from './story';

/** A classic tomb with traps and a throne, for people who have manners. */
export const POLITE_KING: Story = {
  id: 'the-polite-king',
  name: 'The Polite King',
  summary: 'Skeletons come to supper and correct everybody’s manners. Somebody has stolen a dead king’s spoon.',
  players: '3 to 5',
  minutes: 135,
  background: `King **Aldemar the Courteous** died three hundred years ago in the middle of a dinner, and he had himself buried with the whole dining hall. His tomb has no deadly traps. It has *rules*. Whoever behaves well may visit him. Whoever does not is taught better.

Two nights ago **Morva** and her gang broke in through the back. They did not knock. They walked on the carpet with dirty boots, and they took the king’s silver spoon. Since then the king can’t sleep. Every evening he sends his servants to the village of Little Harrow to look for the spoon. His servants are skeletons. While they are there, they also straighten the cutlery.

Morva has come back for the crown and is stuck in the throne room, because the lid of the coffin is heavier than she thought.

**What this evening is about:** get through a tomb by being polite, stop some very rude people, and give a king his spoon back.`,
  prepare: [
    'Read this page and the rules of the house in the scene “Please knock”.',
    'Choose two boards: an inn, and a tomb or a dungeon with a big hall.',
    'If you like, lay a table with too many forks for the scene “Dinner is served”.',
    'Practice one sentence in a very polite voice: “I am terribly sorry, but I will have to ask you to leave.”',
  ],
  opening:
    'Little Harrow has one street, one inn, and one rule: at sunset, everybody is inside. Nobody wants to tell you why. The innkeeper puts a bowl in front of each of you, and then he does something odd. He lays out the spoons. One finger’s width from the edge of the table, perfectly straight, and his hands are shaking.',
  scenes: [
    {
      id: 'supper',
      title: 'Guests for supper',
      kind: 'talk',
      minutes: 20,
      readAloud:
        'The clock strikes eight. The door opens, although it was barred. A skeleton in a faded livery comes in, wipes its feet, and bows.\n\nNobody breathes. It walks along the table. It takes the smith’s elbows off the tabletop, first the left one, then the right one. It folds a napkin. It looks for a long time at every spoon. Then it lays a card in front of you, bows again, and closes the door behind it, very quietly.',
      notes: `**The card** says in beautiful handwriting: *His Majesty requests the pleasure of the return of His spoon.*

**This is not a fight,** unless the heroes make it one. The skeleton defends itself politely and leaves. If somebody bows back, it stops for a moment. Nobody has done that in three hundred years.

The people of Little Harrow tell them:

- It comes every evening, for two days now. Yesterday there were three. They looked into every drawer.
- Up on the hill is the tomb of Aldemar the Courteous. The old people always bow when they walk past it.
- Four strangers drank here three days ago. They paid with nothing and laughed about it.

The mayor, **Philippa Stark,** offers {pay} if it stops.`,
      checks: [
        { label: 'Remember the king', when: 'Somebody knows old stories.', try: 'lore', success: 'He lost a war because he let the enemy go first at a door. He never regretted it.', failure: 'Aldemar the Something. There were so many of them.' },
        { label: 'Look closely at the visitor', when: 'Somebody stays calm.', try: 'notice', success: 'There is fresh mud on its shoes, and the mark of a boot on its chest. Somebody has kicked it.', failure: 'It has very good posture. That is all you can think of.' },
        { label: 'Bow properly', when: 'Somebody wants to answer it.', try: 'perform', hard: 'easy', success: 'It puts a hand where its heart used to be. Then it holds the door open for you.', failure: 'It shows you how it is done. Twice.' },
      ],
      foes: [],
      boardTags: ['inn', 'tavern', 'village'],
      teach: 'roll',
      next: [{ label: 'They climb the hill', scene: 'door' }],
    },
    {
      id: 'door',
      title: 'Please knock',
      kind: 'puzzle',
      minutes: 15,
      readAloud:
        'The hill is made of grass, and the door is made of stone. It has no handle and no keyhole. Next to it stands a stone servant who holds out both of his hands, palms up.\n\nThere is an inscription above the door. Half of it has fallen off. You can still read: “DEAR GUEST, BEFORE YOU ENTER, PLEASE”',
      notes: `**The rules of the house.** They hold in every room, and you can always fall back on them:

1. Knock.
2. Wipe your feet.
3. Give your weapons to the servant, or at least offer them. He hands them back with a bow.
4. Say please and thank you.

Any two of these open the door. Whoever tries force gets a slap from a hand made of stone and {scrape}. Whoever says “sorry” afterwards is forgiven at once.

**When they are stuck,** let them find what is left of the inscription in the grass: “OCK”. Or let the servant cough. It is a very dry cough.`,
      checks: [
        { label: 'Look at the stone servant', when: 'Somebody wonders about the hands.', try: 'search', hard: 'easy', success: 'The palms are worn smooth. For a long time people have put things there, and taken them back.', failure: 'He looks as if he were waiting for something. You know the feeling.' },
        { label: 'Read the rest of the writing', when: 'Somebody searches the grass for the missing piece.', try: 'lore', success: '“KNOCK.” How simple.', failure: 'You find a piece with half a word: “…OCK”. Rock? Lock? Sock?' },
        { label: 'Push the door open anyway', when: 'There is always somebody.', try: 'strength', hard: 'hard', success: 'It opens. Inside, somebody clears his throat, deeply disappointed.', failure: 'The stone hand is faster than it looks.' },
      ],
      foes: [],
      boardTags: ['tomb', 'crypt', 'hill', 'entrance', 'dungeon'],
      next: [{ label: 'They step inside', scene: 'gallery' }],
    },
    {
      id: 'gallery',
      title: 'The family',
      kind: 'explore',
      minutes: 20,
      readAloud:
        'A long corridor with a red carpet. On both sides hang portraits: queens, uncles, a very serious baby. Their eyes follow you, every single pair.\n\nSomebody has walked here with muddy boots, right down the middle. At the end of the corridor a man hangs upside down in a net. He waves.',
      notes: `**The rule of this room:** one greets the family. Whoever walks past a portrait without a nod or a word sets something off. Choose, or go down the list:

- A tile sinks, and a small brush made of iron comes out and cleans the hero’s boots. Rather hard: the hero {scrape}.
- The carpet pulls itself straight. Everybody who stands on it falls down.
- The baby begins to cry. It does not stop until somebody sings to it.

**The man in the net** is **Wenzel,** the youngest of the gang. He forgot to greet the grandmother. He tells everything for a way down:

- There are only a few of them. Morva is in front, in the room with the throne.
- She has the spoon in her belt. She stirs her tea with it.
- He never wanted to rob dead people. He wanted to be a cook.`,
      checks: [
        { label: 'See the pattern', when: 'Somebody looks at where the mud is, and where it stops.', try: 'search', success: 'In front of the grandmother the footprints end. She has a very strict face.', failure: 'Mud everywhere. The person who has to clean this is to be pitied.' },
        { label: 'Sing for the baby', when: 'It is crying, and it is loud.', try: 'perform', success: 'It smiles. A secret door opens, and behind it stands a tray with something to drink.', failure: 'Now the uncle is crying as well.' },
        { label: 'Get Wenzel down', when: 'Somebody wants to free him.', try: 'fingers', hard: 'easy', success: 'He lands on his feet, thanks you and means it. Would you need a cook?', failure: 'He lands on his head, but he thanks you all the same.' },
      ],
      foes: [],
      boardTags: ['tomb', 'crypt', 'hall', 'corridor', 'dungeon'],
      teach: 'secret',
      treasure: 'Behind the secret door: old wine and small silver cups, worth {coins}.',
      next: [{ label: 'They follow the smell of roast', scene: 'dinner' }],
    },
    {
      id: 'dinner',
      title: 'Dinner is served',
      kind: 'puzzle',
      minutes: 25,
      readAloud:
        'A hall with a hundred candles. The table is laid for exactly as many people as you are. Behind every chair stands a skeleton with a white napkin over its arm. Along the walls stand suits of armor, their hands on their swords.\n\nA skeleton with a silver bell pulls out a chair for you. It has seven forks on the left and six knives on the right. The plates are empty, except for some dust.',
      notes: `**Three courses, three small tests.** Play them quickly and with a straight face. Every course somebody else is asked:

1. **The soup** (dust, warm). *Which spoon?* From the outside to the inside. Whoever begins before the host has greeted them has already lost this one.
2. **The roast** (dust, with parsley). *The host would like to hear a compliment about the food.* The better it is, the more it counts. Roll only when it is weak.
3. **The dessert** (dust, sweet). *A toast to the king.* Let one of the players stand up and really say it.

**After every blunder** the suits of armor take one step forward. After the third one they ask the heroes to leave, with their swords.

**After a good dinner** the butler bows, and the armor in the throne room will be on the side of the heroes. Remember that for the next scene.

{group} That is the short version, if nobody wants to act it out.`,
      checks: [
        { label: 'Choose the right spoon', when: 'The first course is served.', try: 'lore', success: 'The outer one, of course. The butler almost looks proud.', failure: 'That was the one for the jam. A quiet clank from the wall.' },
        { label: 'Praise the cook', when: 'Somebody has to say something nice about dust.', try: 'bluff', success: '“So light,” whispers the butler and writes it down.', failure: 'You sneeze. The roast is gone.' },
        { label: 'Give a toast', when: 'Somebody gets up and lifts the glass.', try: 'perform', success: 'A hundred candles burn a little higher. From far away you hear one person clap.', failure: 'You say the wrong name. A quiet clank from the wall.' },
      ],
      foes: [],
      boardTags: ['hall', 'banquet', 'tomb', 'castle', 'throne'],
      teach: 'group',
      next: [{ label: 'They hear a crowbar next door', scene: 'throne' }],
    },
    {
      id: 'throne',
      title: 'Bad company',
      kind: 'fight',
      minutes: 35,
      readAloud:
        'In the throne room somebody has put out a cigar on the armrest of the throne. Four pairs of muddy boots stand around a stone coffin. A tall woman leans on a crowbar and stirs a cup of tea with a silver spoon.\n\n“Closed,” says Morva, without looking up. “Come back tomorrow. Or don’t.”',
      notes: `**What everybody wants.** Morva wants the crown. Her people want to go home, because they have not liked this place from the beginning. The king wants to sleep.

**The armor.** Two suits of armor stand next to the throne. If the dinner went well, one of them steps down when the fight begins and politely takes the side of the heroes. If it went badly, it attacks everybody who is loud, on both sides. Use the creature called {armor}.

**The room helps those who are polite.** Whoever says “after you”, “excuse me” or “I beg your pardon” in the middle of the fight gets something for it: a stone tile lifts them up, a door hits a robber, a carpet moves. Say yes to every good one.

**When Morva is losing,** she throws the spoon away and runs. Her people sit down at once and ask whether there is any dinner left.`,
      checks: [
        { label: 'Make them change their minds', when: 'Somebody talks to the gang instead of Morva.', try: 'persuade', success: 'One of them puts down the crowbar, very carefully. The king’s house likes that.', failure: 'Morva laughs. She laughs with her mouth full.' },
        { label: 'Steal back the spoon', when: 'Somebody gets close to the teacup.', try: 'fingers', hard: 'hard', success: 'She goes on stirring for a moment before she sees it.', failure: 'Now she has the spoon in one hand and your collar in the other.' },
        { label: 'Turn over the banquet table', when: 'Somebody needs cover.', try: 'strength', success: 'Three hundred years of porcelain. What a sound.', failure: 'It is heavier than it looks, and the butler in the doorway shakes his head.' },
      ],
      foes: [
        { who: 'boss', count: 1, note: 'Morva. She goes for whoever talks the most.' },
        { who: 'bandit', count: 0, perHero: 1, note: 'Her gang. They give up when she falls.' },
      ],
      boardTags: ['throne', 'hall', 'tomb', 'crypt', 'castle'],
      teach: 'fight',
      next: [{ label: 'The lid of the coffin moves', scene: 'audience' }],
    },
    {
      id: 'audience',
      title: 'An audience',
      kind: 'talk',
      minutes: 15,
      readAloud:
        'Stone grinds on stone. The king sits up, straightens his crown, and looks at the mess. Then he looks at you. His voice is dry and very gentle.\n\n“Do forgive the state of the room,” he says. “Have you eaten?”',
      notes: `**Give him the spoon.** That is really all. How they do it is up to them, and he is delighted by every kind word.

He is no enemy, and he knows a lot: about the old roads, about kings, about things that were buried on purpose. The heroes may ask him **three questions**, because three is a polite number.

If they fought their way through and broke a lot, he is sad, not angry, and that is worse. Then it takes a good apology.

He thanks them with his own silver: {pay}. {grow}

At the end he lies down, takes the spoon in both hands like a child with a toy, and says: *“Would you be so kind and close the lid?”*`,
      checks: [
        { label: 'Find the right words', when: 'There is something to apologize for.', try: 'persuade', hard: 'easy', success: '“It was only porcelain,” he says after a while. He almost believes it.', failure: 'He nods, and he keeps nodding. Somebody else should try.' },
        { label: 'Ask him something difficult', when: 'They want to know what he would rather not tell.', try: 'read', success: 'He looks at the wall with the family. “There was one more portrait,” he says.', failure: 'He asks whether you would like some more tea.' },
      ],
      foes: [],
      boardTags: ['throne', 'tomb', 'crypt'],
      treasure: 'A small silver bell. If you ring it, a skeleton in livery appears and does one thing for you, politely and thoroughly. It works once.',
      teach: 'rest',
      next: [{ label: 'They leave the tomb', scene: 'night' }],
    },
    {
      id: 'night',
      title: 'Good night',
      kind: 'ending',
      minutes: 5,
      readAloud:
        'Outside it is almost morning. In Little Harrow the first windows are open. A child runs up the hill, stops in front of the stone door, thinks about it, and bows.\n\nBehind you somebody clears his throat. The skeleton in the faded livery holds out a card to you. This one is for you.',
      notes: `**The card** says: *His Majesty had a delightful evening and hopes to see you again on His birthday. Please bring a friend.*

End here. Then ask everybody for their favorite blunder of the evening.`,
      checks: [],
      foes: [],
      boardTags: ['hill', 'village', 'tomb'],
      next: [],
    },
  ],
  people: [
    { id: 'aldemar', name: 'King Aldemar the Courteous', role: 'Dead for three hundred years', wants: 'His spoon, and that everybody is comfortable.', voice: 'Dry, gentle, never in a hurry.', model: readHint('skeleton|5.9|#e6dcc2,#7a1f3a,#e8c14a|crown,finery,cloak,eyes:glow|') },
    { id: 'philippa', name: 'Philippa Stark', role: 'Mayor of Little Harrow', wants: 'That her people can sit the way they like again.', voice: 'Brisk. She counts things while she talks.', model: readHint('humanoid|5.6|#3f5a6a,#e4d8c0,#b8862f|finery,stocky|') },
    { id: 'wenzel', name: 'Wenzel', role: 'The youngest of the robbers', wants: 'To cook for people who say thank you.', voice: 'Cheerful, even upside down.', model: readHint('humanoid|5.5|#6a5a3a,#c8b890,#a8443a|leather,slim|') },
    { id: 'morva', name: 'Morva', role: 'She leads the gang', wants: 'The crown. She is not picky about the rest.', voice: 'Bored, with her mouth full.', model: readHint('humanoid|6.2|#4a3038,#2f2a30,#c8a050|leather,cloak,heavy|crowbar') },
  ],
  hooks: [
    '**The missing portrait.** One place on the wall is empty, and the nail is still there. The king had a sister. Nobody in Little Harrow has ever heard of her.',
    '**The birthday.** It is in three weeks. Other dead kings will come, and not all of them have manners.',
    '**A buyer.** Morva did not want the crown for herself. In her pocket there is a letter with a seal, and a price that nobody pays for gold alone.',
    '**The cook.** Wenzel opens an inn in Little Harrow. His first guest wears a faded livery, orders soup, and can’t eat it.',
  ],
};
