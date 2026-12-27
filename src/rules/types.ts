/**
 * Rules data contract. Owned by the "Research rulesets and playability" thread.
 * Lives at src/rules/types.ts in the repo. Plain TypeScript, no React, no three.js.
 *
 * Everything here is plain JSON (no Dates, Maps, classes or functions) except the
 * functions on `Ruleset`, which are pure: same input, same output, no randomness.
 */

/* ------------------------------------------------------------------ games */

export type BuiltInGameId =
  | 'dnd5e-2024' // fifth edition, 2024 rules (SRD 5.2.1)
  | 'dnd5e-2014' // fifth edition, 2014 rules (SRD 5.1)
  | 'daggerheart'
  | 'twilight-sword'
  | 'cairn'
  | 'basic-fantasy'
  | 'dungeon-world'
  | 'freeform'; // no fixed rules: any dice, any sheet

/** Open string so that a homebrew system can have its own id. */
export type GameId = BuiltInGameId | (string & {});

export interface Licence {
  name: string; // "CC BY 4.0"
  url: string;
  /** Must be shown, word for word, on the credits page. */
  attribution: string;
  /** Extra lines the licence asks for (compatibility line, disclaimer). */
  notices?: string[];
}

/** A rulebook that people can have on the shelf. */
export interface Book {
  title: string;
  publisher: string;
  year: number;
  edition?: string;
}

/**
 * Where something comes from. `book`: the text of the rulebook, `retold`: a rule of the book in our own words,
 * `web`: free on a website but in no printed book, `original`: we made it up, `pack`: from somebody's own content.
 */
export interface Place {
  kind: 'book' | 'retold' | 'web' | 'original';
  book?: string; // key into References.books
  title?: string; // when there is no book
  where?: string; // "Chapter 7: Spells"
  page?: number;
  /** What we read it in, when that is not the printed book itself. */
  from?: string;
  note?: string;
}

export interface References {
  books: Record<string, Book>;
  /** "source/collection", or only "source". */
  places: Record<string, Place>;
  /** "collection/id", for single entries that are somewhere else. */
  items?: Record<string, Place>;
  /** "collection/topic", "collection/kind" or "entities/category". */
  topics?: Record<string, Place>;
}

/** A source note, ready to show. Get one with `referenceOf(ruleset, collection, entry)`. */
export interface Reference {
  kind: Place['kind'] | 'pack';
  title: string; // "Player’s Handbook (2024)"
  publisher?: string;
  year?: number;
  where?: string;
  page?: number;
  from?: string;
  /** Everything in one line: "Player’s Handbook (2024), Chapter 7: Spells". */
  line: string;
  /** What to know about it: "Explained in our own words. The page is not confirmed." */
  note?: string;
}

/** Small and synchronous: `GAMES` is in the main bundle and drives the game picker. */
export interface GameMeta {
  id: GameId;
  name: string;
  edition?: string;
  tagline: string; // one line
  pitch: string; // two or three sentences for someone who has never played
  tone: string[];
  complexity: 1 | 2 | 3 | 4 | 5;
  players: { min: number; max: number; ideal: string };
  sessionLength: string;
  needsGameMaster: boolean;
  /** What the game calls the person running it: "Dungeon Master", "Game Master"... */
  gameMasterTitle: string;
  coreDice: string; // "2d12", "d20", "d12 roll-under"
  dice: DieKind[]; // the dice worth showing for this game
  levels: { min: number; max: number; label: string };
  theme: { primary: string; secondary: string; accent: string; surface: string; ink: string };
  coverage: 'complete' | 'core' | 'mechanics-only';
  /** Plain words: what is included and what the player has to add from their own book. */
  coverageNote: string;
  licence: Licence;
}

/* ------------------------------------------------------------------- dice */

export type DieKind = 'd2' | 'd3' | 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20' | 'd100' | 'fate' | (string & {});

