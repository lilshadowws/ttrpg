import type { RuleOption, Ruleset } from '@/rules/types';

/** "dex-save" as words. Ids of other options become their names. */
export function facetText(ruleset: Ruleset, value: string | number | boolean): string {
  if (typeof value !== 'string') return String(value);
  for (const list of Object.values(ruleset.collections)) {
    const found = list.find((one) => one.id === value);
    if (found) return found.name;
  }
  const words = value.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface FacetChoice {
  key: string;
  label: string;
  values: { value: string; label: string; count: number }[];
}

const listOf = (value: RuleOption['facets'][string] | undefined): (string | number | boolean)[] => (value === undefined || value === '' ? [] : Array.isArray(value) ? value : [value]);

/** The filters that help with this list: ones that split it into a few groups. */
export function facetChoices(ruleset: Ruleset, collection: string, options: readonly RuleOption[]): FacetChoice[] {
  const defs = ruleset.collectionDefs.find((def) => def.id === collection)?.facets ?? [];
  return defs
    .map((facet) => {
      const counts = new Map<string, number>();
      for (const option of options) for (const value of listOf(option.facets[facet.key])) if (value !== false) counts.set(String(value), (counts.get(String(value)) ?? 0) + 1);
      const values = [...counts]
        .map(([value, count]) => ({ value, count, label: facet.type === 'toggle' ? facet.label : facet.type === 'number' ? `${facet.label} ${value}` : facetText(ruleset, value) }))
        .sort((a, b) => (facet.type === 'number' ? Number(a.value) - Number(b.value) : a.label.localeCompare(b.label)));
      return { key: facet.key, label: facet.label, values };
    })
    .filter(({ values }) => values.length > 1 && values.length <= 14 && values.some(({ count }) => count < options.length))
    .slice(0, 3);
}

export const hasFacet = (option: RuleOption, key: string, value: string) => listOf(option.facets[key]).some((one) => String(one) === value);

/** The two or three facts that tell similar options apart, for the line under a name. */
export function keyFacts(ruleset: Ruleset, collection: string, option: RuleOption, max = 3): string[] {
  const defs = ruleset.collectionDefs.find((def) => def.id === collection)?.facets ?? [];
  const facts: string[] = [];
  for (const facet of defs) {
    const values = listOf(option.facets[facet.key]).filter((value) => value !== false && value !== 0);
    if (!values.length) continue;
    if (facet.type === 'toggle') facts.push(facet.label);
    else if (facet.type === 'number') facts.push(`${facet.label} ${values.join(', ')}`);
    else if (values.length <= 2) facts.push(values.map((value) => facetText(ruleset, value)).join(', '));
    if (facts.length === max) break;
  }
  return facts;
}
