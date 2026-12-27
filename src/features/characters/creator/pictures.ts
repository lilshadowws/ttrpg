import type { RuleOption } from '@/rules/types';
import { roleIdOf, sculptedPeople } from '../model';

/** Small portraits of every people and every calling, painted ahead of time with the app's own figures. */
const FILES = import.meta.glob<string>('../pictures/**/*.webp', { eager: true, query: '?url', import: 'default' });

const file = (folder: string, id: string | undefined) => (id ? FILES[`../pictures/${folder}/${id}.webp`] : undefined);

const PEOPLE = ['ancestries', 'species', 'races', 'kin', 'peoples', 'lineages', 'subspecies'];
const CALLINGS = ['classes', 'ways', 'playbooks', 'roles'];

/** A picture that shows what an option means for the figure, or undefined when there is none. */
export function pictureOf(collection: string, option: RuleOption): string | undefined {
  if (PEOPLE.includes(collection)) return file('people', sculptedPeople(option.id, option.name));
  if (CALLINGS.includes(collection)) return file('roles', roleIdOf({ role: option }));
  return undefined;
}

export const rolePicture = (role: string | undefined) => file('roles', role);
export const peoplePicture = (people: string | undefined) => file('people', people);
/**
 * The portrait of a ready hero, by the id of `readyHeroes` or of a hero in an adventure. The same adventure hero looks
 * different in every game, so pass the game for those. Undefined when nobody painted it.
 */
export const heroPicture = (id: string, gameId?: string) => file('heroes', !gameId || id.startsWith(`${gameId}-`) ? id : `${gameId}-${id}`);