/** One group of identical dice in a roll. `role` lets the tray colour them and lets rules read them. */
export interface DiceGroup {
  sides: number;
  count: number;
  role: string; // "main", "hope", "fear", "advantage", "disadvantage", "damage", "bonus"
  label?: string;
  color?: string; // suggested hex
  keep?: { mode: 'highest' | 'lowest'; count: number };
  sign?: 1 | -1; // -1 for a die that is subtracted (Daggerheart disadvantage)
  /** Roll again and add on this value or higher. */
  explode?: number;
  /** Reroll dice showing `below` or less: once, or until they are higher. */
  reroll?: { below: number; once: boolean };
  /** Treat anything lower as this value. */
  minimum?: number;
  /** Count dice at or above this value instead of adding them up. */
  success?: number;
  /** Custom faces, one per side. */
  faces?: (number | string)[];
}

/** A request to roll. Sheets, stat blocks and boards all hand this to the dice tray. */
export interface RollSpec {
  label: string;
  gameId: GameId;
  rollType: string; // a RollType id of that game, or "damage" / "free"
  dice: DiceGroup[];
  modifier: number;
  /** Named parts of the modifier, so the result can explain itself. */
  parts?: { label: string; value: number }[];
  target?: { label: string; value: number };
  damageType?: string;
  /** Lowest number on the d20 that is a critical hit, when it is not only a 20 (a champion: 19). */
  critical?: number;
  notation: string; // "2d12+2", always filled in, for the log
}

export interface RollType {
  id: string;
  /** Heading for sorting the quick-roll buttons: "Core", "Combat", "Rest", "Game master". */
  group: string;
  label: string;
  help: string;
  dice: DiceGroup[];
  /** What advantage and disadvantage do to this roll. */
  edge: 'keep-of-two-d20' | 'add-d6' | 'keep-of-two' | 'plus-minus' | 'none';
  compare: 'total-at-least' | 'at-most' | 'bands' | 'none';
  targetLabel?: string; // "DC", "Difficulty", "Attribute"
  targets?: { label: string; value: number }[]; // difficulty ladder
}

export interface RolledDie {
  sides: number;
  value: number;
  role: string;
  dropped?: boolean;
}

export interface RollOutcome {
  tone: 'critical' | 'success' | 'mixed' | 'failure' | 'fumble' | 'neutral';
  total: number;
  title: string; // "Success with Hope"
  detail: string; // one sentence a beginner understands
  /** What to change at the table because of this roll. */
  effects: { resource: string; amount: number; who: 'roller' | 'game-master' | 'party' }[];
}

/* ---------------------------------------------------- options (compendium) */

/** One thing a player or GM can pick or look up: a class, a spell, a sword, a domain card. */
export interface RuleOption {
  id: string; // kebab-case, unique inside its collection
  name: string;
  /** One plain sentence. Always present. */
  summary: string;
  /** Full rules text in Markdown, where the licence allows it. */
  text?: string;
  source: string; // key into Ruleset.sources
  /** The place in a printed book, when it is known better than for the whole collection. `book` is a key of References.books. */
  printed?: { book: string; where?: string; page?: number };
  tags: string[];
  /** Values the filter UI uses: { level: 3, school: "Evocation", domain: "Arcana" }. */
  facets: Record<string, string | number | boolean | string[]>;
  features?: Feature[];
  /** Parent option, such as the class of a subclass. */
  parent?: string;
  beginner?: { difficulty: 1 | 2 | 3; playstyle: string; tip?: string };
  icon?: string;
  /** Only on species, ancestry and kin: how the 3D figure should differ. */
  look?: LookHint;
  /** Game-specific numbers used by `derive`. */
  data?: Record<string, unknown>;
  homebrew?: boolean;
}

export interface Feature {
  id: string;
  name: string;
  text: string;
  level?: number;
  source?: string; // "Wizard", "Elf"
  /** The rulebook it stands in. Every feature on a sheet has it. */
  reference?: Reference;
  /**
   * Limited uses, shown as pips on the sheet. `per` is what gives all of them back, `partly` gives back only so many:
   * two rages a day, and one of them again after a short rest.
   */
  uses?: { max: number; per: Refresh; partly?: { per: Refresh; amount: number } };
  roll?: RollSpec;
}

