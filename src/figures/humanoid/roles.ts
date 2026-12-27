import { seeded } from '@/core/random';
import { type LookPatch, patchLook } from './species';
import type { HeldItem, HumanoidLook, OutfitStyle } from './types';

/** Clothes, weapon and stance for what somebody does. Colours stay as they were unless given. */
export type RolePatch = Pick<LookPatch, 'outfit' | 'gear' | 'pose' | 'body' | 'face' | 'hair'>;

export const ROLES = {
  warrior: {
    outfit: { style: 'chain', shoulders: 'plate', gloves: 'bracers', boots: 'tall' },
    gear: { main: 'sword', off: 'kite-shield' },
    pose: 'heroic',
  },
  berserker: {
    outfit: { style: 'furs', shoulders: 'fur', gloves: 'wraps', boots: 'tall', sleeves: 'none' },
    gear: { main: 'greataxe' },
    pose: 'ready',
  },
  bard: {
    outfit: { style: 'noble', hat: 'feather-cap', cape: 'half', boots: 'tall' },
    gear: { main: 'lute' },
    pose: 'performing',
  },
  cleric: {
    outfit: { style: 'half-plate', shoulders: 'plate', gloves: 'bracers', cape: 'short' },
    gear: { main: 'mace', off: 'round-shield' },
    pose: 'guard',
  },
  priest: {
    outfit: { style: 'robe', sleeves: 'wide', cape: 'short', hat: 'circlet' },
    gear: { main: 'holy-staff' },
    pose: 'relaxed',
  },
  druid: {
    outfit: { style: 'leathers', cape: 'leaf', hat: 'laurel', gloves: 'wraps', bottoms: 'kilt' },
    gear: { main: 'druid-staff' },
    pose: 'raised',
  },
  monk: {
    outfit: { style: 'wraps', sleeves: 'short', gloves: 'wraps', boots: 'sandals', hat: 'none' },
    gear: { main: 'none', off: 'none' },
    pose: 'guard',
  },
  brawler: {
    outfit: { style: 'vest', sleeves: 'none', gloves: 'wraps', boots: 'boots', hat: 'headband' },
    gear: { main: 'none', off: 'none' },
    pose: 'guard',
  },
  paladin: {
    outfit: {
      style: 'plate',
      shoulders: 'plate',
      gloves: 'gauntlets',
      boots: 'plate',
      cape: 'long',
    },
    gear: { main: 'sword', off: 'kite-shield', enchanted: 0.4 },
    pose: 'heroic',
  },
  seraph: {
    outfit: { style: 'half-plate', shoulders: 'plate', gloves: 'bracers', hat: 'winged-helm' },
    gear: { main: 'hammer', off: 'round-shield', enchanted: 0.6, magic: '#ffd76a' },
    pose: 'raised',
  },
  guardian: {
    outfit: { style: 'plate', shoulders: 'spiked', gloves: 'gauntlets', boots: 'plate' },
    gear: { main: 'axe', off: 'tower-shield' },
    pose: 'guard',
  },
  ranger: {
    outfit: { style: 'leathers', cape: 'long', hat: 'hood', gloves: 'bracers', boots: 'tall' },
    gear: { main: 'bow', back: 'quiver' },
    pose: 'archer',
  },
  rogue: {
    outfit: { style: 'leathers', cape: 'short', hat: 'hood', gloves: 'gloves', boots: 'tall' },
    gear: { main: 'dagger', off: 'dagger' },
    pose: 'sneaking',
  },
  assassin: {
    outfit: { style: 'coat', cape: 'scarf', hat: 'hood', gloves: 'bracers', boots: 'tall' },
    gear: { main: 'katana', off: 'dagger' },
    pose: 'sneaking',
  },
  duelist: {
    outfit: { style: 'coat', hat: 'feather-cap', gloves: 'gloves', boots: 'tall', cape: 'half' },
    gear: { main: 'rapier', off: 'buckler' },
    pose: 'ready',
  },
  sorcerer: {
    outfit: { style: 'coat', sleeves: 'wide', cape: 'short', hat: 'circlet', boots: 'tall' },
    gear: { main: 'flame', off: 'none', magic: '#ff8a3a' },
    pose: 'casting',
  },
  warlock: {
    outfit: { style: 'coat', cape: 'tattered', hat: 'none', gloves: 'gloves', boots: 'tall' },
    gear: { main: 'wand', off: 'book', magic: '#b06aff', enchanted: 0.6 },
    pose: 'casting',
  },
  wizard: {
    outfit: { style: 'robe', sleeves: 'wide', hat: 'wizard' },
    gear: { main: 'wizard-staff', off: 'book' },
    pose: 'thinking',
  },
  witch: {
    outfit: { style: 'dress', sleeves: 'wide', hat: 'witch', cape: 'short' },
    gear: { main: 'orb', off: 'potion', magic: '#7ae06a' },
    pose: 'casting',
  },
  necromancer: {
    outfit: { style: 'robe', sleeves: 'wide', hat: 'hood', cape: 'tattered' },
    gear: { main: 'scythe', magic: '#6affc0', enchanted: 0.7 },
    pose: 'raised',
  },
  engineer: {
    outfit: { style: 'apron', hat: 'goggles', gloves: 'gloves', sleeves: 'short' },
    gear: { main: 'wrench', off: 'none', back: 'backpack' },
    pose: 'heroic',
  },
  pirate: {
    outfit: { style: 'coat', hat: 'tricorn', boots: 'tall' },
    gear: { main: 'scimitar' },
    pose: 'heroic',
  },
  knight: {
    outfit: {
      style: 'plate',
      shoulders: 'plate',
      gloves: 'gauntlets',
      boots: 'plate',
      cape: 'long',
    },
    gear: { main: 'greatsword' },
    pose: 'ready',
  },
  soldier: {
    outfit: { style: 'chain', hat: 'helm', gloves: 'bracers', boots: 'boots' },
    gear: { main: 'spear', off: 'round-shield' },
    pose: 'guard',
  },
  traveller: {
    outfit: { style: 'tunic', cape: 'long', boots: 'tall' },
    gear: { main: 'quarterstaff', back: 'backpack' },
    pose: 'relaxed',
  },
} satisfies Record<string, RolePatch>;

