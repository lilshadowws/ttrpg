import type { Book, Place, References } from './types';

/**
 * Which printed book each rule stands in. A key is "source/collection", or only the source for everything else from there.
 * Chapters are given where we could confirm them. We had no printed pages to look at, so there are no page numbers:
 * somebody with the book can add `printed: { book, page }` to an entry in a content pack.
 */

const book = (title: string, publisher: string, year: number, edition?: string): Book => ({ title, publisher, year, ...(edition ? { edition } : {}) });
const at = (key: string, where?: string, more: Partial<Place> = {}): Place => ({ kind: 'book', book: key, ...(where ? { where } : {}), ...more });
/** A rule of the book that we explain in our own words. */
const told = (key: string, where?: string): Place => at(key, where, { kind: 'retold' });
const OURS: Place = { kind: 'original' };
const each = (collection: string, ids: string, place: Place) => Object.fromEntries(ids.split(' ').map((id) => [`${collection}/${id}`, place]));
/** The same place for several collections of one source. */
const all = (source: string, collections: string, place: Place) => Object.fromEntries(collections.split(' ').map((id) => [`${source}/${id}`, place]));

const DAGGERHEART_BOOKS = {
  core: book('Daggerheart Core Set', 'Darrington Press', 2025),
  'hope-and-fear': book('Daggerheart: Hope & Fear', 'Darrington Press', 2026),
};
const PREPARE = 'Chapter 1: Preparing for Adventure';
const PLAYING = 'Chapter 2: Playing an Adventure';
const FOES = 'Chapter 4: Adversaries and Environments';
const SRD_DH = { from: 'Daggerheart System Reference Document 2.0' };
const EXPANSION = at('hope-and-fear');

const daggerheart: References = {
  books: DAGGERHEART_BOOKS,
  places: {
    'daggerheart-srd': at('core', undefined, SRD_DH),
    ...all('daggerheart-srd', 'classes subclasses ancestries communities domains beastforms companion-upgrades class-items elements card-benefits', at('core', PREPARE, SRD_DH)),
    ...all('daggerheart-srd', 'weapons armor items consumables', at('core', PLAYING, SRD_DH)),
    'daggerheart-srd/domain-cards': at('core', 'Appendix: Domain Card Reference', SRD_DH),
    ...all('daggerheart-srd', 'entities environments', at('core', FOES, SRD_DH)),
    'daggerheart-srd/campaign-frames': at('core', 'Chapter 5: Campaign Frames', SRD_DH),
    ...all('daggerheart-srd', 'transformations stances', at('hope-and-fear', undefined, SRD_DH)),
    app: told('core'),
    ...all('app', 'classes subclasses ancestries communities domains traits experience-slots advancements', told('core', PREPARE)),
    ...all('app', 'dice ranges damage-types conditions', told('core', PLAYING)),
    'app/transformations': told('hope-and-fear'),
    ...all('app', 'entities environments tables adventures', OURS),
  },
  items: {
    ...each('classes', 'assassin brawler warlock witch', EXPANSION),
    ...each('subclasses', 'executioners-guild poisoners-guild juggernaut martial-artist pact-of-the-endless pact-of-the-wrathful hedge-witch moon-witch', EXPANSION),
    ...each('ancestries', 'aetheris earthkin emberkin skykin tidekin gnome', EXPANSION),
    ...each('communities', 'duneborne freeborne frostborne hearthborne reborne warborne', EXPANSION),
    'domains/dread': EXPANSION,
  },
  topics: {
    ...Object.fromEntries(['Character Creation', 'Classes', 'Ancestries', 'Communities', 'Domains'].map((name) => [`rules/${name}`, at('core', PREPARE, SRD_DH)])),
    ...Object.fromEntries(['Core Mechanics', 'Equipment'].map((name) => [`rules/${name}`, at('core', PLAYING, SRD_DH)])),
    ...Object.fromEntries(['GM Guidance', 'Additional GM Guidance', 'Making Moves', 'Running an Adventure'].map((name) => [`rules/${name}`, at('core', 'Chapter 3: Running an Adventure', SRD_DH)])),
    ...Object.fromEntries(['Using Adversaries', 'Using Environments'].map((name) => [`rules/${name}`, at('core', FOES, SRD_DH)])),
    ...Object.fromEntries(['Transformations'].map((name) => [`rules/${name}`, at('hope-and-fear', undefined, SRD_DH)])),
  },
};

const MORE_TWILIGHT = 'We could not confirm in which of the books beside the Core Rulebook this is.';
const twilightSword: References = {
  books: {
    core: book('Twilight Sword Core Rulebook', 'Free League Publishing', 2026),
    more: book('Twilight Sword, another book of the line', 'Free League Publishing', 2026),
  },
  places: {
    preview: { ...told('core'), from: 'Public previews of the game' },
    ...all('app', 'abilities conditions', { ...told('core'), from: 'Public previews of the game' }),
    app: OURS,
  },
  items: {
    ...Object.fromEntries(
      ['kin/aura', 'kin/dero', 'kin/groda', 'kin/mallard', 'ways/hammer', 'ways/shield', 'ways/beast'].map((key) => [key, { ...told('more'), note: MORE_TWILIGHT }]),
    ),
    // The previews name wound, knocked out, burning, frozen, silenced and confused. The others are ours.
    ...each('conditions', 'weak blinded afraid marked held hidden guarding blessed', OURS),
  },
};

