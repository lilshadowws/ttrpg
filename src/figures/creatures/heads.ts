import type { Look, V3 } from '../sculpt';
import { gem, hoop, lathe, orb } from '../sculpt';
import { sheet } from './model';
import { type Model, pair, shift } from './model';
import { type Brief, darker, lighter, mix } from './words';

/**
 * Animal heads. Each is drawn around the middle of the skull, which has a radius of 1, and looks
 * along +Z. `head` puts one on a neck and gives it a bone, a jaw and whatever the words ask for.
 */

interface Snout {
  /** How far the nose is in front of the skull's middle. */
  long: number;
  wide: number;
  /** How far the nose hangs below the eyes. */
  drop: number;
  /** Height of the muzzle compared with its width. */
  deep?: number;
  skull?: V3;
  ears?: 'point' | 'round' | 'long' | 'side' | 'none' | 'tuft';
  ear?: number;
  eyes?: { x: number; y: number; z: number; r: number; pupil?: 'round' | 'slit' | 'flat' };
  nose?: number;
  cheeks?: number;
}
const SNOUTS: Record<string, Snout> = {
  wolf: { long: 2.05, wide: 0.42, drop: 0.32, ears: 'point', ear: 1, cheeks: 0.55 },
  fox: { long: 1.95, wide: 0.32, drop: 0.32, ears: 'point', ear: 1.45, cheeks: 0.5 },
  hyena: { long: 1.8, wide: 0.5, drop: 0.22, ears: 'round', ear: 0.72, cheeks: 0.6 },
  bear: { long: 1.7, wide: 0.52, drop: 0.36, ears: 'round', ear: 0.5, skull: [1.05, 0.95, 1], cheeks: 0.6 },
  cat: { long: 1.3, wide: 0.46, drop: 0.34, ears: 'point', ear: 0.72, cheeks: 0.55, eyes: { x: 0.46, y: 0.18, z: 0.82, r: 0.21, pupil: 'slit' } },
  lion: { long: 1.6, wide: 0.56, drop: 0.36, ears: 'round', ear: 0.5, cheeks: 0.6, eyes: { x: 0.46, y: 0.22, z: 0.82, r: 0.19 } },
  rat: { long: 1.95, wide: 0.28, drop: 0.36, ears: 'round', ear: 0.78, skull: [0.8, 0.8, 1], eyes: { x: 0.52, y: 0.22, z: 0.68, r: 0.19 } },
  rabbit: { long: 1.25, wide: 0.42, drop: 0.36, ears: 'long', ear: 1, skull: [0.84, 0.92, 1], eyes: { x: 0.7, y: 0.22, z: 0.45, r: 0.24 } },
  boar: { long: 2.15, wide: 0.42, drop: 0.55, ears: 'point', ear: 0.7, skull: [0.86, 1, 1.05], nose: 0, eyes: { x: 0.56, y: 0.28, z: 0.66, r: 0.15 } },
  horse: { long: 2.7, wide: 0.42, drop: 0.9, deep: 1.2, ears: 'point', ear: 0.62, skull: [0.72, 0.95, 0.95], nose: 0, eyes: { x: 0.62, y: 0.2, z: 0.42, r: 0.19 } },
  goat: { long: 2.1, wide: 0.36, drop: 0.72, deep: 1.1, ears: 'side', ear: 0.8, skull: [0.72, 0.9, 0.95], nose: 0.6, eyes: { x: 0.62, y: 0.14, z: 0.46, r: 0.18, pupil: 'flat' } },
  deer: { long: 2.3, wide: 0.33, drop: 0.7, deep: 1.05, ears: 'side', ear: 0.95, skull: [0.7, 0.85, 0.95], eyes: { x: 0.62, y: 0.14, z: 0.46, r: 0.21 } },
  bull: { long: 2.1, wide: 0.6, drop: 0.75, deep: 1.05, ears: 'side', ear: 0.8, skull: [0.95, 0.95, 0.95], nose: 1.4, eyes: { x: 0.74, y: 0.12, z: 0.5, r: 0.17 } },
};

/** A head on the bone that is in use now. `size` is the radius of the skull. */
export function head(m: Model, b: Brief, kind: string, at: V3, size: number, o: { pitch?: number; yaw?: number; suffix?: string; parent?: string; extras?: boolean } = {}) {
  const { pitch = 0, yaw = 0, suffix = '', extras = true } = o;
  const name = `head${suffix}`;
  if (kind === 'none') return name;
  m.bone(name, at, o.parent);
  m.motion.heads.push(name);
  m.within(at, [pitch, yaw, 0], size, () => {
    const jaw = `jaw${suffix}`;
    const draw = DRAW[kind] ?? (SNOUTS[kind] ? () => beast(m, b, SNOUTS[kind], jaw, kind) : null);
    (draw ?? DRAW.lizard)(m, b, jaw);
    m.use(name);
    if (extras) crown(m, b, kind);
  });
  m.use(name);
  return name;
}

const jawBone = (m: Model, jaw: string, at: V3, open = 0.5) => {
  const back = m.now;
  m.bone(jaw, at, back);
  m.motion.jaws.push({ bone: jaw, open });
  return back;
};

function teeth(m: Model, b: Brief, row: readonly V3[], size: number, down: boolean, bone?: string) {
  for (const p of row) m.spike(b.looks.tooth, p, [p[0] * 0.96, p[1] + (down ? -size : size), p[2]], size * 0.3, 5, bone);
}