/**
 * What gives a used-up thing back. "rest" means any rest, "short rest" and "long rest" only that kind.
 * A rest lists in `restores` every one of these words that it covers, so compare for equality and nothing else.
 */
export type Refresh = 'rest' | 'short rest' | 'long rest' | 'scene' | 'session' | 'day' | 'dawn' | (string & {});

export interface CollectionDef {
  id: string; // "classes", "spells", "domain-cards", "weapons"
  label: string;
  singular: string;
  help: string;
  /** Order matters: this is the order of the filter bar. */
  facets: { key: string; label: string; type: 'choice' | 'number' | 'toggle' }[];
}

export interface LookHint {
  build: 'small' | 'slim' | 'average' | 'stocky' | 'tall' | 'huge';
  heightCm: [number, number];
  skinTones: string[]; // hex
  hairColors?: string[];
  eyeColors?: string[];
  /** "pointed-ears", "horns", "tail", "scales", "fur", "beak", "wings", "tusks", "beard", "snout", "cat-ears"... */
  features: string[];
}

/* ------------------------------------------------------ character creation */

/** Values are plain JSON. Key = Field.id. */
export type ChoiceValue = string | number | boolean | string[] | Record<string, number> | Record<string, string>;
export type Choices = Record<string, ChoiceValue>;

/** `steps(choices)` returns these in order. They change as earlier choices are made. */
export interface CreationStep {
  id: string;
  title: string;
  help: string; // what this step means, for a beginner
  fields: Field[];
  optional?: boolean;
}

export type Field = PickField | AssignField | PointsField | TextField | NumberField;

interface FieldBase {
  id: string;
  label: string;
  help?: string;
  optional?: boolean;
  /** May be chosen again after this rest, such as prepared spells. The sheet can offer the field there. */
  again?: Refresh;
}
/** Choose `min` to `max` options. Value: string[] of option ids. */
export interface PickField extends FieldBase {
  kind: 'pick';
  collection: string;
  /** The ids allowed now, already filtered by earlier choices. */
  options: string[];
  min: number;
  max: number;
  /** The same option may be taken more than once. */
  repeat?: boolean;
  /** With `repeat`: how often each option may be taken. Options that are not listed have no limit. */
  limits?: Record<string, number>;
  layout: 'cards' | 'list' | 'chips';
  suggested?: string[];
}
/** Put each number on one slot. Value: Record<slotId, number>. */
export interface AssignField extends FieldBase {
  kind: 'assign';
  slots: { id: string; label: string; help: string }[];
  values: number[];
  suggested?: Record<string, number>;
  /** Other ways to get the numbers, such as rolling 4d6 or point buy. */
  methods?: { id: string; label: string; values?: number[]; roll?: RollSpec; points?: PointsRule }[];
}
/** Spend a budget. Value: Record<slotId, number>. */
export interface PointsField extends FieldBase {
  kind: 'points';
  slots: { id: string; label: string; help: string }[];
  rule: PointsRule;
  suggested?: Record<string, number>;
}
export interface PointsRule {
  budget: number;
  min: number;
  max: number;
  start: number;
  /** cost[value] = total cost of having that value. Without it each step costs 1. */
  cost?: Record<string, number>;
}
export interface TextField extends FieldBase {
  kind: 'text';
  multiline?: boolean;
  placeholder?: string;
  suggestions?: string[];
}
export interface NumberField extends FieldBase {
  kind: 'number';
  min: number;
  max: number;
  start: number;
}

export interface Problem {
  stepId: string;
  fieldId?: string;
  message: string; // plain words: "Choose 1 more skill."
  severity: 'todo' | 'error' | 'warning';
}

