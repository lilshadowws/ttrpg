import { usePref } from '@/core/storage';

/** How loud the sound of a scene is on this device. */
export const useAmbienceVolume = () => usePref('sound.ambience', 0.5);
