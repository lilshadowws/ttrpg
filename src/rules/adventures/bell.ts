import { readHint } from '../shared/bestiary';
import type { Story } from './story';

/** The first evening: a village, a child who is gone, a flood that is eighty years old. */
export const BELL: Story = {
  id: 'the-bell-under-the-mill',
  name: 'The Bell Under the Mill',
  summary: 'A child is gone, the mill wheel has stopped, and a bell that sank long ago rings under the floor.',
  players: '3 to 5',
  minutes: 120,
  first: true,
  background: `Eighty years ago the river moved in a single night. It drowned the old chapel of Nettlebeck, and later somebody built a mill on top of it. The bell-ringer, **Tobiah Wren**, stayed at his rope that night, so that everybody else could find the way out in the dark. Everybody did. He never heard about it.

He is still ringing. He is a ghost, he is kind, and he believes that the flood is tonight.

Tonight is the Night of Lanterns. The children let paper boats with candles float on the mill pond. **A toad as big as a cow** has swallowed the brightest one, and now its belly glows. **Ilka**, the miller’s daughter, followed that glow down into the old chapel. The toad sat down on the drain. That is why the wheel stands still, and why the water below the mill is rising.

Ilka is safe for now. She sits next to the ringer and helps him with the rope.

**What this evening is about:** bring Ilka home, do something about the toad, and tell a dead man that he may stop.`,
  prepare: [
    'Read this page and the first two scenes. The rest can wait until you get there.',
    'Choose two boards: a village or an inn, and a crypt or a cave with water in it.',
    'Keep a sheet of paper ready for the names of the heroes, and for one answer from each of them.',
    'If you have a small bell or a glass and a spoon, put it within reach. Ring it whenever the bell rings.',
  ],
  opening:
    'Nettlebeck is a village with forty roofs, one mill and far too many geese. Tonight is the Night of Lanterns. Paper boats with candles drift across the mill pond, the inn has carried its tables outside, and there is soup for everybody who can name one thing that they want to leave behind this year. You are here, and your bowl is still hot.',
  scenes: [
    {
      id: 'lanterns',
      title: 'The Night of Lanterns',
      kind: 'talk',
      minutes: 20,
      readAloud:
        'The fiddler has just found the right tune when a man comes running up from the mill. He is soaked to the waist, and he has lost his hat. “The wheel has stopped,” he says. “The wheel has stopped, and I can’t find Ilka.”\n\nThen everybody hears it. Somewhere below the pond, slow and deep, a bell is ringing.\n\nNettlebeck has no bell.',
      notes: `**Begin with the heroes.** Before you read the text above, ask every player the same question: *What does your hero want to leave behind this year?* That is how they meet each other. Write the answers down, you will need them later.

Then read the text and let them ask. **Osric Tamm**, the miller, knows this:

- Ilka is nine. An hour ago she sat at the edge of the pond with her paper boat.
- The wheel stopped with a bang, as if something had sat down in it.
- His grandmother used to talk about a chapel, from before the river moved.

Nobody has to roll for any of that. People who are asked kindly say what they know. Ask for a roll when something could go wrong, and when both ways would be interesting.

If the heroes hesitate, the bell rings again. This time somebody rings it badly. *The way a child would.*`,
      checks: [
        { label: 'Calm the miller down', when: 'Osric talks too fast and forgets the important thing.', try: 'persuade', hard: 'easy', success: 'He remembers that Ilka said something about a star in the water.', failure: 'He grabs a lantern and runs ahead. The heroes find him at the mill, up to his chest in cold water.' },
        { label: 'Remember the old story', when: 'Somebody knows this valley, or its chapels.', try: 'lore', success: 'The ringer’s name was Tobiah Wren. He was the only one who did not come out.', failure: 'There was a flood, and nobody here likes to talk about it. That alone is strange.' },
        { label: 'Look at the pond', when: 'Somebody walks along the water before they go in.', try: 'notice', success: 'One of the lights shines from below, and it moves against the wind.', failure: 'Forty small lights on black water. It is hard to look away.' },
      ],
      foes: [],
      boardTags: ['village', 'tavern', 'inn', 'town'],
      teach: 'roll',
      next: [{ label: 'They go to the mill', scene: 'wheel' }],
    },
    {
      id: 'wheel',
      title: 'The wheel that stands still',
      kind: 'puzzle',
      minutes: 15,
      readAloud:
        'Inside the mill it is too quiet. The great wheel hangs in its pit and trembles, as if it wanted to turn and could not.\n\nBehind it, where nobody has looked for eighty years, there is an arch of old stone, and steps that lead down. The wheel is in the way. On the top step, just out of reach, lies a paper boat.',
      notes: `**This is a job for everybody.** The wheel has to move by the width of one hero and stay there until all of them are through. Go around the table and ask: *What do you do to help?* Every idea counts, also the strange ones.

{group} Then the wheel turns.

If it goes wrong, they get through all the same. It only costs something: the wheel swings back, every hero {scrape}, and the last lantern goes out. A failed roll should change the story, never stop it.`,
      checks: [
        { label: 'Push the wheel', when: 'Somebody puts a shoulder against it.', try: 'strength', success: 'Wood groans, and the wheel gives way.', failure: 'It slips. Cold water, right in the face.' },
        { label: 'Climb over the wet beams', when: 'Somebody wants to get to the other side first.', try: 'agility', success: 'A rope hangs there now, and everybody after you has it easier.', failure: 'You get across, but your light goes out.' },
        { label: 'Find out how it works', when: 'Somebody looks at the gears.', try: 'search', success: 'There is a brake. Of course there is a brake.', failure: 'The lever comes off in your hand.' },
        { label: 'Keep the miller out of the water', when: 'Osric wants to come along.', try: 'persuade', hard: 'easy', success: 'He stays and holds the rope.', failure: 'He stays, but he shouts Ilka’s name down the steps. Now something down there is awake.' },
      ],
      foes: [],
      boardTags: ['mill', 'river', 'cellar', 'house'],
      teach: 'group',
      next: [
        { label: 'They take their time on the steps', scene: 'steps' },
        { label: 'They run straight towards the bell', scene: 'chapel' },
      ],
    },
    {
      id: 'steps',
      title: 'Names on the wall',
      kind: 'explore',
      minutes: 15,
      readAloud:
        'The steps go down farther than they should. The walls are covered with small clay tiles, and into each of them a finger has pressed a name.\n\nThe bell is close now. Between two strokes you hear a small voice that counts: “One, two, pull.”',
      notes: `**You can skip this scene** when it is late. It lets the heroes find out by themselves what happened here.

- **The tiles.** Everybody from the old village has one. One tile is blank, and its clay is still soft. It belongs to Tobiah Wren, who made all the others and never got around to his own.
- **Two ways.** Halfway down the stairs part. On the left it is dry, but one step is loose. On the right the water stands chest-high, and that way ends behind the altar.
- **The bowl.** In a niche lie old silver coins, worth {coins}. Nobody minds if the heroes take them. If somebody *adds* a coin instead, a candle lights up all by itself. Remember who it was: the ringer will greet that hero like a friend.`,
      checks: [
        { label: 'See the loose step', when: 'They take the dry way.', try: 'notice', success: 'You point at it, and everybody steps over it.', failure: 'It tips over. The first hero slides down to the bottom, {scrape}, and arrives very loudly.' },
        { label: 'Dive through the flooded passage', when: 'They take the wet way.', try: 'endure', success: 'You come up behind the altar, right next to Ilka.', failure: 'You come up as well, coughing, and something brushes past your leg.' },
        { label: 'Read the tiles', when: 'Somebody stops to look at the names.', try: 'lore', hard: 'easy', success: 'Tamm, Gesa, Holler: the same names are on the doors of Nettlebeck today. These people had children and grandchildren. They all got out.', failure: 'So many names, and every one written by the same hand.' },
      ],
      foes: [],
      boardTags: ['crypt', 'stairs', 'ruin', 'dungeon'],
      teach: 'secret',
      treasure: 'Old silver in a bowl, worth {coins}.',
      next: [{ label: 'They reach the bell', scene: 'chapel' }],
    },
    {
      id: 'chapel',
      title: 'The drowned chapel',
      kind: 'fight',
      minutes: 35,
      readAloud:
        'A round hall, half under water. On the altar steps at the far end sits a girl with wet hair, holding on to a rope as thick as her arm. Next to her stands an old man. You can see the wall through him. He pulls, she pulls, and above you the bell speaks.\n\nThen the light changes. It comes out of the water, warm and yellow like a candle. And it has eyes.',
      notes: `**What everybody wants.** The toad wants the hot thing out of its belly, and it is in a terrible mood. The rats want to get away from the water. The ringer wants to go on ringing, and Ilka wants to help him.

**The water rises,** because the toad sits on the drain. {water}

**It does not have to end in blood.** Say yes to good ideas:

- Soup, sausage, anything that smells: the toad leaves the drain and follows it.
- A hard thump on the back makes it spit out the lantern. Then it yawns, turns around and leaves.
- The bell rope carries a grown person. Somebody will want to swing on it. Let them.

The rats run as soon as the toad is gone, or when somebody clears the stairs for them. Nobody attacks Ilka. She shouts good advice from the altar.`,
      checks: [
        { label: 'Swing on the bell rope', when: 'Somebody has seen too many plays.', try: 'agility', success: 'You land wherever you like. The bell roars, and the rats miss their next turn.', failure: 'You land in the middle of the water, right in front of the toad.' },
        { label: 'Make it spit out the lantern', when: 'Somebody gets behind the toad, or on top of it.', try: 'strength', hard: 'hard', success: 'The lantern flies across the hall, and all the anger with it. The toad leaves.', failure: 'It swallows again. The glow is brighter now.' },
        { label: 'Lure it off the drain', when: 'Somebody has food, or a friendly voice.', try: 'nature', success: 'It hops after you, and behind it the water begins to sink.', failure: 'It eats the bait. Then it looks at the hand that held it.' },
      ],
      foes: [
        { who: 'toad', count: 1, note: 'The hot lantern has hurt it already: {half}' },
        { who: 'rat', count: 0, perHero: 2, note: 'They came down with the flood and only want to get out.' },
      ],
      boardTags: ['crypt', 'temple', 'chapel', 'water', 'cave', 'flooded'],
      teach: 'fight',
      next: [{ label: 'The toad is beaten, or gone', scene: 'ringer' }],
    },
    {
      id: 'ringer',
      title: 'The man at the rope',
      kind: 'talk',
      minutes: 15,
      readAloud:
        'The water runs off with a long, rude gurgle. The old man does not look up. “Not yet,” he says, and reaches for the rope again. “There are still people on the stairs. I can hear them.”\n\nHe means you.',
      notes: `Tobiah Wren is friendly, very tired, and he does not know the one thing that matters: **everybody got out.**

There is no single right answer. Each of these is enough, without any roll:

- Somebody tells him the names from the tiles. One of them is Tamm, and here sits a Tamm.
- Somebody presses *his* name into the blank tile.
- Ilka says: “You can stop now. I’ve got it.” She will, if nobody else finds the words.

Roll only when they argue with him, or when they want to trick him.

**Before he goes,** he looks at the heroes and asks each of them: *And what are you leaving behind this year?* Take out your notes and read their own answers to them. Then he lets go of the rope, and it is very quiet.`,
      checks: [
        { label: 'Talk him out of it', when: 'They try it with reason.', try: 'persuade', success: 'He counts on his fingers. Then he smiles.', failure: 'He rings faster. Dust falls, and a crack runs through the vault. Better find other words soon.' },
        { label: 'Understand what he needs', when: 'Somebody watches him instead of talking.', try: 'read', hard: 'easy', success: 'After every stroke he listens for an answer. Nobody has ever given him one.', failure: 'He is sad, and he is not listening. That is all you can tell.' },
        { label: 'Get Ilka away from the rope', when: 'Somebody just wants to leave with her.', try: 'strength', hard: 'easy', success: 'She lets go and cries, and for one breath the bell is silent.', failure: 'She holds on. For somebody who is nine, she has the hands of a sailor.' },
      ],
      foes: [],
      boardTags: ['crypt', 'temple', 'chapel'],
      treasure: 'His leather glove, worn thin by the rope. Whoever wears it always knows the way back to the place where they last slept.',
      next: [{ label: 'They bring Ilka home', scene: 'soup' }],
    },
    {
      id: 'soup',
      title: 'Soup',
      kind: 'rest',
      minutes: 10,
      readAloud:
        'The fiddler is playing again. Somebody has put a dry blanket around your shoulders and a bowl into your hands, and the geese have decided that you belong here. Osric Tamm can’t say anything. He just keeps filling your bowls.\n\nOn the pond the lanterns go out, one after another. Behind the mill, the wheel begins to turn.',
      notes: `**Give them a quiet moment.** Go around the table once more: *What does your hero do now?* Some of the best scenes of an evening happen over soup.

This is also the time for thanks. The village collects what it can, and Gesa finds the rest behind the flour: {pay}. {grow}

Then, when everybody thinks that it is over, Ilka pulls at somebody’s sleeve. *“He said I should tell you about the door.”*`,
      checks: [],
      foes: [],
      boardTags: ['village', 'tavern', 'inn'],
      teach: 'rest',
      next: [{ label: 'They go back and look', scene: 'door' }],
    },
    {
      id: 'door',
      title: 'The other door',
      kind: 'ending',
      minutes: 10,
      readAloud:
        'Behind the altar there is a door. Nobody saw it, because it was under water. It stands open, about as wide as a hand.\n\nThe mud in front of it is smooth and wet and eighty years old. There are footprints in it.\n\nThey are fresh. And they lead out.',
      notes: `**Stop here.** End with this picture and don’t explain it.

Before everybody goes home, ask two questions: *What was your favorite moment?* and *What would you like to see next time?* There is no better preparation for the next evening than the answers.

You don’t have to know who left the footprints. Take one of the ideas below, or the one that the players came up with on their own. They will never know.`,
      checks: [],
      foes: [],
      boardTags: ['crypt', 'chapel', 'dungeon'],
      next: [],
    },
  ],
  people: [
    { id: 'osric', name: 'Osric Tamm', role: 'The miller', wants: 'His daughter back. After that, a chair.', voice: 'Too fast, and he never finishes a sentence.', model: readHint('humanoid|5.9|#8a6b4f,#d8cdb8,#5b6f8a|apron,beard,stocky|') },
    { id: 'ilka', name: 'Ilka Tamm', role: 'His daughter, nine years old', wants: 'To help Tobiah until the job is done.', voice: 'Serious, like a very small sergeant.', model: readHint('humanoid|4.1|#4f7f8a,#e8d8b0,#d8a040|slim|') },
    { id: 'tobiah', name: 'Tobiah Wren', role: 'The ringer, dead for eighty years', wants: 'That nobody stays behind.', voice: 'Soft and friendly. He counts under his breath.', model: readHint('ghost|5.8|#c8d8e8,#8098b0,#fff0c0|translucent,glow,floating,beard|') },
    { id: 'gesa', name: 'Gesa Holler', role: 'She runs the inn', wants: 'That nobody goes home hungry.', voice: 'Loud and warm. Everybody is “dear”.', model: readHint('humanoid|5.4|#a8503a,#f0e4c8,#6a8a4a|apron,stocky|') },
  ],
  hooks: [
    '**Three more bells.** Other villages drowned that night, and each of them had a ringer. Now that one bell is silent, people can hear the others.',
    '**The tenant.** Something liked the chapel because it was dark and quiet. For eighty years nobody disturbed it. Now it is looking for a new house, and it has always been fond of mills.',
    '**One name too few.** In the morning a stranger sits in the inn, soaking wet, and asks politely which year it is. There is no tile with their name on it.',
    '**Ilka still hears it.** Whenever the bell rings in her head, something happens an hour later. So far she has been right four times.',
  ],
};
