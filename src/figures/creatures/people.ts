import type { ModelHint } from '@/rules/types';
import { seedFrom } from '@/core/random';
import type { HeadShape, HeldItem, HumanoidLook, OutfitLook } from '../humanoid/types';
import { type LookPatch, npcLook, patchLook, randomLook } from '../humanoid';
import { brightness, darker, lighter, mix, Words } from './words';

/** What a person-shaped creature needs besides a look from the character creator. */
export interface Person {
  look: HumanoidLook;
  /** An animal's head in place of the person's own. */
  head?: string;
  /** No head at all. */
  headless?: boolean;
  twoHeads?: boolean;
  /** Extra pairs of arms, below the first. */
  moreArms: number;
  mount?: 'horse' | 'skeletal-horse' | 'eel' | 'mortar';
  pincers?: boolean;
}

const HEAD_SHAPES: Record<string, HeadShape> = { wolf: 'wolf', cat: 'cat', rat: 'rat', bull: 'cow', frog: 'frog', ape: 'ape', dragon: 'dragon', insect: 'insect', skull: 'skull', turtle: 'turtle', owl: 'owl' };
const FOLK_OF_HEAD: Record<string, string> = { wolf: 'wolf-folk', cat: 'catfolk', rat: 'ratfolk', dragon: 'dragonborn', frog: 'ribbet', ape: 'simiah', hyena: 'gnoll', bull: 'faun', fish: 'lizardfolk' };
/** These are drawn by the creature heads instead. */
const SWAPPED = new Set(['fish', 'octopus', 'pumpkin', 'moth', 'vulture', 'deer', 'boar', 'bear', 'goat', 'horse', 'eagle', 'bat', 'crocodile', 'elephant', 'insect', 'lamprey', 'bull']);
const HELD: Record<string, HeldItem> = {
  sword: 'sword', greatsword: 'greatsword', scimitar: 'scimitar', dagger: 'dagger', daggers: 'dagger', razor: 'dagger', axe: 'axe', cleaver: 'axe', greataxe: 'greataxe', club: 'club', greatclub: 'club', mace: 'mace', hammer: 'hammer', maul: 'maul', spear: 'spear', javelin: 'spear', trident: 'trident', halberd: 'halberd', scythe: 'scythe', sickle: 'scimitar', whip: 'flail', chain: 'flail', flail: 'flail', bow: 'bow', shortbow: 'bow', longbow: 'bow', crossbow: 'crossbow', staff: 'wizard-staff', wand: 'wand', orb: 'orb', book: 'book', lantern: 'lantern', banner: 'banner', shield: 'round-shield', 'tower-shield': 'tower-shield', candle: 'flame', instrument: 'lute', rock: 'orb', net: 'none', 'severed-head': 'lantern',
};
const TWO_HANDS = new Set<HeldItem>(['greatsword', 'greataxe', 'maul', 'halberd', 'scythe', 'bow', 'crossbow', 'wizard-staff', 'lute']);

/** Colours of human skin, so that a hint may give either the skin or the clothes first. */
function skinTone(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const spread = r - b;
  return r > g && g > b && r > 110 && spread > 38 && spread < 130 && r - g > 18 && r - g < 80;
}

