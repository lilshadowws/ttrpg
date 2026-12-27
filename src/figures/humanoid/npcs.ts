import type { FigureSpec } from '../types';
import { dressAs, roleColors, type RoleId } from './roles';
import { findPeople, type LookPatch, patchLook, randomLook } from './species';
import type { HeldItem, HumanoidLook } from './types';

interface Npc {
  /** Peoples to choose from. */
  of: string[];
  role?: RoleId;
  look?: LookPatch;
}

const FOLK = ['human', 'human', 'human', 'half-elf', 'dwarf', 'halfling', 'elf'];
const TOWN: LookPatch = {
  outfit: { hat: 'none', cape: 'none', shoulders: 'none', gloves: 'none' },
  pose: 'relaxed',
};
const PALE = { color: '#c9cfd6', second: '#8a93a0' };
const DEAD = { color: '#8f9a78', second: '#5f5a48', pattern: 'patches' as const };

const NPCS: Record<string, Npc> = {
  commoner: { of: FOLK, look: patch(TOWN, { gear: { main: 'none' } }) },
  farmer: {
    of: FOLK,
    look: patch(TOWN, { outfit: { hat: 'straw', style: 'vest' }, gear: { main: 'trident' } }),
  },
  noble: {
    of: ['human', 'elf', 'half-elf'],
    look: {
      outfit: { style: 'noble', cape: 'half', hat: 'circlet', boots: 'tall' },
      pose: 'heroic',
    },
  },
  royalty: {
    of: ['human', 'elf'],
    look: {
      outfit: {
        style: 'noble',
        cape: 'fur',
        hat: 'crown',
        primary: '#7a2438',
        second: '#e8c050',
        capeColor: '#a02f3a',
        hatColor: '#e8c050',
      },
      gear: { main: 'holy-staff', magic: '#ff5a6a' },
      pose: 'relaxed',
    },
  },
  guard: {
    of: ['human', 'dwarf', 'half-orc'],
    look: {
      outfit: { style: 'gambeson', hat: 'helm', primary: '#2f4f7f', second: '#d8c080' },
      gear: { main: 'halberd' },
      pose: 'guard',
    },
  },
  knight: { of: ['human', 'elf'], role: 'knight', look: { outfit: { hat: 'great-helm' } } },
  veteran: {
    of: ['human', 'dwarf'],
    role: 'warrior',
    look: { outfit: { style: 'half-plate' }, face: { scar: 'eye', age: 0.6 }, pose: 'ready' },
  },
  soldier: { of: ['human', 'human', 'half-orc'], role: 'soldier' },
  archer: { of: ['human', 'elf'], role: 'ranger', look: { outfit: { hat: 'cap' } } },
  captain: {
    of: ['human', 'dwarf'],
    role: 'warrior',
    look: { outfit: { style: 'half-plate', cape: 'long', hat: 'winged-helm' } },
  },
  bandit: {
    of: ['human', 'half-orc', 'goblin'],
    role: 'rogue',
    look: { outfit: { hat: 'bandana' }, gear: { main: 'scimitar', off: 'none' }, pose: 'ready' },
  },
  thug: {
    of: ['human', 'half-orc', 'orc'],
    look: {
      body: { build: 0.4, muscle: 0.8, shoulders: 0.4 },
      outfit: { style: 'vest', sleeves: 'none', gloves: 'wraps' },
      gear: { main: 'club' },
      face: { mouth: 'smirk', brows: 'angry', scar: 'cheek' },
      pose: 'crossed',
    },
  },
  pirate: { of: ['human', 'half-elf', 'tiefling'], role: 'pirate' },
  spy: {
    of: ['human', 'half-elf'],
    role: 'assassin',
    look: { gear: { main: 'dagger', off: 'none' }, pose: 'thinking' },
  },
  assassin: { of: ['human', 'elf', 'tiefling'], role: 'assassin' },
  thief: { of: ['human', 'halfling', 'goblin'], role: 'rogue' },
  cultist: {
    of: ['human'],
    role: 'priest',
    look: {
      outfit: { hat: 'hood', primary: '#5a1f28', second: '#26202a', hatColor: '#5a1f28' },
      gear: { main: 'dagger', off: 'none' },
      pose: 'casting',
    },
  },
  'cult-leader': {
    of: ['human', 'tiefling'],
    role: 'necromancer',
    look: {
      outfit: { primary: '#5a1f28', second: '#c09a40', hat: 'horned-helm', cape: 'tattered' },
      gear: { main: 'flame', off: 'book', magic: '#ff5a3a' },
      pose: 'casting',
    },
  },
  priest: { of: FOLK, role: 'priest' },
  acolyte: {
    of: FOLK,
    role: 'priest',
    look: { outfit: { hat: 'none', cape: 'none' }, gear: { main: 'book', off: 'none' } },
  },
  mage: { of: ['human', 'elf', 'gnome'], role: 'wizard' },
  archmage: {
    of: ['human', 'elf'],
    role: 'wizard',
    look: {
      outfit: { cape: 'long', primary: '#2f2f6f', second: '#e0b84a', shoulders: 'plate' },
      gear: { main: 'wizard-staff', off: 'spark', enchanted: 1 },
      hair: { style: 'long', color: '#e9e9ec', beard: 'wizard' },
      face: { age: 0.8 },
      pose: 'raised',
    },
  },
  necromancer: { of: ['human', 'elf'], role: 'necromancer', look: { skin: PALE } },
  druid: { of: ['human', 'elf', 'firbolg'], role: 'druid' },
  witch: { of: ['human', 'gnome'], role: 'witch' },
  berserker: { of: ['human', 'dwarf', 'orc'], role: 'berserker' },
  'tribal-warrior': {
    of: ['human', 'orc', 'half-orc'],
    look: {
      outfit: { style: 'furs', sleeves: 'none', boots: 'sandals', shoulders: 'fur' },
      gear: { main: 'spear', off: 'round-shield' },
      face: { paint: 'stripes', paintColor: '#c0392f' },
      pose: 'ready',
    },
  },
  gladiator: {
    of: ['human', 'orc', 'goliath'],
    look: {
      body: { muscle: 1, shoulders: 0.4 },
      outfit: {
        style: 'none',
        bottoms: 'kilt',
        shoulders: 'plate',
        gloves: 'bracers',
        boots: 'sandals',
        hat: 'helm',
        leather: '#7a4a2a',
      },
      gear: { main: 'trident', off: 'buckler' },
      pose: 'ready',
    },
  },
  scout: {
    of: ['human', 'halfling', 'elf'],
    role: 'ranger',
    look: { outfit: { cape: 'short' }, pose: 'sneaking' },
  },
  merchant: {
    of: FOLK,
    look: {
      body: { belly: 0.5 },
      outfit: { style: 'coat', hat: 'turban', boots: 'shoes' },
      gear: { main: 'none', off: 'none', back: 'backpack' },
      pose: 'wave',
    },
  },
  innkeeper: {
    of: FOLK,
    look: {
      body: { belly: 0.6, build: 0.3 },
      outfit: { style: 'apron', hat: 'none', sleeves: 'short', boots: 'shoes', leather: '#8a7a5a' },
      gear: { main: 'mug' },
      face: { mouth: 'grin' },
      pose: 'relaxed',
    },
  },
  blacksmith: {
    of: ['human', 'dwarf', 'half-orc'],
    look: {
      body: { muscle: 0.95, shoulders: 0.5, build: 0.3 },
      outfit: { style: 'apron', sleeves: 'none', gloves: 'gloves', hat: 'none' },
      gear: { main: 'hammer' },
      pose: 'heroic',
    },
  },
  sage: {
    of: ['human', 'elf', 'gnome'],
    look: {
      outfit: { style: 'robe', sleeves: 'wide', hat: 'none' },
      gear: { main: 'none', off: 'book' },
      hair: { color: '#d8d8dc' },
      face: { age: 0.7 },
      pose: 'thinking',
    },
  },
  bard: { of: FOLK, role: 'bard' },
  child: {
    of: ['human', 'half-elf'],
    look: {
      heightCm: 112,
      body: { build: -0.1, muscle: 0, headSize: 0.7, chest: 0, shoulders: -0.3, belly: 0.1 },
      face: { eyeSize: 0.5, age: 0, mouth: 'smile', scar: 'none', paint: 'none' },
      hair: { beard: 'none' },
      outfit: { style: 'tunic', hat: 'none', boots: 'shoes' },
      gear: { main: 'none', off: 'none' },
      pose: 'wave',
    },
  },
  elder: {
    of: ['human', 'dwarf', 'gnome'],
    look: {
      face: { age: 1 },
      hair: { color: '#e9e9ec' },
      outfit: { style: 'robe', cape: 'short', hat: 'none' },
      gear: { main: 'quarterstaff' },
      pose: 'relaxed',
    },
  },
  goblin: {
    of: ['goblin'],
    look: {
      outfit: { style: 'leathers', boots: 'none' },
      gear: { main: 'scimitar', off: 'buckler' },
      pose: 'sneaking',
    },
  },
  hobgoblin: {
    of: ['orc'],
    look: {
      heightCm: 180,
      skin: { color: '#b0603a' },
      head: { teeth: 'fangs', ears: 'pointed' },
      outfit: { style: 'scale', hat: 'helm', primary: '#6a2430', second: '#c0a050' },
      gear: { main: 'sword', off: 'kite-shield' },
      pose: 'guard',
    },
  },
  bugbear: {
    of: ['gnoll'],
    look: {
      heightCm: 212,
      body: { build: 0.5, muscle: 0.7, arms: 0.5 },
      skin: { color: '#7a5230', pattern: 'none' },
      outfit: { style: 'furs', sleeves: 'none' },
      gear: { main: 'mace' },
      pose: 'sneaking',
    },
  },
  kobold: { of: ['kobold'], look: { gear: { main: 'spear' }, pose: 'sneaking' } },
  orc: {
    of: ['orc'],
    look: {
      outfit: { style: 'furs', shoulders: 'spiked', sleeves: 'none' },
      gear: { main: 'greataxe' },
      face: { mouth: 'open', brows: 'angry' },
      pose: 'ready',
    },
  },
  gnoll: {
    of: ['gnoll'],
    look: { outfit: { style: 'leathers' }, gear: { main: 'spear' }, pose: 'ready' },
  },
  lizardfolk: { of: ['lizardfolk'], look: { gear: { main: 'spear', off: 'round-shield' } } },
  merfolk: { of: ['merfolk'], look: { gear: { main: 'trident' }, pose: 'guard' } },
  giant: { of: ['giant'], look: { heightCm: 400, gear: { main: 'club' }, pose: 'ready' } },
  ogre: {
    of: ['orc'],
    look: {
      heightCm: 290,
      body: { build: 0.8, muscle: 0.6, belly: 0.9, headSize: -0.2, legs: -0.3, arms: 0.4 },
      skin: { color: '#a89a70' },
      hair: { style: 'topknot' },
      outfit: { style: 'none', bottoms: 'none', boots: 'none', shoulders: 'fur' },
      gear: { main: 'club' },
      pose: 'ready',
    },
  },
  troll: {
    of: ['orc'],
    look: {
      heightCm: 270,
      body: { build: -0.2, muscle: 0.7, arms: 0.9, headSize: 0.1, neck: -0.6 },
      skin: { color: '#5f7f5a', second: '#3f5a40', pattern: 'spots' },
      head: { nose: 1, ears: 'long' },
      hair: { style: 'mohawk', color: '#2a2a24' },
      outfit: { style: 'none', bottoms: 'none', boots: 'none' },
      gear: { main: 'none' },
      pose: 'ready',
    },
  },
  'half-dragon': {
    of: ['dragonborn'],
    role: 'knight',
    look: {
      extras: { wings: 'bat', tail: 'dragon', wingColor: '#7a2a24' },
      outfit: { cape: 'none', style: 'half-plate' },
    },
  },
  wererat: {
    of: ['ratfolk'],
    look: {
      outfit: { style: 'vest', cape: 'tattered', sleeves: 'short' },
      gear: { main: 'shortsword' },
      pose: 'sneaking',
    },
  },
  werewolf: {
    of: ['wolf-folk'],
    look: {
      heightCm: 214,
      body: { muscle: 0.9, shoulders: 0.6, arms: 0.4 },
      skin: { color: '#4a4650', pattern: 'belly', second: '#8a8590' },
      outfit: { style: 'none', bottoms: 'shorts', boots: 'none', belt: false },
      gear: { main: 'claws' },
      face: { eyeColor: '#ffc83a', eyeGlow: 0.7 },
      pose: 'ready',
    },
  },
  weretiger: {
    of: ['catfolk'],
    look: {
      heightCm: 200,
      body: { muscle: 0.8, shoulders: 0.4 },
      skin: { color: '#d08030', second: '#2a1f1a', pattern: 'stripes' },
      outfit: { style: 'wraps', sleeves: 'none' },
      gear: { main: 'claws' },
      pose: 'ready',
    },
  },
  werebear: {
    of: ['wolf-folk'],
    look: {
      heightCm: 236,
      body: { build: 0.8, muscle: 0.8, belly: 0.5, shoulders: 0.6 },
      skin: { color: '#5a3a24', second: '#a07850', pattern: 'mask' },
      head: { ears: 'big-round', snout: -0.5 },
      extras: { tail: 'none' },
      outfit: { style: 'none', bottoms: 'shorts', boots: 'none' },
      gear: { main: 'greataxe' },
      pose: 'ready',
    },
  },
  wereboar: {
    of: ['gnoll'],
    look: {
      heightCm: 196,
      body: { build: 0.7, muscle: 0.8 },
      skin: { color: '#6a5040', pattern: 'none' },
      head: { teeth: 'big-tusks', snout: 0.4 },
      hair: { style: 'mohawk', color: '#2a201c' },
      outfit: { style: 'furs', sleeves: 'none' },
      gear: { main: 'maul' },
      pose: 'ready',
    },
  },
  vampire: {
    of: ['human', 'elf'],
    look: {
      skin: PALE,
      head: { teeth: 'fangs', ears: 'pointed', cheeks: -0.3 },
      face: { eyeColor: '#e0303a', eyeGlow: 0.7, lips: '#8a2430', blush: 0, brows: 'arched' },
      hair: { style: 'swept', color: '#17120f', beard: 'none' },
      outfit: {
        style: 'noble',
        primary: '#22202a',
        second: '#a02432',
        cape: 'long',
        capeColor: '#3a1420',
        hat: 'none',
        boots: 'tall',
      },
      gear: { main: 'none', off: 'none' },
      pose: 'casting',
    },
  },
  skeleton: {
    of: ['undead'],
    look: { gear: { main: 'sword', off: 'round-shield' }, pose: 'ready' },
  },
  zombie: {
    of: ['human'],
    look: {
      skin: DEAD,
      face: { eyeColor: '#e8e4c0', pupils: 'none', mouth: 'open', brows: 'none', blush: 0 },
      hair: { style: 'messy', color: '#4a4638', beard: 'none' },
      outfit: {
        style: 'vest',
        primary: '#5a5444',
        second: '#8a8068',
        sleeves: 'short',
        bottoms: 'shorts',
        boots: 'none',
        cape: 'none',
        hat: 'none',
      },
      gear: { main: 'none', off: 'none', hip: false },
      pose: 'casting',
    },
  },
  ghoul: {
    of: ['human'],
    look: {
      body: { build: -0.7, muscle: 0.4, arms: 0.7, headSize: 0.1 },
      skin: { color: '#a8a894', second: '#6a6a60', pattern: 'speckles' },
      head: { teeth: 'fangs', ears: 'pointed', cheeks: -0.8, brow: 0.8 },
      face: { eyeColor: '#ffe060', eyeWhite: '#241c1c', mouth: 'open', brows: 'none', blush: 0 },
      hair: { style: 'bald', beard: 'none' },
      outfit: { style: 'none', bottoms: 'none', boots: 'none', belt: false },
      gear: { main: 'claws', off: 'none', hip: false },
      pose: 'sneaking',
    },
  },
  wight: {
    of: ['undead'],
    look: {
      outfit: {
        style: 'plate',
        hat: 'horned-helm',
        cape: 'tattered',
        capeColor: '#2a2a3a',
        metal: '#5a5a64',
        shoulders: 'spiked',
      },
      face: { eyeColor: '#7ac0ff' },
      gear: { main: 'greatsword', magic: '#7ac0ff', enchanted: 0.8 },
      pose: 'ready',
    },
  },
  mummy: {
    of: ['human'],
    look: {
      skin: { color: '#d8c8a0', second: '#a8946a', pattern: 'stripes' },
      face: { eyeColor: '#ffb040', eyeWhite: '#1c1612', eyeGlow: 0.9, brows: 'none', blush: 0 },
      head: { ears: 'none', nose: -0.8 },
      hair: { style: 'bald', beard: 'none' },
      outfit: {
        style: 'wraps',
        primary: '#d0be94',
        second: '#b8a070',
        sleeves: 'long',
        gloves: 'wraps',
        boots: 'none',
        hat: 'circlet',
        cape: 'none',
      },
      gear: { main: 'none', off: 'none', hip: false },
      pose: 'casting',
    },
  },
  lich: {
    of: ['undead'],
    role: 'necromancer',
    look: {
      outfit: { hat: 'crown', primary: '#2a2440', second: '#c09a40', shoulders: 'spiked' },
      gear: { main: 'wizard-staff', off: 'frost', magic: '#6affc0', enchanted: 1 },
      pose: 'raised',
    },
  },
  ghost: {
    of: ['strix'],
    look: { skin: { color: '#a8d0e8' }, gear: { main: 'none' }, pose: 'casting' },
  },
  demon: { of: ['infernis'], look: { gear: { main: 'trident' }, pose: 'ready' } },
  robot: { of: ['clank'], look: { gear: { main: 'none' }, pose: 'guard' } },
};

