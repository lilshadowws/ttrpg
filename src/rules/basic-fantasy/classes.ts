import data from './data/classes.json';

/** The numbers of the class tables. A combination class takes the better one of both, and pays the experience of both. */

interface Level { xp: number; ab: number; slots?: number[] }
interface Kind { levels: Level[]; saves: Record<string, number[]> }
const TABLE = (data as unknown as [{ cleric: Kind; fighter: Kind; 'magic-user': Kind; thief: Kind; skills: number[][]; turning: string[][] }])[0];

export type Basic = 'cleric' | 'fighter' | 'magic-user' | 'thief';
const at = (level: number) => Math.max(0, Math.min(19, level - 1));
const kindOf = (name: string): Kind => TABLE[name as Basic] ?? TABLE.fighter;

/** Level 0 is somebody without a class. */
export const savesAt = (name: string, level: number): number[] => (level < 1 ? TABLE.fighter.saves['0'] : kindOf(name).saves[String(at(level) + 1)]);
export const bestSaves = (kinds: Basic[], level: number) => kinds.map((kind) => savesAt(kind, level)).reduce((best, list) => best.map((value, index) => Math.min(value, list[index])));
export const attackBonus = (kinds: Basic[], level: number) => Math.max(...kinds.map((kind) => TABLE[kind].levels[at(level)].ab));
export const experience = (kinds: Basic[], level: number) => kinds.reduce((sum, kind) => sum + TABLE[kind].levels[at(level)].xp, 0);
export const slotsAt = (kind: Basic, level: number): number[] => TABLE[kind].levels[at(level)].slots ?? [0, 0, 0, 0, 0, 0];
export const thiefSkills = (level: number) => TABLE.skills[at(level)];
export const turning = (level: number) => TABLE.turning[at(level)];
