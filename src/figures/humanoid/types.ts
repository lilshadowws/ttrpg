/**
 * How a character looks. Plain JSON, stored in `character.appearance.params`, safe to save and send.
 * Every field has a fallback, so old saves keep working when new fields are added.
 */
export interface HumanoidLook {
  v: 1;
  /** Which people this is, such as 'elf' or 'katari'. Decides what the creator offers. */
  species: string;
  /** Makes strands, spots and cracks differ between two characters with the same settings. */
  seed: number;
  heightCm: number;
  body: BodyLook;
  skin: SkinLook;
  head: HeadLook;
  face: FaceLook;
  hair: HairLook;
  extras: ExtrasLook;
  outfit: OutfitLook;
  gear: GearLook;
  pose: PoseId;
}

/** Sliders run from -1 to 1 with 0 as the people's usual shape, unless noted. */
export interface BodyLook {
  build: number;
  /** 0 to 1. */
  muscle: number;
  shoulders: number;
  hips: number;
  /** 0 to 1. */
  chest: number;
  /** 0 to 1. */
  belly: number;
  headSize: number;
  legs: number;
  arms: number;
  hands: number;
  feet: number;
  neck: number;
}

export type SkinTexture =
  'skin' | 'scales' | 'fur' | 'feathers' | 'stone' | 'bark' | 'metal' | 'wood' | 'slime';
export type SkinPattern =
  | 'none'
  | 'belly'
  | 'stripes'
  | 'spots'
  | 'patches'
  | 'socks'
  | 'mask'
  | 'cracks'
  | 'runes'
  | 'speckles'
  | 'plates';

export interface SkinLook {
  color: string;
  /** Belly, stripes, markings. */
  second: string;
  texture: SkinTexture;
  pattern: SkinPattern;
  /** 0 to 1: how much the markings glow. */
  glow: number;
}

export type HeadShape =
  | 'human'
  | 'cat'
  | 'dragon'
  | 'lizard'
  | 'frog'
  | 'turtle'
  | 'ape'
  | 'cow'
  | 'wolf'
  | 'rat'
  | 'penguin'
  | 'duck'
  | 'owl'
  | 'machine'
  | 'mushroom'
  | 'shade'
  | 'skull'
  | 'insect';
export type EarShape =
  | 'none'
  | 'round'
  | 'big-round'
  | 'pointed'
  | 'long'
  | 'huge'
  | 'cat'
  | 'goat'
  | 'cow'
  | 'fin'
  | 'wolf'
  | 'mouse';
export type HornShape =
  | 'none'
  | 'curled'
  | 'ram'
  | 'swept'
  | 'straight'
  | 'bull'
  | 'goat'
  | 'antlers'
  | 'unicorn'
  | 'twin-front'
  | 'nubs'
  | 'crown'
  | 'crystal';
export type TeethShape = 'none' | 'fangs' | 'tusks' | 'big-tusks';

export interface HeadLook {
  shape: HeadShape;
  /** Width of the jaw. */
  jaw: number;
  chin: number;
  cheeks: number;
  brow: number;
  nose: number;
  /** Length of the snout, muzzle or beak. */
  snout: number;
  ears: EarShape;
  earSize: number;
  horns: HornShape;
  hornSize: number;
  hornColor: string;
  teeth: TeethShape;
}

export type EyeShape =
  'round' | 'almond' | 'soft' | 'narrow' | 'sleepy' | 'fierce' | 'oval' | 'button';
export type PupilShape = 'round' | 'slit' | 'square' | 'star' | 'none';
export type MouthShape = 'smile' | 'neutral' | 'smirk' | 'grin' | 'frown' | 'cat' | 'open';
export type BrowShape = 'soft' | 'straight' | 'arched' | 'thick' | 'angry' | 'thin' | 'none';
export type PaintShape =
  'none' | 'band' | 'stripes' | 'half' | 'tears' | 'dots' | 'claw' | 'swirl' | 'chin' | 'crescent';
export type ScarShape = 'none' | 'eye' | 'cheek' | 'nose' | 'lip' | 'cross';

export interface FaceLook {
  eyes: EyeShape;
  eyeSize: number;
  eyeColor: string;
  /** Empty means the same as `eyeColor`. */
  eyeColor2: string;
  /** White of the eye. Dark for some peoples. */
  eyeWhite: string;
  pupils: PupilShape;
  /** One, two or three eyes. */
  eyeCount: 1 | 2 | 3;
  eyeGlow: number;
  lashes: boolean;
  brows: BrowShape;
  mouth: MouthShape;
  lips: string;
  /** 0 to 1. */
  blush: number;
  freckles: boolean;
  /** 0 to 1: lines of age. */
  age: number;
  paint: PaintShape;
  paintColor: string;
  scar: ScarShape;
}

export type HairStyle =
  | 'bald'
  | 'short'
  | 'messy'
  | 'swept'
  | 'curly'
  | 'afro'
  | 'bob'
  | 'long'
  | 'wavy'
  | 'ponytail'
  | 'topknot'
  | 'bun'
  | 'braids'
  | 'braid'
  | 'twintails'
  | 'mohawk'
  | 'undercut'
  | 'dreads'
  | 'spiky'
  | 'tonsure'
  | 'flame'
  | 'cloud'
  | 'water'
  | 'leaves'
  | 'crystals'
  | 'mane'
  | 'crest';
