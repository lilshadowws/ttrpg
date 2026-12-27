/** The colours people can sit down with. The same as for the seats around one device. */
export const PERSON_COLORS = [
  '#e0574f',
  '#3f8fd6',
  '#46a36b',
  '#e09f2d',
  '#9a63d1',
  '#d65f9c',
  '#24a3a3',
  '#8d8a34',
  '#c46a3b',
  '#6b7fe0',
] as const;

const channels = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));

/** Hard to tell apart when two figures stand side by side. */
export function tooClose(one: string, other: string): boolean {
  const [a, b] = [channels(one), channels(other)];
  return Math.hypot(...a.map((value, index) => value - b[index])) < 40;
}

/** The wanted colour, or another one when somebody at the table has it already. */
export function freeColor(wanted: string, used: readonly string[]): string {
  const isFree = (color: string) => !used.some((other) => tooClose(color, other));
  return isFree(wanted) ? wanted : (PERSON_COLORS.find(isFree) ?? wanted);
}