export type RoleId = keyof typeof ROLES;

const WORDS: [RegExp, RoleId][] = [
  [/barbar|berserk|savage|juggernaut/, 'berserker'],
  [/necro|death|lich/, 'necromancer'],
  [/\bbard|troubad|minstrel|singer|wordsmith|poet|music/, 'bard'],
  [/seraph|angel/, 'seraph'],
  [/paladin|templar|holy knight/, 'paladin'],
  [/priest|acolyte|healer|herbalist/, 'priest'],
  [/cleric|crusader/, 'cleric'],
  [/druid|shaman|wild/, 'druid'],
  [/monk|martial/, 'monk'],
  [/brawl|boxer|wrestler|fist/, 'brawler'],
  [/guardian|warden|defender|shield/, 'guardian'],
  [/ranger|hunter|archer|scout|bow|trapper/, 'ranger'],
  [/assassin|ninja|executioner/, 'assassin'],
  [/rogue|thief|burglar|cutpurse|specialist|smuggler/, 'rogue'],
  [/pirate|sailor|corsair/, 'pirate'],
  [/duel|swash|fencer/, 'duelist'],
  [/warlock|occult|pact/, 'warlock'],
  [/sorcer|elemental/, 'sorcerer'],
  [/witch|hexer|alchem/, 'witch'],
  [/wizard|mage|magic|scholar|sage|arcan/, 'wizard'],
  [/artific|engineer|inventor|tinker|smith/, 'engineer'],
  [/knight|samurai|cavalier/, 'knight'],
  [/fighter|warrior|soldier|veteran|sword|mercenary/, 'warrior'],
  [/wander|pilgrim|traveller|explorer|noble|outcast/, 'traveller'],
];

