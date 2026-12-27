import { AudioLines, VolumeX } from 'lucide-react';
import { useEffect } from 'react';
import { dispatch, useSlice } from '@/core/session';
import { usePref } from '@/core/storage';
import { useOnline } from '@/features/online';
import { cx, Field, IconButton, Popover, Slider } from '@/ui';
import { useTable } from './context';
import { SOUNDS } from './sound/scenes';

const VOLUME = 'sound.ambience';
const START = 0.5;

/** How loud the sound of a scene is on this device. */
export const useAmbienceVolume = () => usePref(VOLUME, START);

const load = () => import('./sound/ambience');
let player: ReturnType<typeof load> | null = null;

/** Plays the sound of the scene while the table is open. */
export function useAmbience() {
  const sound = useSlice('table')?.sound ?? null;
  const [volume] = useAmbienceVolume();
  // The second window stands on the same device, where this window already plays.
  const echo = useOnline((state) => Boolean(state.guest?.visit.here));
  const wanted = echo ? null : sound;
  useEffect(() => {
    if (!wanted && !player) return;
    let live = true;
    player ??= load();
    void player.then(({ ambience }) => {
      if (!live) return;
      ambience.volume(volume);
      ambience.play(wanted);
    });
    return () => {
      live = false;
    };
  }, [wanted, volume]);
  useEffect(() => () => void player?.then(({ ambience }) => ambience.play(null)), []);
}

/** The game master lays a sound under the scene. Everybody sets how loud it is for themselves. */
export function SoundButton() {
  const { isGm } = useTable();
  const sound = useSlice('table')?.sound ?? null;
  const [volume, setVolume] = useAmbienceVolume();
  const playing = SOUNDS.find((one) => one.id === sound);
  if (!isGm && !playing) return null;
  const choose = (id: string | null) => void dispatch({ type: 'table/sound', payload: { sound: id } });
  return (
    <Popover
      align="end"
      label="Sound of the scene"
      className="w-88"
      trigger={(props) => (
        <IconButton
          {...props}
          icon={volume === 0 ? VolumeX : (playing?.icon ?? AudioLines)}
          label={playing ? `Sound of the scene: ${playing.label}` : 'Sound of the scene'}
          className={cx('!text-second-ink hover:!bg-white/15', playing && '!bg-white/20')}
        />
      )}
    >
      <h2 className="font-display text-2xl">Sound of the scene</h2>
      {isGm ? (
        <>
          <p className="mt-1 text-sm text-soft">Everyone at the table hears it, also online.</p>
          <div role="group" aria-label="Sounds" className="mt-3 grid grid-cols-2 gap-1">
            {SOUNDS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === sound}
                onClick={() => choose(id === sound ? null : id)}
                className={cx('flex h-11 items-center gap-2.5 rounded-control px-3 text-left font-semibold transition-colors', id === sound ? 'bg-accent text-accent-ink' : 'text-soft hover:bg-raised hover:text-ink')}
              >
                <Icon size={22} className="shrink-0" /> {label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-1 text-sm text-soft">{playing?.label}, chosen by the game master.</p>
      )}
      <Field label="Volume on this device" className="mt-4">
        <Slider value={volume} onChange={setVolume} step={0.05} />
      </Field>
    </Popover>
  );
}