export function personOf(hint: ModelHint, id: string): Person {
  const w = new Words(hint.features);
  const seed = seedFrom(id) % 100000;
  const { primary, secondary, accent } = hint.colors;
  const kind = hint.archetype;
  const heads = w.all('heads').flatMap((v) => v.split(','));
  const headWord = w.pick('head') || (heads.length && !/^\d+$/.test(heads[0]) ? heads[0] : '');
  const bone = kind === 'skeleton' || w.has('bone');
  const giant = kind === 'giant' || hint.heightFeet > 8.5;
  const folkWord = ['goblin', 'hobgoblin', 'bugbear', 'ogre', 'troll', 'orc', 'kobold', 'gnoll', 'lizardfolk', 'merfolk', 'dwarf', 'elf', 'gnome', 'halfling', 'child'].find((f) => w.has(f));

  let look: HumanoidLook;
  const stock = folkWord && npcLook(folkWord, { seed });
  if (bone && !headWord) look = npcLook('skeleton', { seed })!;
  else if (w.has('rotting')) look = npcLook('zombie', { seed })!;
  else if (w.has('bandages') && !w.has('leather')) look = npcLook('mummy', { seed })!;
  else if (headWord === 'bear') look = npcLook('werebear', { seed })!;
  else if (headWord === 'boar') look = npcLook('wereboar', { seed })!;
  else if (headWord && FOLK_OF_HEAD[headWord]) look = randomLook(FOLK_OF_HEAD[headWord], seed);
  else if (stock) look = stock;
  else if (kind === 'ghost' && !w.any('hat') && !w.has('beard', 'plate-armour', 'chainmail', 'dress', 'crown')) look = npcLook('ghost', { seed })!;
  else look = randomLook('human', seed);

  const human = look.species === 'human' && !w.has('rotting', 'bandages', 'shadow', 'stone', 'scales', 'fur', 'translucent', 'horns', 'claws', 'gaunt', 'bark', 'straw', 'slime', 'fangs') && !bone;
  const folk = look.species === 'elf' || look.species === 'dwarf' || look.species === 'gnome' || look.species === 'halfling';
  const clothesFirst = (human || folk || w.has('fangs')) && !skinTone(primary) && !w.any('horns') && !w.has('scales', 'fur', 'shaggy');
  // Skin first, or clothes first?
  const cloth = clothesFirst ? primary : secondary;
  const trim = clothesFirst ? secondary : accent;
  const metal = w.has('metal', 'plate-armour', 'chainmail') && brightness(clothesFirst ? secondary : accent) > 0.45 ? (clothesFirst ? secondary : accent) : '#aab0ba';
  const skin = clothesFirst ? (w.has('fangs', 'eyes:glow') && !folkWord ? '#d6cdc8' : look.skin.color) : w.has('shadow') ? darker(primary, 0.3) : primary;
  const shine = w.has('glow', 'eyes:glow', 'runes', 'flames', 'lightning');

  const outfit: Partial<OutfitLook> = { primary: cloth, second: trim, capeColor: darker(cloth, 0.2), hatColor: darker(cloth, 0.1), leather: darker(mix(cloth, '#6a4529', 0.7), 0.1), metal, cape: 'none', hat: 'none', shoulders: 'none', gloves: 'none', belt: true, bottoms: 'trousers', boots: 'boots', sleeves: 'long', style: 'tunic' };
  if (w.has('robe', 'straw')) Object.assign(outfit, { style: 'robe', sleeves: 'wide', boots: 'shoes' });
  if (w.has('dress')) Object.assign(outfit, { style: 'dress', bottoms: 'none', boots: 'shoes' });
  if (w.has('leather')) Object.assign(outfit, { style: w.has('robe') ? 'robe' : 'leathers', gloves: 'bracers', shoulders: 'leather' });
  if (w.has('chainmail')) Object.assign(outfit, { style: w.has('robe') ? 'robe' : 'chain', gloves: 'bracers', boots: 'tall' });
  if (w.has('scrap-armour')) Object.assign(outfit, { style: 'half-plate', shoulders: 'spiked', gloves: 'wraps', metal: mix(metal, '#6a5a4a', 0.5) });
  if (w.has('plate-armour', 'metal')) Object.assign(outfit, { style: 'plate', shoulders: 'plate', gloves: 'gauntlets', boots: 'plate' });
  if (w.has('leaf-armour', 'bark')) Object.assign(outfit, { style: 'leathers', cape: 'leaf', shoulders: 'leather', bottoms: 'kilt' });
  if (w.has('finery')) Object.assign(outfit, { style: 'noble', boots: 'tall' });
  if (w.has('apron')) Object.assign(outfit, { style: 'apron', sleeves: 'short', boots: 'shoes' });
  if (w.has('rags', 'loincloth')) Object.assign(outfit, w.has('loincloth') || giant ? { style: 'none', bottoms: 'kilt', boots: 'none', sleeves: 'none', shoulders: w.has('scrap-armour') ? 'spiked' : 'none' } : { style: 'vest', bottoms: 'shorts', boots: 'none', sleeves: 'short', cape: w.has('floating', 'hood') ? 'tattered' : 'none' });
  if (w.has('bandages')) Object.assign(outfit, { style: w.has('robe') ? 'robe' : w.has('dress') ? 'dress' : 'wraps', gloves: 'wraps', boots: 'none' });
  if (w.has('bare-chest')) Object.assign(outfit, { style: 'none', sleeves: 'none', bottoms: 'trousers', gloves: 'bracers' });
  const wild = !w.any('robe') && !w.has('leather', 'chainmail', 'scrap-armour', 'plate-armour', 'finery', 'apron', 'rags', 'dress', 'bare-chest', 'leaf-armour', 'loincloth', 'bandages', 'metal', 'cloak', 'hood', 'sash', 'bark', 'straw');
  if (wild && !human && !folk) Object.assign(outfit, { style: 'none', bottoms: 'none', boots: 'none', sleeves: 'none', belt: false });
  if (w.has('shaggy', 'fur') && !headWord && !w.has('plate-armour', 'robe')) Object.assign(outfit, { shoulders: 'fur', ...(outfit.style === 'tunic' ? { style: 'furs', sleeves: 'none' } : {}) });
  if (w.has('cloak')) outfit.cape = w.has('rags') || bone ? 'tattered' : 'long';
  if (w.has('hood')) outfit.hat = 'hood';
  if (w.has('hat:wide')) outfit.hat = w.has('straw') ? 'straw' : 'feather-cap';
  if (w.has('hat:tall')) outfit.hat = 'wizard';
  if (w.has('hat:pirate')) outfit.hat = 'tricorn';
  if (w.has('cap:red')) Object.assign(outfit, { hat: w.has('sash') && !w.has('goblin') ? 'bandana' : 'pointed-cap', hatColor: '#b3262a' });
  if (w.has('helmet')) outfit.hat = 'helm';
  if (w.has('helmet:horned')) outfit.hat = 'horned-helm';
  if (w.has('head:dragon-helmet')) outfit.hat = 'horned-helm';
  if (w.has('crown')) Object.assign(outfit, { hat: 'crown', hatColor: '#e0b84a' });
  if (w.has('sash')) outfit.belt = true;
  if (w.has('big-fists', 'claws', 'hooves') && !w.has('plate-armour') && w.has('hooves')) outfit.boots = 'none';

  const horns = w.pick('horns', w.has('horns') ? 'plain' : '');
  const wing = w.pick('wings');
  const tail = w.all('tail').find((t) => t !== 'none') ?? (w.has('tail') ? 'tail' : '');
  const heavy = (w.has('heavy') ? 0.45 : 0) + (w.has('stocky') ? 0.35 : 0) - (w.has('slim') ? 0.35 : 0) - (w.has('gaunt') ? 0.7 : 0) + (w.has('bloated') ? 0.6 : 0);
  const patch: LookPatch = {
    seed,
    skin: {
      color: skin,
      second: clothesFirst ? darker(skin, 0.18) : secondary,
      ...(w.has('scales') ? { texture: 'scales' } : w.has('fur', 'shaggy') && !human ? { texture: headWord || !skinTone(primary) ? 'fur' : 'skin' } : w.has('stone') ? { texture: 'stone' } : w.has('feathers') && !w.any('head') ? {} : w.has('bark') ? { texture: 'bark' } : w.has('slime') ? { texture: 'slime' } : w.has('straw') ? { texture: 'wood' } : {}),
      ...(w.has('runes', 'tattoos') ? { pattern: 'runes', second: accent, glow: w.has('glow') ? 1 : 0 } : w.has('cracks', 'magma') ? { pattern: 'cracks', second: accent, glow: shine || w.has('magma') ? 1 : 0 } : w.has('stripes') ? { pattern: 'stripes' } : w.has('spots') ? { pattern: 'spots' } : w.has('stitches') ? { pattern: 'patches' } : w.has('ice', 'frost') ? { pattern: 'plates', second: lighter(primary, 0.4) } : {}),
    },
    body: {
      build: Math.max(-1, Math.min(1, look.body.build * 0.5 + heavy)),
      muscle: w.has('big-fists', 'bare-chest', 'heavy') || giant ? 0.85 : look.body.muscle,
      shoulders: w.has('big-fists', 'heavy') ? 0.6 : giant ? 0.4 : look.body.shoulders,
      belly: w.has('bloated') ? 1 : w.has('heavy') && !w.has('plate-armour') ? 0.4 : look.body.belly * 0.6,
      arms: w.has('long-arms') ? 0.9 : look.body.arms,
      hands: w.has('big-fists') ? 1 : w.has('claws') ? 0.4 : look.body.hands,
      headSize: giant ? -0.35 : hint.heightFeet < 3 ? 0.7 : look.body.headSize,
      ...(w.has('long-neck') ? { neck: 1 } : {}),
      ...(giant ? { legs: -0.2 } : {}),
    },
    head: {
      ...(headWord && HEAD_SHAPES[headWord] ? { shape: HEAD_SHAPES[headWord] } : {}),
      ...(horns ? { horns: horns === 'ram' ? 'ram' : horns === 'bull' ? 'bull' : horns === 'long' ? 'swept' : horns === 'crown' ? 'crown' : 'straight', hornSize: horns === 'long' ? 1 : 0.4, hornColor: shine ? '#3a302c' : mix(accent, '#d8cbb0', 0.7) } : {}),
      ...(w.has('antlers') ? { horns: 'antlers', hornSize: 0.8, hornColor: '#b59a72' } : {}),
      ...(w.has('unicorn-horn') ? { horns: 'unicorn' } : {}),
      ...(w.has('big-ears') ? { ears: headWord ? look.head.ears : 'huge' } : {}),
      ...(w.has('tusks') ? { teeth: giant ? 'big-tusks' : 'tusks' } : w.has('fangs') ? { teeth: 'fangs' } : {}),
      ...(w.has('elf') ? { ears: 'long' } : {}),
    },
    face: {
      eyeColor: accent,
      eyeGlow: w.has('eyes:glow') ? 1 : w.has('glow', 'flames') ? 0.6 : 0,
      ...(w.has('eyes:glow', 'shadow') || kind === 'ghost' ? { eyeWhite: '#181414' } : {}),
      ...(w.has('eyes:one') ? { eyeCount: 1 } : w.has('eyes:many') ? { eyeCount: 3 } : {}),
      ...(w.has('eyes:none') ? { eyeColor: skin, eyeWhite: skin, pupils: 'none', eyeSize: -0.6 } : {}),
      ...(w.has('elder') ? { age: 1 } : {}),
      ...(w.has('big-mouth', 'many-mouths') ? { mouth: 'open' } : w.has('fangs', 'claws') || giant ? { mouth: 'frown', brows: 'angry' } : {}),
      ...(w.has('mask') ? { paint: 'band', paintColor: brightness(accent) > 0.5 ? accent : '#1d1a1c' } : {}),
    },
    hair: {
      ...(w.has('flames') && !bone ? { style: 'flame', color: accent, tips: '#ffe08a' } : w.has('hair') ? { style: headWord === 'snake' ? 'dreads' : giant ? 'messy' : 'long', color: clothesFirst ? look.hair.color : human ? look.hair.color : secondary } : w.has('mane') ? { style: 'mane', color: secondary } : {}),
      ...(headWord === 'snake' ? { style: 'dreads', color: accent } : {}),
      ...(w.has('elder') ? { color: '#dcdce0' } : {}),
      ...(w.has('beard') ? { beard: w.has('elder') ? 'wizard' : giant || w.has('dwarf') ? 'long' : 'full', beardColor: w.has('frost') ? '#eaf4fa' : '' } : human && kind === 'humanoid' ? { beard: 'none' } : {}),
      ...((!human && !folk && !w.has('hair', 'mane', 'flames') && (giant || kind === 'winged-humanoid')) || w.has('ice', 'magma', 'stone', 'straw', 'shadow') || (bone && !w.has('hair')) ? { style: 'bald' } : {}),
    },
    extras: {
      wings: wing === 'feather' ? 'feathered' : wing === 'bat' ? 'bat' : wing === 'insect' ? 'insect' : wing === 'moth' ? 'butterfly' : 'none',
      wingSize: giant ? 0.7 : 0.4,
      wingColor: wing === 'bat' ? darker(primary, 0.35) : wing === 'feather' ? (w.has('feathers') ? primary : lighter(secondary, 0.5)) : lighter(accent, 0.3),
      tail: !tail ? (w.has('tail:none') || human ? 'none' : look.extras.tail) : tail === 'thin' || tail === 'stinger' ? 'devil' : tail === 'snake' ? 'lizard' : tail === 'fish' ? 'fish' : tail === 'bushy' ? 'fluffy' : 'dragon',
      tailSize: giant ? 0.5 : 0.2,
      legs: w.has('hooves') ? 'hooves' : w.has('talons') ? 'bird' : w.has('webbed') ? 'frog' : w.has('claws') && !human && outfit.boots === 'none' ? (headWord ? 'paws' : 'claws') : human ? 'human' : look.extras.legs,
      shell: w.has('shell'),
      bits: [
        ...(w.has('halo') ? (['halo'] as const) : []),
        ...(w.has('moss') ? (['moss'] as const) : []),
        ...(w.has('mushrooms') ? (['mushrooms'] as const) : []),
        ...(w.has('leaves', 'bark') ? (['leaves'] as const) : []),
        ...(w.has('plant:flower') ? (['flowers'] as const) : []),
        ...(w.has('crystals', 'ice') ? (['crystals'] as const) : []),
        ...(w.has('spikes', 'quills') ? (['spines'] as const) : []),
        ...(w.has('crest', 'frill') ? (['fins'] as const) : []),
        ...(w.has('jewellery') ? (['earrings', 'gems'] as const) : []),
        ...(w.has('lightning') ? (['sparks'] as const) : []),
      ],
    },
    outfit,
    pose: hint.held?.some((h) => /bow$/.test(h)) ? 'archer' : w.has('hunched') ? 'sneaking' : w.has('robe') && !hint.held?.length ? 'casting' : kind === 'ghost' ? 'casting' : w.has('apron', 'finery') && !hint.held?.length ? 'relaxed' : 'ready',
  };
  const held = (hint.held ?? []).map((h) => HELD[h] ?? 'none').filter((h) => h !== 'none');
  let main: HeldItem = held.find((h) => !/shield/.test(h)) ?? (w.has('claws') ? 'claws' : 'none');
  if (hint.held?.includes('rock') && held.length > 1) main = held[0];
  if (main === 'wizard-staff' && w.has('leaves', 'bark', 'moss')) main = 'druid-staff';
  if (main === 'mace' && w.has('robe') === false && w.has('scrap-armour')) main = 'mace';
  const shield = held.find((h) => /shield/.test(h));
  const second = hint.held?.includes('daggers') || (hint.held ?? []).filter((h) => h === hint.held?.[0]).length > 1 ? main : held.filter((h) => h !== main && !/shield|bow$/.test(h))[0];
  patch.gear = { main, off: TWO_HANDS.has(main) ? 'none' : (shield ?? (second && !TWO_HANDS.has(second) ? second : 'none')), back: held.includes('bow') && main !== 'bow' ? 'quiver' : 'none', magic: accent, enchanted: w.has('glow', 'runes') ? 0.8 : w.has('flames') ? 1 : 0, hip: w.has('leather', 'sash') };
  look = patchLook(look, patch);

  // The figure is built between child and giant; the rest is scale.
  look.heightCm = Math.max(95, Math.min(giant ? 270 : 230, hint.heightFeet * 30.48));
  const swap = headWord && (SWAPPED.has(headWord) || w.has('tentacles:face')) && !(headWord === 'insect' && !w.has('eyes:many', 'pincers', 'claws')) ? headWord : w.has('tentacles:face') ? 'octopus' : undefined;
  const mount = w.pick('mounted');
  return {
    look,
    ...(swap ? { head: swap } : {}),
    headless: headWord === 'none' && !w.has('mask'),
    twoHeads: heads[0] === '2' || (heads.length === 2 && !/^\d/.test(heads[0])),
    moreArms: Math.max(0, w.number('arms', 2) / 2 - 1),
    ...(mount ? { mount: mount as Person['mount'] } : {}),
  };
}