/** Guesses what somebody does from the name of a class or from the player's own words. */
export function roleFor(text: string | undefined): RoleId | undefined {
  const t = (text ?? '').toLowerCase();
  if (!t) return undefined;
  if (t in ROLES) return t as RoleId;
  return WORDS.find(([re]) => re.test(t))?.[1];
}

/** Dresses a look for a role and keeps body, face and colours. Paws, hooves and wings stay as they are. */
export function dressAs(look: HumanoidLook, role: RoleId, more?: LookPatch): HumanoidLook {
  const r: RolePatch = ROLES[role];
  const plain: LookPatch = {
    outfit: {
      style: 'tunic',
      sleeves: 'long',
      bottoms: 'trousers',
      gloves: 'none',
      shoulders: 'none',
      cape: 'none',
      hat: 'none',
      belt: true,
      ...(look.outfit.boots === 'none' ? {} : { boots: 'boots' as const }),
    },
    gear: { main: 'none', off: 'none', back: 'none', enchanted: 0 },
  };
  const clothes = { ...r.outfit };
  // Peoples who go barefoot keep doing so.
  if (look.outfit.boots === 'none') delete clothes.boots;
  const horned = look.head.horns !== 'none' || look.head.shape === 'mushroom';
  if (horned && clothes.hat && !['circlet', 'laurel', 'goggles', 'headband'].includes(clothes.hat))
    clothes.hat = 'none';
  return patchLook(look, plain, { ...r, outfit: clothes }, more);
}

const CLOTHES: Partial<Record<RoleId, [string, string][]>> = {
  wizard: [
    ['#2f3f7f', '#d9b64a'],
    ['#5a2f7a', '#c8d0e8'],
    ['#7a2430', '#e0c070'],
  ],
  druid: [
    ['#5a7a3a', '#c8a060'],
    ['#6a5a2f', '#a0c070'],
  ],
  rogue: [
    ['#33363f', '#8a2f38'],
    ['#3a3040', '#6f8f8a'],
  ],
  assassin: [
    ['#24262e', '#a02f38'],
    ['#2a2f40', '#c0c4d0'],
  ],
  necromancer: [['#26222e', '#5a8a78']],
  warlock: [
    ['#3a2450', '#b0904a'],
    ['#4a1f2f', '#8a7ac0'],
  ],
  witch: [
    ['#2c2438', '#7ab05a'],
    ['#4a2a4f', '#d08a3a'],
  ],
  paladin: [
    ['#e4dcc8', '#b8892f'],
    ['#2f4f8f', '#e0c050'],
  ],
  seraph: [['#f0e8d8', '#d0a040']],
  priest: [
    ['#efe6d2', '#b8892f'],
    ['#7a8ab0', '#f0e8d0'],
  ],
  sorcerer: [
    ['#a03a24', '#f0b050'],
    ['#7a2f6a', '#f0c070'],
  ],
  bard: [
    ['#8f2f4f', '#e8c060'],
    ['#2f6f78', '#f0a050'],
  ],
  pirate: [['#6a2430', '#d8b060']],
  ranger: [
    ['#4a5f34', '#b08a50'],
    ['#3f5a4f', '#c0a060'],
  ],
};

/** Colours that suit a role. The same seed always gives the same pair. */
export function roleColors(role: RoleId, seed: number): { primary: string; second: string } | null {
  const list = CLOTHES[role];
  if (!list) return null;
  const [primary, second] = list[Math.floor(seeded(seed)() * list.length)]!;
  return { primary, second };
}

// ------------------------------------------------------------------------------------ Real equipment