/** Every number on the sheet, worked out from the choices. Never stored: always recomputed. */
export interface DerivedSheet {
  gameId: GameId;
  level: number;
  headline: string; // "Level 1 Elf Wizard"
  traits: {
    id: string;
    label: string;
    short: string;
    score?: number;
    modifier: number;
    /** What to print large, where that is not the modifier with its sign: "7" in a game where you roll under it. */
    shown?: string;
    help: string;
    roll: RollSpec;
  }[];
  /** Things that go up and down in play. The sheet stores the current value under the same id. */
  vitals: Vital[];
  stats: { id: string; label: string; value: string; detail?: string; help: string }[]; // AC, Evasion, Speed...
  /**
   * `shown` as for `traits`: what to print instead of the modifier. `group` is a heading of their own for some of them,
   * such as "Saving throws". The ones without it stand under `skillsLabel`.
   */
  skills: { id: string; label: string; trait: string; modifier: number; shown?: string; trained: 0 | 0.5 | 1 | 2; group?: string; roll: RollSpec }[];
  attacks: { id: string; name: string; attack?: RollSpec; damage?: RollSpec; range: string; text: string }[];
  features: Feature[];
  /** Heading and help for `skills`, when the game calls them something else ("Experiences", "Moves"). */
  skillsLabel?: string;
  skillsHelp?: string;
  /** Spells, domain cards, songs... grouped for display. Ids point into `collection`. */
  powers: {
    label: string;
    collection: string;
    ids: string[];
    note?: string;
    /** How many of these can be ready at once: a Daggerheart loadout, prepared spells. */
    limit?: number;
    /** Rolls that belong to an option, by its id: the roll to cast it, a healing die, a saving throw. */
    rolls?: Record<string, RollSpec[]>;
  }[];
  proficiencies: { label: string; values: string[] }[];
  inventory: { id?: string; name: string; quantity: number; note?: string }[];
  /** Movement on the board. */
  speedFeet: number;
  size: Size;
  /** Others that come along and can stand on the board: an animal companion, a familiar. */
  companions?: Entity[];
  /** What this character may choose to do in a rest, by the id of the rest in `PlayRules.rests`. */
  restMoves?: Record<string, RestChoice>;
}

/** "Pick two of these." The rolls already have the numbers of this character in them. */
export interface RestChoice {
  /** How many moves may be taken. Left out: as many as the character can pay for. */
  pick?: number;
  /** The same move may be taken twice. */
  repeat?: boolean;
  moves: RestMove[];
}
export interface RestMove {
  id: string;
  label: string; // "Tend to your wounds"
  help: string;
  /**
   * What it does to the vitals of the sheet. "all" makes one as good as new. A number or a roll makes it that much
   * better: fewer marks in the "damage" style, more points in the "pool" style, never past the end. "same" repeats
   * the result of the roll before it.
   */
  gives: { vital: string; amount: 'all' | 'same' | number | RollSpec }[];
  /** What it uses up: a Hit Die, one of the vitals of the sheet. */
  cost?: { vital: string; amount: number };
  /** May be done for somebody else instead: "your wounds, or a friend's". */
  friend?: true;
}

export interface Vital {
  id: string; // "hp", "stress", "hope", "armor", "stamina", "slots-1"
  label: string;
  max: number;
  start: number;
  /** "damage" counts marks up from 0 (Daggerheart HP); "pool" counts down from max (5E HP). */
  style: 'pool' | 'damage';
  display: 'bar' | 'pips';
  color: string;
  help: string;
  /** Goes back to `start` by itself after this. Things a player has to spend a rest move on have none. */
  recovers?: Refresh;
}

/* ---------------------------------------------------- entities on the board */

export type Size = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'gargantuan';

