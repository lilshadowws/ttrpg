import { readHint, sizeOf } from '../shared/bestiary';
import { slug } from '../shared/packs';
import { parseDice } from '../shared/roll';
import type { Entity, EntityAction, Vital } from '../types';
import { dice, GAME } from './rolls';

/**
 * Everything that lives in this world. All of it is made for this app: names, numbers and actions.
 *
 * A foe:   # name | region | kind | threat | squares | hearts | stamina | armour | immune | half | double | summary
 *          = 3D model
 *          ~ how it behaves, or its weak spot (can be left out)
 * Action:  - name, a star for each Stamina it costs | reach | dice and element | text
 * Four actions are picked with a d4, six with a d6.
 */
const TABLE = `
# Dew Slime | Meadow | Critter | 1 | 1 | 5 | 2 | 0 | water | fire | thunder | A drop of morning dew that got ideas.
= ooze|1.6|#7fd6e8,#c9f3f7,#ffffff|translucent,slime,sparkle,eyes:glow|
- Bounce | close | 1d4 | It jumps at your knees.
- Splash | near | 1d4 water | It spits a jet of cold water. Fires go out.
- Wobble | self | | It wobbles. That is all. It seems happy.
- Split in two* | self | | It becomes two slimes, and each has half the Hearts that are left.

# Thistle Hog | Meadow | Animal | 1 | 1 | 7 | 2 | 0 | | | fire | Round, grumpy and full of needles.
= quadruped|2.2|#7a6a4a,#b9a77c,#a65fb0|head:boar,quills,spikes,stocky,tiny-legs|
- Nip | close | 1d4 | Small teeth, bad temper.
- Roll up | self | | It becomes a ball. Whoever hits it in close combat loses 2 Hearts until its next turn.
- Rolling charge* | near | 1d8 | It rolls through everyone in a straight line.
- Shake* | near | 1d4 | Needles fly in all directions and hit everyone who is Near.

# Stuffed Sentinel | Meadow | Monster | 1 | 1 | 8 | 2 | 0 | | earth | fire | A scarecrow that took its job too seriously.
= humanoid|6|#c9a24a,#7a4a2a,#e0641e|straw,rags,hat:wide,head:pumpkin,eyes:glow|scythe
~ It is afraid of birds, and it hides that badly.
- Pitch and swing | close | 1d6 | It swings whatever it finds in the field.
- Burst of straw | near | | Straw everywhere. Everyone Close to it is Blinded until their next turn.
- Crooked grin* | near | | It takes off its head and shows it to somebody. Will test, or Afraid.
- Fall apart* | self | | It collapses into a heap of straw and stands up again Near.

# Bag Magpie | Meadow | Animal | 1 | 1 | 5 | 3 | 0 | | wind | thunder | Collects shiny things. Your things.
= avian|2|#1d2333,#f2f4f7,#3aa0d8|head:bird,feathers,wings:feather,talons,flying|
- Peck | close | 1d4 | Straight at the shiny buttons.
- Grab* | close | | Agility test, or it has one small thing out of your pack.
- Up and away | self | | It flies up to Far. Follow the feathers.
- Call the others* | self | | Another magpie arrives at the end of the round.

# Windmill Giant | Meadow | Brute | 2 | 3 | 24 | 3 | 1 | | wind | fire | It has been standing there for a hundred years. It was only resting.
= giant|18|#d8c7a0,#8a5a3a,#c23b3b|golem:wood,long-arms,arms:4,cloth,heavy,eyes:glow|
~ Weak spot: jam something into its sails, and it loses its next turn.
- Sail slap | close | 1d8 | One big wing comes down.
- Grind | close | 1d10 | It stamps on one spot, slowly and thoroughly.
- Spin* | near | 1d8 wind | The sails turn. Everyone who is Near is hit and pushed back one distance.
- Flour cloud* | near | | White dust everywhere. Nobody who is Near sees farther than Close. One spark, and it burns: 2d6 to all.

# Stumpling | Forest | Critter | 1 | 1 | 5 | 2 | 0 | | water | fire | A small tree stump on the search for a bigger family.
= plant|1.8|#7a5636,#5f9a3c,#ffd76a|bark,leaves,eyes:glow,tiny-legs,plant:shrub|
- Headbutt | close | 1d4 | Wood on shin.
- Acorn | near | 1d4 | It throws with great aim and little strength.
- Take root | self | | It gets 1d4 Hearts back and can’t move until its next turn.
- Family photo* | self | | All Stumplings that are Near climb on top of each other. Together they are one foe with all their Hearts and 1d8 damage.

# Thorn Knight | Forest | Monster | 1 | 1 | 9 | 3 | 1 | | earth | fire | The roses at the old castle still have orders.
= humanoid|6.2|#3f6b34,#7a2f4a,#e8507a|leaf-armour,helmet,spikes,plant:vines,cloak|spear,shield
- Rose lance | close | 1d8 | Elegant, sharp and slightly fragrant.
- Raise the shield | self | | The next hit on it does half damage.
- Vine leash* | near | 1d4 | A vine wraps around one leg and pulls you Close to it.
- For the queen* | near | 1d6 | It attacks twice. Both hits can go to different people.

# Cap Folk | Forest | Critter | 1 | 1 | 7 | 2 | 0 | | earth | wind | Little mushroom people. Nice, until you step on somebody.
= plant|2.4|#d8433a,#f4ead2,#ffffff|plant:mushroom,spots,mushrooms,two-legs|
~ They would rather trade than fight. They love cheese.
- Poke | close | 1d4 | With a very small spear.
- Puff | near | | A cloud of spores. Knowledge test, or Confused.
- Sleepy puff* | near | | Will test, or you fall asleep until somebody shakes you or hurts you.
- Circle dance* | self | | Everyone in the ring of Cap Folk gets 1d4 Hearts back.

# Lantern Moth | Forest | Animal | 1 | 1 | 6 | 2 | 0 | light | thunder | darkness | As big as a dog, and in love with your torch.
= insect|2.6|#e9d6a8,#8a6a9a,#ffe07a|insect:moth,wings:moth,fur,glow,flying|
- Flutter | near | | Dust in your eyes. You are Blinded until your next turn.
- Light thief | near | | One lamp or torch goes out, and the moth gets 1d4 Hearts back.
- Dive | close | 1d6 | Right at your face.
- Great glow* | near | 1d6 light | It shines so bright that everyone who is Near loses Hearts.

# Hungry Blossom | Forest | Monster | 1 | 1 | 9 | 2 | 0 | | water | fire | Smells like cake. Do not go closer.
= plant|5|#c2307a,#4a8a3a,#fff0a0|plant:flower,big-mouth,fangs,leaves,plant:vines|
- Snap | close | 1d8 | The whole blossom is one mouth.
- Sweet scent | near | | Will test, or you walk Close to it on your next turn.
- Lash | near | 1d6 | A vine with thorns.
- Swallow* | close | 1d6 | Somebody small disappears inside. Each turn it hurts again, until the plant has lost 5 Hearts or somebody tickles it.

# Old Antler | Forest | Brute | 2 | 2 | 20 | 3 | 1 | | earth | fire | The forest looks out of its eyes. It is not sure about you.
= hoofed|7.5|#6b4d33,#4f7a3a,#f2e3a0|head:deer,antlers,moss,leaves,hooves,glow|
~ It stops fighting at once when somebody plants something or gives back what was taken.
- Antlers | close | 1d10 | It lowers its head. That is all the warning there is.
- Kick | close | 1d8 | You fly one distance back.
- Heart of the wood* | self | | Flowers bloom under its hooves. It gets 1d8 Hearts back.
- Run them down* | near | 1d8 | It runs through everyone in a line and out on the other side.

# Sand Skipper | Desert | Animal | 1 | 1 | 7 | 2 | 0 | | earth | water | A fish that swims in sand and bites in passing.
= aquatic|3|#d8b06a,#f0e0b8,#3a8f8a|fish:piranha,fangs,big-mouth,scales|
- Leap and bite | close | 1d6 | You see a fin, then teeth.
- Dive under | self | | It is gone. Nobody can hit it until its next turn.
- From below* | near | 1d8 | It comes up right under somebody.
- Spray of sand | near | | Everyone Close to it is Blinded until their next turn.

# Cactus Dancer | Desert | Critter | 1 | 1 | 7 | 3 | 0 | | water | ice | Dances all night. Hugs everyone.
= plant|5|#4f9a56,#2f6a3e,#ff7ab0|plant:shrub,spikes,long-arms,two-legs|
~ If you dance with it for a round, it follows you as a friend until the sun comes up.
- Hug | close | 1d6 | It means well.
- Needle rain | near | 1d4 | Two people are hit.
- Fast song | self | | It dances. The next attack on it has disadvantage.
- Everybody dance* | near | | Agility test, or you lose your movement on your next turn, because you are dancing.

# Mirage Fox | Desert | Monster | 1 | 1 | 7 | 3 | 0 | light | thunder | darkness | There are three of them. Or one. Or none.
= quadruped|2.6|#f0b46a,#fff0d8,#7ae0ff|head:fox,fur,tail:bushy,translucent,sparkle|
- Snap | close | 1d6 | The real one bites.
- Now you see me* | self | | Two copies appear. Roll a d6 when you hit: only on a 5 or 6 it was the real one.
- False water | far | | Everyone who is thirsty sees a lake in the wrong direction. Perception test, or you go there.
- Trade places | near | | It changes places with somebody who is Near.

# Dune Worm | Desert | Brute | 2 | 3 | 25 | 3 | 1 | | earth | water | The dune moved. Dunes don’t do that.
= worm|9|#c99a5a,#8a5a3a,#f2d27a|big-mouth,fangs,plates,long|
~ Weak spot: it follows sounds. A bell in the wrong place, and it eats the bell.
- Bite | close | 1d10 | Rings of teeth, all the way down.
- Shake the ground | near | 1d4 earth | Everyone who is Near falls over.
- Swallow* | close | 1d8 | One person is inside now. An attack from in there always hits.
- Break through* | far | 2d6 | It dives and comes up under somebody who is Far.

# Brass Beetle | Desert | Monster | 1 | 1 | 7 | 2 | 2 | | fire | thunder | Somebody built it to push the sun. It still looks for the sun.
= insect|3.2|#c8963a,#6a4a2a,#7af0e0|insect:beetle,metal,plates,horns,glow|
~ Weak spot: turn it on its back, and it has no Armour.
- Pincers | close | 1d6 | They close slowly, and they do close.
- Push | near | 1d4 | It pushes you two steps back, or into something.
- Mirror shell | self | | Until its next turn, rays and spells fly back to whoever sent them.
- Rolling sun* | near | 1d8 fire | It rolls a ball of glowing metal through a line of people.

# Snowball Imp | Ice | Critter | 1 | 1 | 5 | 2 | 0 | ice | wind | fire | Started a snowball fight four hundred years ago. Still winning.
= humanoid|2|#e8f4ff,#8fc8f0,#2a4a7a|goblin,frost,big-ears,horns,ice|
- Snowball | near | 1d4 ice | Right in the face.
- Ice under your feet | near | | Agility test, or you fall over.
- Snow fort | self | | A small wall. Arrows and spells can’t hit it until its next turn.
- Avalanche of balls* | near | 1d4 ice | Everyone Close to one spot is hit.

# Icicle Bat | Ice | Animal | 1 | 1 | 6 | 2 | 0 | ice | wind | fire | Hangs from the ceiling and looks like decoration.
= avian|2|#bfe4f7,#5f8ab8,#ffffff|head:bat,wings:bat,crystals,frost,flying,big-ears|
- Drop | close | 1d8 | Only from above. It has to fly up again after that.
- Bite | close | 1d4 ice | Cold teeth.
- Shriek* | near | | Other icicles fall down. Everyone who is Near loses 2 Hearts.
- Flutter up | self | | Out of reach for swords until its next turn.

# Frost Ram | Ice | Animal | 1 | 2 | 10 | 3 | 1 | ice | wind | fire | It owns the mountain path, and it wants to talk about that.
= hoofed|4.2|#eef4fa,#9fb8d0,#6ab8f0|head:goat,horns:ram,shaggy,hooves,frost|
- Butt | close | 1d8 | You fly one distance back. Mind the edge.
- Stamp | near | 1d4 ice | A crack runs through the ice, straight at you.
- Stand proud | self | | It gets 1 Stamina back.
- Run-up* | near | 1d12 | It needs room for that. Then it needs no more.

# Avalanche Ape | Ice | Brute | 2 | 2 | 22 | 3 | 1 | ice | wind | fire | Throws snow, trees and visitors.
= giant|9|#f4f8fc,#8aa8c8,#3a4a6a|head:ape,shaggy,long-arms,big-fists,hunched|
~ Weak spot: loud noise makes the snow on the slope slide. It knows that, and it is worried about it.
- Two fists | close | 1d10 | From above.
- Throw | far | 1d8 | A block of ice, or a friend of yours. Both of them get hurt.
- Drum on the chest | near | | Will test, or Afraid.
- Bring it down* | near | 2d6 ice | Snow slides from the slope. Everyone who is Near has to dodge, or is stuck in it until a turn is used to dig them out.

# Frozen Watchman | Ice | Monster | 1 | 1 | 9 | 2 | 1 | ice | wind | fire | His watch never ended.
= skeleton|6|#cfe6f2,#6a8aa8,#7fe0ff|frost,crystals,scrap-armour,eyes:glow|halberd
~ He lets anyone pass who knows the password, or who tells him that the war is over.
- Halberd | close | 1d8 | He reaches two squares far.
- Cold breath | near | 1d4 ice | Vitality test, or Frozen.
- Halt! | near | | One person can’t come closer until his next turn.
- Ring the alarm* | self | | At the end of the next round another Watchman comes out of the ice.

# Ember Pup | Fire | Animal | 1 | 1 | 6 | 2 | 0 | fire | ice | water | A good boy. A burning good boy.
= quadruped|1.8|#e0541e,#ffb03a,#fff0a0|head:wolf,flames,embers,glow,tail:bushy|
~ Throw a stick. It brings back the ashes.
- Bite | close | 1d4 fire | You are Burning after that.
- Bark | near | 1d4 fire | Every bark is a small flame.
- Chase the tail | self | | A ring of fire. Whoever stands Close to it loses 2 Hearts.
- Howl* | self | | The nearest fire gives birth to another Ember Pup.

# Magma Crab | Fire | Monster | 1 | 2 | 8 | 2 | 2 | fire | ice | water | Hard shell, soft temper. Very hot.
= crab|3|#4a2a24,#e0541e,#ffc23a|plates,cracks,glow,embers,pincers|
~ Weak spot: pour water on it, and the shell breaks. It has no Armour then.
- Pinch | close | 1d6 | It does not let go. You can’t move away until you use a turn to break free.
- Spit | near | 1d6 fire | A drop of glowing stone.
- Close up | self | | Only its eyes look out. The next hit does nothing.
- Hot floor* | near | 1d6 fire | The ground around it melts. Whoever is still Close to it on its next turn loses Hearts.

# Soot Sprites | Fire | Critter | 1 | 1 | 7 | 2 | 0 | fire | ice | water | A hundred little ones who only want to clean the chimney.
= swarm|1.4|#2a2426,#4a4044,#ffb03a|swarm:insects,smoke,embers,eyes:glow|
~ Every one of them has a name. They tell you all of them, if you ask.
- Tickle | close | 1d4 | From all sides.
- Everything black | near | | Everyone Close to them is Blinded until their next turn.
- Carry it off | close | | They take something that isn’t held tight and run.
- Big soot man* | self | | They climb on top of each other. Until the end of the fight their damage is 1d8.

# Kiln Golem | Fire | Brute | 2 | 2 | 20 | 3 | 2 | fire | ice | water | Bakes bricks, pots and burglars.
= construct|9|#b0583a,#6a3426,#ffb84a|golem:clay,cracks,flames,smoke,heavy,big-fists|
~ Weak spot: the little door in its belly. Water in there puts it out for one round.
- Clay fist | close | 1d10 | Slow. Be faster.
- Open the door | near | 1d8 fire | Heat rolls over everyone in front of it.
- Glaze* | near | | One person is covered in wet clay. Break free with a turn, or it gets hard.
- Fresh from the oven* | self | | Two pots jump out of its belly. They have 3 Hearts each, 1d4 damage and little legs.

# Cinder Serpent | Fire | Brute | 2 | 3 | 20 | 4 | 0 | fire | ice | water | It sleeps in the chimney of the mountain and dreams about birds.
= serpent|7|#3a2a2e,#e0541e,#ffd23a|head:snake,scales,embers,smoke,coiled,fangs,glow|
- Bite | close | 1d8 fire | You are Burning after that.
- Coil | close | 1d6 | It wraps around you. Strength test on your turn to get out.
- Smoke screen | near | | Nobody sees farther than Close until its next turn.
- River of cinders* | near | 2d6 fire | Everyone in a line has to dodge.

# Reef Raider | Sea | Monster | 1 | 1 | 8 | 2 | 0 | water | fire | thunder | Asks for toll at high tide. At low tide too.
= humanoid|5.6|#3a9a9a,#e8c89a,#ff7a5a|merfolk,scales,webbed,fangs,leather|trident
- Trident | close | 1d6 | Three points, one opinion.
- Net | near | | Agility test, or you can’t move until you use a turn to get free.
- Jet of water | near | 1d4 water | It pushes you one distance back.
- To the ship!* | self | | Everyone on their side moves at once, up to Near.

# Lamp Jelly | Sea | Animal | 1 | 1 | 7 | 2 | 0 | thunder | water | light | Pretty. Very pretty. Don’t touch.
= tentacled|3|#c9a8f0,#7ad8f0,#fff0b0|tentacled:jellyfish,translucent,glow,floating|
- Sting | close | 1d6 thunder | One hair is enough.
- Drift | self | | It floats one distance in any direction, over heads and walls.
- Soft light | near | | Will test, or you come Close to have a look.
- Flash* | near | 1d8 thunder | Everyone who is Near and wet is hit.

# Anchor Ghost | Sea | Monster | 1 | 1 | 9 | 3 | 1 | water | fire | thunder | The ship went down. He did not notice.
= ghost|6.4|#9ac8d0,#3a5a6a,#eaffff|hat:pirate,beard,translucent,dripping,glow,mist|chain
~ Tell him the name of his ship, and he remembers. Then he only wants to talk.
- Anchor swing | close | 1d8 | Heavy, wet and not see-through at all.
- Drag* | near | 1d4 | The chain wraps around you, and he pulls you Close.
- Salt water | near | | Your lamps go out, your matches are wet, and all fire around you is gone.
- Through the wall | self | | He walks through something solid and is somewhere else, up to Near.

# Old Fin | Sea | Brute | 2 | 3 | 22 | 3 | 1 | water | fire | thunder | Every fisherman has lost a boat to him. Most of them are proud of it.
= aquatic|7|#4a6a80,#dfe8ea,#e8c84a|fish:shark,fangs,spikes,heavy|
~ Weak spot: the old harpoon that still sticks in his back. Pull on it, and he goes where you want.
- Bite | close | 1d10 | Half a table, gone.
- Wave | near | 1d6 water | Everyone who is Near has to dodge, or falls over.
- Under the boat* | close | | The boat tips over. Agility test, or you are in the water.
- Into the deep* | close | 1d8 | He takes somebody down with him. Vitality test each turn, or lose 1d6 Hearts.

# Mud Puppet | Swamp | Critter | 1 | 1 | 8 | 2 | 0 | earth | darkness | wind | It looks like you, made by somebody who only heard of you.
= humanoid|5.4|#6b5234,#8a7048,#c8d86a|slime,dripping,hunched,moss,eyes:glow|
- Copy | close | 1d6 | It does what you did last, only worse.
- Mudball | near | 1d4 earth | Mud in your eyes. You are Blinded until your next turn.
- Sink in | self | | It melts into the ground and comes up again Near.
- Hold hands* | close | | You are stuck together. Strength test to get free.

# Belching Toad | Swamp | Animal | 1 | 2 | 9 | 2 | 0 | | water | ice | The size of a cow, with the voice of a tuba.
= quadruped|3.4|#6f8a3a,#d8cc7a,#e0902a|head:frog,bloated,spots,big-mouth,webbed|
- Tongue | near | 1d4 | It pulls you Close.
- Belly flop | close | 1d8 | It lands on you, and it stays there for a moment.
- Belch | near | | Vitality test, or you are Weak until your next turn. Your clothes will never be the same.
- Swallow something* | close | | Your weapon is in its belly now. It gives it back when it has lost 5 Hearts.

# Candle Wisp | Swamp | Critter | 1 | 1 | 4 | 3 | 0 | fire | ice | water | A tiny flame that knows a short cut. It is not a short cut.
= orb|1.2|#ffd27a,#fff6d0,#7af0c0|orb:wisp,glow,flames,floating|
- Lead astray | far | | Will test, or you follow it one distance on your next turn.
- Singe | close | 1d4 fire | Ouch.
- Blow out | self | | It goes dark. Nobody sees it until it does something.
- Borrow a voice* | far | | It talks like somebody you miss.

# Root Witch | Swamp | Brute | 2 | 1 | 18 | 5 | 0 | earth | darkness | wind | She has soup on the stove. The question is what is in it.
= humanoid|5.8|#5a6b3a,#7a4a6a,#b8f06a|elder,hunched,robe,hat:tall,bark,moss,glow|staff
~ She keeps her word, every word of it. Listen well before you shake her hand.
- Crooked stick | close | 1d6 | It is alive, and it bites.
- Curse of croaking* | near | | Will test, or you can only croak until the end of the fight. You are Silenced.
- Roots, up! | near | 1d6 earth | Two people are grabbed and can’t move until they use a turn to break free.
- Taste this* | near | 2d6 | A flying ladle of hot soup. Everyone Close to the target is hit too.

# Clockwork Sentry | Ruins | Monster | 1 | 1 | 7 | 2 | 1 | | fire | thunder | Tick. Tick. Intruder. Tick.
= construct|5.4|#b08a4a,#5a4a3a,#7af0ff|clockwork,metal,eyes:one,eyes:glow,helmet|spear
~ Weak spot: the key in its back. Turn it the other way, and it works for you for one round.
- Poke | close | 1d6 | Exact to the hair.
- Beam | far | 1d6 fire | The red light rests on somebody. On its next turn the beam hits.
- Spring step | near | 1d4 | It jumps over people and lands behind somebody.
- Overwind* | self | | It has two turns in the next round, and it falls over after that.

# Rattling Guard | Ruins | Critter | 1 | 1 | 7 | 1 | 0 | darkness | | light | Bones, armour and an old song.
= skeleton|5.8|#e6dcc2,#6a5a48,#8affc0|scrap-armour,helmet,eyes:glow|sword,shield
- Rusty blade | close | 1d6 | It was sharp once.
- Behind the shield | self | | The next hit on it does half damage.
- Throw a bone | near | 1d4 | It comes back to be put in again.
- Put together again* | self | | If it falls before its next turn, it stands up again with 4 Hearts.

# Cellar Rat | Ruins | Critter | 1 | 1 | 4 | 2 | 0 | | | fire | It knew the way in long before you did.
= quadruped|1.2|#6b5747,#a08a78,#d98b8b|head:rat,fur,tail:thin|
- Nibble | close | 1d4 | Fingers, laces, provisions.
- Between the legs | self | | It runs past somebody and stands behind them. Nobody can stop it.
- Everybody at once* | close | 1d6 | Only when another rat is Close to the same champion.
- Look for the exit | self | | It moves up to Near, away from the noise.

# Key Spider | Ruins | Animal | 1 | 1 | 7 | 2 | 0 | | | fire | Every lock in the ruin has a key, and every key hangs in one web.
= spider|2.6|#3a3440,#c8a050,#7ad0ff|legs:8,eyes:many,fur,metal|
- Bite | close | 1d4 | Vitality test, or you are Weak.
- Web | near | | Agility test, or you can’t move until you use a turn to break free.
- Up the wall | self | | It is on the ceiling now. Only things that reach Near can hit it.
- Rain of keys* | near | 1d8 | A hundred keys fall down. One of them is the right one.

# Grumbling Door | Ruins | Monster | 1 | 1 | 12 | 2 | 2 | | earth | fire | Closed since the old king. In a bad mood since then.
= object|8|#6a4a30,#a8874a,#ffb04a|object:statue,big-mouth,fangs,metal,eyes:glow|
~ It can’t move, and it does not have to. It opens for a good riddle, a drop of oil or a compliment.
- Slam | close | 1d8 | It opens. It closes. You were in between.
- Insult | near | | Charisma test, or your next test has disadvantage, because it was right.
- Bite the key* | close | 1d6 | It eats whatever you stuck into its lock.
- Not today | self | | It gets 1d6 Hearts back while it complains.

# Eye of the Vault | Ruins | Brute | 2 | 2 | 18 | 5 | 1 | light | thunder | darkness | It has seen every thief of the last thousand years, and it remembers their shoes.
= orb|5|#7a5ab8,#e8dff8,#ffd23a|orb:eye,glow,metal,floating,runes|
~ Weak spot: it has to blink after every beam. While it is closed, hits on it do twice as much.
- Look at you | far | | Will test, or Afraid. It knows what you did.
- Beam of light | far | 1d8 light | A line of white light, straight through the hall.
- Turn the room* | near | | Up is down for a moment. Everyone who is Near falls over and loses 1d6 Hearts.
- See everything* | self | | Nobody can hide from it until the end of the fight, and its next beam hits two people.

# Block Golem | Ruins | Brute | 2 | 2 | 16 | 2 | 3 | earth | darkness | wind | Part of the wall. Then it is not.
= cube|7|#9a9488,#6a665e,#7af0c0|cube:stone,runes,glow,cracks|
~ Weak spot: the blue line on one of its sides. It is always the side against the wall.
- Slam down | close | 1d10 | It falls on its front. It takes a turn to stand up.
- Slide | near | 1d8 | It moves in a straight line until it hits something.
- Block the way | self | | It stands in the only door. Nobody gets past it.
- Break into eight* | self | | It becomes eight small blocks with 3 Hearts and no Armour. They do 1d4 damage.

# Pass Wolf | Ice | Animal | 1 | 1 | 7 | 2 | 0 | | | fire | Never alone, even when it looks like it.
= quadruped|2.9|#8a93a0,#dfe5ec,#f0c040|head:wolf,fur,shaggy,tail:bushy,fangs|
~ It does not come close to a big fire.
- Bite | close | 1d6 | Quick, and gone again.
- Circle | self | | It moves up to Near. Its next attack can’t be parried.
- Pull down* | close | 1d6 | Strength test, or you are on the ground.
- Howl | far | | Another wolf that is Near moves at once.

# Cliff Mother | Sky | Brute | 2 | 2 | 20 | 4 | 0 | | wind | thunder | Half eagle, half horse, and in a bad mood since her egg is gone.
= quadruped|6.5|#a07a50,#efe6d4,#e8a92a|head:eagle,wings:feather,feathers,hooves,mane,tail:horse|
~ Whoever holds her egg in both hands and does not run is safe from her.
- Beak | close | 1d10 | From above, and very precise.
- Hooves | close | 1d8 | Everyone Close to her has to dodge.
- Dive* | far | 1d10 wind | She drops out of the clouds. Whoever is hit falls down.
- Call | far | | A cry that goes through walls. If something answers, she stops and listens.

# Cloud Ram | Sky | Animal | 1 | 1 | 8 | 2 | 0 | wind | earth | ice | You can sleep on it, if it lets you.
= hoofed|3.6|#ffffff,#cfe0f5,#f0c05a|head:goat,horns:ram,shaggy,mist,floating|
- Butt | close | 1d6 | Soft, but far.
- Bleat of thunder | near | 1d4 thunder | It is as surprised as you are.
- Become fog | self | | Nothing can hit it until its next turn.
- Rain on you* | near | | Everyone who is Near is wet, and thunder does 2 more damage to them.

# Storm Owl | Sky | Brute | 2 | 2 | 20 | 4 | 0 | thunder | water | light | It asks one question. The wrong answer is very loud.
= avian|7|#5a6a9a,#e8ecf8,#ffe04a|head:owl,wings:feather,feathers,lightning,glow,talons|
~ It respects everyone who admits that they don’t know.
- Talons | close | 1d8 | It takes you with it. Next turn it lets go.
- Beat of wings | near | 1d4 wind | Everyone who is Near moves one distance back.
- Lightning feather | far | 1d8 thunder | A feather sticks in the ground. Then the lightning finds it.
- Eye of the storm* | near | 2d6 thunder | Everyone who is Near and not Close to it has to dodge.

# Paper Dragon | Sky | Critter | 1 | 1 | 7 | 3 | 0 | | wind | fire,water | Folded by a lonely child, and it took that seriously.
= dragon|2.4|#f4efe2,#d84a4a,#3a6ad8|wings:bat,two-tone,horns,slim,flying|
~ It is made of an old letter. Whoever reads it aloud becomes its friend.
- Paper cut | close | 1d4 | Small, and it hurts all day.
- Fold | self | | It becomes a boat, a hat or a crane. In this shape hits do half damage.
- Confetti | near | | Everyone Close to one spot is Blinded until their next turn.
- Breath of ink* | near | 1d6 darkness | Wherever it lands, a word appears. It is always the right word.

# Gale Rider | Sky | Monster | 1 | 1 | 8 | 3 | 0 | wind | earth | ice | Lives on the wind and takes what falls off ships.
= winged-humanoid|6|#4a7ab8,#f0e8d8,#ffb04a|wings:feather,leather,mask,slim,flying|spear
- Dive | close | 1d8 | From the sun, so that you don’t see it.
- Whirl | near | 1d4 wind | Leaves, dust and you.
- Cut the rope* | near | | One rope, sail or glider has a hole in it now.
- Out of reach | self | | High up. Only things that reach Far can hit it until its next turn.

# Dusk Crawler | Night | Critter | 1 | 1 | 7 | 2 | 0 | darkness | | light | What is left when a shadow loses its owner.
= quadruped|2|#1a1626,#3a2f55,#c05aff|shadow,claws,eyes:glow,smoke,crouched|
- Scratch | close | 1d4 darkness | It feels like something you forgot.
- Into the shadow | self | | It is gone, and it is behind somebody who is Near.
- Eat the light* | near | | All small lights that are Near go out.
- Cling* | close | 1d4 darkness | It sticks to your shadow. Each turn it hurts again, until light falls on it.

# Hollow Soldier | Night | Monster | 1 | 1 | 9 | 2 | 2 | darkness | | light | Full armour, nobody home.
= construct|6.4|#3a3a4c,#6a5a8a,#c05aff|empty-armour,plate-armour,helmet:horned,cloak,smoke,glow|greatsword
- Cut | close | 1d8 | Without anger and without a pause.
- March | near | 1d6 | It walks straight through. Strength test, or you fall over.
- Empty stare | near | | It opens its visor. Will test, or Afraid.
- Close ranks* | self | | It and every other Soldier Close to it have 1 more Armour until its next turn.

# Night Herald | Night | Brute | 2 | 1 | 22 | 5 | 1 | darkness | | light | Announces the end. Politely.
= humanoid|6.8|#241c38,#7a2a5a,#ff6ad0|horns,finery,cloak,eyes:glow,smoke,slim|sword
~ He never fights to the end. When he has 5 Hearts left he bows and leaves. You will see him again.
- Black blade | close | 1d8 darkness | One step, one cut, one bow.
- Bad news* | near | | Will test, or you lose 1 Stamina and all your good mood.
- Curtain | self | | A wall of darkness. Nobody can see through it, except for him.
- Call the choir* | self | | Two Dusk Crawlers climb out of the nearest shadow.

# Star Eater | Night | Brute | 2 | 3 | 24 | 4 | 0 | darkness | | light | There used to be more stars in this part of the sky.
= tentacled|9|#14122a,#4a2f8a,#ffe07a|tentacled:squid,eyes:many,glow,floating,translucent|
~ Weak spot: the stars in its belly. Every light damage you do sets one free, and it lights up the whole field.
- Grab | near | 1d6 darkness | It pulls you Close.
- Bite | close | 1d10 darkness | A mouth full of night.
- Swallow the light* | near | | It is completely dark. Only it can see until its next turn.
- Spit out a star* | far | 2d6 light | It hits one spot and everyone Close to it.

# Villager | People | Person | 1 | 1 | 6 | 1 | 0 | | | | Has a problem, a cousin and an opinion.
= humanoid|5.5|#a8784a,#e8d8b0,#5a8a5a|apron,stocky|
- Broom | close | 1d2 | Out of my kitchen!
- Shout for help | far | | Two more people come running.
- Run away | self | | A very good idea.
- Tell a rumour | self | | It is half true. Nobody knows which half.

# Shopkeeper | People | Person | 1 | 1 | 7 | 1 | 0 | | | | Everything has a price. For you, a special one.
= humanoid|5.6|#3a6a8a,#e8c86a,#c23b3b|finery,apron,beard,jewellery|
- Counter slam | close | 1d4 | We are closed!
- Special offer | near | | Charisma test, or you buy something you don’t need.
- Under the counter | self | | There is a crossbow under there. 1d6, up to Near, from now on.
- Whistle | far | | The town guard hears it.

# Town Guard | People | Person | 1 | 1 | 8 | 2 | 1 | | | | Has heard every excuse. Twice.
= humanoid|5.9|#2f5d8a,#c8ced6,#e8c14a|chainmail,helmet,cloak|spear,shield
- Spear | close | 1d6 | By the book.
- Halt! | near | | One person stops, out of habit. They have no movement on their next turn.
- Behind the shield | self | | The next hit does half damage.
- Whistle* | far | | Another guard arrives at the end of the round.

# Village Elder | People | Person | 1 | 1 | 5 | 2 | 0 | | | | Remembers how it was the last time.
= humanoid|5.2|#8a7a9a,#e8e2d2,#6ab0a0|elder,robe,beard,hunched|staff
- Walking stick | close | 1d2 | On the toes, on purpose.
- Old story | near | | Everyone who listens has advantage on their next Knowledge test.
- Stern look | near | | Will test, or you say sorry.
- I knew it* | self | | The Elder tells the group one true thing about the danger ahead.

# Road Bandit | People | Person | 1 | 1 | 7 | 2 | 0 | | | | Wants your purse and would rather not bleed for it.
= humanoid|5.8|#5d4a3c,#3f5a3a,#c23b3b|leather,hood,cloak|sword
- Short sword | close | 1d6 | Quick and dirty.
- Slingshot | near | 1d4 | From behind a tree.
- Pocket full of sand* | close | | You are Blinded until your next turn.
- Give up | self | | When things look bad, they drop everything and run.

# Bandit Captain | People | Person | 2 | 1 | 18 | 4 | 1 | | | | Used to be a knight. Does not want to talk about it.
= humanoid|6.1|#7a2f2a,#c8a050,#e8e0d0|leather,hat:wide,cloak,sash|scimitar
- Sabre | close | 1d8 | Twice as good as you expected.
- Get them! | far | | One bandit takes an extra turn right now.
- Pistol crossbow | near | 1d8 | One shot, then it has to be loaded.
- Dirty trick* | close | 1d8 | You are hit and Weak until your next turn.

# Pack Mule | People | Animal | 1 | 2 | 9 | 1 | 0 | | | | Carries everything except responsibility.
= hoofed|4.6|#8a7560,#d8c8b0,#3a2f28|head:horse,big-ears,hooves,stocky|
- Kick | close | 1d6 | You were warned.
- Stand still | self | | Nothing in the world will move it.
- Eat something | close | | Something from your pack. Paper, most likely.
- Hee-haw | far | | Everyone knows where you are now.

# The Sleeping Hill | Meadow | Guardian | 3 | 4 | 42 | 5 | 2 | earth | darkness | wind | A tortoise with a forest on its back. Something woke it up.
= quadruped|16|#5f7a3f,#8a7a5a,#ffd76a|head:turtle,shell,moss,leaves,heavy,spikes|
~ Weak spot: climb up through the trees on its back. Between the oldest roots sits a black thorn. Pull it out (Strength, three times), and the fight is over.
- Step | close | 1d10 | Slow. Enormous. Everyone Close to the foot is hit.
- Snap | close | 1d12 | It bites through trees.
- Shake off | near | 1d8 | Whoever is on its back makes an Agility test, or falls.
- Pull in the head | self | | It has 2 more Armour until its next turn. The hole in the shell is open, though.
- Rain of apples* | near | 1d8 | The trees on its back shake. Everyone who is Near is hit. The apples are good.
- Earthquake** | far | 2d8 earth | Everyone who stands on the ground has to dodge.

# The Lantern Queen | Forest | Guardian | 3 | 3 | 42 | 6 | 1 | light | thunder | darkness | All the lost lights of the forest belong to her now.
= insect|11|#6a3a8a,#f0c86a,#fff3b0|insect:moth,wings:moth,wings:4,crown,glow,fur,flying|
~ Weak spot: she follows the brightest light in the room. Put out your lamps, light one far away, and she turns her back on you.
- Dust storm | near | | Everyone who is Near is Blinded until their next turn.
- Sweep | close | 1d10 | A wing as big as a sail.
- Call the children | self | | Two Lantern Moths come to her.
- Ray of the crown | far | 1d10 light | A straight line. Everyone in it has to dodge.
- Dance of the lights* | near | | Will test, or you use your next turn to walk Close to her.
- Midsummer night** | far | 2d8 light | All the lights at once. Whoever hides behind something is safe.

# The Buried Crown | Desert | Guardian | 3 | 4 | 44 | 5 | 2 | earth | darkness | wind | A king under the sand, and he has more arms than he used to.
= tentacled|14|#b8894a,#6a4a8a,#7af0e0|tentacled:kraken,crown,bandages,runes,glow,skull-belt|
~ Weak spot: four stone jars stand around the hall. Each one you break takes an arm from him: 1 less damage on everything he does.
- Arm of sand | near | 1d10 | It comes out of the floor.
- Grip | near | 1d8 | You can’t move until you use a turn to break free. It hurts again every turn.
- Curse of thirst | far | | Vitality test, or you are Weak.
- Fall apart | self | | He sinks into the sand and comes up somewhere else.
- Guards, arise* | self | | Three Rattling Guards dig themselves out.
- The long sleep** | near | 2d8 darkness | Everyone who is Near has to dodge. Whoever loses the last Heart turns into a golden statue until he is beaten.

# The Winter Crown | Ice | Guardian | 3 | 3 | 45 | 5 | 2 | ice | wind | fire | Nobody wears it. It wears the winter.
= elemental|15|#bfe4f7,#5a8ac8,#ffffff|ice,crown,crystals,frost,mist,glow,heavy|
~ Weak spot: three braziers in the hall. For every one that burns it has 1 less Armour, and it hates to look at them.
- Fist of ice | close | 1d10 ice | You slide one distance back.
- Icicles | near | 1d8 ice | Three people are hit.
- Breath of January | near | 1d6 ice | Vitality test, or Frozen.
- Wall of ice | self | | A wall cuts the hall in two. It has 10 Hearts.
- Blow out the fire* | far | | All fires in the hall go out.
- Long night** | far | 2d8 ice | A storm. Whoever stands next to a fire is safe.

# Old Furnace | Fire | Guardian | 3 | 4 | 42 | 5 | 3 | fire | ice | water | The mountain had a heart. Then somebody put it into a machine.
= construct|16|#4a3a38,#c8502a,#ffc23a|golem:iron,flames,smoke,cracks,glow,heavy,big-fists|
~ Weak spot: the three cold valves on its back and shoulders. Open one, and steam makes everything soft: 1 less Armour.
- Hammer arm | close | 1d12 | Clang.
- Shovel coal | self | | Its next hit does 1d6 more fire damage.
- Sparks | near | 1d8 fire | Two people are Burning.
- Conveyor belt | near | | The floor moves. Agility test, or you are Close to it.
- Steam* | near | 1d8 fire | A white cloud. Everyone who is Near is hit and can’t see until their next turn.
- White heat** | far | 2d8 fire | Everything glows. Whoever stands on metal has to dodge with disadvantage.

# The Tide Mother | Sea | Guardian | 3 | 4 | 46 | 6 | 1 | water | fire | thunder | Something was taken from her nest. The sea will rise until it is back.
= serpent|14|#2f7a8a,#e8dcc0,#ff9a7a|scales,frill,fangs,coiled,long,dripping,head:dragon,flippers|
~ Weak spot: she can hear singing, and she stops to listen. Give back the egg, and she carries you home.
- Bite | close | 1d12 | From above, and she is fast.
- Tail | near | 1d8 | Everyone on one side of the room.
- Wave | near | 1d8 water | You are pushed back one distance and your fire goes out.
- Rising water | self | | The water is one step higher. After the fourth time everybody swims.
- Whirlpool* | near | 1d6 water | Strength test, or you are pulled Close to her.
- Flood** | far | 2d8 water | Whoever does not stand on something high has to dodge.

# The Clockwork King | Ruins | Guardian | 3 | 2 | 42 | 6 | 2 | | fire | thunder | He rules a city of gears where nobody lives any more.
= construct|11|#c8a050,#4a3a5a,#ff5a5a|clockwork,crown,metal,cloak,arms:4,glow|sword,mace
~ Weak spot: every third round he has to be wound up. For one round he only stands there and his chest is open.
- Sceptre | close | 1d10 | Down, on the head, like a knighthood.
- Four arms | close | 1d8 | Two different people are hit.
- Off with their heads | near | 1d8 | A round blade rolls through the room in a line.
- Royal guard | self | | Two Clockwork Sentries march in.
- Turn back time* | self | | He gets back all the Hearts that he lost since his last turn.
- Twelve o’clock** | far | 2d8 thunder | The big bell rings. Whoever covers their ears loses the next action, but no Hearts.

# The First Thunder | Sky | Guardian | 3 | 4 | 45 | 6 | 1 | thunder | water | light | The first storm of the world had wings.
= avian|15|#3a4a7a,#f0f4ff,#ffe04a|head:eagle,wings:feather,crest,lightning,glow,talons,feathers|
~ Weak spot: it rides on lightning. Stick something made of iron into the ground, and the bolt takes the bird down with it.
- Talons | close | 1d10 | It lifts you up. Next turn it lets go.
- Beat of wings | near | 1d6 wind | You move one distance back. Mind the edge.
- Feathers of light | near | 1d8 thunder | Three people are hit.
- Above the clouds | self | | It is Too Far until its next turn, and then it attacks with advantage.
- Chain of lightning* | far | 1d10 thunder | It jumps to everyone who stands Close to somebody else.
- The first storm** | far | 2d8 thunder | Whoever lies flat on the ground is safe.

# The Other You | Night | Guardian | 4 | 1 | 54 | 8 | 2 | darkness | | light | It has your face. It says it is the real one.
= humanoid|6|#1a1626,#5a3a8a,#ff6ad0|cloak,shadow,eyes:glow,smoke,slim|sword
~ Weak spot: it knows everything you did today. It does not know what you will do for a friend.
- Same sword | close | 1d10 darkness | It fights like the strongest of you.
- Same trick | near | | It uses a feat or a spell that one of you used in this fight.
- Whisper | near | | Will test, or you are Confused. It knows your secret.
- Trade places | near | | It stands where you stood. Whoever attacks next has to roll: on 7 or more they aim at the wrong one.
- Many faces* | self | | Every champion sees somebody else. For one round nobody can help or heal another.
- End of the story** | far | 2d10 darkness | Everyone has to dodge. Whoever says out loud why they go on has advantage.

# The Night Without Stars | Night | Guardian | 4 | 4 | 72 | 8 | 3 | darkness | | light | When it opens its wings, the world has no edge any more.
= dragon|24|#0f0d1c,#3a2a6a,#e86aff|wings:bat,horns:crown,shadow,smoke,spikes,claws,fangs,glow|
~ Weak spot: every light in the world weakens it. Each friend you made on your way lights a lamp when you ask them to: 1 less Armour for each lamp, up to three.
- Claw | close | 1d12 darkness | It is as wide as a gate.
- Tail | near | 1d10 | Everyone behind it.
- Swallow the sound | far | | Nobody can cast, sing or talk until its next turn. You are all Silenced.
- Out of the dark | self | | Three Dusk Crawlers fall from its wings.
- Breath of nothing* | near | 2d8 darkness | A line, as wide as a road. What it touches is forgotten for a day.
- The last night** | far | 2d12 darkness | Everyone has to dodge. A burning light in your hand gives you advantage, and goes out.
`;

