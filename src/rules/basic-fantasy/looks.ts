/** How the creatures look. "=wolf" borrows the look of a known one, "=wolf*1.4" with another size. The rest are hints of their own. */
const LINES = `
giant-ant insect|4|#5a2318,#2f120d,#e2703c|insect:beetle,pincers,long-legs,plates
huge-ant insect|2.5|#4a2a18,#2f1a0d,#e2903c|insect:beetle,pincers,long-legs,plates
large-ant insect|1.2|#2a2320,#1a1412,#c25a3c|insect:beetle,pincers,long-legs,plates
antelope =elk
carnivorous-ape =ape
barkling humanoid|3|#8a6a45,#c9b08a,#e2c04a|head:wolf,fur,chainmail,tail:bushy|spear
common-basilisk =basilisk
greater-basilisk =basilisk*1.4
giant-bat =giant-bat
cave-bear =brown-bear*1.4
grizzly-bear =brown-bear
giant-bee insect|1.5|#e2b02a,#2a2118,#fff0b0|insect:wasp,wings:insect,flying
giant-bombardier-beetle insect|3|#2f4a3a,#7a3a1f,#f0a03c|insect:beetle,shell,pincers
giant-oil-beetle insect|2.5|#1f2233,#3a3f5a,#a8c93c|insect:beetle,shell,pincers
giant-tiger-beetle insect|3.5|#c9803a,#3a2415,#f0e23c|insect:beetle,shell,stripes,pincers
blood-rose plant|5|#3f6b32,#c21f3a,#ff6a8a|plant:vines,leaves,spikes,big-mouth
giant-caecilia worm|10|#7a7f8a,#4a4f5a,#e2c9c9|big-mouth,fangs,slime
cattle hoofed|5|#7a4a2a,#f2e6d2,#2a1a10|head:bull,horns:bull,hooves,heavy
aurochs hoofed|6|#3a2a20,#6b4a32,#e2d9c0|head:bull,horns:bull,hooves,heavy,shaggy
bison hoofed|6.5|#4a3020,#2a1a12,#e2d9c0|head:bull,horns:bull,hooves,heavy,shaggy,mane
giant-cave-locust insect|3|#7f8a5a,#4a5236,#e2e2c0|insect:mantis,wings:insect,long-legs
caveman humanoid|5.4|#b5835a,#5a3a22,#e2d9c0|fur,hair,beard,loincloth,hunched|club
cheetah quadruped|2.8|#d9a24a,#f5ead6,#1f1712|head:cat,fur,spots,slim,claws,tail
normal-crocodile =crocodile
large-crocodile =giant-crocodile*0.7
common-deceiver quadruped|4|#3a2f4a,#6b5a7a,#c9f06a|heads:3,head:snake,fur,claws,tail:none,fangs
greater-deceiver quadruped|5|#2a1f3a,#5a3f6a,#ff7a3c|heads:3,head:snake,fur,claws,tail:none,fangs
deinonychus dinosaur|4.5|#7a6a3a,#3a4a2a,#e23c2a|dino:rex,feathers,claws,fangs,tail
pterodactyl =pteranodon*0.5
stegosaurus dinosaur|12|#5a7a45,#c9803a,#e2c04a|dino:ankylosaurus,spikes,plates,tail:spiked,heavy
normal-dog =mastiff
riding-dog =mastiff*1.2
doppleganger =doppelganger
swamp-dragon =black-dragon
desert-dragon =blue-dragon
plains-dragon =brass-dragon
forest-dragon =green-dragon
mountain-dragon =red-dragon
sea-dragon dragon|11|#1f7a8a,#a8e2d9,#f2c14e|wings:bat,scales,fangs,tail,frill,webbed
ice-dragon =white-dragon
cloud-dragon =silver-dragon
cold-elemental elemental|10|#a8d9f0,#e6f7ff,#4ab5e8|ice,frost,spikes,mist
lightning-elemental elemental|10|#f0e23c,#8ac9ff,#ffffff|lightning,glow,sparkle
metal-elemental elemental|10|#8a9099,#c9ced6,#ffb04a|metal,plates,spikes
wood-elemental tree|11|#6b4a2f,#8a6a45,#c9e26a|bark,big-fists,eyes:glow
asiatic-elephant =elephant*0.85
african-elephant =elephant
falcon =hawk
huge-barracuda aquatic|3|#7a9aa8,#dfe6e6,#1c2226|fish:piranha,long,fangs
giant-barracuda aquatic|5|#5a7a8a,#dfe6e6,#1c2226|fish:piranha,long,fangs
giant-bass aquatic|4|#5a7a3f,#e2e2c0,#1c2226|fish:piranha
giant-catfish aquatic|7|#5a4f3f,#c9b89a,#1c2226|fish:orca,big-mouth,slime
giant-piranha aquatic|3|#8a3a2a,#c9ced6,#f0e23c|fish:piranha,fangs
giant-fly insect|3|#2a3a2f,#5a7a5f,#c23b2e|insect:mosquito,wings:insect,flying,eyes:many
cyclops-giant giant|20|#c09a78,#6b4a2f,#e2c04a|eyes:one,loincloth,bare-chest,stocky|greatclub
mountain-giant giant|24|#8a7a6a,#5a5048,#c9a04a|hair,beard,rags,stocky,long-arms|greatclub
gnome humanoid|3.2|#d6a47a,#8a5a2f,#c23b2e|gnome,beard,hat:tall,leather|crossbow
amber-golem construct|7|#e2902a,#b5641a,#ffe08a|golem:clay,translucent,glow,claws
bone-golem construct|8|#e2d9c0,#9a8f74,#7ad0e8|bone,arms:4,spikes,glow|sword,sword
bronze-golem construct|14|#a8743a,#6b4622,#ff7a2a|golem:iron,metal,eyes:glow,big-fists,magma
wood-golem construct|4|#8a6238,#5a3f22,#c9e26a|golem:clay,bark,cracks
hangman-tree tree|22|#3f3528,#5a4a35,#c23b2e|bark,plant:vines,big-mouth,moss
normal-hawk =hawk
giant-hawk =hawk*3
hellhound =hell-hound
hyenodon =hyena*1.5
insect-swarm =swarm-of-insects
ironbane =rust-monster*0.7
jaguar quadruped|2.8|#d9a03a,#f5ead6,#1f1712|head:cat,fur,spots,claws,tail
black-jelly =black-pudding
glass-jelly =gelatinous-cube
gray-jelly =gray-ooze
green-jelly ooze|1.5|#5fae2f,#3a7a1c,#c9f06a|slime,dripping,translucent
ochre-jelly =ochre-jelly
giant-leech worm|3|#4a2a2f,#7a3a3f,#c23b2e|big-mouth,fangs,slime
leopard quadruped|2.6|#d9ab52,#f5ead6,#1f1712|head:cat,fur,spots,claws,tail
crystal-living-statue construct|6|#a8e2f0,#e6fbff,#ffffff|golem:stone,translucent,glow,sparkle
iron-living-statue construct|6|#5a6068,#3a3f45,#ff7a2a|golem:iron,metal
stone-living-statue construct|6|#8d8a83,#6b6862,#ff6a1a|golem:stone,cracks,magma
giant-draco-lizard quadruped|3|#6b7a3f,#a8b070,#e2a03c|head:lizard,scales,wings:bat,claws,tail,slim
giant-gecko quadruped|2.5|#4aa85f,#c9e6a8,#e23c2a|head:lizard,scales,spots,tail
giant-horned-chameleon quadruped|4|#5fb04a,#e2c04a,#c95ab0|head:lizard,scales,horns,frill,tail
giant-tuatara quadruped|4|#6b6a4a,#a8a078,#e2d9a8|head:lizard,scales,spikes,claws,tail,heavy
common-lizard-man =lizardfolk
subterranean-lizard-man humanoid|5.8|#8a8a9a,#c9c9d6,#f0a03c|lizardfolk,scales,tail,claws,hunched
mastodon =mammoth*0.9
mermaid =merfolk
mountain-lion quadruped|2.8|#b58a5a,#e6d2b0,#2a1b10|head:cat,fur,claws,tail
nixie humanoid|3|#7ac9b5,#3f8a7a,#f0e2a8|merfolk,webbed,hair,slim,leaf-armour|trident
giant-octopus =giant-octopus
ostrich avian|8|#2a2523,#e2d9c9,#d99a7a|head:goose,feathers,long-legs,long-neck
emu avian|6|#5a4632,#8a6f52,#3f5a7a|head:goose,feathers,long-legs,long-neck
parrot avian|1|#c9302a,#2a7ac9,#f2c14e|head:eagle,feathers,crest
pixie winged-humanoid|1.5|#e2c9a8,#6fae8a,#f0a8e2|wings:insect,sparkle,hair,leaf-armour,flying|dagger
normal-rat =swarm-of-rats
giant-rhagodessa spider|4|#c9a05a,#6b4a2a,#2a1a10|fur,fangs,pincers,stripes
black-rhino =rhinoceros
woolly-rhino =rhinoceros*1.3
normal-roc =roc*0.35
large-roc =roc*0.6
giant-roc =roc
rock-baboon quadruped|3.5|#8a7355,#c9b08a,#d95a5a|head:ape,shaggy,fangs,tail|club
rot-grub worm|0.4|#e6dcc0,#b5a88a,#8a2f2a|big-mouth,slime
sabre-tooth-cat =saber-toothed-tiger
flame-salamander =salamander
frost-salamander serpent|7|#a8d9f0,#e6f7ff,#4ab5e8|head:lizard,frost,legs:8,scales,claws,mist
lightning-salamander serpent|7|#4a5ac9,#f0e23c,#ffffff|head:lizard,lightning,glow,scales
sand-salamander serpent|7|#d9b87a,#a8834a,#f2e6c9|head:lizard,dust,scales
sea-serpent serpent|12|#1f6a7a,#8ad6c9,#f2c14e|head:dragon,scales,frill,long,fangs
bull-shark =reef-shark
great-white-shark =giant-shark
mako-shark =hunter-shark
common-giant-shrew quadruped|1.6|#6b5548,#a8917d,#2a1b10|head:rat,fur,fangs,tail:thin
venomous-giant-shrew quadruped|1.6|#4a3f5a,#8a7d9a,#9fe26a|head:rat,fur,fangs,tail:thin
giant-rattlesnake serpent|3|#a8834a,#5a3f22,#e2c04a|head:snake,scales,fangs,coiled,stripes
pit-viper-snake =venomous-snake
python =constrictor-snake
sea-snake serpent|2|#2a7a8a,#e2e23c,#1c2226|head:snake,scales,fangs,stripes
spitting-cobra serpent|2.5|#3a3a2a,#c9b05a,#9fe26a|head:snake,scales,frill,fangs,coiled
spectre =specter
giant-black-widow-spider spider|4|#17141a,#2a2430,#e21f2a|fangs,eyes:many,long-legs
giant-crab-spider spider|3|#e2d9a8,#c99ab0,#5a4a2a|fangs,eyes:many
giant-tarantula-spider spider|5|#4a2f22,#8a5a3a,#c23b2e|fur,fangs,eyes:many,heavy
giant-male-squid tentacled|9|#c95a5a,#f0b5a8,#f0e23c|tentacled:squid,slime
giant-female-squid tentacled|12|#a83a4a,#e2a09a,#f0e23c|tentacled:squid,slime
strangle-vine plant|5|#3f5a2a,#6f8a45,#a8c93c|plant:vines,leaves
tentacle-worm worm|5|#c9c29a,#8a8a6a,#7aa85a|tentacles,insect:centipede,big-mouth,slime
titanothere hoofed|8|#6b5a4a,#a8917d,#e2d9c0|head:bull,horns,hooves,heavy
trollwife giant|9.5|#4f7a4a,#2f4a35,#f2c14e|troll,long-arms,claws,hair,rags,hunched
infant-trollkin humanoid|3|#6a9a5a,#3f5a3a,#f2c14e|troll,claws,long-arms,big-ears
juvenile-trollkin humanoid|5|#5a8a4f,#3f5a3a,#f2c14e|troll,claws,long-arms
adolescent-trollkin giant|7.5|#557f4a,#3a5535,#f2c14e|troll,claws,long-arms,hunched
box-turtle quadruped|0.5|#5a6b3a,#c9a03c,#2a2a1a|head:turtle,shell,tiny-legs
snapping-turtle quadruped|1|#4a4a3a,#7a7a5a,#e2c04a|head:turtle,shell,spikes,claws
alicorn =unicorn
urgoblin humanoid|6.2|#7a8a3a,#5a2f2a,#e2c04a|hobgoblin,plate-armour,fangs|sword,shield
vampire =vampire-vampire
giant-water-termite insect|2.5|#b59a6a,#6b5a3a,#8ad6c9|insect:beetle,pincers,flippers
weasel =giant-weasel*1.6
narwhal-whale aquatic|9|#8a9aa8,#dfe6e6,#f2ead6|fish:orca,unicorn-horn,flippers
sperm-whale aquatic|24|#4a5058,#7a828a,#1c2226|fish:orca,heavy,flippers
normal-wolf =wolf
yellow-mold plant|1|#e2c92a,#a88f1a,#fff08a|plant:mushroom,glow
zombraire =zombie|staff
skeletaire =skeleton|staff
well-toad =giant-toad
bandit-captain =bandit-captain
bandit =bandit
kobold =kobold`;