export interface Entity {
  id: string;
  gameId: GameId;
  name: string;
  summary: string;
  category: string; // "Undead", "Dragon", "Solo", "Npc"
  role?: string; // Daggerheart type: "Bruiser", "Minion"...
  size: Size;
  squares: number; // footprint per side: 1, 2, 3, 4
  /** Sort and filter by `value`, show `text`: { label: "CR", value: 0.25, text: "1/4" }. */
  challenge: { label: string; value: number; text: string };
  tags: string[];
  source: string;
  /** The place in a printed book, when it is known better than for the whole collection. `book` is a key of References.books. */
  printed?: { book: string; where?: string; page?: number };
  model: ModelHint;
  description?: string;
  vitals: Vital[];
  stats: { id: string; label: string; value: string; detail?: string }[];
  traits: { id: string; label: string; short: string; score?: number; modifier: number }[];
  speedFeet: number;
  speeds?: Record<string, number>; // fly, swim, climb, burrow
  actions: EntityAction[];
  /** Threat or legendary actions: how many turns it takes in a round. Default 1. */
  turnsPerRound?: number;
  homebrew?: boolean;
}

/** A place with its own rules (Daggerheart environments, Twilight Sword landmarks). */
export interface Environment {
  id: string;
  gameId: GameId;
  name: string;
  summary: string;
  category: string; // "Exploration", "Social", "Traversal", "Event"
  challenge: { label: string; value: number; text: string };
  difficulty?: string;
  impulses?: string[];
  /** Entity ids that belong here, grouped by the heading in the source. */
  foes: { label: string; ids: string[] }[];
  features: { name: string; kind: EntityAction['kind']; text: string; question?: string; cost?: { resource: string; amount: number } }[];
  /** Words for matching a preset board: "tavern", "river", "graveyard". */
  boardTags: string[];
  source: string;
  /** The place in a printed book, when it is known better than for the whole collection. `book` is a key of References.books. */
  printed?: { book: string; where?: string; page?: number };
}

export interface EntityAction {
  id: string;
  name: string;
  kind: 'trait' | 'action' | 'bonus' | 'reaction' | 'legendary' | 'lair' | 'passive' | 'fear';
  /** Twilight Sword: the number on the d4 or d6 that picks this action. */
  number?: number;
  text: string;
  attack?: RollSpec;
  damage?: RollSpec[];
  save?: { trait: string; target: number };
  reachFeet?: number;
  rangeFeet?: number;
  area?: { shape: 'cone' | 'line' | 'sphere' | 'cube' | 'cylinder' | 'emanation'; feet: number };
  recharge?: string; // "5-6", "3/day"
  cost?: { resource: string; amount: number };
}

/** Enough for a figure builder to make a fitting 3D model without knowing the monster by name. */
export interface ModelHint {
  archetype: ModelArchetype;
  colors: { primary: string; secondary: string; accent: string };
  features: string[]; // "horns", "wings", "tail", "spikes", "glow", "tentacles", "shell", "mane"...
  held?: string[]; // "sword", "bow", "staff", "shield", "axe", "club", "spear"
  heightFeet: number;
}

export type ModelArchetype =
  | 'humanoid' | 'giant' | 'skeleton' | 'ghost' | 'winged-humanoid' | 'quadruped' | 'hoofed'
  | 'dragon' | 'dinosaur' | 'serpent' | 'worm' | 'avian' | 'insect' | 'spider' | 'crab' | 'aquatic'
  | 'tentacled' | 'ooze' | 'cube' | 'plant' | 'tree' | 'elemental' | 'construct' | 'swarm'
  | 'centaur' | 'orb' | 'object';

/* --------------------------------------------------------------- at the table */

export interface Condition {
  id: string;
  name: string;
  summary: string;
  text: string;
  icon: string;
  color: string;
  good?: boolean;
}