const CLASSES_24 = 'Chapter 3: Character Classes';
const ORIGINS_24 = 'Chapter 4: Character Origins';
const EQUIPMENT_24 = 'Chapter 6: Equipment';
const PLAY_24 = 'Chapter 1: Playing the Game';
const MAKE_24 = 'Chapter 2: Creating a Character';
const S24 = { from: 'System Reference Document 5.2.1' };
const phb24 = (where?: string) => at('phb', where, S24);

const fifth2024: References = {
  books: { phb: book('Player’s Handbook', 'Wizards of the Coast', 2024, '2024'), dmg: book('Dungeon Master’s Guide', 'Wizards of the Coast', 2024, '2024'), mm: book('Monster Manual', 'Wizards of the Coast', 2025, '2025') },
  places: {
    srd: phb24(),
    ...all('srd', 'classes subclasses invocations metamagic class-options kits', phb24(CLASSES_24)),
    ...all('srd', 'species lineages backgrounds', phb24(ORIGINS_24)),
    ...all('srd', 'feats styles', phb24('Chapter 5: Feats')),
    ...all('srd', 'weapons armor gear properties', phb24(EQUIPMENT_24)),
    'srd/spells': phb24('Chapter 7: Spells'),
    'srd/languages': phb24(MAKE_24),
    'srd/rules': phb24(PLAY_24),
    ...all('srd', 'magic-weapons magic-armor magic-items', at('dmg', 'Chapter 7: Treasure', S24)),
    'srd/entities': at('mm', 'Monsters from A to Z', S24),
    ...all('app', 'invocations metamagic', told('phb', CLASSES_24)),
    'app/kits': told('phb', ORIGINS_24),
    ...all('app', 'alignments abilities', told('phb', MAKE_24)),
    'app/sizes': told('phb', ORIGINS_24),
    'app/skills': told('phb', PLAY_24),
    'app/conditions': told('phb', 'Rules Glossary'),
    app: OURS,
  },
  topics: {
    'entities/Beast': at('mm', 'Appendix A: Animals', S24),
    ...Object.fromEntries(['Create Your Character', 'Multiclassing'].map((topic) => [`rules/${topic}`, phb24(MAKE_24)])),
  },
};

const S14 = { from: 'System Reference Document 5.1' };
const phb14 = (where?: string) => at('phb', where, S14);
const dmg14 = (where?: string) => at('dmg', where, S14);
const topics14 = (place: Place, names: string) => Object.fromEntries(names.split(', ').map((name) => [`rules/${name}`, place]));
const CLASSES_14 = 'Chapter 3: Classes';
const PERSON_14 = 'Chapter 4: Personality and Background';
const EQUIPMENT_14 = 'Chapter 5: Equipment';

const fifth2014: References = {
  books: { phb: book('Player’s Handbook', 'Wizards of the Coast', 2014, '2014'), dmg: book('Dungeon Master’s Guide', 'Wizards of the Coast', 2014, '2014'), mm: book('Monster Manual', 'Wizards of the Coast', 2014, '2014'), phb24: book('Player’s Handbook', 'Wizards of the Coast', 2024, '2024') },
  places: {
    srd: phb14(),
    ...all('srd', 'classes subclasses invocations metamagic class-options kits styles', phb14(CLASSES_14)),
    ...all('srd', 'species lineages', phb14('Chapter 2: Races')),
    ...all('srd', 'backgrounds languages', phb14(PERSON_14)),
    'srd/feats': phb14('Chapter 6: Customization Options'),
    ...all('srd', 'weapons armor gear properties', phb14(EQUIPMENT_14)),
    'srd/spells': phb14('Chapter 11: Spells'),
    ...all('srd', 'magic-weapons magic-armor magic-items', dmg14('Chapter 7: Treasure')),
    'srd/entities': at('mm', undefined, S14),
    srd24: at('phb24', ORIGINS_24, S24),
    'app/feats': told('phb', CLASSES_14),
    'app/alignments': told('phb', PERSON_14),
    ...all('app', 'abilities skills', told('phb', 'Chapter 7: Using Ability Scores')),
    'app/sizes': told('phb', 'Chapter 9: Combat'),
    'app/conditions': told('phb', 'Appendix A: Conditions'),
    app: OURS,
  },
  topics: {
    ...topics14(phb14('Chapter 2: Races'), 'Races'),
    ...topics14(phb14(PERSON_14), 'Alignment, Background, Inspiration'),
    ...topics14(phb14(EQUIPMENT_14), 'Armor, Coins, Expenses, Mounts and Vehicles, Weapons'),
    ...topics14(phb14('Chapter 6: Customization Options'), 'Multiclassing'),
    ...topics14(phb14('Chapter 7: Using Ability Scores'), 'Abilities'),
    ...topics14(phb14('Chapter 8: Adventuring'), 'Between Adventures, Environment, Movement, Resting'),
    ...topics14(phb14('Chapter 9: Combat'), 'Actions in Combat, Attacking, Combat Sequence, Damage and Healing, Mounted Combat, Movement and Position'),
    ...topics14(phb14('Chapter 10: Spellcasting'), 'Spellcasting'),
    ...topics14(phb14('Appendix B: Gods of the Multiverse'), 'Pantheons'),
    ...topics14(phb14('Appendix C: The Planes of Existence'), 'Planes'),
    ...topics14(dmg14('Chapter 7: Treasure'), 'Magic Items'),
    ...topics14(dmg14(), 'Diseases, Madness, Objects, Poisons, Traps'),
    ...topics14(at('mm', 'Introduction', S14), 'Monsters'),
  },
};