function beast(m: Model, b: Brief, s: Snout, jaw: string, kind: string) {
  const { skin, belly, dark, mouth } = b.looks;
  const { words } = b;
  const L = 'head';
  const skull = s.skull ?? [0.95, 0.9, 1];
  const deep = s.deep ?? 0.95;
  const tip: V3 = [0, -s.drop, s.long - s.wide * 0.8];
  const headBone = m.now;
  m.ball(skin, [0, 0.05, 0], skull, { layer: L, blend: 0.2 });
  // Muzzle, brow and cheeks.
  m.limb(skin, [0, -0.08, 0.5], tip, s.wide * 1.35 * deep, s.wide * 0.86, { layer: L, blend: 0.45 });
  pair((k) => {
    if (s.cheeks) m.ball(skin, [k * 0.55, -0.3, 0.25], s.cheeks, { layer: L, blend: 0.35 });
    m.limb(skin, [k * 0.12, 0.5, 0.75], [k * 0.72, 0.42, 0.45], 0.16, 0.14, { layer: L, blend: 0.22 });
  });
  m.ball(belly, [0, tip[1] - 0.55 * s.wide, tip[2] * 0.75], [s.wide * 1.3, s.wide * 0.75, s.long * 0.55], { layer: L, op: 'paint', blend: 0.12 });
  // The jaw is its own piece, so that it can open.
  jawBone(m, jaw, [0, -0.32, 0.15]);
  const open = words.has('fangs', 'big-mouth') ? 0.24 : 0.08;
  const chin: V3 = [0, tip[1] - s.wide * 0.86 - open * tip[2] * 0.5, tip[2] - s.wide * 0.35];
  m.limb({ ...belly, tex: skin.tex }, [0, -0.42, 0.25], chin, s.wide * 0.9, s.wide * 0.5, { layer: 'jaw', blend: 0.1 });
  m.limb(mouth, [0, -0.3, 0.5], [0, chin[1] + s.wide * 0.34, chin[2] - 0.05], s.wide * 0.62, s.wide * 0.36, { layer: 'tongue' });
  if (words.has('fangs')) {
    pair((k) => {
      teeth(m, b, [[k * s.wide * 0.5, tip[1] - s.wide * 0.42, tip[2] + s.wide * 0.32]], 0.42, true, headBone);
      teeth(m, b, [0.55, 0.32].map((t): V3 => [k * s.wide * 0.8, tip[1] * t * 1.2 - s.wide * 0.62, tip[2] * t + 0.35]), 0.24, true, headBone);
      teeth(m, b, [[k * s.wide * 0.4, chin[1] + s.wide * 0.3, chin[2] + s.wide * 0.18]], 0.34, false);
    });
  }
  m.use(headBone);
  // Nose.
  const nose = s.nose ?? 1;
  if (kind === 'boar') {
    m.cone({ ...belly, color: mix(belly.color, '#a86a62', 0.5), tex: 'none' }, [0, tip[1] + 0.02, tip[2] + 0.18], [0, tip[1] - 0.03, tip[2] + s.wide * 1.15], s.wide * 0.88, s.wide * 0.95, 0.06, { layer: 'nose' });
    pair((k) => m.ball(dark, [k * 0.16, tip[1], tip[2] + s.wide * 1.13], [0.08, 0.12, 0.06], { layer: 'nostril' }));
  } else if (nose) {
    m.ball({ color: '#1f1918', rough: 0.25 }, [0, tip[1] + s.wide * 0.42, tip[2] + s.wide * 0.66], [0.19 * nose, 0.13 * nose, 0.13], { layer: 'nose' });
  } else pair((k) => m.ball(dark, [k * s.wide * 0.5, tip[1] + s.wide * 0.25, tip[2] + s.wide * 0.68], [0.08, 0.1, 0.07], { layer: 'nose' }));
  eyes(m, b, s.eyes ?? { x: 0.5, y: 0.2, z: 0.78, r: 0.16 });
  const ear = (s.ear ?? 1) * (words.has('big-ears') ? 1.6 : 1);
  pair((k) => ears(m, b, s.ears ?? 'point', k, ear));
  if (kind === 'rat') pair((k) => { for (const y of [-0.05, 0.08, 0.2]) m.sweep({ color: '#d8d0c4', rough: 0.6 }, [[k * 0.15, tip[1] + y * 0.5, tip[2] + 0.1], [k * 0.9, tip[1] + y * 3, tip[2] + 0.2]], [0.018, 0.006], { sides: 4 }); });
  if (kind === 'rat' || kind === 'rabbit') teeth(m, b, [[0.07, tip[1] - s.wide * 0.6, tip[2] + 0.12], [-0.07, tip[1] - s.wide * 0.6, tip[2] + 0.12]], 0.32, true);
}

function ears(m: Model, b: Brief, kind: string, k: 1 | -1, size: number) {
  const { skin, belly } = b.looks;
  const inner = { ...belly, color: mix(belly.color, '#c07a70', 0.35), tex: 'none' as const };
  if (kind === 'point') {
    const top: V3 = [k * (0.62 + size * 0.12), 0.72 + size * 0.95, -0.05];
    m.cone(skin, [k * 0.55, 0.5, -0.1], top, 0.34 * Math.min(1.2, 0.6 + size * 0.4), 0.05, 0.03, { layer: 'ears', scale: [1, 1, 0.6], blend: 0.06 });
    m.cone(inner, [k * 0.56, 0.7, 0.13], [top[0], top[1] - size * 0.2, 0.08], 0.17, 0.02, 0.02, { layer: 'ears', op: 'paint', blend: 0.05 });
  } else if (kind === 'round') {
    m.ball(skin, [k * 0.7, 0.72 + size * 0.3, -0.12], [size * 0.62, size * 0.66, size * 0.26], { layer: 'ears', rot: [0, 0, -k * 0.5] });
    m.ball(inner, [k * 0.72, 0.72 + size * 0.32, 0.02 + size * 0.1], [size * 0.42, size * 0.46, size * 0.2], { layer: 'ears', op: 'paint', blend: 0.05 });
  } else if (kind === 'long') {
    m.tube(skin, [[k * 0.35, 0.6, -0.1], [k * 0.5, 1.4, -0.3], [k * 0.62, 2.4, -0.55]], [0.16, 0.3, 0.1].map((v) => v * Math.min(1.25, size)), undefined, { layer: 'ears' });
    m.tube(inner, [[k * 0.38, 0.9, 0.1], [k * 0.52, 1.5, -0.1], [k * 0.62, 2.1, -0.3]], [0.06, 0.15, 0.05], undefined, { layer: 'ears', op: 'paint', blend: 0.06 });
  } else if (kind === 'side') {
    m.tube(skin, [[k * 0.55, 0.35, -0.2], [k * (0.7 + size * 0.45), 0.45, -0.3], [k * (0.7 + size), 0.3, -0.35]], [0.14, 0.24 * size, 0.05], undefined, { layer: 'ears' });
    m.ball(inner, [k * (0.7 + size * 0.45), 0.42, -0.08], [0.32 * size, 0.12, 0.16], { layer: 'ears', op: 'paint', blend: 0.05 });
  } else if (kind === 'tuft') {
    m.cone(skin, [k * 0.5, 0.6, 0.1], [k * 0.95, 1.4, -0.1], 0.26, 0.03, 0.02, { layer: 'ears' });
  }
}

function eyes(m: Model, b: Brief, e: { x: number; y: number; z: number; r: number; pupil?: 'round' | 'slit' | 'flat' }) {
  const { eye, dark } = b.looks;
  const kinds = b.words.all('eyes');
  if (kinds.includes('none')) return;
  if (kinds.includes('one')) {
    m.ball(dark, [0, e.y, e.z + 0.05], e.r * 2, { layer: 'socket' });
    m.eye(eye, [0, e.y, e.z + e.r * 1.1], e.r * 1.75);
    return;
  }
  pair((k) => {
    const at: V3 = [k * e.x, e.y, e.z];
    const dir: V3 = [k * e.x * 0.9, 0.05, e.z];
    m.ball(dark, at, e.r * 1.16, { layer: 'socket' });
    m.eye(eye, [at[0] + dir[0] * e.r * 0.3, at[1], at[2] + dir[2] * e.r * 0.3], e.r * 1.02, dir, e.pupil ?? 'round');
    if (kinds.includes('many')) {
      for (const [x, y, z, r] of [[1.3, 0.3, -0.25, 0.6], [0.7, 0.36, -0.02, 0.55], [1.5, 0.02, -0.4, 0.5]] as const) m.eye(eye, [k * e.x * x, e.y + y, e.z + z], e.r * r, dir);
    }
  });
}