export const OWN_LOOKS: Record<string, string> = Object.fromEntries(
  LINES.trim().split('\n').map((line) => [line.slice(0, line.indexOf(' ')), line.slice(line.indexOf(' ') + 1)]),
);

export const CATEGORIES: Record<string, string> = {
  Dragon: 'swamp-dragon desert-dragon plains-dragon forest-dragon mountain-dragon sea-dragon ice-dragon cloud-dragon dragon-turtle wyvern hydra',
  Undead: 'ghost ghoul ghast mummy shadow skeleton spectre vampire wight wraith zombie zombraire skeletaire',
  Folk: 'barkling bugbear caveman centaur dryad gnoll gnome goblin hobgoblin kobold common-lizard-man subterranean-lizard-man mermaid nixie orc pixie sprite urgoblin bandit bandit-captain harpy medusa minotaur doppleganger',
  Giant: 'cloud-giant cyclops-giant fire-giant frost-giant hill-giant mountain-giant stone-giant storm-giant ogre troll trollwife infant-trollkin juvenile-trollkin adolescent-trollkin',
  Construct: 'amber-golem bone-golem bronze-golem clay-golem flesh-golem iron-golem stone-golem wood-golem crystal-living-statue iron-living-statue stone-living-statue gargoyle',
  Elemental: 'djinni efreeti invisible-stalker flame-salamander frost-salamander lightning-salamander sand-salamander',
  Growth: 'black-jelly glass-jelly gray-jelly green-jelly ochre-jelly blood-rose hangman-tree shrieker strangle-vine yellow-mold treant',
  Shapeshifter: 'werebear wereboar wererat weretiger werewolf',
  Monster: 'common-basilisk greater-basilisk blink-dog chimera cockatrice common-deceiver greater-deceiver gorgon griffon hellhound hippogriff ironbane manticore owlbear pegasus purple-worm rust-monster stirge tentacle-worm unicorn alicorn giant-caecilia sea-serpent',
};

