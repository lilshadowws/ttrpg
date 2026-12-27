import type { Entity } from '../types';
import { foe, type PlainFoe } from '../shared/bestiary';
import { slug } from '../shared/packs';
import { group, spec } from '../shared/roll';

const GAME = 'freeform';

/** name | category | level | squares | attack name | what it is | 3D model */
const TABLE = `
Villager|People|1|1|Pitchfork|Somebody who lives here and would rather not fight.|humanoid|5.6|#8a6b4f,#c8b28a,#5b7f4a|apron,stocky|spear
Guard|People|2|1|Spear|Keeps the gate and asks who you are.|humanoid|5.9|#2f5d8a,#aeb6bf,#e8c65a|chainmail,helmet,cloak|spear,shield
Bandit|People|2|1|Short sword|Wants your purse, not your life.|humanoid|5.8|#5d4a3c,#3f4a3a,#c23b3b|leather,hood,cloak|sword
Archer|People|2|1|Longbow|Dangerous from far away.|humanoid|5.8|#46633c,#7a5a3a,#e0c870|leather,hood,slim|longbow
Knight|People|5|1|Longsword|Heavy armor, strong opinions.|humanoid|6.1|#c8ced6,#7a1f2f,#e8c14a|plate-armour,cloak,helmet|sword,shield
Mage|People|5|1|Bolt of light|Reads too much and sleeps too little.|humanoid|5.8|#3a3f8a,#c8a850,#8af0ff|robe,hat:tall,beard,glow|staff
Cultist|People|2|1|Curved dagger|Believes something terrible, very sincerely.|humanoid|5.7|#5a2430,#2f2633,#c8a060|robe,hood,mask|dagger
Pirate|People|2|1|Cutlass|Home is where the wind blows.|humanoid|5.8|#8a4a3a,#2f5d7a,#e8d3a0|sash,hat:pirate,beard|scimitar
Assassin|People|6|1|Two daggers|You will not hear them coming.|humanoid|5.8|#23212b,#5a1f28,#c0c8d0|hood,mask,cloak,leather,slim|daggers
Champion|People|8|1|Greatsword|Has never lost, and knows it.|humanoid|6.5|#8a2f24,#b0b8c0,#e8c14a|plate-armour,cloak,heavy|greatsword
Goblin|Small folk|1|1|Rusty knife|Small, quick and never alone.|humanoid|3.3|#6f9a3f,#7a5a3a,#e8d04a|goblin,scrap-armour,big-ears|dagger
Kobold|Small folk|1|1|Sling|Builds traps and worships dragons.|humanoid|3|#a8523a,#d8b080,#f0c040|kobold,scales,tail,leather|spear
Orc|Big folk|3|1|Axe|Strong, proud and in a hurry.|humanoid|6.5|#6a8a4a,#5a4030,#e8dcc0|orc,tusks,leather,heavy|greataxe
Ogre|Big folk|5|2|Tree trunk|Hungry. Always hungry.|giant|10|#b0906a,#6a5034,#d8c49a|ogre,loincloth,heavy,big-fists|greatclub
Troll|Big folk|7|2|Claws|Wounds close while you watch.|giant|10|#5f7a5a,#3f4a3a,#e0d060|troll,long-arms,claws,hunched,moss|
Giant|Big folk|9|3|Boulder|The ground tells you first.|giant|18|#a8805f,#5f4a38,#d8d0c0|beard,shaggy,heavy,loincloth|greatclub
Rat|Beasts|1|1|Bite|Bigger than it should be.|quadruped|1.2|#6b5747,#a08a78,#d98b8b|head:rat,fur,tail:thin|
Wolf|Beasts|2|1|Bite|Hunts with its family.|quadruped|2.8|#6a6f78,#b8bcc4,#f0c040|head:wolf,fur,tail:bushy,fangs|
Bear|Beasts|4|2|Claws|Leave it alone and it leaves you alone. Usually.|quadruped|4.5|#5b3d26,#8a6a48,#1e1410|head:bear,fur,shaggy,heavy,claws|
Boar|Beasts|2|1|Tusks|Charges first, thinks never.|quadruped|3|#4f3b2c,#7a5c44,#efe4cc|head:boar,shaggy,tusks,stocky,hooves|
Giant spider|Beasts|3|2|Poison bite|Patient. It has eight good reasons to be.|spider|4|#2f2a30,#6a4a5a,#d03a3a|eyes:many,legs:8,fangs,fur|
Giant snake|Beasts|3|2|Squeeze|Longer than the rope you brought.|serpent|5|#5f7a34,#c9b56a,#e0c22a|head:snake,scales,stripes,coiled,fangs|
Giant eagle|Beasts|4|2|Talons|Carries off sheep, and sometimes shepherds.|avian|6|#7a5230,#f0e8d8,#f2b92e|head:eagle,feathers,wings:feather,talons|
Crocodile|Beasts|4|2|Bite|That was not a log.|quadruped|2.5|#4f6a3a,#a8a870,#e0c04a|head:crocodile,scales,long,tail,claws|
Giant toad|Beasts|3|2|Tongue and bite|Swallows first and thinks about it later.|quadruped|4.5|#7a8a3f,#d8cf9a,#ffb347|head:frog,skin:warty,squat,big-mouth,tail:none|
Hippogriff|Beasts|4|2|Beak and hooves|Half eagle, half horse. It never forgets who was kind.|quadruped|6.5|#a07a50,#efe6d4,#e8a92a|head:eagle,wings:feather,feathers,hooves,mane,tail:horse|
Shark|Beasts|4|2|Bite|It knew you were here before you did.|aquatic|5|#5f7480,#d8e0e4,#1a1f24|fish:shark,fangs|
Skeleton|Undead|1|1|Rusted sword|Does what it was told, long ago.|skeleton|5.7|#e0d8c0,#7a6c50,#6fd0ff|bone,rags,eyes:glow|sword,shield
Zombie|Undead|2|1|Grab|Slow, but it never gets tired.|humanoid|5.7|#7b8a6a,#4c4a52,#d9e07a|rotting,rags,hunched|
Ghost|Undead|4|1|Cold touch|Something here was never finished.|ghost|6|#b8d0e8,#7088b0,#eef8ff|translucent,glow,floating,mist|
Vampire|Undead|9|1|Bite|Excellent manners, terrible habits.|humanoid|6.1|#2a0f1a,#8a1f2f,#f0d8d0|finery,cloak,fangs,eyes:glow,slim|sword
Lich|Undead|12|1|Death ray|Gave up everything for more time.|skeleton|6|#d8cfb4,#3a1f4a,#8affa0|robe,crown,eyes:glow,glow,mist|staff
Slime|Strange things|2|1|Acid|Eats anything, including the floor.|ooze|3|#5fbf3f,#2f7a26,#d4ff8a|translucent,slime,dripping,bones-showing|
Living armor|Strange things|4|1|Greatsword|Nobody is inside. You checked.|construct|6.5|#8d97a3,#4a5a78,#9ad8ff|empty-armour,plate-armour,glow|greatsword
Stone golem|Strange things|8|2|Fists|Will guard this door until the mountain is gone.|construct|9|#8a8c90,#5d6068,#ffb84a|golem:stone,runes,glow,heavy,big-fists|
Chest with teeth|Strange things|3|1|Bite|Treasure should not smell like that.|object|3|#8a5a30,#c8a050,#e0506a|object:chest,big-mouth,fangs,tentacles|
Walking tree|Strange things|7|3|Branches|Older than the road and tired of it.|tree|18|#6a4c30,#4f8a34,#e8d060|bark,leaves,moss,beard,heavy|
Fire spirit|Strange things|5|2|Burning touch|Wants to be everywhere at once.|elemental|7|#f0641e,#ffb52e,#fff1a8|fire,flames,embers,glow|
Demon|Strange things|8|2|Flaming whip|You should have closed that circle.|humanoid|9|#a51f24,#3a0f14,#ffb02e|horns,wings:bat,tail,claws,flames,glow,heavy|whip
Griffin|Legends|6|2|Beak and claws|Half eagle, half lion, all pride.|quadruped|6|#c89a4a,#f0e8d8,#f0b02a|head:eagle,wings:feather,feathers,talons,tail:lion|
Unicorn|Legends|6|2|Horn|Appears once, to the right person.|hoofed|5.5|#fbfaff,#d8c8f8,#ffe08a|head:horse,unicorn-horn,mane,hooves,sparkle,glow|
Hydra|Legends|10|3|Many bites|Cut off a head and count again.|dragon|14|#3a6a4a,#a8b070,#f0b030|heads:5,scales,long-neck,fangs,heavy,tail,wings:none|
Young dragon|Legends|8|3|Fire breath|Already thinks the valley is his.|dragon|9|#c02a1f,#f0a03a,#ffd23a|wings:bat,horns,scales,claws,fangs,spikes|
Old dragon|Legends|15|4|Fire breath|Has forgotten more kings than you can name.|dragon|22|#7a1a1f,#d0802a,#ffc23a|wings:bat,horns,scales,flames,smoke,claws,fangs,spikes,glow|
`;

