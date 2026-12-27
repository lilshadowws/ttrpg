import { readHint } from '../shared/bestiary';
import type { Story } from './story';

/** A mystery with one door: a hut in a storm, four guests, and something on the roof. */
export const SNOWED_IN: Story = {
  id: 'snowed-in',
  name: 'Snowed In',
  summary: 'A storm, a hut on a mountain pass, four guests with secrets, and something very big that lands on the roof.',
  players: '3 to 5',
  minutes: 150,
  background: `High above the Kettle Pass a winged mother had a nest with a single egg. Two days ago somebody took it.

**Count Ferrant** collects rare animals, and he does not ask how he gets them. He paid **Benno**, the helper of a merchant, to climb up to the nest. The egg is in the hut now. Benno has put it into the big soup kettle behind the stove and covered it with a blanket, because he is afraid that it could freeze. He has not slept since.

The storm has caught all of them in Kettle Hut: the count, Benno, the merchant, the keeper of the hut, and soon the heroes. **The mother is out there and hears her egg.** And tonight it is going to hatch.

**What this evening is about:** find out what she wants, find the egg, and decide who gets it. She is no monster. She will stop as soon as she has her child.`,
  prepare: [
    'Read this page, the people, and the scene “Kettle Hut”. That is the heart of the evening.',
    'Choose two boards: an inn or a hut, and a place in the snow with a cliff.',
    'Write the four guests on a card each, with what they want. You will play all of them at once.',
    'Decide on a sound for the storm: a hand that rubs over the table will do.',
  ],
  opening:
    'You wanted to be over the pass before dark. That was four hours ago. Now there is only white: white below you, white in front of you, and white where the path used to be. The last signpost said “Kettle Hut, half an hour”. Somebody had scratched below it: “in summer”.',
  scenes: [
    {
      id: 'storm',
      title: 'Half an hour, in summer',
      kind: 'explore',
      minutes: 15,
      readAloud:
        'The wind takes the words right out of your mouths. Your eyebrows are ice. Then, for one moment, the snow opens like a curtain, and you see a light, small and yellow, high above you.\n\nAnd you hear something. It is not the wind. It comes from above, it is long and hoarse, and it sounds like somebody calling a name.',
      notes: `**Up to the hut.** Ask every player: *What do you do so that all of you get there?* Somebody goes in front, somebody carries, somebody sings.

{group} If it does not, they arrive all the same, but late and half frozen: every hero {scrape}, and one of them has lost a thing to the wind. Let the player say what it was.

A shadow passes over them, as wide as a barn door. It does not attack. It is looking for something, and they don’t have it.`,
      checks: [
        { label: 'Break the trail', when: 'Somebody goes first.', try: 'endure', success: 'Your legs find the path, even though your eyes can’t.', failure: 'You sink in up to the hip. Twice.' },
        { label: 'Find the way', when: 'Somebody looks for signs.', try: 'nature', success: 'The snow lies thinner on the edge of the cliff. So the path must be here.', failure: 'You find a very good view, down, right in front of your boots.' },
        { label: 'Look at the shadow', when: 'Somebody looks up.', try: 'notice', success: 'Feathers, hooves, and no rider. It flies in circles around the light.', failure: 'Something big. It is gone before you can point at it.' },
      ],
      foes: [],
      boardTags: ['snow', 'mountain', 'pass', 'cliff', 'road'],
      teach: 'hazard',
      next: [{ label: 'The door of the hut opens', scene: 'hut' }],
    },
    {
      id: 'hut',
      title: 'Kettle Hut',
      kind: 'talk',
      minutes: 35,
      readAloud:
        'The door falls shut behind you, and it is so quiet that your ears hurt. A low room, a big stove, a long table. Four people look at you as if you were bringing bad news.\n\n“Close the door,” says the woman with the ladle, although it is closed. “Four beds, nine people. We will manage. Soup?” Then she frowns and looks around. “If anybody has seen my big kettle, tell me.”',
      notes: `**Let them get to know everybody.** Go through the people below. Each of them wants something and hides something:

- **Hanne** hides nothing. She only wonders where her big kettle is.
- **Ottokar,** the merchant, hides twelve wheels of cheese for which he has paid no toll. He sweats whenever somebody comes near his trunk.
- **Count Ferrant** is charming and asks about everybody. If they talk about the shadow outside, he changes the subject.
- **Benno** has scratched hands, does not eat, and sits with his back to the stove as if he were guarding it. He is.

**The clues.** They should find at least two of these. If they don’t look, let them stumble over one:

- A feather as long as an arm sticks to the hem of the count’s coat.
- Benno’s hands: these are not scratches from a cat.
- Something behind the stove knocks, very softly, from the inside of an iron pot.

When the talk slows down, there is a heavy blow on the roof. Dust falls into the soup. *Something is standing up there, and it scratches.*`,
      checks: [
        { label: 'Listen to what the count does not say', when: 'Somebody talks to Ferrant for a while.', try: 'read', success: 'He is not afraid of the thing on the roof. He is afraid that you will ask why it is there.', failure: 'What a pleasant man. He knows the best wine in three countries.' },
        { label: 'Get Benno to talk', when: 'Somebody sits down next to the boy.', try: 'persuade', success: '“It was only one,” he says, and then he bites his lip.', failure: 'He goes to fetch wood. The wood basket is full.' },
        { label: 'Look around', when: 'Somebody searches the room without asking.', try: 'search', success: 'One spot behind the stove is warmer than the rest, and somebody has put a blanket there.', failure: 'You find Ottokar’s cheese. It takes him a long time to stop crying.' },
      ],
      foes: [],
      boardTags: ['inn', 'tavern', 'hut', 'house'],
      teach: 'roll',
      next: [{ label: 'The mules scream in the stable', scene: 'stable' }],
    },
    {
      id: 'stable',
      title: 'Wolves at the stable',
      kind: 'fight',
      minutes: 30,
      readAloud:
        'The mules scream. When you push the door open, the storm throws it back at you. Between the hut and the stable there are twenty steps of deep snow.\n\nIn the light of your lantern something blinks. Then there are two more. And two more.',
      notes: `**The wolves are hungry, not evil.** The storm has driven them down, and the stable smells like supper. Ottokar’s two mules stand inside behind a door that does not close properly.

**The snow is deep.** Only the trodden path to the stable is easy to walk on. Everywhere else, everybody is half as fast. Wolves are not.

**It can be over quickly:**

- They are afraid of fire. A torch keeps one of them away, a burning cart keeps all of them away.
- A wheel of cheese, thrown far, is a good offer.
- When half of them have fallen, the others leave.

**In the third round** the shadow comes down, takes the biggest wolf in its claws and is gone. Everybody has seen it now: wings like an eagle, hooves like a horse. It has not even looked at the heroes. It has looked at the hut.`,
      checks: [
        { label: 'Drive them off with fire', when: 'Somebody swings a torch and makes a lot of noise.', try: 'scare', success: 'They step back, one after another, and the leader looks away first.', failure: 'The wind blows the torch out. That was not helpful.' },
        { label: 'Calm the mules', when: 'Somebody gets into the stable.', try: 'nature', hard: 'easy', success: 'They stop kicking, and you can bar the door from inside.', failure: 'One of them runs out into the snow. Now there are two things to do at once.' },
      ],
      foes: [{ who: 'wolf', count: 0, perHero: 1, note: 'They come from all sides and bite whoever stands alone.' }],
      boardTags: ['snow', 'hut', 'village', 'mountain', 'winter'],
      teach: 'fight',
      next: [{ label: 'They go back in and want answers', scene: 'truth' }],
    },
    {
      id: 'truth',
      title: 'Who is lying?',
      kind: 'puzzle',
      minutes: 25,
      readAloud:
        'Nobody says anything. The snow on your shoulders melts and drips onto the floor. Above you, claws scrape slowly from one end of the roof to the other.\n\nThen, in the silence, everybody hears it. *Tock. Tock, tock.* It comes from behind the stove.',
      notes: `**Now the truth wants to come out.** Any good idea is enough: they show the feather, they ask Benno alone, or they just look into the kettle.

When it is found: the egg is as big as a pumpkin, gray like the mountain, warm, **and it has a crack.**

- **Benno** starts to cry. He was paid, and he needed the money for his sister. He wants to put things right, and he would even go out and face her.
- **The count** stays calm. He offers {coins} for each hero if they keep her away from the hut until morning. When they refuse, his smile disappears, and his guards, who were asleep in the attic until now, come down the ladder.
- **Hanne** wants her kettle back.

What the heroes do with the egg is their decision. There is no wrong one, but the mother will not go away without it.`,
      checks: [
        { label: 'Put pressure on the count', when: 'They have a clue and show it to him.', try: 'scare', success: 'He buttons up his coat, very slowly. “It is only an animal,” he says. Now everybody knows.', failure: '“Prove it,” he says and pours himself more tea.' },
        { label: 'Understand the sounds', when: 'Somebody puts an ear to the shell.', try: 'magic', hard: 'easy', success: 'It answers. Each time she calls, it knocks. She knows exactly where it is.', failure: 'Tock. It could mean anything. It could also mean “hungry”.' },
        { label: 'Take the egg without anybody noticing', when: 'Somebody has a plan of their own.', try: 'fingers', success: 'It is under your coat now. It is wonderfully warm.', failure: 'The lid of the kettle is made of iron, and so is the floor.' },
      ],
      foes: [],
      boardTags: ['inn', 'tavern', 'hut', 'house'],
      next: [{ label: 'The roof breaks', scene: 'mother' }],
    },
    {
      id: 'mother',
      title: 'The mother',
      kind: 'fight',
      minutes: 30,
      readAloud:
        'The roof groans, and then there is no roof. Snow, stars, splinters. She stands on the beams with her wings spread wide, she has an eagle’s head and a horse’s hooves, and she is looking for only one thing.\n\nShe screams. And from the kettle something small and very angry answers.',
      notes: `**She wants her child, nothing else.** If somebody walks towards her with the egg in both hands and does not run, she stops. Let that be the bravest moment of the evening, and ask for one roll at most.

**The count wants to stop it.** His guards try to take the egg, or whoever holds it. She does not know who is friend and who is foe. Everybody with a weapon in their hand is a danger to her.

**The fight moves outside.** The hut has no roof any more. Behind it there are fifteen steps of snow, and then the cliff. Things that can happen: a beam falls, the stove tips over, somebody hangs on the edge.

**The egg hatches** at the end of the third round, whoever holds it. The first thing that the little one sees is a face. Look at the player and say: *It is yours.*

**If they fight her,** she is tired from two days in the storm: {half} She fights until she can hardly fly. Then she sits down next to the kettle and does not move away.`,
      checks: [
        { label: 'Walk up to her with the egg', when: 'Somebody puts down their weapon.', try: 'nature', success: 'She lowers her head. Her breath smells of snow and iron. She takes the egg as gently as if it were made of glass.', failure: 'She strikes the ground in front of you with a hoof. She has not decided yet. Come one step closer, if you dare.' },
        { label: 'Hold somebody who falls', when: 'Something, or somebody, slides over the edge.', try: 'strength', success: 'You have them by the sleeve. The sleeve holds.', failure: 'You have them by the sleeve. Now both of you are sliding.' },
        { label: 'Convince the guards', when: 'Somebody reminds them of what they are paid.', try: 'persuade', success: 'They look at the count, at the mother, and at each other. Then they sit down in the snow.', failure: '“We get twice as much as you,” says one of them. It sounds a little ashamed.' },
      ],
      foes: [
        { who: 'mother', count: 1, note: 'She attacks whoever stands between her and the egg.' },
        { who: 'bandit', count: 0, perHero: 2, note: 'The guards of the count. They are here for the money and would like to live.' },
      ],
      boardTags: ['snow', 'mountain', 'cliff', 'pass', 'winter'],
      teach: 'boss',
      next: [{ label: 'The storm is over', scene: 'morning' }],
    },
    {
      id: 'morning',
      title: 'Blue',
      kind: 'ending',
      minutes: 15,
      readAloud:
        'In the morning the sky is so blue that it hurts. Hanne stands in what is left of her hut and stirs the soup, in her big kettle. “More light than before,” she says.\n\nFar above the pass there are two dots in the sky. The larger one flies in circles. The smaller one falls, catches itself, falls, catches itself.',
      notes: `**Take your time with the end.** Who helps Hanne with the roof? What happens to Benno? Does anybody believe the count when he tells his version in the valley?

Hanne has little, but Ottokar is suddenly generous, probably because of the cheese: {pay}. {grow}

If the little one is still with the heroes, then somebody has a problem that eats three times a day.`,
      checks: [],
      foes: [],
      boardTags: ['snow', 'hut', 'mountain'],
      treasure: 'A feather as long as an arm. If you hold it up into the wind on a mountain and call, somebody answers. Once.',
      teach: 'rest',
      next: [],
    },
  ],
  people: [
    { id: 'hanne', name: 'Hanne Oberlin', role: 'She has kept the hut for thirty years', wants: 'Peace at the table, and her big kettle.', voice: 'Short sentences. A ladle always points at somebody.', model: readHint('humanoid|5.5|#6a4a3a,#e4d6bc,#8a2f2a|apron,shaggy,stocky|') },
    { id: 'ferrant', name: 'Count Ferrant', role: 'He travels for pleasure', wants: 'Something that nobody else has.', voice: 'Warm and polite, like a very expensive blanket.', model: readHint('humanoid|6|#4a2a5a,#d8c8a0,#e8c14a|finery,cloak,slim|') },
    { id: 'benno', name: 'Benno', role: 'The merchant’s helper, sixteen years old', wants: 'That it had never happened.', voice: 'Quiet. He looks at his hands.', model: readHint('humanoid|5.4|#4f6a5a,#c8b48a,#8a6a4a|slim,cap:red|') },
    { id: 'ottokar', name: 'Ottokar Pfund', role: 'A merchant with two mules', wants: 'That nobody opens his trunk.', voice: 'Talks about prices, and louder when he is afraid.', model: readHint('humanoid|5.6|#7a5a2a,#efe0b8,#3f6a4a|finery,stocky,beard|') },
  ],
  hooks: [
    '**The little one** has seen a hero first, and now it follows them. It grows a hand every week. Its mother comes by from time to time to see whether they are doing it right.',
    '**The count’s garden.** There are eleven more cages in his castle. Benno has seen them, and he can draw a map.',
    '**The toll.** Somebody has to explain to the customs officers in the valley why twelve wheels of cheese came down the mountain on their own.',
    '**Two days ago,** when Benno climbed up to the nest, there was a second set of tracks in the snow. They were older than his, and they led into the mountain.',
  ],
};
