/** Personal settings of the dice on this device. */
import { getPref, usePref } from '@/core/storage';
import type { Motion } from './render/table';

const calmSystem = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** full: the whole throw. short: a quick one. off: the result only. */
export const useMotion = () => usePref<Motion>('dice.motion', calmSystem() ? 'off' : 'full');
export const getMotion = () => getPref<Motion>('dice.motion', calmSystem() ? 'off' : 'full');

/** Where the tray appears on other screens. */
export type OverlayPlace = 'middle' | 'corner';
export const useOverlayPlace = () => usePref<OverlayPlace>('dice.place', 'middle');

export const useVolume = () => usePref<number>('dice.volume', 0.7);
/** Look straight down, so that every number is flat, or from your seat at the table. */
export const useTopView = () => usePref<boolean>('dice.top', false);

let drawable: boolean | null = null;
/** False on a device without 3D graphics. Rolls still work there, as numbers. */
export function canDraw(): boolean {
  if (drawable === null) {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      drawable = probe !== null;
      probe?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      drawable = false;
    }
  }
  return drawable;
}
