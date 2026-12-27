/** Plain names for the parts of a figure. What is missing here is written the way its id is. */
const WORDS: Record<string, Record<string, string>> = {
  hair: {
    bald: 'No hair', swept: 'Swept back', afro: 'Round curls', bob: 'Bob', topknot: 'Top knot', twintails: 'Two tails', undercut: 'Undercut', dreads: 'Locs', tonsure: 'Monk’s ring',
    flame: 'Flames', cloud: 'Cloud', water: 'Water', leaves: 'Leaves', crystals: 'Crystals', crest: 'Crest', braids: 'Two braids', braid: 'One braid',
  },
  beard: { none: 'No beard', mutton: 'Side whiskers', wizard: 'Wizard', forked: 'Forked', stubble: 'Stubble' },
  ears: { none: 'None', 'big-round': 'Big and round', huge: 'Very big' },
  horns: { none: 'No horns', 'twin-front': 'Two in front', nubs: 'Small', unicorn: 'One horn', crown: 'Crown' },
  teeth: { none: 'Hidden', 'big-tusks': 'Big tusks' },
  tail: { none: 'No tail', devil: 'Pointed', short: 'Short' },
  wings: { none: 'No wings', bat: 'Leathery', feathered: 'Feathers', insect: 'Clear', butterfly: 'Butterfly' },
  legs: { human: 'Feet', bird: 'Bird feet', machine: 'Machine' },
  pattern: { none: 'Plain', belly: 'Light belly', socks: 'Dark hands and feet', mask: 'Mask', runes: 'Glowing runes', cracks: 'Glowing cracks' },
  eyes: { button: 'Button', soft: 'Soft', oval: 'Oval' },
  pupils: { none: 'None', slit: 'Slits' },
  mouth: { neutral: 'Calm', cat: 'Cat', open: 'Open', grin: 'Grin' },
  brows: { none: 'None' },
  paint: { none: 'None', half: 'Half the face', claw: 'Claw marks', chin: 'Chin line', tears: 'Tears' },
  scar: { none: 'None', eye: 'Across an eye', cheek: 'Cheek', nose: 'Nose', lip: 'Lip', cross: 'Cross' },
  style: { none: 'Only underclothes', wraps: 'Wraps', noble: 'Fine clothes', chain: 'Chain mail', scale: 'Scale mail', plate: 'Full plate', gambeson: 'Padded coat', furs: 'Furs', apron: 'Apron', vest: 'Vest' },
  sleeves: { none: 'None' },
  bottoms: { none: 'Bare legs' },
  boots: { none: 'Barefoot', plate: 'Plate', tall: 'Tall boots' },
  gloves: { none: 'Bare hands' },
  shoulders: { none: 'None', plate: 'Plate', spiked: 'Spikes' },
  cape: { none: 'None', half: 'Over one shoulder', leaf: 'Leaves', fur: 'Fur', tattered: 'Torn' },
  hat: { none: 'Nothing', 'pointed-cap': 'Pointed cap', 'winged-helm': 'Winged helmet', 'horned-helm': 'Horned helmet', 'great-helm': 'Great helmet', helm: 'Helmet', wizard: 'Wizard’s hat', witch: 'Witch’s hat', straw: 'Straw hat', laurel: 'Laurel wreath', 'feather-cap': 'Cap with a feather' },
  held: {
    none: 'Empty hand', 'wizard-staff': 'Wizard’s staff', 'druid-staff': 'Druid’s staff', 'holy-staff': 'Holy staff', hammer: 'Hammer', maul: 'Great hammer', flame: 'Fire in hand', frost: 'Frost in hand', spark: 'Sparks in hand',
    claws: 'Claws', shortsword: 'Short sword', greatsword: 'Greatsword', greataxe: 'Greataxe',
  },
  back: { none: 'Nothing', shield: 'Shield', bedroll: 'Bedroll', staff: 'Staff' },
  pose: { ready: 'Ready to fight', archer: 'Drawing a bow', crossed: 'Arms crossed', raised: 'Weapon raised', wave: 'Waving', performing: 'Playing', guard: 'On guard' },
  shape: { shade: 'Shadow', frog: 'Frog', ape: 'Ape' },
  bits: { 'nose-ring': 'Nose ring', gems: 'Gems', 'third-horn': 'Third horn', halo: 'Halo', gears: 'Gears', chimney: 'Chimney' },
};

export function lookWord(group: string, value: string): string {
  const known = WORDS[group]?.[value];
  if (known) return known;
  const words = value.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