export interface PlayRules {
  turns: 'initiative' | 'spotlight' | 'sides' | 'free';
  turnHelp: string;
  /** Initiative roll for a creature with this modifier, when the game has one. */
  initiative?: RollSpec;
  /** Who goes first: the highest number (when this is left out) or the lowest. */
  initiativeOrder?: 'high' | 'low';
  grid: { feetPerSquare: number; ranges: { id: string; label: string; feet: number; help: string }[] };
  /** Table-wide counters, such as the GM's Fear or a doom clock. */
  tableResources: { id: string; label: string; owner: 'game-master' | 'party'; start: number; max: number; help: string }[];
  /**
   * `restores` names everything that comes back by itself, in the words of `Refresh`. `gains` is what the table gets:
   * the Game Master's Fear, 1d4 and 1 more for each hero.
   */
  rests: {
    id: string;
    label: string;
    help: string;
    restores: Refresh[];
    gains?: { resource: string; amount: number | RollSpec; perHero?: number }[];
  }[];
  /** What everybody forgets when a turn or a round begins, one short sentence each. */
  turnStart?: string[];
  difficulties: { label: string; value: number }[];
  /** What a player can do on a turn, as short cards. */
  actions: { id: string; name: string; summary: string; text: string }[];
}

export interface Guide {
  /** Read in five minutes before the first game. */
  sections: { id: string; title: string; body: string; tryRoll?: RollSpec }[];
  glossary: { term: string; meaning: string }[];
  playerTips: string[];
  gameMasterTips: string[];
  /** The order of a first session, step by step. */
  firstSession: { title: string; body: string }[];
}

/* ----------------------------------------------------------------- ruleset */

export interface RulesetData {
  meta: GameMeta;
  sources: Record<string, { label: string; licence: Licence }>;
  /** Which printed books the sources stand in. Read it with `referenceOf`. */
  references?: References;
  collectionDefs: CollectionDef[];
  collections: Record<string, RuleOption[]>;
  entities: Entity[];
  environments: Environment[];
  conditions: Condition[];
  rollTypes: RollType[];
  play: PlayRules;
  guide: Guide;
  /** Ideas at the roll of a die for whoever runs the game. */
  tables?: RollTable[];
  /** Names that fit the game, for a hero or for somebody you just met. */
  names?: NameList[];
  /** Ready to run, from the first sentence to the last fight. */
  adventures?: Adventure[];
  /** True when the options come from a content pack that is not loaded yet. */
  needsPack?: boolean;
}

/** Roll the dice and read the row: weather, treasure, people on the road. */
export interface RollTable {
  id: string;
  name: string; // "What is in the chest?"
  help: string;
  group: string; // "Treasure", "Travel", "People"
  roll: RollSpec;
  rows: { from: number; to: number; text: string; ref?: { collection: string; id: string } }[];
}

export interface NameList {
  id: string;
  label: string; // "Kedi"
  /** The ids of the options it belongs to: a species, a class. */
  for?: string[];
  first: string[];
  last?: string[];
}

/** A first adventure. Everything in it is our own. */
export interface Adventure {
  id: string;
  name: string;
  summary: string; // one sentence for the list
  level: number;
  players: string; // "3 to 5"
  minutes: number;
  /** What the game master knows and the players don't. Markdown. */
  background: string;
  /** What to get ready: read this, print that. */
  prepare: string[];
  /** Read out loud before the first scene. */
  opening: string;
  scenes: Scene[];
  people: { id: string; name: string; role: string; wants: string; voice: string; model?: ModelHint; entity?: string }[];
  /** Heroes to start with right away. */
  heroes: { id: string; name: string; pitch: string; choices: Choices }[];
  /** Where the story can go next. */
  hooks: string[];
}

export interface Scene {
  id: string;
  title: string;
  kind: 'talk' | 'explore' | 'puzzle' | 'fight' | 'rest' | 'ending';
  minutes: number;
  readAloud: string;
  /** For the game master only. Markdown. */
  notes: string;
  /**
   * Rolls that are likely to come up. `trait` is the id of an entry in `DerivedSheet.traits` or `.skills`: take that roll
   * from the hero's own sheet, and from `roll` what the scene decides, its target or its modifier. Without a trait,
   * throw `roll` as it is.
   */
  checks: { label: string; when: string; trait?: string; roll: RollSpec; success: string; failure: string }[];
  /** Who stands on the board. `perHero` adds one for that many heroes: 1 = one each, 2 = one for every two. */
  foes: { entity: string; count: number; perHero?: number; note?: string }[];
  /** Words for finding a preset board: "tavern", "river", "graveyard". */
  boardTags: string[];
  treasure?: string;
  /** Where it can go from here. */
  next: { label: string; scene: string }[];
}

