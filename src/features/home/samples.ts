import type { RoleId } from '@/figures/humanoid';
import type { TableFigure } from './TableScene';

type Sample = [people: string, role: RoleId, seed: number, color: string];

/** Who stands on the table before you have heroes of your own: four people that show what the game is like. */
const PARTIES: Record<string, Sample[]> = {
  'twilight-sword': [
    ['toluna', 'knight', 11, '#ffb27a'],
    ['kedi', 'bard', 4, '#ff7a6b'],
    ['pengu', 'guardian', 7, '#4fb8ac'],
    ['aura', 'wizard', 21, '#b79cf0'],
    ['groda', 'ranger', 9, '#8fc65a'],
  ],
  daggerheart: [
    ['drakona', 'guardian', 5, '#ff8a5c'],
    ['faerie', 'sorcerer', 13, '#c59cff'],
    ['ribbet', 'bard', 8, '#7ed08a'],
    ['clank', 'engineer', 3, '#ffd166'],
    ['katari', 'rogue', 17, '#6fb7ff'],
  ],
  'dnd5e-2024': [
    ['dragonborn', 'paladin', 6, '#e9b44c'],
    ['elf', 'wizard', 12, '#7aa5ff'],
    ['dwarf', 'cleric', 5, '#d96b5f'],
    ['tiefling', 'warlock', 19, '#b06be0'],
    ['halfling', 'rogue', 10, '#6fbf73'],
  ],
  'dnd5e-2014': [
    ['human', 'warrior', 22, '#d96b5f'],
    ['half-elf', 'bard', 14, '#e9b44c'],
    ['gnome', 'wizard', 9, '#7aa5ff'],
    ['half-orc', 'berserker', 7, '#8fae5a'],
    ['elf', 'ranger', 31, '#6fbf73'],
  ],
  cairn: [
    ['human', 'traveller', 15, '#9fb27a'],
    ['human', 'witch', 28, '#8f7fc0'],
    ['human', 'ranger', 41, '#c79a5b'],
    ['human', 'priest', 33, '#d9d2c0'],
  ],
  'basic-fantasy': [
    ['dwarf', 'warrior', 8, '#c95f4f'],
    ['human', 'wizard', 44, '#6f8fd6'],
    ['halfling', 'rogue', 6, '#7fae5c'],
    ['elf', 'ranger', 18, '#d0a54a'],
  ],
  'dungeon-world': [
    ['human', 'paladin', 51, '#e0c05a'],
    ['halfling', 'druid', 12, '#78b05f'],
    ['elf', 'bard', 25, '#e07a9a'],
    ['dwarf', 'warrior', 30, '#7f8fd0'],
  ],
};
const ANYONE: Sample[] = [
  ['human', 'knight', 3, '#e9b44c'],
  ['catfolk', 'pirate', 9, '#5fb7c9'],
  ['goblin', 'engineer', 14, '#8fc65a'],
  ['merfolk', 'sorcerer', 20, '#c59cff'],
];

export async function sampleParty(gameId: string): Promise<TableFigure[]> {
  const { dressAs, figureSpec, randomLook, roleColors } = await import('@/figures/humanoid');
  return (PARTIES[gameId] ?? ANYONE).map(([people, role, seed, color]) => {
    const clothes = roleColors(role, seed);
    return { spec: figureSpec(dressAs(randomLook(people, seed), role, clothes ? { outfit: clothes } : undefined)), color };
  });
}
