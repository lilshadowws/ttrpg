import type { Feature, RuleOption } from '../types';

/** Short way to write an option. Everything here is made for this app unless `source` says something else. */
export function option(id: string, name: string, summary: string, rest: Partial<RuleOption> = {}): RuleOption {
  return { id, name, summary, source: 'app', tags: [], facets: {}, ...rest };
}

export function ability(id: string, name: string, text: string, rest: Partial<Feature> = {}): Feature {
  return { id, name, text, ...rest };
}

/** Splits a table: one line for each row, cells between "|". */
export function rows(table: string): string[][] {
  return table
    .trim()
    .split('\n')
    .map((line) => line.split('|').map((cell) => cell.trim()));
}