function patch(a: LookPatch, b: LookPatch): LookPatch {
  return {
    ...a,
    ...b,
    outfit: { ...a.outfit, ...b.outfit },
    gear: { ...a.gear, ...b.gear },
  };
}

const SAME: Record<string, string> = {
  'cult-fanatic': 'cult-leader',
  'cultist-leader': 'cult-leader',
  'bandit-captain': 'captain',
  'half-red-dragon': 'half-dragon',
  villager: 'commoner',
  peasant: 'commoner',
  king: 'royalty',
  queen: 'royalty',
  wizard: 'mage',
  cleric: 'priest',
  shopkeeper: 'merchant',
  smith: 'blacksmith',
  warrior: 'veteran',
  scholar: 'sage',
  mercenary: 'veteran',
  sorcerer: 'mage',
  ranger: 'archer',
  rogue: 'thief',
  barbarian: 'berserker',
  bartender: 'innkeeper',
};

export interface NpcOptions {
  /** The same number always gives the same person. */
  seed?: number;
  primary?: string;
  second?: string;
  main?: HeldItem;
  off?: HeldItem;
  heightCm?: number;
}

/** The look of a stock person, such as 'guard', 'cult-leader' or any people. Null when it is unknown. */
export function npcLook(id: string, o: NpcOptions = {}): HumanoidLook | null {
  const key = id
    .toLowerCase()
    .trim()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '');
  const name = NPCS[key] ? key : (SAME[key] ?? '');
  const seed = o.seed ?? 7;
  const npc = NPCS[name];
  const more: LookPatch = {
    ...(o.heightCm ? { heightCm: o.heightCm } : {}),
    outfit: {
      ...(o.primary ? { primary: o.primary } : {}),
      ...(o.second ? { second: o.second } : {}),
    },
    gear: { ...(o.main ? { main: o.main } : {}), ...(o.off ? { off: o.off } : {}) },
  };
  if (!npc) {
    const people = findPeople(key);
    if (people.id === 'human' && key !== 'human') return null;
    return patchLook(randomLook(people.id, seed), more);
  }
  const people = npc.of[seed % npc.of.length]!;
  let look = randomLook(people, seed);
  if (npc.role) {
    look = dressAs(look, npc.role);
    const colors = roleColors(npc.role, seed);
    if (colors) look = patchLook(look, { outfit: colors });
  }
  return patchLook(look, npc.look, more);
}

/** The figure of a stock person for the board. Null when it is unknown. */
export function npcSpec(id: string, o: NpcOptions = {}): FigureSpec | null {
  const look = npcLook(id, o);
  return look
    ? { builder: 'humanoid', params: look as unknown as Record<string, unknown>, scale: 1 }
    : null;
}

export const NPC_IDS: readonly string[] = Object.keys(NPCS);
