import { slug } from '../shared/packs';
import type { Entity, Environment } from '../types';
import { GAME } from './rolls';

/**
 * Places with their own rules, made for this app.
 *
 *   # name | kind | danger | board words | foes | what it is
 *   - kind of thing | name | what it does | a question for the players
 */
const TABLE = `
# The Sunny Road | Travel | 1 | meadow,road,field,windmill | Dew Slime,Thistle Hog,Bag Magpie,Stuffed Sentinel,Windmill Giant | Tall grass, blue sky and a signpost that somebody turned around.
- passive | Good weather | Tests to travel have advantage while the sun shines. | Who whistles, and what tune is it?
- action | The signpost | The road splits in three. A Perception test shows that the signpost was turned, and by whom. | Which way looks too nice?
- action | Something in the grass | Two foes jump out of the grass, one on each side of the road. | Who is walking last?
- action | A cart with a broken wheel | Somebody needs help. Whoever helps gets a rumour and a jar of jam. | What is under the cloth on the cart?

# The Whispering Wood | Travel | 1 | forest,wood,trees,mushroom | Stumpling,Cap Folk,Thorn Knight,Lantern Moth,Hungry Blossom,Old Antler | The trees talk about you. They think that you can’t hear it.
- passive | Whispers | A Knowledge test in here can be answered by the trees. On a miss they lie. | What did you just hear them say about you?
- action | The path is gone | Someone makes a Perception test. On a miss you walk in a circle and meet a foe. | Whose fault is it?
- action | Mushroom ring | Whoever steps into it is as small as a mouse for an hour. | Who steps in on purpose?
- reaction | The wood remembers | When somebody breaks a branch or starts a fire, Old Antler comes at the end of the round. | Do you say sorry?

# The Singing Dunes | Travel | 2 | desert,sand,dunes,oasis | Sand Skipper,Cactus Dancer,Mirage Fox,Dune Worm,Brass Beetle | The wind plays the dunes like a flute. Now and then it knows the words.
- passive | Heat | Without shade, water or a good hat, everyone loses 1 Stamina every time you travel for half a day. | What do you wish you had not packed?
- action | Sandstorm | Nobody sees farther than Close. Vitality test, or lose 1d6 Hearts. | What do you hold on to?
- action | An oasis | Real water, real shade and one other group that also found it. | Who are they, and what do they want for the water?
- reaction | Loud steps | When somebody runs, shouts or fights, something under the sand turns around. | Who feels it first?

# Glass Lake | Travel | 2 | ice,snow,lake,winter | Snowball Imp,Icicle Bat,Frost Ram,Avalanche Ape,Frozen Watchman | A lake so clear that you can see the town at the bottom. The lights are on.
- passive | Thin ice | Heavy armour or running: Agility test, or the ice cracks. The second crack is a hole. | Who goes first, and why you?
- action | Cold bites | Vitality test, or you are Frozen until you stand next to a fire. | What do you think about to stay warm?
- action | Somebody knocks | From below. Politely. | Do you knock back?
- action | Tracks in the snow | They are yours. You have been here before, or you will be. | What is different about them?

# Ash Mountain | Travel | 3 | volcano,lava,fire,mountain | Ember Pup,Magma Crab,Soot Sprites,Kiln Golem,Cinder Serpent | The mountain breathes in. Hope that you are gone when it breathes out.
- passive | Hot ground | Whoever stands still for a whole turn without good boots loses 1 Heart. | What is melting?
- action | Lava rises | One path is gone. The other one is a jump: Agility test. | Who throws the rope?
- action | Rain of ash | All lamps go out, and nobody sees farther than Near. | What looks like a person in the ash?
- reaction | It wakes up | When somebody rolls a 12, the mountain shakes. Everyone who is not holding on falls over. | What falls into the lava?

# Shipwreck Cove | Travel | 2 | beach,sea,ship,harbour,water | Reef Raider,Lamp Jelly,Anchor Ghost,Old Fin | Twelve ships came in here. The bay is quite proud of that.
- passive | The tide | Every third scene the water comes or goes. What was a path is a sea now, and the other way round. | Who had their boots at the wrong place?
- action | Something floats by | A bottle, a hat, a door with somebody on it. | What is written on it?
- action | The bell under water | It rings once for every person in your group. | Who counts one too many?
- reaction | Finders keepers | When somebody takes treasure from a ship, its captain appears. | Can you talk him into a game?

# Candle Marsh | Travel | 2 | swamp,marsh,fog,water | Mud Puppet,Belching Toad,Candle Wisp,Root Witch | Fog, frogs and little lights. The lights are the problem.
- passive | Deep mud | You can’t dash here. Whoever carries more than ten slots sinks in: Strength test. | Which boot did you lose?
- action | Little lights | Will test, or you follow a light and end up somewhere else. | What does your light look like?
- action | The hut on legs | There was no hut here a minute ago. Soup is on the stove. | Do you wipe your feet?
- action | Bad air | Vitality test, or you are Weak until you leave the marsh. | What does it smell like?

# The Floating Isles | Travel | 3 | sky,clouds,cliff,bridge | Cloud Ram,Storm Owl,Paper Dragon,Gale Rider | Pieces of an old land that forgot to fall down.
- passive | Wind | Gliders go twice as far. Arrows go where they want: attacks from Far have disadvantage. | What did the wind just take from you?
- action | The island tilts | Agility test, or you slide to the edge and hang there. | Who grabs your hand?
- action | Lightning looks for metal | Whoever carries most of it has to dodge, or loses 1d8 Hearts. | What do you throw away?
- action | The ferry | A big, slow bird will carry you across for a secret. | Which one do you tell it?

# Market Town | Settlement | 1 | town,market,village,street | Villager,Shopkeeper,Town Guard,Village Elder,Road Bandit | Forty houses, one square and everybody talking at once.
- passive | Everyone knows | A Charisma test brings a rumour. One of the last three rumours was true. | Who is watching you from the window?
- action | Thief | A child has your purse and is very fast. | Do you want the purse, or do you want to know why?
- action | The board on the square | Three notes hang there: something is lost, someone is lost, somebody has lost patience. | Which one is written in red?
- action | Market day | Everything costs one Zin less, if you can listen to the story behind it. | What do you buy although you don’t need it?

# The Crooked Kettle | Settlement | 1 | tavern,inn,village | Villager,Shopkeeper,Pack Mule,Road Bandit | An inn at a crossroads. The kettle on the sign is crooked. So is the cook.
- passive | Warm and dry | A night here is a full rest and costs 3 Zin for each person. | Who snores?
- action | A stranger at the last table | Hood, map, wet boots. They look at you, then at the door. | What did they leave behind on the table?
- action | Song and dance | Charisma test. When it works, the drinks are free. When not, there is a new song about you. | How does the song go?
- action | Knocking at night | Somebody bangs on the door and shouts the name of one of you. | Whose name is it?

# The Drowned Temple | Dungeon | 2 | temple,water,ruin,dungeon | Rattling Guard,Reef Raider,Lamp Jelly,Key Spider,Block Golem | The door is under water. So is most of the rest.
- passive | Three water levels | A big wheel changes the water: low, middle, high. Each level opens one way and closes another. | Who turns the wheel while the others wait?
- action | Stone fish | Statues with open mouths. One is thirsty, one is hungry, one lies. | Which one do you trust?
- action | The floor sinks | Water comes in. In three rounds the room is full. | Can everybody swim?
- reaction | The old choir | When somebody sings, the statues sing with them, and one wall opens. | Which song does everyone know?

# The Clockwork Vault | Dungeon | 3 | ruin,dungeon,machine,castle | Clockwork Sentry,Brass Beetle,Key Spider,Eye of the Vault,Grumbling Door | Every room is a gear. Every gear wants to move.
- passive | The rooms turn | At the end of each scene the doors lead somewhere else. | Which room do you see again and again?
- action | Weights and plates | A plate in the floor wants exactly as much as one Kedi and two backpacks. | What do you leave behind?
- action | Alarm | Tick, tick, tick. Two Clockwork Sentries arrive at the end of the round. | Who touched it?
- reaction | It learns | A trick that worked once works a second time only with disadvantage. | What have you not tried yet?

# The Hall of the Guardian | Dungeon | 3 | boss,arena,temple,dungeon | The Sleeping Hill,The Lantern Queen,The Buried Crown,The Winter Crown,Old Furnace,The Tide Mother,The Clockwork King,The First Thunder | A round hall, a high ceiling and a door that closes behind you.
- passive | Round and round | There is always something here that hurts the guardian, and something to hide behind. | What do you notice first?
- action | The hall changes | When the guardian has lost half its Hearts, a part of the floor breaks away. | Who stood there?
- action | Last treasure | Behind the hall is a golden chest and a stair to the light. | What was the guardian guarding?
- reaction | It remembers | When you say its true name, it stops for one turn. | Where did you read that name?

# The Long Night | Dungeon | 4 | night,castle,dark,ruin | Dusk Crawler,Hollow Soldier,Night Herald,Star Eater,The Other You,The Night Without Stars | The place where the light gives up. You did not.
- passive | Darkness | Lamps reach only Close here. A light that somebody gave you as a present reaches Far. | Who gave you yours?
- action | Your own voice | One of you hears themselves from the next room. Will test, or Confused. | What does it say?
- action | The stairs go down | They always go down, even when you go up. | How do you trick them?
- reaction | Nobody is forgotten | When a champion loses the last Heart in here, everyone else gets 1 Stamina back. | What do you shout?
`;

