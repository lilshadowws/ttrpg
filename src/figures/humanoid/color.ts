import { clamp, lerp } from './frame';

/** Multiplies a colour's brightness. */
export function shade(hex: string, k: number): string {
  const n = Number.parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const c = [16, 8, 0].map((s) => clamp(((n >> s) & 255) * k, 0, 255));
  return `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
export const lighten = (hex: string) => mixHex(hex, '#fff6e4', 0.55);
export function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => Number.parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const [x, y] = [p(a), p(b)];
  return `#${[16, 8, 0]
    .map((s) =>
      Math.round(lerp((x >> s) & 255, (y >> s) & 255, t))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