const HEARTS = '#e5484d';
const STAMINA = '#3fae5a';

export function foeVitals(hearts: number, stamina: number): Vital[] {
  return [
    { id: 'hearts', label: 'Hearts', max: hearts, start: hearts, style: 'pool', display: hearts > 20 ? 'bar' : 'pips', color: HEARTS, help: 'At 0 it is beaten.' },
    { id: 'stamina', label: 'Stamina', max: stamina, start: stamina, style: 'pool', display: 'pips', color: STAMINA, help: 'Pays for its special actions.' },
  ];
}

const REACHES: Record<string, Partial<EntityAction>> = { close: { reachFeet: 5 }, near: { rangeFeet: 25 }, far: { rangeFeet: 75 }, self: {} };
const WHERE: Record<string, string> = { close: 'Close', near: 'Near', far: 'Far' };

function readAction(line: string, index: number, id: string): EntityAction {
  const [title, reach, damage = '', text = ''] = line.split('|').map((cell) => cell.trim());
  const cost = title.length - title.replace(/\*+$/, '').length;
  const name = title.slice(0, title.length - cost);
  const [notation, element] = damage.split(' ');
  return {
    id: `${id}-${index}`,
    name,
    kind: 'action',
    number: index,
    text: [WHERE[reach] ? `**${WHERE[reach]}.**` : '', text].filter(Boolean).join(' '),
    ...REACHES[reach],
    ...(notation ? { damage: [dice(`${name}, damage`, parseDice(notation, 'damage').dice, { type: element ?? 'physical' })] } : {}),
    ...(cost ? { cost: { resource: 'stamina', amount: cost } } : {}),
  };
}

