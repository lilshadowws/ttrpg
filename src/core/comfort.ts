import { useSyncExternalStore } from 'react';
import { getPref, setPref, subscribePref } from './storage/prefs';

/** Settings that make the app easier to see and calmer to look at. They count for this device only. */
export interface Comfort {
  /** Size of all text and controls, 1 is normal. */
  text: number;
  /** 'system' follows the setting of the computer. */
  motion: 'system' | 'less' | 'full';
  /** Stronger lines and no pale text. */
  contrast: boolean;
}

export const TEXT_SIZES = [0.9, 1, 1.125, 1.25, 1.4] as const;
const PREF = 'comfort';
const NORMAL: Comfort = { text: 1, motion: 'system', contrast: false };

const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

export function getComfort(): Comfort {
  return getPref<Comfort>(PREF, NORMAL);
}

export function setComfort(patch: Partial<Comfort>) {
  setPref(PREF, { ...getComfort(), ...patch });
}

const subscribe = (listener: () => void) => subscribePref(PREF, listener);

export function useComfort(): Comfort {
  return useSyncExternalStore(subscribe, getComfort);
}

/** True when things should appear in place: no flights of the camera, no long throws, no shaking. */
export function lessMotion(): boolean {
  const { motion } = getComfort();
  return motion === 'less' || (motion === 'system' && Boolean(query?.matches));
}

export function useLessMotion(): boolean {
  return useSyncExternalStore((listener) => {
    const stop = subscribe(listener);
    query?.addEventListener('change', listener);
    return () => {
      stop();
      query?.removeEventListener('change', listener);
    };
  }, lessMotion);
}

/** Puts the settings on the page, now and after each change. Called once at the start. */
export function applyComfort() {
  const apply = () => {
    const root = document.documentElement;
    const { text, contrast } = getComfort();
    root.style.fontSize = text === 1 ? '' : `${text * 100}%`;
    root.toggleAttribute('data-calm', lessMotion());
    root.toggleAttribute('data-contrast', contrast);
  };
  apply();
  subscribe(apply);
  query?.addEventListener('change', apply);
}
