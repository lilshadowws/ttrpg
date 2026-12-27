/** The lettering on dice. Each font is loaded the first time a die uses it. */
import almendra from '@fontsource/almendra/files/almendra-latin-700-normal.woff2?url';
import bungee from '@fontsource/bungee/files/bungee-latin-400-normal.woff2?url';
import brush from '@fontsource/caveat-brush/files/caveat-brush-latin-400-normal.woff2?url';
import decorative from '@fontsource/cinzel-decorative/files/cinzel-decorative-latin-700-normal.woff2?url';
import cinzel from '@fontsource/cinzel/files/cinzel-latin-700-normal.woff2?url';
import metamorphous from '@fontsource/metamorphous/files/metamorphous-latin-400-normal.woff2?url';
import runes from '@fontsource/noto-sans-runic/files/noto-sans-runic-runic-400-normal.woff2?url';
import orbitron from '@fontsource/orbitron/files/orbitron-latin-700-normal.woff2?url';
import pirate from '@fontsource/pirata-one/files/pirata-one-latin-400-normal.woff2?url';
import playfair from '@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2?url';
import pixel from '@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2?url';
import antiqua from '@fontsource/uncial-antiqua/files/uncial-antiqua-latin-400-normal.woff2?url';
import gotisch from '@fontsource-variable/grenze-gotisch/files/grenze-gotisch-latin-wght-normal.woff2?url';
import grotesk from '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url';
import type { FontId } from '../design/types';

interface FontFile {
  url: string;
  weight: string;
  /** Weight used on the die, for fonts that hold several. */
  draw: number;
}

const FILES: Record<FontId | 'runes', FontFile> = {
  cinzel: { url: cinzel, weight: '700', draw: 700 },
  antiqua: { url: antiqua, weight: '400', draw: 400 },
  gotisch: { url: gotisch, weight: '100 900', draw: 700 },
  pirate: { url: pirate, weight: '400', draw: 400 },
  metamorphous: { url: metamorphous, weight: '400', draw: 400 },
  almendra: { url: almendra, weight: '700', draw: 700 },
  playfair: { url: playfair, weight: '700', draw: 700 },
  decorative: { url: decorative, weight: '700', draw: 700 },
  grotesk: { url: grotesk, weight: '100 900', draw: 800 },
  orbitron: { url: orbitron, weight: '700', draw: 700 },
  bungee: { url: bungee, weight: '400', draw: 400 },
  brush: { url: brush, weight: '400', draw: 400 },
  pixel: { url: pixel, weight: '400', draw: 400 },
  runes: { url: runes, weight: '400', draw: 400 },
};

const loading = new Map<string, Promise<void>>();
const familyOf = (id: FontId | 'runes') => `Dice ${id}`;

/** Loads a font for canvases and for text on the page. Settles even when it fails: the die then uses a plain font. */
export function loadDieFont(id: FontId | 'runes'): Promise<void> {
  let job = loading.get(id);
  if (!job) {
    const file = FILES[id];
    job = (async () => {
      const face = new FontFace(familyOf(id), `url(${file.url})`, { weight: file.weight });
      document.fonts.add(await face.load());
    })().catch((error: unknown) => {
      console.warn(`The font "${id}" could not load`, error);
      loading.delete(id);
    });
    loading.set(id, job);
  }
  return job;
}

/** For `ctx.font`. */
export const canvasFont = (id: FontId | 'runes', px: number): string =>
  `${FILES[id].draw} ${px}px "${familyOf(id)}", "Hanken Grotesk Variable", system-ui, sans-serif`;

/** For `style={{ fontFamily, fontWeight }}` on the page. Call loadDieFont first. */
export const cssFont = (id: FontId): { fontFamily: string; fontWeight: number } => ({
  fontFamily: `"${familyOf(id)}", "Hanken Grotesk Variable", system-ui, sans-serif`,
  fontWeight: FILES[id].draw,
});