/** Horns, antlers, manes, crowns and the like, on any head. */
function crown(m: Model, b: Brief, kind: string) {
  const { words, looks } = b;
  const { horn, accent, glow, hair, belly, metal } = looks;
  const horns = words.pick('horns', words.has('horns') ? 'plain' : '');
  const thick = kind === 'dragon' ? 0.9 : 1;
  const long = (pts: V3[], r: number[], ridges = 9) => m.sweep(horn, pts, r.map((v) => v * thick), { sides: 8, steps: 5, ridges: [0.18, ridges] });
  pair((k) => {
    if (horns === 'plain') long([[k * 0.5, 0.65, -0.1], [k * 0.75, 1.2, -0.5], [k * 0.7, 1.7, -1.15]], [0.2, 0.15, 0.02]);
    else if (horns === 'long') {
      long([[k * 0.5, 0.6, -0.2], [k * 0.9, 1.05, -0.9], [k * 1.05, 1.25, -1.9], [k * 0.9, 1.75, -2.8]], [0.24, 0.2, 0.13, 0.02], 14);
      if (kind === 'dragon') long([[k * 0.7, 0.25, -0.4], [k * 1.15, 0.3, -1], [k * 1.3, 0.5, -1.6]], [0.15, 0.1, 0.02]);
    } else if (horns === 'ram') long([[k * 0.45, 0.7, 0], [k * 0.95, 1.05, -0.5], [k * 1.35, 0.5, -1], [k * 1.5, -0.25, -0.6], [k * 1.55, -0.3, 0.15], [k * 1.8, 0.1, 0.45]], [0.3, 0.29, 0.24, 0.18, 0.11, 0.02], 18);
    else if (horns === 'bull') long([[k * 0.7, 0.5, 0], [k * 1.35, 0.6, 0.05], [k * 1.85, 0.95, 0.3], [k * 1.9, 1.5, 0.5]], [0.26, 0.23, 0.15, 0.02], 8);
    else if (horns === 'crown') for (const [x, y, z, h] of [[0.25, 0.85, 0.1, 1.1], [0.6, 0.7, -0.1, 1.3], [0.85, 0.4, -0.4, 1]] as const) long([[k * x, y, z], [k * x * 1.4, y + h * 0.5, z - 0.4], [k * x * 1.5, y + h, z - 0.75]], [0.17, 0.12, 0.02]);
    if (words.has('antlers')) {
      const beam: V3[] = [[k * 0.32, 0.7, -0.1], [k * 0.8, 1.6, -0.6], [k * 1.6, 2.4, -0.7], [k * 1.75, 3.4, -0.2]];
      m.sweep(horn, beam, [0.17, 0.14, 0.11, 0.03], { sides: 7, steps: 5 });
      for (const [i, to] of [[1, [0.5, 0.75, 0.85]], [1, [-0.45, 0.9, 0.1]], [2, [0.7, 0.75, 0.55]], [2, [-0.3, 0.9, 0.4]]] as const) {
        const from = beam[i];
        m.sweep(horn, [from, [from[0] + k * to[0] * 0.5, from[1] + to[1] * 0.45, from[2] + to[2] * 0.6], [from[0] + k * to[0], from[1] + to[1], from[2] + to[2]]], [0.1, 0.08, 0.02], { sides: 6, steps: 3 });
      }
    }
    if (words.has('tusks')) {
      const s = SNOUTS[kind];
      const [x, y, z] = kind === 'elephant' ? [0.36, -0.55, 0.7] : s ? [s.wide * 0.9, -s.drop - s.wide * 0.6, s.long * 0.72] : [0.35, -0.4, 1];
      const g = kind === 'elephant' ? 2.3 : 1;
      m.sweep(looks.tooth, kind === 'cat' || kind === 'lion' ? [[k * x * 0.7, y + 0.2, z], [k * x * 0.72, y - 0.4, z + 0.05], [k * x * 0.7, y - 0.9, z - 0.15]] : [[k * x, y, z], [k * (x + 0.28 * g), y - 0.1 * g, z + 0.4 * g], [k * (x + 0.25 * g), y + 0.4 * g, z + 0.75 * g]], [0.13 * Math.sqrt(g), 0.11 * Math.sqrt(g), 0.02], { sides: 7 });
    }
    if (words.has('frill')) {
      for (let i = 0; i < 4; i++) {
        const a = 0.25 + i * 0.52;
        const tip: V3 = [k * (0.75 + Math.sin(a) * 1.05), Math.cos(a) * 1.35 - 0.1, -1.15];
        m.sweep(horn, [[k * 0.6 * Math.sin(a), Math.cos(a) * 0.6, -0.45], tip], [0.07, 0.02], { sides: 5 });
      }
      m.solid({ ...belly, tex: 'none' }, sheet((u, v) => {
        const a = (0.2 + u * 1.7) * k;
        const r = 0.55 + v * (0.85 - 0.16 * Math.abs(Math.sin(u * Math.PI * 3.2)));
        return [Math.sin(a) * r, Math.cos(a) * r - 0.05, -0.42 - v * 0.62];
      }, 12, 3, 0.05));
    }
  });
  if (words.has('unicorn-horn')) {
    const low = kind === 'none' || !SNOUTS[kind] ? [0, 0.35, 1.15] : [0, 0.62, 0.72];
    const n = low as unknown as V3;
    m.sweep(words.has('glow') ? { ...horn, color: lighter(looks.accent.color, 0.4), glow: 0.5 } : horn, [n, [0, n[1] + 0.75, n[2] + 0.45], [0, n[1] + 1.6, n[2] + 0.85]], [0.17, 0.11, 0.015], { sides: 7, twist: 1.5, flat: 0.72, steps: 9 });
  }
  if (words.has('mane') || (words.has('hair') && kind !== 'human')) mane(m, b, kind);
  if (words.has('beard') && kind !== 'human') for (const x of [-0.12, 0, 0.12]) m.sweep(hair, [[x, -0.75, 1.1], [x * 1.4, -1.25, 1.15], [x, -1.75, 0.95]], [0.13, 0.11, 0.02], { sides: 6 });
  if (words.has('crest') && kind !== 'boar') {
    const feather = words.has('feathers');
    for (let i = 0; i < 5; i++) {
      const a = -0.35 - i * 0.38;
      m.sweep(feather || !words.has('scales') ? accent : belly, [[0, Math.cos(a) * 0.85, Math.sin(a) * 0.85 + 0.35], [0, Math.cos(a) * 1.4, Math.sin(a) * 1.4 + 0.15], [0, Math.cos(a) * (1.85 - i * 0.12), Math.sin(a) * 2 - 0.1]], [0.12, 0.16, 0.03], { sides: 6, flat: 0.35, up: [1, 0, 0] });
    }
  }
  if (words.has('crown')) {
    m.solid({ color: '#d9b04a', rough: 0.25, metal: 1 }, shift(hoop(0.78, 0.09, 18), [0, 0.78, -0.05]));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const p: V3 = [Math.sin(a) * 0.78, 0.8, Math.cos(a) * 0.78 - 0.05];
      m.spike({ color: '#d9b04a', rough: 0.25, metal: 1 }, p, [p[0] * 1.15, 1.42, p[2] * 1.15], 0.13, 4);
      if (i % 2 === 0) m.solid(glow, shift(gem(0.09, 0.22, 6, 0.5), [p[0] * 1.08, 0.85, p[2] * 1.12]));
    }
  }
  if (words.has('halo')) m.solid({ color: '#ffe08a', rough: 0.3, glow: 1 }, shift(hoop(0.95, 0.07, 26), [0, 1.65, -0.2]));
  if (words.has('helmet', 'helmet:horned')) {
    m.ball(metal, [0, 0.22, -0.04], [1.06, 0.98, 1.1], { layer: 'helmet' });
    m.box(metal, [0, -0.6, 0.4], [3, 1.3, 3], 0.1, { layer: 'helmet', op: 'cut', blend: 0.02 });
  }
}