/** What the figure holds for a weapon, by its name. The first match wins, so special ones come first. */
const HELD: [RegExp, HeldItem][] = [
  [/bare hands|unarmed|fists?\b|punch|brawl/, 'none'],
  [/cross ?bow/, 'crossbow'],
  [/sling ?shot|\bsling\b|catapult/, 'slingshot'],
  [/boomerang/, 'boomerang'],
  [/\bbow\b|bow$|long ?bow|short ?bow/, 'bow'],
  [/great ?sword|two-handed sword|zweihander|claymore|flamberge|giant'?s blade|colossal/, 'greatsword'],
  [/short ?sword|gladius|small sword/, 'shortsword'],
  [/rapier|foil\b|estoc|needle|small ?sword/, 'rapier'],
  [/scimitar|cutlass|sabre|saber|falchion|crescent|curved/, 'scimitar'],
  [/katana|odachi|wakizashi/, 'katana'],
  [/dagger|knife|dirk|kris|stiletto|scissors|sickle|shard/, 'dagger'],
  [/great ?axe|battle ?axe|two-handed axe|executioner/, 'greataxe'],
  [/\baxe\b|axe$|hatchet|cleaver|tomahawk/, 'axe'],
  [/war ?hammer|maul|great ?hammer|sledge/, 'maul'],
  [/hammer|mallet/, 'hammer'],
  [/flail|whip|chain\b|morningstar|nunchaku/, 'flail'],
  [/mace|scepter|sceptre|cudgel/, 'mace'],
  [/halberd|glaive|pole ?axe|pike\b|guisarme|bill\b/, 'halberd'],
  [/trident|pitchfork|fork/, 'trident'],
  [/scythe/, 'scythe'],
  [/spear|lance|javelin|harpoon/, 'spear'],
  [/club|bat\b|frying ?pan|\bpan\b|ladle|rolling pin|branch|plank/, 'club'],
  [/holy|hallowed|crosier/, 'holy-staff'],
  [/great ?staff|dual ?staff|wizard'?s? staff|arcane staff|magic staff|runes?\b/, 'wizard-staff'],
  [/quarter ?staff|walking staff|walking stick|\bbo\b|\bstick\b|cane\b/, 'quarterstaff'],
  [/staff/, 'wizard-staff'],
  [/wand/, 'wand'],
  [/orb|crystal ball|rings?\b/, 'orb'],
  [/tome|book|grimoire|scroll/, 'book'],
  [/lute|harp|lyre|fiddle|guitar|instrument/, 'lute'],
  [/horn\b|trumpet|flute|pipe/, 'horn'],
  [/gauntlet|claws?\b|knuckle/, 'claws'],
  [/wrench|spanner|tool/, 'wrench'],
  [/fan\b/, 'fan'],
  [/lantern|lamp/, 'lantern'],
  [/torch/, 'torch'],
  [/tower shield/, 'tower-shield'],
  [/kite shield|heater/, 'kite-shield'],
  [/buckler|pot lid/, 'buckler'],
  [/shield/, 'round-shield'],
  [/sword|blade/, 'sword'],
];

/** The thing a figure can hold for a weapon, a shield or a tool. Undefined when nothing fits. */
export function heldFor(name: string): HeldItem | undefined {
  const t = name.toLowerCase();
  return HELD.find(([re]) => re.test(t))?.[1];
}

export const isShield = (item: HeldItem) => /shield|buckler/.test(item);
/** Needs both hands, so there is no room for a shield. */
export const needsTwoHands = (item: HeldItem) =>
  /^(greatsword|greataxe|maul|halberd|scythe|bow|crossbow|slingshot|quarterstaff|wizard-staff|druid-staff|holy-staff|lute)$/.test(item);

const WORN: [RegExp, OutfitStyle][] = [
  [/half.?plate|breast ?plate|banded|splint/, 'half-plate'],
  [/full ?plate|\bplate\b|plate (mail|armou?r)|knight/, 'plate'],
  [/scale|lamellar|dragon ?hide/, 'scale'],
  [/chain|ring ?mail|\bmail\b/, 'chain'],
  [/gambeson|padded|quilted/, 'gambeson'],
  [/leather|\bhide\b|studded|brigandine/, 'leathers'],
  [/fur|pelt/, 'furs'],
  [/robe/, 'robe'],
];

/** How armour looks on a figure, by its name. Undefined for ordinary clothes. */
export function wornFor(name: string): OutfitStyle | undefined {
  const t = name.toLowerCase();
  return WORN.find(([re]) => re.test(t))?.[1];
}