export const SQUARES: Record<number, string> = {
  2: 'antelope common-basilisk black-bear cave-bear grizzly-bear polar-bear cattle aurochs bison centaur chimera giant-crab normal-crocodile large-crocodile djinni efreeti plains-dragon ice-dragon swamp-dragon giant-eagle lesser-air-elemental lesser-cold-elemental lesser-earth-elemental lesser-fire-elemental lesser-lightning-elemental lesser-metal-elemental lesser-water-elemental lesser-wood-elemental common-air-elemental common-cold-elemental common-earth-elemental common-fire-elemental common-lightning-elemental common-metal-elemental common-water-elemental common-wood-elemental hill-giant ogre troll trollwife adolescent-trollkin amber-golem bone-golem clay-golem flesh-golem iron-golem stone-golem gorgon griffon hippogriff hellhound lion tiger manticore minotaur owlbear pegasus unicorn alicorn rust-monster giant-octopus black-jelly glass-jelly ochre-jelly giant-leech giant-draco-lizard giant-horned-chameleon giant-tuatara giant-rhagodessa black-rhino sabre-tooth-cat python giant-scorpion giant-tarantula-spider giant-black-widow-spider giant-caecilia ostrich weasel wyvern giant-catfish giant-barracuda huge-barracuda mako-shark normal-roc dire-wolf cheetah jaguar leopard mountain-lion giant-ant giant-tiger-beetle well-toad flame-salamander lightning-salamander sand-salamander bull-shark tentacle-worm pteranodon',
  3: 'greater-basilisk giant-crocodile stegosaurus triceratops tyrannosaurus-rex desert-dragon forest-dragon mountain-dragon sea-dragon cloud-dragon greater-air-elemental greater-cold-elemental greater-earth-elemental greater-fire-elemental greater-lightning-elemental greater-metal-elemental greater-water-elemental greater-wood-elemental asiatic-elephant african-elephant cloud-giant cyclops-giant fire-giant frost-giant mountain-giant stone-giant storm-giant bronze-golem hydra mammoth mastodon titanothere woolly-rhino treant hangman-tree frost-salamander sea-serpent great-white-shark giant-male-squid giant-female-squid killer-whale narwhal-whale large-roc',
  4: 'dragon-turtle purple-worm giant-roc sperm-whale',
};
