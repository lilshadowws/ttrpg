import { exportRecords } from '@/core/files';
import { newId } from '@/core/ids';
import { collection } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { confirm, toast } from '@/ui';

const heroes = () => collection<Character>('characters');

/** Removes a hero at once and offers to bring it back. */
export async function removeHero(hero: Character): Promise<boolean> {
  const sure = await confirm({ title: `Delete ${hero.name}?`, body: 'The hero, the figure and everything on the sheet go away on this device.', action: 'Delete', danger: true });
  if (!sure) return false;
  await heroes().remove(hero.id);
  toast({ text: `${hero.name} is deleted.`, action: { label: 'Undo', run: () => void heroes().put(hero) } });
  return true;
}

/** A second hero with the same answers and looks, to try something out. */
export async function copyHero(hero: Character): Promise<Character> {
  const now = Date.now();
  return heroes().put({ ...hero, id: newId(), name: `${hero.name} (copy)`, createdAt: now, updatedAt: now });
}

export const saveHeroes = (list: readonly Character[], name: string) => exportRecords(list.map(({ id }) => ({ kind: 'characters', id })), name);