function mane(m: Model, b: Brief, kind: string) {
  const { hair } = b.looks;
  const fire = b.words.has('flames');
  const look: Look = fire ? { color: b.looks.accent.color, rough: 0.6, glow: 1 } : hair;
  if (kind === 'lion' || kind === 'human' || kind === 'cat') {
    const n = b.fine ? 26 : 18;
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.14;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const r = 0.85 + ring * 0.12;
      const l = 0.75 + ring * 0.25 + b.random() * 0.25 + (c < -0.3 ? 0.35 : 0);
      m.sweep({ ...look, color: ring ? darker(look.color, 0.22) : look.color }, [[s * r, c * r + 0.05, -0.05 - ring * 0.3], [s * (r + l * 0.55), c * (r + l * 0.5), -0.3 - ring * 0.35], [s * (r + l * 0.75), c * (r + l * 0.7) - 0.25, -0.75 - ring * 0.45]], [0.26, 0.25, 0.03], { sides: 6, flat: 0.55, steps: 3 });
    }
  } else for (let i = 0; i < 4; i++) m.sweep(look, [[0, 0.9 - i * 0.05, 0.35 - i * 0.28], [0.18 * (i % 2 ? 1 : -1), 1.15, 0.2 - i * 0.35], [0.4 * (i % 2 ? 1 : -1), 0.75, 0.2 - i * 0.5]], [0.13, 0.15, 0.02], { sides: 6 });
}

const flatJaw = (m: Model, b: Brief, jaw: string, o: { long: number; wide: number; y: number; r: number; open: number; teeth: number; from?: number }) => {
  const { belly, mouth, skin } = b.looks;
  const headBone = jawBone(m, jaw, [0, o.y + 0.1, o.from ?? -0.1], 0.55);
  const at = (t: number): V3 => [0, o.y - o.open * t, (o.from ?? -0.1) + (o.long - (o.from ?? -0.1)) * t];
  pair((k) => {
    m.tube({ ...belly, tex: skin.tex }, [at(0), [k * o.wide, at(0.35)[1], at(0.35)[2]], [k * o.wide * 0.8, at(0.75)[1], at(0.75)[2]], [0, at(1)[1], at(1)[2]]], [o.r, o.r * 0.85, o.r * 0.75, o.r * 0.75], undefined, { layer: 'jaw', blend: 0.3 });
    if (o.teeth) for (let i = 0; i < o.teeth; i++) {
      const t = 0.35 + (i / o.teeth) * 0.62;
      const p = at(t);
      const x = o.wide * (t < 0.75 ? 1 - (t - 0.35) * 0.5 : 0.8 * (1 - (t - 0.75) * 2.6));
      m.spike(b.looks.tooth, [k * x, p[1] + o.r * 0.7, p[2]], [k * x * 0.98, p[1] + o.r * 0.7 + 0.28, p[2] + 0.02], 0.075, 5);
      if (i % 2 === 0 || o.teeth > 5) m.spike(b.looks.tooth, [k * (x + 0.04), o.y + o.r * 0.75 + 0.14, p[2] + 0.06], [k * (x + 0.03), o.y + o.r * 0.1 - o.open * t * 0.6 - 0.1, p[2] + 0.08], 0.085, 5, headBone);
    }
  });
  m.ball(mouth, [0, at(0.5)[1] + o.r * 0.15, at(0.5)[2]], [o.wide * 0.8, o.r * 0.7, (o.long - (o.from ?? -0.1)) * 0.42], { layer: 'tongue' });
  m.use(headBone);
};

function birdHead(m: Model, b: Brief, jaw: string, o: { long: number; hook: number; r: number; wide?: number; color?: string; bare?: boolean }) {
  const { skin, belly } = b.looks;
  const beak: Look = { color: o.color ?? '#d9a040', rough: 0.32 };
  const w = o.wide ?? 1;
  const face = o.bare ? { ...belly, tex: 'none' as const, rough: 0.6 } : skin;
  m.ball(face, [0, 0.05, 0], [0.88, 0.9, 1], { layer: 'head' });
  m.ball(face, [0, -0.1, 0.5], [0.62, 0.55, 0.6], { layer: 'head', blend: 0.3 });
  pair((k) => m.limb(face, [k * 0.25, 0.42, 0.8], [k * 0.7, 0.5, 0.2], 0.13, 0.12, { layer: 'head', blend: 0.14 }));
  m.tube(beak, [[0, 0.08, 0.72], [0, 0.08, 0.95 + o.long * 0.45], [0, -0.08 - o.hook * 0.2, 0.95 + o.long * 0.85], [0, -0.22 - o.hook, 0.9 + o.long]], [o.r * 1.15, o.r, o.r * 0.55, 0.03], undefined, { layer: 'beak', scale: [w, 1, 1], blend: 0.05 });
  const headBone = jawBone(m, jaw, [0, -0.2, 0.5], 0.4);
  m.tube({ ...beak, color: darker(beak.color, 0.2) }, [[0, -0.22, 0.6], [0, -0.28, 0.9 + o.long * 0.3], [0, -0.28, 0.9 + o.long * 0.72]], [o.r * 0.7, o.r * 0.55, 0.04], undefined, { layer: 'jaw', scale: [w, 1, 1] });
  m.use(headBone);
  eyes(m, b, { x: 0.58, y: 0.22, z: 0.58, r: 0.19 });
}

