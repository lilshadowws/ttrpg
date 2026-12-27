import type { DerivedSheet, Feature, Place, Reference, RulesetData } from '../types';

/** Says where a rule comes from: which printed book, which chapter, and what is our own. */

/** Anything with a source: an option, a creature, a place, a condition, an idea table, an adventure. */
export interface Sourced {
  id: string;
  source?: string;
  homebrew?: boolean;
  printed?: { book: string; where?: string; page?: number };
  facets?: Record<string, unknown>;
  category?: string;
}

const NO_PAGE = 'The page is not confirmed.';

function describe(data: RulesetData, place: Place): Reference {
  if (place.kind === 'original') return { kind: 'original', title: 'Made for this app', line: 'Made for this app', note: 'Not from a rulebook.' };
  const book = data.references?.books[place.book ?? ''];
  const name = book?.title ?? place.title ?? 'Unknown';
  const title = book?.edition ? `${name} (${book.edition})` : name;
  const page = place.page ? `page ${place.page}` : '';
  const notes = [place.kind === 'retold' ? 'Explained in our own words.' : '', place.note ?? '', book && !place.page ? NO_PAGE : ''].filter(Boolean);
  return {
    kind: place.kind,
    title,
    ...(book ? { publisher: book.publisher, year: book.year } : {}),
    ...(place.where ? { where: place.where } : {}),
    ...(place.page ? { page: place.page } : {}),
    ...(place.from ? { from: place.from } : {}),
    line: [title, place.where, page].filter(Boolean).join(', '),
    ...(notes.length ? { note: notes.join(' ') } : {}),
  };
}

/**
 * The source note of one entry. `collection` is the id of its collection, or `entities`, `environments`, `conditions`,
 * `tables` or `adventures`. Works for content packs too.
 */
export function referenceOf(data: RulesetData, collection: string, item: Sourced): Reference {
  const known = data.references;
  const source = item.source ?? 'app';
  const topic = item.facets?.topic ?? item.facets?.chapter ?? item.facets?.kind ?? item.category;
  const base = known?.places[`${source}/${collection}`] ?? known?.places[source];
  const ours = !!known && !!base;
  if (item.printed && known?.books[item.printed.book]) return describe(data, { ...(base?.from ? { from: base.from } : {}), kind: 'book', ...item.printed });
  if (!ours) {
    const title = data.sources[source]?.label ?? 'Your own content';
    const { page } = item.printed ?? {};
    return { kind: 'pack', title, line: page ? `${title}, page ${page}` : title, note: 'From a content pack or made at your table.' };
  }
  const place = known.items?.[`${collection}/${item.id}`] ?? known.topics?.[`${collection}/${String(topic)}`];
  // What we made up stays ours, even when it has the name of something in the book.
  const special = place && !(collection === 'entities' && base.kind === 'original') ? place : undefined;
  return describe(data, { ...(base.from ? { from: base.from } : {}), ...(special ?? base), ...(special?.kind === 'book' && base.kind === 'retold' ? { kind: 'retold' as const } : {}) });
}

interface Index {
  ids: Map<string, Reference>;
  features: Map<string, Reference>;
  names: Map<string, { reference: Reference; features: Set<string> }[]>;
  main: Reference;
}

const indexes = new WeakMap<object, Index>();

function indexOf(data: RulesetData): Index {
  const old = indexes.get(data.collections);
  if (old) return old;
  // What a sheet says that belongs to nothing in the lists comes from the rules of the game themselves.
  const main = Object.keys(data.sources).map((source) => data.references?.places[source]).find((place) => place && place.kind !== 'original');
  const index: Index = { ids: new Map(), features: new Map(), names: new Map(), main: describe(data, main ?? { kind: 'original' }) };
  const add = (map: Map<string, Reference>, id: string, reference: Reference) => { if (!map.has(id)) map.set(id, reference); };
  for (const [collection, options] of Object.entries(data.collections)) {
    for (const option of options) {
      const reference = referenceOf(data, collection, option);
      add(index.ids, option.id, reference);
      index.ids.set(`${collection}-${option.id}`, reference);
      for (const feature of option.features ?? []) add(index.features, feature.id, reference);
      index.names.set(option.name, [...(index.names.get(option.name) ?? []), { reference, features: new Set(option.features?.map(({ name }) => name)) }]);
    }
  }
  indexes.set(data.collections, index);
  return index;
}

/** The option a feature on the sheet belongs to. Most say it with their id, the rest with the name of a class or people. */
function find(index: Index, feature: Feature): Reference {
  if (feature.source?.startsWith('Your ')) return { kind: 'pack', title: 'Your own notes', line: 'Your own notes' };
  const from = feature.source ?? '';
  const parents = index.names.get(from) ?? index.names.get(from.split(', ')[0]) ?? [];
  const plain = feature.name.replace(/ \(\d+\)$/, '');
  return (
    index.features.get(feature.id) ??
    parents.find(({ features }) => features.has(feature.name))?.reference ??
    (feature.id.includes('-') ? index.ids.get(feature.id) ?? index.ids.get(feature.id.replace(/^(uses|relic)-/, '')) : undefined) ??
    parents[0]?.reference ??
    index.names.get(plain)?.[0].reference ??
    index.main
  );
}

/** Adds the source note to every feature on a sheet. */
export function withReferences(data: RulesetData, sheet: DerivedSheet): DerivedSheet {
  const index = indexOf(data);
  return { ...sheet, features: sheet.features.map((feature) => (feature.reference ? feature : { ...feature, reference: find(index, feature) })) };
}