/** Our own rule of thumb: every number grows evenly with the level, so any creature can be moved up or down. */
export function plainNumbers(level: number, attack: string, id: string) {
  const hp = 6 + level * 7;
  const bonus = 2 + Math.round(level * 0.7);
  const dice = 1 + Math.floor(level / 4);
  const sides = [6, 8, 10, 12][level % 4];
  return {
    vitals: [
      { id: 'hp', label: 'Hit Points', max: hp, start: hp, style: 'pool' as const, display: 'bar' as const, color: '#d64545', help: 'At 0 it is out of the fight.' },
    ],
    stats: [
      { id: 'defence', label: 'Defence', value: String(10 + Math.round(level * 0.6)) },
      { id: 'initiative', label: 'Initiative', value: `+${Math.round(level * 0.4)}` },
    ],
    traits: [],
    speedFeet: 30,
    actions: [
      {
        id: `${id}-attack`,
        name: attack,
        kind: 'action' as const,
        text: '',
        attack: spec({ label: attack, gameId: GAME, rollType: 'd20', dice: [group(1, 20)], parts: [{ label: 'Attack', value: bonus }], target: { label: 'Defence', value: 10 } }),
        damage: [spec({ label: `${attack}, damage`, gameId: GAME, rollType: 'damage', dice: [group(dice, sides, 'damage')], parts: [{ label: 'Level', value: Math.floor(level / 2) }] })],
        ...(/bow|Sling|Boulder|Bolt|ray|breath/.test(attack) ? { rangeFeet: 60 } : { reachFeet: 5 }),
      },
    ],
  };
}

/** Our own creatures, without the numbers of any game. Other games use them with numbers of their own. */
export const CREATURES: (PlainFoe & { id: string; attack: string })[] = TABLE.trim()
  .split('\n')
  .map((line) => {
    const [name, category, level, squares, attack, summary, ...hint] = line.split('|');
    return { id: slug(name), name, category, level: Number(level), squares: Number(squares), attack, summary, hint: hint.join('|') };
  });

export const FOES: Entity[] = CREATURES.map((plain) => foe(GAME, plain.id, plain, plainNumbers(plain.level, plain.attack, plain.id)));
