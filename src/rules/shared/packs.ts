import type {
  Condition,
  ContentPack,
  Entity,
  Environment,
  ModelArchetype,
  NameList,
  RollTable,
  RuleOption,
  Ruleset,
  RulesetData,
  Size,
} from '../types';
import { group, spec } from './roll';
import { dataOnly, type BuiltRuleset } from './ruleset';

/* ----------------------------------------------------------------- adding packs */

/** Later entries win over earlier ones with the same id, and keep the place of the one they replace. */
function mergeById<T extends { id: string }>(base: readonly T[], extra: readonly T[]): T[] {
  if (!extra.length) return [...base];
  const merged = new Map(base.map((entry) => [entry.id, entry]));
  for (const entry of extra) merged.set(entry.id, entry);
  return [...merged.values()];
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The first sentence or so, without Markdown signs, for lists. */
function firstLine(text: string | undefined): string {
  const line = (text ?? '').split('\n').find((entry) => entry.trim()) ?? '';
  const words = line.replace(/[*_#`>|]/g, '').trim();
  return words.length <= 160 ? words : `${words.slice(0, 157).replace(/\s+\S*$/, '')}…`;
}

/** Turns "magic-items" into a heading for a collection that only a pack knows. */
function defFor(id: string): RulesetData['collectionDefs'][number] {
  const label = capitalise(id.replace(/[-_]+/g, ' '));
  return { id, label, singular: label.replace(/s$/, ''), help: '', facets: [] };
}

export function mergePacks(data: RulesetData, packs: readonly ContentPack[]): RulesetData {
  const mine = packs.filter((pack) => pack.gameId === data.meta.id);
  if (!mine.length) return data;
  let next: RulesetData = {
    ...data,
    sources: { ...data.sources },
    collections: { ...data.collections },
    collectionDefs: [...data.collectionDefs],
  };
  for (const pack of mine) {
    const licence = pack.licence ?? {
      name: 'Your own content',
      url: '',
      attribution: pack.author ? `${pack.name}, by ${pack.author}` : pack.name,
    };
    next.sources[pack.id] = { label: pack.name, licence };
    for (const [key, source] of Object.entries(pack.sources ?? {})) next.sources[key] = source;
    const from = (source: string) => (next.sources[source] ? source : pack.id);

    for (const [collection, options] of Object.entries(pack.collections)) {
      if (!next.collectionDefs.some((def) => def.id === collection)) next.collectionDefs.push(defFor(collection));
      // An option may only fill in the text or the numbers of one that is already there.
      const known = new Map((next.collections[collection] ?? []).map((option) => [option.id, option]));
      next.collections[collection] = mergeById(
        next.collections[collection] ?? [],
        options.map((option) => {
          const old = known.get(option.id);
          return {
            ...old,
            ...option,
            // A pack may leave the summary out. The one in the app stays, or the text has to do.
            summary: option.summary || old?.summary || firstLine(option.text) || option.name,
            source: from(option.source),
            data: { ...old?.data, ...option.data },
            ...(old?.look && !option.look ? { look: old.look } : {}),
          };
        }),
      );
    }
    next = {
      ...next,
      entities: mergeById(
        next.entities,
        pack.entities.map((entity) => ({ ...entity, gameId: data.meta.id, source: from(entity.source) })),
      ),
      environments: mergeById(
        next.environments,
        (pack.environments ?? []).map((place) => ({ ...place, gameId: data.meta.id, source: from(place.source) })),
      ),
      conditions: mergeById(next.conditions, pack.conditions ?? []),
      ...(pack.tables?.length ? { tables: mergeById(next.tables ?? [], pack.tables) } : {}),
      ...(pack.names?.length ? { names: mergeById(next.names ?? [], pack.names) } : {}),
      ...(pack.adventures?.length ? { adventures: mergeById(next.adventures ?? [], pack.adventures) } : {}),
    };
  }
  const complete = mine.some((pack) => pack.complete);
  if (complete) {
    next = {
      ...next,
      needsPack: false,
      meta: { ...next.meta, coverage: 'complete', coverageNote: `Everything from ${mine.find((pack) => pack.complete)?.name} is loaded.` },
    };
  }
  return next;
}

/** Adds homebrew and content from someone's own book. The rules then work with it like with everything else. */
export function withPacks(ruleset: Ruleset, packs: ContentPack[]): Ruleset {
  const mine = packs.filter((pack) => pack.gameId === ruleset.meta.id);
  if (!mine.length) return ruleset;
  const { rebuild } = ruleset as BuiltRuleset;
  if (!rebuild) throw new Error(`The rules of "${ruleset.meta.name}" can't take content packs`);
  return rebuild(mergePacks(dataOnly(ruleset), mine));
}

/* ----------------------------------------------------------------- reading a file */

type Json = Record<string, unknown>;

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
const SIZES = new Set<Size>(['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']);
const SQUARES: Record<Size, number> = { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };
const ARCHETYPES = new Set<ModelArchetype>([
  'humanoid', 'giant', 'skeleton', 'ghost', 'winged-humanoid', 'quadruped', 'hoofed', 'dragon', 'dinosaur', 'serpent',
  'worm', 'avian', 'insect', 'spider', 'crab', 'aquatic', 'tentacled', 'ooze', 'cube', 'plant', 'tree', 'elemental',
  'construct', 'swarm', 'centaur', 'orb', 'object',
]);

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const strings = (value: unknown): string[] => list(value).filter((entry): entry is string => typeof entry === 'string');

export function slug(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f’']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** A copy without keys that could change how objects behave. */
function clean<T>(value: T): T {
  if (Array.isArray(value)) return value.map(clean) as T;
  if (!isObject(value)) return value;
  const copy: Json = {};
  for (const key of Object.keys(value)) if (!UNSAFE.has(key)) copy[key] = clean(value[key]);
  return copy as T;
}

function readOption(raw: unknown, packId: string): RuleOption | null {
  if (!isObject(raw)) return null;
  const name = str(raw.name).trim();
  const id = str(raw.id).trim() || slug(name);
  if (!id || !name) return null;
  const text = str(raw.text);
  return {
    ...(raw as Partial<RuleOption>),
    id,
    name,
    summary: str(raw.summary),
    ...(text ? { text } : {}),
    source: str(raw.source, packId),
    tags: strings(raw.tags),
    facets: isObject(raw.facets) ? (raw.facets as RuleOption['facets']) : {},
    ...(Array.isArray(raw.features)
      ? {
          features: raw.features.filter(isObject).map((feature, index) => ({
            ...feature,
            id: str(feature.id) || `${id}/${slug(str(feature.name)) || index}`,
            name: str(feature.name, 'Feature'),
            text: str(feature.text),
          })),
        }
      : {}),
    ...(isObject(raw.data) ? { data: raw.data } : {}),
  };
}

export function readEntity(raw: unknown, gameId: string, packId: string): Entity | null {
  if (!isObject(raw)) return null;
  const name = str(raw.name).trim();
  const id = str(raw.id).trim() || slug(name);
  if (!id || !name) return null;
  const size = SIZES.has(raw.size as Size) ? (raw.size as Size) : 'medium';
  const challenge = isObject(raw.challenge) ? raw.challenge : {};
  const model = isObject(raw.model) ? raw.model : {};
  const colors = isObject(model.colors) ? model.colors : {};
  const vitals = list(raw.vitals).filter(isObject);
  return {
    ...(raw as Partial<Entity>),
    id,
    gameId,
    name,
    summary: str(raw.summary) || str(raw.description).slice(0, 160),
    category: str(raw.category, 'Homebrew'),
    size,
    squares: Math.min(12, Math.max(1, Math.round(num(raw.squares, SQUARES[size])))),
    challenge: {
      label: str(challenge.label, 'Level'),
      value: num(challenge.value, 1),
      text: str(challenge.text) || String(num(challenge.value, 1)),
    },
    tags: strings(raw.tags),
    source: str(raw.source, packId),
    model: {
      archetype: ARCHETYPES.has(model.archetype as ModelArchetype) ? (model.archetype as ModelArchetype) : 'humanoid',
      colors: {
        primary: str(colors.primary, '#7d7a8c'),
        secondary: str(colors.secondary, '#4b4858'),
        accent: str(colors.accent, '#f2b134'),
      },
      features: strings(model.features),
      ...(Array.isArray(model.held) ? { held: strings(model.held) } : {}),
      heightFeet: num(model.heightFeet, 6),
    },
    vitals: (vitals.length ? vitals : [{ id: 'hp', label: 'Hit Points', max: 10 }]).map((vital) => {
      const max = Math.max(0, num(vital.max, 10));
      return {
        id: str(vital.id, 'hp'),
        label: str(vital.label, 'Hit Points'),
        max,
        start: num(vital.start, vital.style === 'damage' ? 0 : max),
        style: vital.style === 'damage' ? ('damage' as const) : ('pool' as const),
        display: vital.display === 'pips' ? ('pips' as const) : ('bar' as const),
        color: str(vital.color, '#d64545'),
        help: str(vital.help),
      };
    }),
    stats: list(raw.stats)
      .filter(isObject)
      .map((stat) => ({
        id: str(stat.id) || slug(str(stat.label)),
        label: str(stat.label, 'Stat'),
        value: typeof stat.value === 'number' ? String(stat.value) : str(stat.value),
        ...(stat.detail ? { detail: str(stat.detail) } : {}),
      })),
    traits: list(raw.traits).filter(isObject) as unknown as Entity['traits'],
    speedFeet: num(raw.speedFeet, 30),
    actions: list(raw.actions)
      .filter(isObject)
      .map((action, index) => ({
        ...action,
        id: str(action.id) || `${id}-${index + 1}`,
        name: str(action.name, 'Action'),
        kind: str(action.kind, 'action') as Entity['actions'][number]['kind'],
        text: str(action.text),
      })),
    homebrew: raw.homebrew !== false,
  };
}

function readEnvironment(raw: unknown, gameId: string, packId: string): Environment | null {
  if (!isObject(raw)) return null;
  const name = str(raw.name).trim();
  const id = str(raw.id).trim() || slug(name);
  if (!id || !name) return null;
  const challenge = isObject(raw.challenge) ? raw.challenge : {};
  return {
    ...(raw as Partial<Environment>),
    id,
    gameId,
    name,
    summary: str(raw.summary),
    category: str(raw.category, 'Place'),
    challenge: {
      label: str(challenge.label, 'Tier'),
      value: num(challenge.value, 1),
      text: str(challenge.text) || String(num(challenge.value, 1)),
    },
    foes: list(raw.foes)
      .filter(isObject)
      .map((foe) => ({ label: str(foe.label), ids: strings(foe.ids) })),
    features: list(raw.features)
      .filter(isObject)
      .map((feature) => ({
        ...feature,
        name: str(feature.name, 'Feature'),
        kind: str(feature.kind, 'passive') as Environment['features'][number]['kind'],
        text: str(feature.text),
      })),
    boardTags: strings(raw.boardTags),
    source: str(raw.source, packId),
  };
}

/** A list of ideas. The rows may be plain sentences: then the die has as many sides as there are rows. */
function readTable(raw: unknown, gameId: string): RollTable | null {
  if (!isObject(raw)) return null;
  const name = str(raw.name).trim();
  const rows = list(raw.rows).flatMap((row, index) => {
    if (typeof row === 'string') return [{ from: index + 1, to: index + 1, text: row }];
    return isObject(row) && str(row.text) ? [{ ...row, from: num(row.from, index + 1), to: num(row.to, num(row.from, index + 1)), text: str(row.text) }] : [];
  });
  if (!name || !rows.length) return null;
  const highest = Math.max(...rows.map((row) => row.to));
  const known = isObject(raw.roll) && Array.isArray(raw.roll.dice) ? (raw.roll as unknown as RollTable['roll']) : undefined;
  return {
    id: str(raw.id).trim() || slug(name),
    name,
    help: str(raw.help),
    group: str(raw.group, 'Your own'),
    roll: known ?? spec({ label: name, gameId, rollType: 'table', dice: [group(1, Math.max(2, highest))] }),
    rows,
  };
}

function readNames(raw: unknown): NameList | null {
  if (!isObject(raw)) return null;
  const label = str(raw.label).trim();
  const first = strings(raw.first);
  if (!label || !first.length) return null;
  const last = strings(raw.last);
  return { id: str(raw.id).trim() || slug(label), label, first, ...(last.length ? { last } : {}), ...(Array.isArray(raw.for) ? { for: strings(raw.for) } : {}) };
}

/**
 * Reads a pack file. Small gaps are filled in, so that someone can write a pack by hand with just names
 * and texts. `errors` are in plain words and name the entry.
 */
export function validatePack(json: unknown): { pack?: ContentPack; errors: string[] } {
  const errors: string[] = [];
  if (!isObject(json)) return { errors: ['This file is not a content pack.'] };
  const raw = clean(json);
  if (raw.format !== 'tabletop-content-pack') return { errors: ['This file is not a content pack for this app.'] };
  if (raw.version !== 1) return { errors: ['This pack was made for a newer version of the app.'] };
  const name = str(raw.name).trim();
  const gameId = str(raw.gameId).trim();
  if (!name) errors.push('The pack has no name.');
  if (!gameId) errors.push('The pack does not say which game it is for.');
  if (errors.length) return { errors };
  const id = str(raw.id).trim() || slug(name);

  const collections: Record<string, RuleOption[]> = {};
  for (const [collection, options] of Object.entries(isObject(raw.collections) ? raw.collections : {})) {
    const read: RuleOption[] = [];
    list(options).forEach((option, index) => {
      const result = readOption(option, id);
      if (result) read.push(result);
      else errors.push(`${collection}, entry ${index + 1}: it needs a name.`);
    });
    collections[collection] = read;
  }
  const readAll = <T>(entries: unknown, what: string, read: (entry: unknown) => T | null): T[] =>
    list(entries).flatMap((entry, index) => {
      const result = read(entry);
      if (result) return [result];
      errors.push(`${what} ${index + 1}: it needs a name.`);
      return [];
    });
  const entities = readAll(raw.entities, 'Creature', (entry) => readEntity(entry, gameId, id));
  const environments = readAll(raw.environments, 'Place', (entry) => readEnvironment(entry, gameId, id));
  const conditions = readAll<Condition>(raw.conditions, 'Condition', (entry) =>
    isObject(entry) && str(entry.name)
      ? {
          id: str(entry.id) || slug(str(entry.name)),
          name: str(entry.name),
          summary: str(entry.summary),
          text: str(entry.text),
          icon: str(entry.icon, 'circle-alert'),
          color: str(entry.color, '#8a6fd1'),
          ...(entry.good === true ? { good: true } : {}),
        }
      : null,
  );
  const tables = readAll(raw.tables, 'List', (entry) => readTable(entry, gameId));
  const names = readAll(raw.names, 'Names', readNames);
  const licence = isObject(raw.licence)
    ? {
        name: str(raw.licence.name, 'Your own content'),
        url: str(raw.licence.url),
        attribution: str(raw.licence.attribution),
        ...(Array.isArray(raw.licence.notices) ? { notices: strings(raw.licence.notices) } : {}),
      }
    : undefined;
  const sources = isObject(raw.sources)
    ? (Object.fromEntries(
        Object.entries(raw.sources).filter(([, source]) => isObject(source) && isObject(source.licence)),
      ) as ContentPack['sources'])
    : undefined;
  return {
    errors,
    pack: {
      format: 'tabletop-content-pack',
      version: 1,
      id,
      name,
      gameId,
      ...(raw.author ? { author: str(raw.author) } : {}),
      collections,
      entities,
      ...(environments.length ? { environments } : {}),
      ...(conditions.length ? { conditions } : {}),
      ...(tables.length ? { tables } : {}),
      ...(names.length ? { names } : {}),
      ...(Array.isArray(raw.adventures) && raw.adventures.length ? { adventures: raw.adventures.filter(isObject) as unknown as ContentPack['adventures'] } : {}),
      ...(licence ? { licence } : {}),
      ...(sources ? { sources } : {}),
      ...(raw.complete === true ? { complete: true } : {}),
    },
  };
}