const list = (cell: string) =>
  cell
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(', ');

function readFoe(block: string): Entity {
  const [head, ...rest] = block.split('\n').map((line) => line.trim());
  const [name, region, kind, threat, squares, hearts, stamina, armour, immune, half, double, summary] = head.split('|').map((cell) => cell.trim());
  const id = slug(name);
  const model = readHint(rest.find((line) => line.startsWith('= '))!.slice(2));
  const nature = rest.find((line) => line.startsWith('~ '))?.slice(2);
  const actions = rest.filter((line) => line.startsWith('- ')).map((line, index) => readAction(line.slice(2), index + 1, id));
  const weak = nature?.startsWith('Weak spot: ');
  return {
    id,
    gameId: GAME,
    name,
    summary,
    category: kind,
    role: region,
    size: sizeOf(Number(squares), model.heightFeet),
    squares: Number(squares),
    challenge: { label: 'Threat', value: Number(threat), text: threat },
    tags: [region.toLowerCase(), kind.toLowerCase()],
    source: 'app',
    model,
    vitals: foeVitals(Number(hearts), Number(stamina)),
    stats: [
      { id: 'soak', label: 'Armour', value: armour, detail: 'Taken off every hit.' },
      { id: 'threat', label: 'Threat', value: threat, detail: Number(threat) > 1 ? `It has ${threat} turns in every round.` : 'It has one turn in every round.' },
      ...(immune ? [{ id: 'immunities', label: 'Not hurt by', value: list(immune) }] : []),
      ...(half ? [{ id: 'resistances', label: 'Half damage', value: list(half) }] : []),
      ...(double ? [{ id: 'vulnerabilities', label: 'Double damage', value: list(double) }] : []),
    ],
    traits: [],
    speedFeet: 25,
    ...(model.features.some((feature) => feature === 'flying' || feature === 'floating' || feature.startsWith('wings:')) ? { speeds: { fly: 25 } } : model.archetype === 'aquatic' ? { speeds: { swim: 40 } } : {}),
    actions: [
      ...(nature ? [{ id: `${id}-nature`, name: weak ? 'Weak spot' : 'How it is', kind: 'trait' as const, text: weak ? nature.slice(11)[0].toUpperCase() + nature.slice(12) : nature }] : []),
      ...actions,
    ],
    ...(Number(threat) > 1 ? { turnsPerRound: Number(threat) } : {}),
  };
}

export const FOES: Entity[] = TABLE.trim()
  .split(/\n\s*\n/)
  .map((block) => readFoe(block.replace(/^# /, '')));