const DRAW: Record<string, (m: Model, b: Brief, jaw: string) => void> = {
  dragon(m, b, jaw) {
    const { skin, belly, horn, dark } = b.looks;
    m.ball(skin, [0, 0.05, -0.05], [0.82, 0.78, 1], { layer: 'head' });
    m.limb(skin, [0, 0.12, 0.5], [0, -0.08, 2.05], 0.55, 0.32, { layer: 'head', blend: 0.4, scale: [1, 0.86, 1] });
    m.ball(skin, [0, 0.02, 2.15], [0.4, 0.27, 0.36], { layer: 'head', blend: 0.2 });
    pair((k) => {
      // Brow ridge, cheek and nostril.
      m.limb(skin, [k * 0.28, 0.4, 1.25], [k * 0.72, 0.62, -0.05], 0.15, 0.2, { layer: 'head', blend: 0.16 });
      m.limb(skin, [k * 0.6, -0.28, -0.1], [k * 0.4, -0.22, 1.1], 0.32, 0.2, { layer: 'head', blend: 0.25 });
      m.ball(skin, [k * 0.2, 0.2, 2.2], [0.14, 0.12, 0.18], { layer: 'head', blend: 0.1 });
      m.ball(dark, [k * 0.24, 0.24, 2.36], [0.07, 0.06, 0.08], { layer: 'nostril' });
      for (const [y, z, l] of [[-0.35, -0.45, 0.5], [-0.05, -0.6, 0.6]] as const) m.spike(horn, [k * 0.72, y, z + 0.25], [k * 1.1, y + 0.02, z - l], 0.13);
    });
    flatJaw(m, b, jaw, { long: 2.1, wide: 0.4, y: -0.42, r: 0.2, open: b.words.has('fangs') ? 0.55 : 0.22, teeth: b.words.has('fangs') ? 6 : 3 });
    m.ball(belly, [0, -0.62, 1.1], [0.5, 0.2, 1.2], { layer: 'jaw', op: 'paint', blend: 0.1 });
    eyes(m, b, { x: 0.52, y: 0.3, z: 0.72, r: 0.17, pupil: 'slit' });
    if (b.words.has('crest')) for (let i = 0; i < 4; i++) m.spike(horn, [0, 0.62, 0.5 - i * 0.4], [0, 1.15 + i * 0.08, 0.1 - i * 0.5], 0.14, 5);
  },
  lizard(m, b, jaw) {
    const { skin, dark } = b.looks;
    m.ball(skin, [0, 0.05, 0], [0.92, 0.72, 1.05], { layer: 'head' });
    m.limb(skin, [0, 0, 0.4], [0, -0.12, 1.45], 0.62, 0.32, { layer: 'head', blend: 0.4, scale: [1.1, 0.8, 1] });
    pair((k) => {
      m.ball(skin, [k * 0.5, 0.38, 0.42], 0.3, { layer: 'head', blend: 0.15 });
      m.ball(dark, [k * 0.16, 0.04, 1.72], 0.06, { layer: 'nostril' });
    });
    flatJaw(m, b, jaw, { long: 1.5, wide: 0.46, y: -0.4, r: 0.2, open: b.words.has('fangs') ? 0.4 : 0.1, teeth: b.words.has('fangs') ? 4 : 0 });
    eyes(m, b, { x: 0.62, y: 0.42, z: 0.55, r: 0.19, pupil: 'slit' });
  },
  crocodile(m, b, jaw) {
    const { skin, dark } = b.looks;
    m.ball(skin, [0, 0.05, 0], [0.98, 0.68, 1], { layer: 'head' });
    m.limb(skin, [0, 0, 0.5], [0, -0.1, 2.75], 0.58, 0.36, { layer: 'head', blend: 0.4, scale: [1.05, 0.72, 1] });
    m.ball(skin, [0, 0, 2.85], [0.44, 0.26, 0.34], { layer: 'head', blend: 0.2 });
    pair((k) => {
      m.ball(skin, [k * 0.46, 0.5, 0.4], 0.27, { layer: 'head', blend: 0.14 });
      m.ball(dark, [k * 0.16, 0.24, 2.95], 0.07, { layer: 'nostril' });
      for (let i = 0; i < 3; i++) m.ball(skin, [k * 0.4, 0.2, 1 + i * 0.55], 0.13, { layer: 'head', blend: 0.1 });
    });
    flatJaw(m, b, jaw, { long: 2.8, wide: 0.52, y: -0.42, r: 0.21, open: 0.75, teeth: 8 });
    eyes(m, b, { x: 0.52, y: 0.58, z: 0.6, r: 0.17, pupil: 'slit' });
  },
  snake(m, b, jaw) {
    const { skin, dark, mouth, tooth } = b.looks;
    m.ball(skin, [0, 0.1, 0], [0.98, 0.58, 1.1], { layer: 'head' });
    m.limb(skin, [0, 0.05, 0.4], [0, -0.02, 1.35], 0.66, 0.42, { layer: 'head', blend: 0.35, scale: [1.1, 0.7, 1] });
    const open = b.words.has('fangs');
    flatJaw(m, b, jaw, { long: 1.4, wide: 0.48, y: -0.34, r: 0.18, open: open ? 0.95 : 0.12, teeth: 0 });
    if (open) pair((k) => m.sweep(tooth, [[k * 0.3, -0.1, 1.4], [k * 0.31, -0.45, 1.5], [k * 0.3, -0.75, 1.36]], [0.08, 0.06, 0.012], { sides: 6 }));
    pair((k) => {
      m.sweep({ ...mouth, color: '#b3262e' }, [[0, -0.35, 1.3], [0, -0.45, 1.9], [k * 0.16, -0.38, 2.3]], [0.05, 0.045, 0.01], { sides: 5 });
      m.ball(dark, [k * 0.17, 0.08, 1.7], 0.05, { layer: 'nostril' });
      m.limb(skin, [k * 0.4, 0.42, 0.95], [k * 0.72, 0.4, 0.2], 0.12, 0.14, { layer: 'head', blend: 0.12 });
    });
    eyes(m, b, { x: 0.6, y: 0.22, z: 0.72, r: 0.19, pupil: 'slit' });
  },
  turtle(m, b, jaw) {
    const { skin, horn, dark } = b.looks;
    m.ball(skin, [0, 0, 0], [0.85, 0.75, 1.05], { layer: 'head' });
    m.limb(skin, [0, 0, 0.4], [0, -0.05, 0.95], 0.6, 0.42, { layer: 'head', blend: 0.3 });
    m.cone(horn, [0, 0, 1.0], [0, -0.32, 1.5], 0.4, 0.06, 0.04, { layer: 'beak' });
    const headBone = jawBone(m, jaw, [0, -0.3, 0.2]);
    m.limb({ ...skin, color: darker(skin.color, 0.15) }, [0, -0.45, 0.2], [0, -0.52, 1.05], 0.38, 0.24, { layer: 'jaw' });
    m.use(headBone);
    pair((k) => m.ball(dark, [k * 0.1, 0.08, 1.4], 0.05, { layer: 'nostril' }));
    eyes(m, b, { x: 0.6, y: 0.2, z: 0.6, r: 0.18 });
  },
  frog(m, b, jaw) {
    const { skin, belly, dark } = b.looks;
    const wide = b.words.has('big-mouth', 'bloated') ? 1.25 : 1.05;
    m.ball(skin, [0, 0, 0.1], [wide, 0.62, 1.05], { layer: 'head' });
    m.ball(belly, [0, -0.6, 0.3], [wide * 1.1, 0.42, 1.2], { layer: 'head', op: 'paint', blend: 0.2 });
    flatJaw(m, b, jaw, { long: 1.05, wide: wide * 0.72, y: -0.42, r: 0.2, open: b.words.has('big-mouth') ? 0.55 : 0.08, teeth: 0, from: -0.3 });
    pair((k) => {
      m.ball(skin, [k * 0.6, 0.52, 0.3], 0.4, { layer: 'head', blend: 0.12 });
      m.eye(b.looks.eye, [k * 0.68, 0.62, 0.44], 0.33, [k * 0.7, 0.15, 0.8], 'flat');
      m.ball(dark, [k * 0.15, 0.12, 1.14], 0.05, { layer: 'nostril' });
    });
  },
  fish(m, b, jaw) {
    const { skin, belly } = b.looks;
    m.ball(skin, [0, 0, 0], [0.72, 0.95, 1.1], { layer: 'head' });
    m.limb(skin, [0, 0, 0.4], [0, -0.08, 1.15], 0.68, 0.38, { layer: 'head', blend: 0.3, scale: [0.85, 1, 1] });
    flatJaw(m, b, jaw, { long: 1.2, wide: 0.36, y: -0.45, r: 0.2, open: 0.3, teeth: b.words.has('fangs') ? 5 : 0 });
    pair((k) => {
      m.eye(b.looks.eye, [k * 0.6, 0.22, 0.55], 0.26, [k, 0, 0.35]);
      m.solid({ ...belly, tex: 'none' }, sheet((u, v) => [k * (0.6 + u * 0.75), 0.55 - v * 1.05 + u * 0.15, -0.35 - u * 0.75], 4, 4, 0.05));
    });
    m.solid({ ...belly, tex: 'none' }, sheet((u, v) => [0.02, 0.75 + v * 0.8 * Math.sin(Math.PI * Math.min(1, u * 1.15)), 0.4 - u * 1.5], 6, 2, 0.05));
  },
  shark(m, b, jaw) {
    const { skin, belly, dark } = b.looks;
    m.ball(skin, [0, 0, -0.1], [0.95, 0.85, 1.2], { layer: 'head' });
    m.limb(skin, [0, 0.05, 0.5], [0, 0.12, 1.9], 0.72, 0.16, { layer: 'head', blend: 0.4, scale: [1.15, 0.85, 1] });
    m.ball(belly, [0, -0.6, 0.8], [1.2, 0.4, 1.6], { layer: 'head', op: 'paint', blend: 0.15 });
    flatJaw(m, b, jaw, { long: 1.2, wide: 0.62, y: -0.5, r: 0.17, open: 0.62, teeth: 7 });
    pair((k) => m.eye({ ...b.looks.eye, color: b.words.has('eyes:glow', 'glow') ? b.looks.eye.color : '#1a1614' }, [k * 0.68, 0.2, 0.82], 0.15, [k, 0, 0.3]));
    void dark;
  },
  bird: (m, b, jaw) => birdHead(m, b, jaw, { long: 1.15, hook: 0, r: 0.26, color: '#4a4238' }),
  eagle: (m, b, jaw) => birdHead(m, b, jaw, { long: 0.75, hook: 0.38, r: 0.34 }),
  vulture(m, b, jaw) {
    birdHead(m, b, jaw, { long: 0.95, hook: 0.4, r: 0.3, bare: true, color: '#c8b48a' });
    const ruff = { ...b.looks.skin, color: lighter(b.looks.skin.color, 0.45) };
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      m.sweep(ruff, [[Math.sin(a) * 0.6, -0.75 + Math.cos(a) * 0.3, -0.7 + Math.cos(a) * 0.35], [Math.sin(a) * 1.1, -0.95 + Math.cos(a) * 0.5, -0.8 + Math.cos(a) * 0.7]], [0.22, 0.1], { sides: 6, flat: 0.5 });
    }
  },
  goose(m, b, jaw) {
    birdHead(m, b, jaw, { long: 1.25, hook: -0.12, r: 0.3, wide: 1.25 });
  },
  owl(m, b, jaw) {
    const { skin, belly, eye } = b.looks;
    m.ball(skin, [0, 0.05, 0], [1.12, 1, 0.95], { layer: 'head' });
    pair((k) => {
      m.ball(belly, [k * 0.42, 0.08, 0.62], [0.52, 0.56, 0.36], { layer: 'head', blend: 0.12 });
      m.ball({ color: '#2a201a' }, [k * 0.42, 0.12, 0.86], 0.26, { layer: 'socket' });
      m.eye(eye, [k * 0.42, 0.12, 0.92], 0.25, [k * 0.15, 0, 1]);
      ears(m, b, 'tuft', k, 1);
      m.limb(skin, [k * 0.08, 0.32, 0.95], [k * 0.85, 0.72, 0.6], 0.1, 0.1, { layer: 'head', blend: 0.1 });
    });
    m.tube({ color: '#c89a48', rough: 0.35 }, [[0, 0.02, 0.92], [0, -0.12, 1.2], [0, -0.42, 1.14]], [0.18, 0.14, 0.03], undefined, { layer: 'beak' });
    const headBone = jawBone(m, jaw, [0, -0.25, 0.7], 0.3);
    m.cone({ color: '#a87a38', rough: 0.35 }, [0, -0.25, 0.85], [0, -0.42, 1.05], 0.12, 0.03, 0.02, { layer: 'jaw' });
    m.use(headBone);
  },
  bat(m, b, jaw) {
    const { skin, belly } = b.looks;
    m.ball(skin, [0, 0, 0], [0.9, 0.85, 0.9], { layer: 'head' });
    m.limb(skin, [0, -0.1, 0.5], [0, -0.18, 1], 0.45, 0.3, { layer: 'head', blend: 0.25 });
    m.plate({ ...belly, tex: 'none' }, [[0, 0.35, 1.2], [0.2, 0, 1.28], [0, -0.15, 1.3], [-0.2, 0, 1.28]], 0.09, { layer: 'nose' });
    flatJaw(m, b, jaw, { long: 1, wide: 0.28, y: -0.45, r: 0.15, open: 0.3, teeth: 3 });
    const size = b.words.has('big-ears') ? 1.5 : 1.05;
    pair((k) => {
      m.solid({ ...skin, tex: 'none' }, sheet((u, v) => [k * (0.35 + (u - 0.5) * 0.9 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * k * k + v * 0.35), 1.6 * size + 0.2 - v * 1.5 * size, 0.05 - Math.cos((u - 0.5) * 2.6) * 0.3], 5, 6, 0.06));
    });
    eyes(m, b, { x: 0.42, y: 0.18, z: 0.74, r: 0.15 });
  },
  elephant(m, b, jaw) {
    const { skin, belly } = b.looks;
    m.ball(skin, [0, 0.1, 0], [0.95, 1.05, 1], { layer: 'head' });
    pair((k) => m.ball(skin, [k * 0.38, 0.7, -0.05], [0.5, 0.45, 0.6], { layer: 'head', blend: 0.3 }));
    m.limb(skin, [0, -0.2, 0.5], [0, -0.5, 0.95], 0.65, 0.42, { layer: 'head', blend: 0.3 });
    const headBone = m.now;
    const suffix = jaw.slice(3);
    const at: V3[] = [[0, -0.5, 0.95], [0, -1.2, 1.35], [0, -2.1, 1.5], [0, -2.9, 1.65], [0, -3.2, 2.15]];
    const names = at.map((p, i) => (i === 0 ? headBone : m.bone(`trunk${i}${suffix}`, at[i - 1], i === 1 ? headBone : `trunk${i - 1}${suffix}`)));
    m.tube(skin, at, [0.44, 0.34, 0.26, 0.2, 0.16], names, { layer: 'head', blend: 0.15 });
    m.motion.chains.push({ bones: names.slice(1), kind: 'tail', amp: 0.1, speed: 1.1, phase: 0 });
    m.use(headBone);
    jawBone(m, jaw, [0, -0.5, 0.2], 0.25);
    m.limb(skin, [0, -0.6, 0.2], [0, -1.05, 0.75], 0.36, 0.18, { layer: 'jaw' });
    m.use(headBone);
    pair((k) => {
      const ear = `ear${suffix}.${k > 0 ? 'L' : 'R'}`;
      m.bone(ear, [k * 0.8, 0.3, -0.2], headBone);
      m.solid({ ...skin, color: mix(skin.color, belly.color, 0.25) }, sheet((u, v) => {
        // Broad and round, with a hanging corner like a map of Africa.
        const tall = 1.2 * Math.sqrt(Math.max(0.02, 1 - (u * 0.99) ** 2.4)) * (1 - 0.3 * (1 - u) ** 2);
        const y = 0.12 - u * 0.25 + (1 - 2 * v) * tall - (v > 0.6 ? (v - 0.6) * (1 - u) * 1.2 : 0);
        return [k * (0.72 + u * 1.4), y, -0.25 - u * 0.65 + Math.sin(v * 5 + u * 3) * 0.08];
      }, 10, 10, 0.08));
      m.motion.chains.push({ bones: [ear], kind: 'hair', amp: 0.22, speed: 1, phase: k > 0 ? 0 : 0.4 });
      m.use(headBone);
    });
    eyes(m, b, { x: 0.78, y: 0.12, z: 0.58, r: 0.13 });
  },
  ape(m, b, jaw) {
    const { skin, belly, dark } = b.looks;
    const face: Look = { ...belly, tex: 'none', rough: 0.55 };
    m.ball(skin, [0, 0.15, -0.1], [0.92, 1, 0.95], { layer: 'head' });
    m.ball(face, [0, -0.05, 0.6], [0.62, 0.6, 0.35], { layer: 'head', blend: 0.1 });
    m.ball(face, [0, -0.42, 0.72], [0.58, 0.36, 0.46], { layer: 'head', blend: 0.16 });
    m.limb(skin, [-0.55, 0.34, 0.75], [0.55, 0.34, 0.75], 0.2, 0.2, { layer: 'head', blend: 0.16 });
    flatJaw(m, b, jaw, { long: 1, wide: 0.42, y: -0.66, r: 0.17, open: b.words.has('fangs') ? 0.35 : 0.1, teeth: 3 });
    pair((k) => {
      m.ball(dark, [k * 0.12, -0.2, 1.06], 0.08, { layer: 'nostril' });
      m.ball(face, [k * 0.95, 0.1, -0.05], [0.12, 0.26, 0.2], { layer: 'ears' });
    });
    eyes(m, b, { x: 0.3, y: 0.13, z: 0.86, r: 0.13 });
  },
  insect(m, b, jaw) {
    const { skin, horn, eye } = b.looks;
    m.ball(skin, [0, 0, 0], [0.9, 0.82, 0.8], { layer: 'head' });
    m.cone(skin, [0, -0.2, 0.3], [0, -0.75, 0.75], 0.5, 0.2, 0.08, { layer: 'head', blend: 0.2 });
    const headBone = m.now;
    pair((k) => {
      m.solid({ ...eye, rough: 0.12 }, shift(orb([0.4, 0.52, 0.46], 9, 12), [k * 0.68, 0.24, 0.42]));
      m.sweep(horn, [[k * 0.25, 0.6, 0.5], [k * 0.6, 1.4, 1], [k * 1, 1.75, 1.8]], [0.07, 0.05, 0.015], { sides: 5 });
      const side = `${jaw}.${k > 0 ? 'L' : 'R'}`;
      m.bone(side, [k * 0.25, -0.55, 0.6], headBone);
      const g = b.words.has('pincers') ? 1.6 : 1;
      m.sweep(horn, [[k * 0.25, -0.6, 0.65], [k * 0.5 * g, -0.75, 0.65 + 0.4 * g], [k * 0.12, -0.8, 0.7 + 0.8 * g]], [0.15 * g, 0.12 * g, 0.02], { sides: 6 });
      m.motion.arms.push({ bones: [side], side: k });
      m.use(headBone);
    });
    if (b.words.has('eyes:many')) for (const [x, y] of [[0, 0.62], [0.24, 0.72], [-0.24, 0.72]]) m.eye(eye, [x, y, 0.55], 0.12, [0, 0.4, 1], 'none');
  },
  moth(m, b, jaw) {
    const { skin, horn, eye } = b.looks;
    m.ball({ ...skin, tex: 'fur' }, [0, 0, 0], [0.95, 0.9, 0.9], { layer: 'head' });
    pair((k) => {
      m.solid({ ...eye, rough: 0.1 }, shift(orb([0.4, 0.46, 0.4], 9, 12), [k * 0.6, 0.12, 0.58]));
      const line: V3[] = [[k * 0.3, 0.7, 0.35], [k * 0.75, 1.5, 0.7], [k * 1.5, 2, 0.7]];
      m.sweep(horn, line, [0.06, 0.05, 0.02], { sides: 5 });
      for (let i = 1; i < 8; i++) for (const d of [1, -1]) {
        const t = i / 8;
        const p: V3 = [k * (0.3 + t * 0.6 + t * t * 0.6), 0.7 + t * 1.8 - t * t * 0.5, 0.35 + t * 0.5];
        m.sweep(horn, [p, [p[0] + k * d * -0.24 * (1 - t * 0.5), p[1] + 0.22 * d * (1 - t * 0.5), p[2] + 0.12]], [0.035, 0.008], { sides: 4 });
      }
    });
    void jaw;
  },
  octopus(m, b, jaw) {
    const { skin, mouth } = b.looks;
    m.ball(skin, [0, 0.45, -0.35], [1.05, 1.2, 1.25], { layer: 'head' });
    m.ball(skin, [0, -0.1, 0.35], [0.78, 0.66, 0.6], { layer: 'head', blend: 0.35 });
    pair((k) => m.limb(skin, [k * 0.3, 0.34, 0.85], [k * 0.7, 0.28, 0.5], 0.16, 0.18, { layer: 'head', blend: 0.16 }));
    faceTentacles(m, b, jaw);
    eyes(m, b, { x: 0.52, y: 0.08, z: 0.78, r: 0.22, pupil: 'flat' });
    void mouth;
  },
  lamprey(m, b, jaw) {
    const { skin, mouth, tooth } = b.looks;
    m.cone(skin, [0, 0, -0.6], [0, 0, 0.9], 0.85, 1.15, 0.2, { layer: 'head' });
    m.cone(mouth, [0, 0, 0.35], [0, 0, 1.2], 0.35, 1, 0.05, { layer: 'head', op: 'cut', blend: 0.05 });
    m.solid(mouth, shift(orb([0.95, 0.95, 0.2], 8, 14), [0, 0, 0.35]));
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + ring * 0.2;
      const r = 0.98 - ring * 0.2;
      const z = 0.92 - ring * 0.2;
      m.spike(tooth, [Math.sin(a) * r, Math.cos(a) * r, z], [Math.sin(a) * r * 0.55, Math.cos(a) * r * 0.55, z + 0.22 - ring * 0.05], 0.11, 5);
    }
    void jaw;
  },
  skull(m, b, jaw) {
    const { bone, eye, dark } = b.looks;
    m.ball(bone, [0, 0.2, -0.05], [0.88, 0.85, 1], { layer: 'head' });
    m.ball(bone, [0, -0.25, 0.42], [0.6, 0.5, 0.5], { layer: 'head', blend: 0.25 });
    pair((k) => {
      m.ball(dark, [k * 0.36, 0.05, 0.86], [0.27, 0.27, 0.32], { layer: 'head', op: 'cut', blend: 0.04 });
      m.ball(dark, [k * 0.36, 0.05, 0.62], 0.24, { layer: 'socket' });
      m.eye({ ...eye, glow: 1 }, [k * 0.36, 0.05, 0.72], 0.14);
    });
    m.cone(dark, [0, -0.22, 0.95], [0, -0.42, 0.95], 0.03, 0.14, 0.01, { layer: 'head', op: 'cut', blend: 0.02 });
    const headBone = jawBone(m, jaw, [0, -0.3, 0], 0.5);
    m.limb(bone, [0.5, -0.4, 0], [0.22, -0.85, 0.7], 0.14, 0.16, { layer: 'jaw' });
    m.limb(bone, [-0.5, -0.4, 0], [-0.22, -0.85, 0.7], 0.14, 0.16, { layer: 'jaw' });
    m.limb(bone, [-0.22, -0.85, 0.7], [0.22, -0.85, 0.7], 0.16, 0.16, { layer: 'jaw' });
    for (let i = -2; i <= 2; i++) {
      m.spike(b.looks.tooth, [i * 0.12, -0.72, 0.82], [i * 0.12, -0.5, 0.86], 0.06, 4);
      m.spike(b.looks.tooth, [i * 0.13, -0.52, 0.86], [i * 0.13, -0.72, 0.88], 0.065, 4, headBone);
    }
    m.use(headBone);
  },
  pumpkin(m, b, jaw) {
    void jaw;
    const { skin, glow } = b.looks;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      m.ball({ ...skin, tex: 'none', rough: 0.4 }, [Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42], [0.6, 0.86, 0.6], { layer: 'head', blend: 0.05 });
    }
    m.sweep({ color: '#5a6a34', tex: 'bark', rough: 0.9 }, [[0, 0.75, 0], [0.05, 1.05, -0.02], [0.22, 1.25, -0.1]], [0.17, 0.12, 0.09], { sides: 6 });
    const light: Look = { ...glow, color: mix(glow.color, '#ffb040', 0.4) };
    pair((k) => m.plate(light, [[k * 0.2, 0.05, 0.96], [k * 0.62, 0.1, 0.84], [k * 0.46, 0.45, 0.86]], 0.14, { layer: 'cuts' }));
    m.plate(light, [[-0.62, -0.18, 0.82], [-0.35, -0.3, 0.95], [-0.2, -0.18, 1.0], [0, -0.32, 1.0], [0.2, -0.18, 1.0], [0.35, -0.3, 0.95], [0.62, -0.18, 0.82], [0.35, -0.55, 0.88], [0, -0.62, 0.92], [-0.35, -0.55, 0.88]], 0.14, { layer: 'cuts' });
  },
  human(m) {
    // The face itself is a person's head from the character creator, see `grafts`.
    m.grafts.push({ part: 'head', bone: m.now, at: m.point([0, -0.9, -0.1]), tall: m.point([0, 15.5, 0])[1] - m.point([0, 0, 0])[1] });
  },
};
export const HEAD_KINDS = new Set([...Object.keys(DRAW), ...Object.keys(SNOUTS), 'none', 'dragon-helmet']);

export function faceTentacles(m: Model, b: Brief, tag: string) {
  const { skin } = b.looks;
  const headBone = m.now;
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.24;
    const pts: V3[] = [[x, -0.35, 0.75], [x * 1.4, -0.95, 1.15 - Math.abs(x) * 0.3], [x * 1.7, -1.6, 0.95], [x * 2.1, -2.15 + (i % 2) * 0.3, 1.2]];
    const names = pts.map((_, k) => (k === 0 ? headBone : m.bone(`${tag}t${i}${k}`, pts[k - 1], k === 1 ? headBone : `${tag}t${i}${k - 1}`)));
    m.tube(skin, pts, [0.22, 0.17, 0.12, 0.04], names, { layer: `t${i % 2}`, blend: 0.02 });
    m.motion.chains.push({ bones: names.slice(1), kind: 'hair', amp: 0.16, speed: 1.4, phase: i * 0.17 });
  }
  m.use(headBone);
}

/** Bands of metal, used by helmets and collars. */
export const band = (r: number, h: number) => lathe([[r, 0], [r * 1.05, h * 0.2], [r * 1.05, h * 0.8], [r, h]], 20);
