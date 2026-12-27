# Words the creature builder understands

For `ModelHint` in `src/rules/types.ts`. The builder reads `archetype`, `colors`, `features`, `held`, `heightFeet`.
A word it doesn't know is ignored, so extra words never break anything. `word:variant` picks a variant.
Say what makes the creature recognisable; 4 to 8 words are plenty. Colours matter most, so please take care with them:
`primary` = body, `secondary` = belly, mane, cloth or second colour, `accent` = eyes, glow, horns or trim.

`heightFeet` = the real height (for long animals: height at the shoulder or raised head). Length follows from the archetype.

## Works on every archetype

- Surface: `fur` `shaggy` `scales` `feathers` `plates` `shell` `spikes` `quills` `bark` `leaves` `moss` `mushrooms` `crystals` `stone` `metal` `bone` `cloth` `slime` `straw` `wax`
- Pattern: `stripes` `spots` `patches` `two-tone` `stitches` `rotting` `bones-showing` `runes` `cracks` (add `glow` to make runes, cracks and eyes shine)
- Effects: `glow` `flames` `smoke` `frost` `lightning` `embers` `dust` `translucent` `shadow` `sparkle` `flies` `dripping` `mist`
- Head: `head:<animal>` with wolf bear cat lion boar rat rabbit fox hyena horse goat bull deer elephant ape bat lizard crocodile snake dragon turtle frog fish shark bird eagle owl vulture goose human skull insect moth octopus lamprey pumpkin dragon-helmet none
- Number of heads: `heads:2` ... `heads:7`; mixed ones as `heads:lion,goat,dragon`
- On the head: `horns` `horns:ram` `horns:bull` `horns:long` `horns:crown` `unicorn-horn` `antlers` `tusks` `mane` `crest` `frill` `big-ears` `trunk` `beard` `hair` `crown` `hood` `hat:tall` `hat:wide` `hat:pirate` `cap:red` `helmet` `helmet:horned` `mask` `halo`
- Eyes and mouth: `eyes:glow` `eyes:one` `eyes:many` `eyes:stalks` `eyes:none` `fangs` `big-mouth` `many-mouths`
- Limbs: `claws` `talons` `hooves` `pincers` `webbed` `big-fists` `long-arms` `arms:4` `arms:6` `legs:6` `legs:8` `two-legs` `flippers` `tentacles` `tentacles:face`
- Wings: `wings:feather` `wings:bat` `wings:insect` `wings:moth` `wings:fire` `wings:4` (four of them)
- Tail: `tail` `tail:bushy` `tail:thin` `tail:lion` `tail:stinger` `tail:spiked` `tail:club` `tail:fish` `tail:snake` `tail:two` `tail:hand` `tail:blade` `tail:none`
- Build: `slim` `stocky` `heavy` `long` `gaunt` `bloated` `hunched` `tiny-legs` `long-neck` `long-legs`
- Pose: `flying` `floating` `coiled` `rearing` `crouched` `mounted:horse` `mounted:skeletal-horse` `mounted:eel` `mounted:mortar`

## People (`humanoid`, `skeleton`, `ghost`, `giant`, `winged-humanoid`, `centaur`, serpents and spiders with `torso:human`)

- Folk: `goblin` `hobgoblin` `bugbear` `orc` `ogre` `troll` `kobold` `gnoll` `lizardfolk` `merfolk` `dwarf` `elf` `gnome` `halfling` `child` `elder`
- Clothes: `robe` `dress` `cloak` `leather` `chainmail` `plate-armour` `leaf-armour` `scrap-armour` `rags` `loincloth` `apron` `finery` `sash` `bandages` `bare-chest` `tattoos` `jewellery` `skull-belt`
- `held`: sword greatsword scimitar dagger daggers axe greataxe club greatclub mace hammer maul spear trident halberd scythe whip chain bow longbow crossbow javelin staff wand orb book lantern banner shield tower-shield flail sickle cleaver razor candle instrument severed-head net rock

## Extras per archetype

- `serpent`, `spider`, `centaur`: `torso:human` puts a person's upper body on it. `centaur` also takes `body:lion` and `body:deer`.
- `insect`: `insect:beetle` `insect:wasp` `insect:mosquito` `insect:moth` `insect:mantis` `insect:centipede` `insect:ant` `insect:fly`
- `spider`: `spider:scorpion`. `crab`: `crab:lobster`.
- `aquatic`: `fish:shark` `fish:whale` `fish:orca` `fish:eel` `fish:seahorse` `fish:ray` `fish:piranha` `fish:angler` `fish:plesiosaur`
- `tentacled`: `tentacled:octopus` `tentacled:kraken` `tentacled:jellyfish` `tentacled:roper` `tentacled:otyugh` `tentacled:grick` `tentacled:squid`
- `dinosaur`: `dino:rex` `dino:triceratops` `dino:ankylosaurus` `dino:raptor` `dino:kaiju`
- `plant`: `plant:shrub` `plant:mound` `plant:mushroom` `plant:tumbleweed` `plant:flower` `plant:vines`
- `elemental`: `fire` `water` `earth` `air` `ice` `magma` `lightning` `chaos` `steam`
- `construct`: `golem:stone` `golem:clay` `golem:iron` `golem:flesh` `golem:wax` `golem:wood` `clockwork` `empty-armour` `boxy` `legs:12`
- `orb`: `orb:eye` `orb:skull` `orb:wisp` `orb:pumpkin` `orb:clockwork` `orb:mouth` `orb:angel`
- `swarm`: `swarm:rats` `swarm:bats` `swarm:birds` `swarm:insects` `swarm:beetles` `swarm:spiders` `swarm:snakes` `swarm:fish` `swarm:eels` `swarm:hands` `swarm:wisps` `swarm:wasps` `swarm:hounds` `swarm:tumbleweeds` `swarm:people` `swarm:skeletons` `swarm:zombies` `swarm:ghosts` `swarm:goblins` `swarm:wyrmlings` `swarm:vermin`
- `object`: `object:sword` `object:rug` `object:armour` `object:chest` `object:hut` `object:book` `object:statue` `object:wagon`
- `cube`: `cube:gel` `cube:stone`