const key = (name: string) => slug(name);

export function readPlaces(foes: readonly Entity[]): Environment[] {
  const known = new Map(foes.map((foe) => [foe.id, foe]));
  return TABLE.trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const [head, ...lines] = block.replace(/^# /, '').split('\n');
      const [name, category, danger, words, who, summary] = head.split('|').map((cell) => cell.trim());
      const here = who.split(',').map((foe) => known.get(key(foe.trim()))).filter((foe) => foe !== undefined);
      const groups: [string, Entity[]][] = [
        ['You may meet', here.filter((foe) => foe.challenge.value === 1)],
        ['The big ones', here.filter((foe) => foe.challenge.value === 2)],
        ['Guardians', here.filter((foe) => foe.challenge.value > 2)],
      ];
      return {
        id: key(name),
        gameId: GAME,
        name,
        summary,
        category,
        challenge: { label: 'Danger', value: Number(danger), text: danger },
        foes: groups.filter(([, list]) => list.length).map(([label, list]) => ({ label, ids: list.map((foe) => foe.id) })),
        features: lines.map((line) => {
          const [kind, title, text, question] = line.replace(/^- /, '').split('|').map((cell) => cell.trim());
          return { name: title, kind: kind as 'passive' | 'action' | 'reaction', text, ...(question ? { question } : {}) };
        }),
        boardTags: words.split(','),
        source: 'app',
      };
    });
}