const S_CAIRN = { from: 'cairnrpg.com, first edition' };
const cairnAt = (where?: string) => at('cairn', where, S_CAIRN);
const cairn: References = {
  books: { cairn: book('Cairn', 'Yochai Gal', 2020, 'first edition') },
  places: {
    cairn: cairnAt(),
    'cairn/backgrounds': cairnAt('Name & Background'),
    'cairn/character-traits': cairnAt('Character Traits'),
    'cairn/packages': cairnAt('Optional Gear Packages'),
    'cairn/bonus': cairnAt('Starting Gear'),
    'cairn/gear': cairnAt('Equipment List'),
    'cairn/spells': cairnAt('100 Spells'),
    'cairn/relics': cairnAt('Relics'),
    'cairn/entities': { kind: 'web', title: 'cairnrpg.com, Monsters', note: 'From the free collection on the website, not from the printed book.' },
    'app/conditions': told('cairn'),
    app: OURS,
  },
  items: {
    ...each('conditions', 'hidden held burning', OURS),
    ...each('entities', 'root-goblin hooded-men wood-troll frost-elf cobblehounds boggart', cairnAt('Bestiary')),
    ...each('tables', 'background', cairnAt('Name & Background')),
    ...each('tables', 'physique skin hair face speech clothing virtue vice reputation misfortune', cairnAt('Character Traits')),
    ...each('tables', 'armor shield weapon expedition tool trinket bonus spellbook', cairnAt('Starting Gear')),
    'tables/scars': cairnAt('Scars'),
  },
};

const S_BASIC = { from: 'Basic Fantasy Core Rules, 4th Edition, free edition' };
const basicAt = (where?: string) => at('core', where, S_BASIC);
const PEOPLE_BF = 'Part 2: Player Character Information';
const ENCOUNTER_BF = 'Part 5: The Encounter';
const basicFantasy: References = {
  books: { core: book('Basic Fantasy Role-Playing Game Core Rules', 'Basic Fantasy Project', 2023, '4th Edition') },
  places: {
    'basic-fantasy': basicAt(),
    ...all('basic-fantasy', 'races classes weapons armor gear', basicAt(PEOPLE_BF)),
    'basic-fantasy/spells': basicAt('Part 3: Spells'),
    'basic-fantasy/entities': basicAt('Part 6: Monsters'),
    'basic-fantasy/magic-items': basicAt('Part 7: Treasure'),
    'app/conditions': told('core', ENCOUNTER_BF),
    app: OURS,
  },
  items: { 'tables/reaction': told('core', ENCOUNTER_BF) },
};

const S_DW = { from: 'Dungeon World, text under CC BY 3.0' };
const dwAt = (where?: string) => at('dungeon-world', where, S_DW);
const dungeonWorld: References = {
  books: { 'dungeon-world': book('Dungeon World', 'Sage Kobold Productions', 2012) },
  places: {
    'dungeon-world': dwAt(),
    ...all('dungeon-world', 'classes races moves choices sets alignments bonds looks', dwAt('The classes')),
    'dungeon-world/gear': dwAt('Equipment'),
    'dungeon-world/entities': dwAt('Monsters'),
    'app/spells': told('dungeon-world', 'The classes'),
    'app/conditions': told('dungeon-world', 'Playing the Game'),
    app: OURS,
  },
  topics: Object.fromEntries(['Basic', 'Special'].map((kind) => [`moves/${kind}`, dwAt('Moves')])),
};

export const REFERENCES: Record<string, References> = {
  daggerheart, 'twilight-sword': twilightSword, 'dnd5e-2024': fifth2024, 'dnd5e-2014': fifth2014, cairn, 'basic-fantasy': basicFantasy, 'dungeon-world': dungeonWorld,
  freeform: { books: {}, places: { app: OURS } },
};