/** What `loadRuleset(gameId)` resolves to. */
export interface Ruleset extends RulesetData {
  steps(choices: Choices): CreationStep[];
  check(choices: Choices): Problem[];
  derive(choices: Choices): DerivedSheet;
  /** A complete, legal character. `pick(n)` returns an integer from 0 to n-1; the caller supplies the randomness. */
  quickBuild(pick: (n: number) => number, fixed?: Choices): Choices;
  interpret(spec: RollSpec, dice: RolledDie[]): RollOutcome;
  /** Applies advantage (+n), disadvantage (-n) or neither to a roll the way this game does it. */
  withEdge(spec: RollSpec, edge: number): RollSpec;
  /** Suggested strength of an encounter for a party. */
  encounter?(party: { level: number }[], foes: Entity[]): EncounterRating;
  /**
   * What a hit does in this game: how much HP to lose or how many boxes to mark. Works for characters and
   * for creatures. Pure: apply `changes` yourself.
   */
  takeDamage(target: DamageTarget, hit: DamageHit): DamageResult;
  /** Stronger or elemental versions of a foe (Twilight Sword colours, Daggerheart tiers). */
  variants?: { id: string; label: string; help: string; color?: string }[];
  applyVariant?(entity: Entity, variantId: string): Entity;
}

export interface EncounterRating {
  label: string; // "A fair fight"
  detail: string;
  points: number;
  budget: number;
  /** For a gauge: 0 is trivial, 1 is exactly the budget, 2 is far too much. */
  ratio: number;
}

export interface DamageTarget {
  /** Current value of each vital, by Vital.id. */
  vitals: Record<string, number>;
  /** Highest value of each vital, by Vital.id. */
  max: Record<string, number>;
  /** Derived stats or entity stats, by id: thresholds, armour, resistances. */
  stats?: Record<string, string>;
}
export interface DamageHit {
  amount: number;
  type?: string; // "fire", "physical"
  critical?: boolean;
  /** The person's own call: half, none or double, when a rule or the game master says so. */
  adjust?: 'half' | 'none' | 'double';
  /** Armour slots the target marks to soften the blow (Daggerheart). */
  armor?: number;
}
export interface DamageResult {
  /** Add `delta` to the current value of the vital. */
  changes: { vital: string; delta: number }[];
  title: string; // "Major damage: mark 2 Hit Points"
  detail: string;
  /** The target has fallen. */
  down: boolean;
}

/** A file the user can import: homebrew, or content typed in from their own book. */
export interface ContentPack {
  format: 'tabletop-content-pack';
  version: 1;
  id: string;
  name: string;
  gameId: GameId;
  author?: string;
  collections: Record<string, RuleOption[]>;
  entities: Entity[];
  environments?: Environment[];
  conditions?: Condition[];
  tables?: RollTable[];
  names?: NameList[];
  adventures?: Adventure[];
  /** Shown on the credits page while the pack is loaded. */
  licence?: Licence;
  /** Where the options come from, when it is more than one place. Keys match RuleOption.source. */
  sources?: Record<string, { label: string; licence: Licence }>;
  /** True when this pack holds a game's whole set of options, so nothing is missing any more. */
  complete?: boolean;
}

/* The module exports (src/rules/index.ts):
 *   GAMES: GameMeta[]                                  sync, tiny
 *   loadRuleset(gameId): Promise<Ruleset>              lazy, one chunk per game, cached
 *   withPacks(ruleset, packs: ContentPack[]): Ruleset  adds homebrew
 *   validatePack(json: unknown): { pack?: ContentPack; errors: string[] }
 */