export type BeardStyle =
  | 'none'
  | 'stubble'
  | 'moustache'
  | 'goatee'
  | 'short'
  | 'full'
  | 'long'
  | 'braided'
  | 'forked'
  | 'mutton'
  | 'wizard';

export interface HairLook {
  style: HairStyle;
  color: string;
  /** Colour of the tips. Empty means the same. */
  tips: string;
  beard: BeardStyle;
  /** Empty means the same as the hair. */
  beardColor: string;
}

export type TailShape =
  | 'none'
  | 'devil'
  | 'dragon'
  | 'short'
  | 'cat'
  | 'fluffy'
  | 'monkey'
  | 'goat'
  | 'cow'
  | 'lizard'
  | 'rat'
  | 'bird'
  | 'fish';
export type WingShape = 'none' | 'feathered' | 'bat' | 'insect' | 'butterfly';
export type LegShape = 'human' | 'hooves' | 'paws' | 'claws' | 'frog' | 'bird' | 'machine';

export interface ExtrasLook {
  tail: TailShape;
  tailSize: number;
  wings: WingShape;
  wingSize: number;
  wingColor: string;
  legs: LegShape;
  shell: boolean;
  shellColor: string;
  /** Small things on the head or body, any number of them. */
  bits: ExtraBit[];
}
export type ExtraBit =
  | 'halo'
  | 'antennae'
  | 'whiskers'
  | 'gems'
  | 'earrings'
  | 'nose-ring'
  | 'mushrooms'
  | 'leaves'
  | 'flowers'
  | 'crystals'
  | 'fins'
  | 'spines'
  | 'third-horn'
  | 'gears'
  | 'chimney'
  | 'moss'
  | 'sparks';

export type OutfitStyle =
  | 'none'
  | 'tunic'
  | 'robe'
  | 'dress'
  | 'leathers'
  | 'gambeson'
  | 'chain'
  | 'scale'
  | 'plate'
  | 'half-plate'
  | 'furs'
  | 'coat'
  | 'wraps'
  | 'vest'
  | 'noble'
  | 'apron';
export type CapeStyle = 'none' | 'short' | 'long' | 'tattered' | 'fur' | 'half' | 'scarf' | 'leaf';
export type HatStyle =
  | 'none'
  | 'hood'
  | 'wizard'
  | 'witch'
  | 'pointed-cap'
  | 'crown'
  | 'circlet'
  | 'headband'
  | 'bandana'
  | 'cap'
  | 'feather-cap'
  | 'tricorn'
  | 'straw'
  | 'helm'
  | 'winged-helm'
  | 'horned-helm'
  | 'great-helm'
  | 'laurel'
  | 'goggles'
  | 'turban';
export type ShoulderStyle = 'none' | 'leather' | 'plate' | 'fur' | 'spiked';

export interface OutfitLook {
  style: OutfitStyle;
  primary: string;
  second: string;
  /** Belts, boots and straps. */
  leather: string;
  metal: string;
  sleeves: 'none' | 'short' | 'long' | 'wide';
  bottoms: 'none' | 'trousers' | 'shorts' | 'skirt' | 'kilt';
  boots: 'none' | 'shoes' | 'boots' | 'tall' | 'sandals' | 'plate';
  gloves: 'none' | 'gloves' | 'bracers' | 'gauntlets' | 'wraps';
  shoulders: ShoulderStyle;
  cape: CapeStyle;
  capeColor: string;
  hat: HatStyle;
  hatColor: string;
  belt: boolean;
}

export type HeldItem =
  | 'none'
  | 'sword'
  | 'shortsword'
  | 'greatsword'
  | 'rapier'
  | 'scimitar'
  | 'katana'
  | 'dagger'
  | 'axe'
  | 'greataxe'
  | 'mace'
  | 'hammer'
  | 'maul'
  | 'flail'
  | 'spear'
  | 'halberd'
  | 'trident'
  | 'scythe'
  | 'club'
  | 'quarterstaff'
  | 'wizard-staff'
  | 'druid-staff'
  | 'holy-staff'
  | 'wand'
  | 'bow'
  | 'crossbow'
  | 'slingshot'
  | 'boomerang'
  | 'round-shield'
  | 'kite-shield'
  | 'tower-shield'
  | 'buckler'
  | 'book'
  | 'orb'
  | 'lute'
  | 'horn'
  | 'torch'
  | 'lantern'
  | 'potion'
  | 'mug'
  | 'flame'
  | 'frost'
  | 'spark'
  | 'claws'
  | 'wrench'
  | 'fan'
  | 'banner';
export type BackItem =
  'none' | 'quiver' | 'backpack' | 'sword' | 'greatsword' | 'shield' | 'lute' | 'staff' | 'bedroll';

export interface GearLook {
  /** In the right hand. */
  main: HeldItem;
  /** In the left hand. */
  off: HeldItem;
  back: BackItem;
  /** Colour of blades' glow, crystals and magic. */
  magic: string;
  /** 0 to 1: how much the weapon glows. */
  enchanted: number;
  hip: boolean;
}

export type PoseId =
  | 'relaxed'
  | 'heroic'
  | 'ready'
  | 'guard'
  | 'casting'
  | 'raised'
  | 'thinking'
  | 'sneaking'
  | 'archer'
  | 'crossed'
  | 'wave'
  | 'performing';
