import { useEffect, useRef, useState } from 'react';
import { cx } from '@/ui';
import type { CollectionLook } from '../design/clean';
import { brightness, mix } from '../design/color';
import type { TrayDesign } from '../design/types';
import { canDraw } from '../prefs';
import type * as PortraitsModule from '../render/portraits';

type Portraits = typeof PortraitsModule;

/** Draws a picture as soon as its place comes into view. */
function usePicture(key: string, draw: (from: Portraits) => Promise<string | null>) {
  const [seen, setSeen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const place = useRef<HTMLSpanElement>(null);
  const latest = useRef(draw);
  useEffect(() => {
    latest.current = draw;
  });
  useEffect(() => {
    if (!place.current) return;
    const watch = new IntersectionObserver((entries) => setSeen(entries.at(-1)!.isIntersecting), { rootMargin: '200px' });
    watch.observe(place.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || !canDraw()) return;
    let here = true;
    let portraits: Portraits | null = null;
    const id = setTimeout(() => {
      void import('../render/portraits').then(async (module) => {
        if (!here) return;
        portraits = module;
        const made = await latest.current(module);
        if (here && made) setUrl(made);
      });
    }, 60);
    return () => {
      here = false;
      clearTimeout(id);
      portraits?.forgetPicture(key);
    };
  }, [seen, key]);
  return { place, url };
}

/** A set of dice as a picture. */
export function DiceThumb({ look, className }: { look: CollectionLook; className?: string }) {
  const key = `d${JSON.stringify([look.design, look.slots, look.cuts])}`;
  const { place, url } = usePicture(key, (from) => from.dicePicture(look));
  const { colors } = look.design;
  // Light dice stand on a dark ground, dark dice on a light one.
  const light = brightness(mix(colors[0], colors[1], 0.3)) > 0.16;
  const near = light ? mix(colors[1], '#17120f', 0.72) : mix(colors[2], '#d9cbb0', 0.55);
  const far = light ? mix(colors[1], '#0b0908', 0.86) : mix(colors[2], '#8d7a5c', 0.6);
  return (
    <span ref={place} aria-hidden className={cx('relative block shrink-0 overflow-hidden', className)} style={{ background: `radial-gradient(90% 110% at 50% 35%, ${near}, ${far})` }}>
      {url && <img src={url} alt="" className="absolute inset-0 size-full animate-fade object-cover" />}
    </span>
  );
}

/** A tray as a picture. */
export function TrayThumb({ design, className }: { design: TrayDesign; className?: string }) {
  const { place, url } = usePicture(`t${JSON.stringify(design)}`, (from) => from.trayPicture(design));
  return (
    <span ref={place} aria-hidden className={cx('relative block shrink-0 overflow-hidden', className)} style={{ background: `radial-gradient(100% 120% at 50% 40%, ${mix(design.floorColor, '#2a221c', 0.72)}, #0e0b09)` }}>
      {url && <img src={url} alt="" className="absolute inset-0 size-full animate-fade object-contain" />}
    </span>
  );
}
