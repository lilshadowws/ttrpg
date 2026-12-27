import type { Look, V3 } from '../sculpt';
import { sheet } from './model';
import { decorate } from './decorate';
import { head } from './heads';
import { chain, type Foot, fin, leg, tail, wingKind, wings } from './limbs';
import { add, type Model, pair } from './model';
import { type Brief, darker, lighter, mix } from './words';

/** Animals on four legs. The shoulders are at height 1. */
interface Build {
  /** Radius of the chest and of the hips, and the distance between shoulder and hip. */
  chest: number;
  hip: number;
  long: number;
  /** Where the skull is, seen from the shoulder. */
  neck: [up: number, forward: number];
  neckR: number;
  skull: number;
  foot?: Foot;
  footSize?: number;
  legR?: number;
  tail?: string;
  tailLong?: number;
  /** Belly hangs lower than the legs would allow. */
  low?: boolean;
  pitch?: number;
}
const BUILDS: Record<string, Build> = {
  wolf: { chest: 0.27, hip: 0.2, long: 0.98, neck: [0.24, 0.34], neckR: 0.17, skull: 0.165, tail: 'bushy', tailLong: 0.55 },
  fox: { chest: 0.24, hip: 0.19, long: 0.95, neck: [0.24, 0.3], neckR: 0.13, skull: 0.165, tail: 'bushy', tailLong: 0.72 },
  hyena: { chest: 0.29, hip: 0.19, long: 0.9, neck: [0.18, 0.36], neckR: 0.18, skull: 0.18, tail: 'bushy', tailLong: 0.4 },
  bear: { chest: 0.36, hip: 0.35, long: 0.98, neck: [0.08, 0.38], neckR: 0.25, skull: 0.215, legR: 1.55, footSize: 1.5, tail: 'stub' },
  cat: { chest: 0.25, hip: 0.22, long: 1.12, neck: [0.17, 0.32], neckR: 0.16, skull: 0.175, tail: 'cat', tailLong: 0.8, legR: 1.05 },
  lion: { chest: 0.29, hip: 0.22, long: 1.12, neck: [0.2, 0.32], neckR: 0.19, skull: 0.2, tail: 'lion', tailLong: 0.75, legR: 1.2, footSize: 1.2 },
  rat: { chest: 0.4, hip: 0.46, long: 0.95, neck: [-0.12, 0.42], neckR: 0.28, skull: 0.25, tail: 'thin', tailLong: 1.1, low: true, footSize: 1.15 },
  rabbit: { chest: 0.34, hip: 0.46, long: 0.62, neck: [0.28, 0.26], neckR: 0.22, skull: 0.26, tail: 'stub', tailLong: 1.2, low: true, footSize: 1.3 },
  boar: { chest: 0.38, hip: 0.31, long: 0.92, neck: [-0.02, 0.42], neckR: 0.28, skull: 0.2, foot: 'hoof', tail: 'short', tailLong: 0.6, footSize: 0.85 },
  elephant: { chest: 0.34, hip: 0.35, long: 0.88, neck: [0.02, 0.36], neckR: 0.22, skull: 0.215, foot: 'stump', legR: 2.1, footSize: 1.5, tail: 'thin', tailLong: 0.36 },
  ape: { chest: 0.32, hip: 0.24, long: 0.62, neck: [0.2, 0.28], neckR: 0.2, skull: 0.2, legR: 1.4, tail: 'none' },
  crocodile: { chest: 0.44, hip: 0.4, long: 1.9, neck: [-0.12, 0.62], neckR: 0.34, skull: 0.36, foot: 'claw', footSize: 2, legR: 1.7, tail: 'lizard', tailLong: 2.1, low: true },
  lizard: { chest: 0.34, hip: 0.3, long: 1.4, neck: [0.1, 0.5], neckR: 0.24, skull: 0.27, foot: 'claw', footSize: 1.6, legR: 1.4, tail: 'lizard', tailLong: 1.5, low: true },
  turtle: { chest: 0.4, hip: 0.4, long: 0.9, neck: [-0.2, 0.7], neckR: 0.17, skull: 0.2, foot: 'stump', legR: 2, footSize: 1.6, tail: 'short', tailLong: 0.7, low: true },
  frog: { chest: 0.44, hip: 0.42, long: 0.5, neck: [0.02, 0.3], neckR: 0.34, skull: 0.42, foot: 'web', footSize: 1.5, tail: 'none', low: true, pitch: -0.12 },
  shark: { chest: 0.4, hip: 0.34, long: 1, neck: [-0.05, 0.46], neckR: 0.32, skull: 0.32, foot: 'claw', footSize: 2, legR: 1.9, tail: 'lizard', tailLong: 0.8 },
  dragon: { chest: 0.33, hip: 0.29, long: 1.15, neck: [0.4, 0.5], neckR: 0.2, skull: 0.22, foot: 'claw', footSize: 1.5, legR: 1.5, tail: 'dragon', tailLong: 1.1 },
  bird: { chest: 0.29, hip: 0.22, long: 1.05, neck: [0.3, 0.3], neckR: 0.18, skull: 0.19, foot: 'talon', tail: 'lion', tailLong: 0.75, legR: 1.15, footSize: 1.2 },
  owl: { chest: 0.38, hip: 0.35, long: 0.9, neck: [0.18, 0.32], neckR: 0.28, skull: 0.27, legR: 1.6, footSize: 1.55, tail: 'short', tailLong: 0.5 },
  human: { chest: 0.29, hip: 0.22, long: 1.12, neck: [0.32, 0.3], neckR: 0.15, skull: 0.17, tail: 'lion', tailLong: 0.75, legR: 1.2, footSize: 1.2 },
  horse: { chest: 0.235, hip: 0.23, long: 0.92, neck: [0.5, 0.48], neckR: 0.15, skull: 0.13, foot: 'hoof', tail: 'horse', tailLong: 0.85, pitch: 0.35 },
  deer: { chest: 0.2, hip: 0.185, long: 0.86, neck: [0.46, 0.36], neckR: 0.1, skull: 0.115, foot: 'hoof', footSize: 0.75, legR: 0.8, tail: 'stub', tailLong: 0.9, pitch: 0.25 },
  goat: { chest: 0.27, hip: 0.25, long: 0.86, neck: [0.36, 0.34], neckR: 0.15, skull: 0.15, foot: 'hoof', footSize: 0.9, tail: 'short', tailLong: 0.5, pitch: 0.2 },
  bull: { chest: 0.34, hip: 0.27, long: 1, neck: [0.08, 0.46], neckR: 0.25, skull: 0.19, foot: 'hoof', footSize: 1.15, legR: 1.35, tail: 'lion', tailLong: 0.75, pitch: 0.2 },
  camel: { chest: 0.25, hip: 0.2, long: 0.86, neck: [0.42, 0.62], neckR: 0.11, skull: 0.12, foot: 'stump', footSize: 0.85, tail: 'lion', tailLong: 0.45, pitch: 0.1 },
};
const LIKE: Record<string, string> = { eagle: 'bird', vulture: 'bird', goose: 'bird', bat: 'cat', skull: 'wolf', insect: 'lizard', octopus: 'lizard', snake: 'lizard', fish: 'lizard', none: 'cat', moth: 'cat', lamprey: 'lizard', pumpkin: 'cat' };

export function headKinds(b: Brief, fallback: string): string[] {
  const all = b.words.all('heads');
  const named = b.words.all('head')[0] ?? fallback;
  for (const v of all) {
    if (/^\d+$/.test(v)) return Array.from({ length: Math.min(7, Number(v)) }, () => named);
    const list = v.split(',').filter(Boolean);
    if (list.length > 1) return list.slice(0, 7);
    if (list.length) return [list[0]];
  }
  return [named];
}

export function quadruped(m: Model, b: Brief) {
  const { words } = b;
  const usual = words.has('unicorn-horn') ? 'elephant' : words.has('trunk') ? 'elephant' : 'cat';
  const kinds = headKinds(b, usual);
  const kind = kinds[0];
  beast(m, b, kinds, { ...(BUILDS[kind] ?? BUILDS[LIKE[kind] ?? 'wolf']) }, kind);
}

export function hoofed(m: Model, b: Brief) {
  const { words } = b;
  if (words.has('long-neck') && !words.any('head')) {
    // A camel, or something like it.
    const build = { ...BUILDS.camel };
    beast(m, b, ['goat'], build, 'camel');
    m.ball({ ...b.looks.skin }, [0, 1.12, -0.12], [0.16, 0.24, 0.22], { bone: 'body' });
    return;
  }
  const kinds = headKinds(b, 'horse');
  const build = { ...(BUILDS[kinds[0]] ?? BUILDS.horse) };
  if (kinds[0] === 'eagle') Object.assign(build, { ...BUILDS.horse, neck: [0.42, 0.36], skull: 0.17, pitch: 0 }, { foot: 'hoof' });
  beast(m, b, kinds, build, kinds[0]);
}

/** Hoofed bodies for centaurs: the neck is left open for a person's upper body. */
export function centaur(m: Model, b: Brief) {
  const kind = b.words.pick('body', 'horse');
  const build = { ...(BUILDS[kind] ?? BUILDS.horse) };
  // The whole figure is 1 high, the horse only up to 0.62 of it.
  m.within([0, 0, -0.08], [0, 0, 0], 0.6, () => {
    beast(m, b, [], build, kind);
    m.use('chest').limb(b.looks.skin, [0, 0.82, build.long / 2 - 0.02], [0, 1.12, build.long / 2 + 0.13], build.chest * 0.8, 0.15, { blend: 0.12 });
  });
  m.grafts.push({ part: 'torso', bone: 'chest', at: [0, 0.69, 0.25], tall: 0.76 });
  m.motion.strike = 'swing';
}

function beast(m: Model, b: Brief, kinds: string[], c: Build, kind: string) {
  const { words, looks } = b;
  const { skin, belly } = looks;
  const wide = (words.has('heavy') ? 1.14 : 1) * (words.has('slim', 'gaunt') ? 0.82 : 1) * (words.has('bloated') ? 1.3 : 1) * (words.has('stocky') ? 1.1 : 1);
  const chestR = c.chest * wide;
  const hipR = c.hip * wide * (words.has('bloated') ? 1.05 : 1);
  const L = c.long * (words.has('long') && kind !== 'crocodile' && kind !== 'lizard' ? 1.35 : 1) * (words.has('stocky') ? 0.9 : 1);
  const short = words.has('tiny-legs') || c.low;
  const crouch = words.has('crouched') && !c.low ? 0.14 : 0;
  const topY = 1 - crouch;
  const y = topY - chestR * 0.96;
  const hipY = Math.max(hipR + 0.05, topY - hipR - 0.03 + (kind === 'hyena' ? -0.09 : 0) + (kind === 'frog' ? -0.16 : 0) + (words.has('hunched') ? -0.08 : 0));
  const zf = L / 2;
  const zb = -L / 2;
  const flippers = words.has('flippers');

  m.bone('body', [0, hipY, zb], 'root');
  const deep: V3 = [chestR * (kind === 'rat' ? 0.95 : 0.88), chestR, chestR * 1.12];
  const bare = words.has('bone');
  if (!bare) m.ball(skin, [0, hipY, zb + 0.02], [hipR * 0.92, hipR, hipR * 1.12]);
  m.bone('chest', [0, (y + hipY) / 2, 0], 'body');
  if (bare) {
    // Nothing but a spine, ribs, a pelvis and shoulder blades.
    const bone: Look = { ...looks.bone, color: skin.color };
    const top = (t: number): V3 => [0, hipY + hipR * 0.7 + (y + chestR * 0.72 - hipY - hipR * 0.7) * t - Math.sin(Math.PI * t) * 0.03, zb + (zf - zb) * t];
    for (let i = 0; i <= 13; i++) {
      const p = top(i / 13);
      m.ball(bone, p, [0.038, 0.046, 0.04], { layer: 'spine', blend: 0.012 });
      m.spike(bone, p, add(p, [0, 0.09, -0.02]), 0.02, 5);
    }
    for (let i = 0; i < 8; i++) {
      const t = 0.3 + i * 0.09;
      const p = top(t);
      const R = (hipR + (chestR - hipR) * t) * 0.95;
      pair((k) => m.tube(bone, [p, [k * R * 0.85, p[1] - R * 0.3, p[2] + 0.01], [k * R * 0.95, p[1] - R * 1.05, p[2] + 0.03], [k * R * 0.4, p[1] - R * 1.7, p[2] + 0.07]], [0.022, 0.022, 0.02, 0.014], ['chest', 'chest', 'chest', 'chest'], { layer: `rib${i % 2}`, blend: 0.005 }));
    }
    m.limb(bone, [0, y - chestR * 0.75, zf - 0.05], [0, y - chestR * 0.85, zf - 0.45], 0.03, 0.02, { layer: 'spine' });
    pair((k) => {
      m.ball(bone, [k * chestR * 0.75, y + chestR * 0.1, zf - 0.08], [0.03, 0.15, 0.09], { layer: 'spine' });
      m.ball(bone, [k * hipR * 0.55, hipY + hipR * 0.35, zb + 0.03], [0.05, 0.1, 0.15], { bone: 'body', layer: 'spine', blend: 0.05 });
    });
  } else m.limb(skin, [0, hipY + 0.01, zb], [0, y + 0.02, zf - chestR * 0.4], hipR * 0.88, chestR * 0.88, { blend: 0.14, bone: 'chest' });
  if (!bare) m.ball(skin, [0, y, zf - chestR * 0.35], deep, { blend: 0.16 });
  if (kind === 'bear' || kind === 'boar' || kind === 'bull' || words.has('hunched')) m.ball(skin, [0, y + chestR * 0.55, zf - chestR * 0.7], [chestR * 0.6, chestR * 0.62, chestR * 0.85], { blend: 0.16 });
  // Paler underneath.
  if (!words.has('stone', 'shadow', 'metal', 'bone')) m.limb({ ...belly, tex: skin.tex === 'fur' ? 'fur' : belly.tex }, [0, hipY - hipR * 0.95, zb + 0.05], [0, y - chestR * 0.95, zf], hipR * 0.5, chestR * 0.62, { op: 'paint', blend: 0.07 });
  m.area('chest', [0, y, zf - chestR * 0.35], deep).area('body', [0, hipY, zb], [hipR * 0.92, hipR, hipR * 1.1]).area('chest', [0, (y + hipY) / 2 + 0.01, 0], [(chestR + hipR) * 0.43, (chestR + hipR) * 0.46, L * 0.42]);

  // Legs.
  const kr = 0.075 * (c.legR ?? 1) * Math.sqrt(wide) * (words.has('slim') ? 0.9 : 1);
  const foot: Foot = words.has('hooves') ? 'hoof' : words.has('webbed') ? 'web' : words.has('talons') && kind !== 'bird' ? 'claw' : (c.foot ?? 'paw');
  const fs = 0.095 * (c.footSize ?? 1) * (kind === 'elephant' ? 0.95 : 1);
  const hoof = foot === 'hoof' || foot === 'stump';
  const pairs = words.number('legs', 4) / 2;
  if (flippers) {
    pair((k, s) => {
      const fr = m.bone(`flip0.${s}`, [k * chestR * 0.8, y - chestR * 0.45, zf - 0.1], 'chest');
      m.solid(skin, sheet((u, v) => [k * (chestR * 0.7 + v * 0.82), y - chestR * (0.45 + v * 0.75), zf + 0.05 - v * 0.42 - (u - 0.2) * 0.36 * (1 - v * 0.72)], 5, 9, 0.055), fr);
      const bk = m.bone(`flip1.${s}`, [k * hipR * 0.7, hipY - hipR * 0.6, zb], 'body');
      m.solid(skin, sheet((u, v) => [k * (hipR * 0.6 + v * 0.42), hipY - hipR * (0.6 + v * 0.5), zb - v * 0.3 - (u - 0.4) * 0.26 * (1 - v * 0.5)], 5, 6, 0.05), bk);
      m.motion.legs.push({ bones: [fr], phase: k > 0 ? 0 : 0.5, out: k, front: true }, { bones: [bk], phase: k > 0 ? 0.5 : 0, out: k });
    });
  } else for (let i = 0; i < pairs; i++) {
    const t = pairs === 1 ? 0 : i / (pairs - 1);
    const front = t < 0.5;
    const z = zf - 0.1 * L - t * (L * 0.92 - 0.1 * L);
    const R = chestR + (hipR - chestR) * t;
    const cy = y + (hipY - y) * t;
    const splay = short ? (kind === 'frog' ? 0.5 : kind === 'rat' || kind === 'rabbit' ? 0.12 : 0.36) : 0.02;
    const x = R * (kind === 'elephant' ? 0.62 : 0.66);
    const ankle = hoof ? fs * 0.95 : fs * 0.55;
    pair((k, s) => {
      const phase = (k > 0 ? 0 : 0.5) + (front ? 0 : hoof && !words.has('heavy') ? 0.25 : 0.5) + (pairs > 2 ? i * 0.5 : 0);
      const name = `leg${i}-.${s}`;
      const X = (v: number) => k * v;
      const h = cy - R * 0.15;
      let pts: V3[];
      let r: number[];
      if (kind === 'frog' && !front) {
        // Folded for a jump.
        pts = [[X(x), h, z], [X(x + 0.34), h * 0.95, z + 0.42], [X(x + 0.2), 0.16, z - 0.1], [X(x + 0.34), 0.05, z + 0.24]];
        r = [0.2, 0.13, 0.08, 0.06];
      } else if (kind === 'rabbit' && !front) {
        pts = [[X(x * 0.9), h, z + 0.05], [X(x + 0.08), h * 0.62, z + 0.36], [X(x + 0.02), 0.1, z - 0.1], [X(x + 0.04), 0.05, z + 0.12]];
        r = [0.27, 0.15, 0.08, 0.075];
      } else if (short) {
        const kneeX = x + splay * 0.75;
        const kneeZ = z + (front ? -0.06 : 0.1);
        pts = [[X(x * 0.9), h, z], [X(kneeX), h * (words.has('tiny-legs') ? 0.7 : 0.62), kneeZ], [X(x + splay), ankle, z + (front ? 0.1 : -0.02)]];
        r = [kr * 1.75, kr * 1.15, kr * 0.85];
      } else if (front) {
        pts = [[X(x), h, z], [X(x + 0.02), h * 0.53, z - (kind === 'elephant' ? 0 : 0.045)], [X(x), ankle, z + 0.03 + crouch * 0.6]];
        r = kind === 'elephant' ? [kr * 1.05, kr * 0.92, kr * 0.92] : [kr * 1.75, kr * (hoof ? 0.72 : 0.92), kr * (hoof ? 0.55 : 0.72)];
      } else if (kind === 'elephant') {
        pts = [[X(x), h, z], [X(x), h * 0.5, z + 0.06], [X(x), ankle, z]];
        r = [kr * 1.15, kr * 0.95, kr * 0.92];
      } else {
        pts = [[X(x * 0.95), h, z], [X(x + 0.04), h * 0.6, z + 0.13], [X(x + 0.02), h * 0.33, z - 0.13], [X(x + 0.02), ankle, z - 0.03]];
        r = bare ? [kr * 0.7, kr * 0.62, kr * 0.5, kr * 0.5] : [kr * 2.15, kr * 1.25, kr * 0.72, kr * (hoof ? 0.6 : 0.75)];
      }
      const griffin = kind === 'eagle' || kind === 'vulture' || kind === 'goose';
      const f: Foot = griffin && foot !== 'hoof' ? (front ? 'talon' : 'paw') : griffin && front ? 'talon' : foot;
      const socks: Look = bare ? { ...looks.bone, color: skin.color } : skin;
      leg(m, b, { name, parent: front ? 'chest' : 'body', pts, r, foot: f, size: fs * (front ? 1 : 0.94) * (kind === 'rabbit' && !front ? 1.3 : 1), phase: phase % 1, front, look: socks });
    });
  }

  // Shell.
  if (words.has('shell') || kind === 'turtle') {
    const shell: Look = { color: words.has('shell') ? belly.color : darker(skin.color, 0.3), tex: 'stone', rough: 0.55 };
    const cy = (y + hipY) / 2 + 0.02;
    const R = Math.max(chestR, hipR);
    m.ball(shell, [0, cy, 0], [R * 1.32, R * 1.12, L * 0.68], { layer: 'shell', bone: 'chest' });
    m.box(shell, [0, cy - R * 0.98, 0], [3, R * 1.5, 3], 0.02, { layer: 'shell', op: 'cut', bone: 'chest', blend: 0.05 });
    m.torus({ ...shell, color: lighter(shell.color, 0.18) }, [0, cy - R * 0.2, 0], R * 1.27, 0.05, { layer: 'shell', bone: 'chest', scale: [1, 1, (L * 0.68) / (R * 1.32)], blend: 0.05 });
    const rows: [number, number][] = [[0, 0.6], [0, 0.2], [0, -0.2], [0, -0.6], [0.55, 0.42], [0.62, 0], [0.55, -0.42], [-0.55, 0.42], [-0.62, 0], [-0.55, -0.42]];
    for (const [sx, sz] of rows) {
      const up = Math.sqrt(Math.max(0, 1 - sx * sx - sz * sz));
      m.ball({ ...shell, color: mix(shell.color, looks.accent.color, 0.18) }, [sx * R * 1.28, cy + up * R * 1.09, sz * L * 0.66], [R * 0.36, R * 0.16, L * 0.15], { layer: 'shell', bone: 'chest', rot: [sz * 0.9, 0, -sx * 1.1], blend: 0.025 });
    }
    m.skinAreas.length = 0;
    m.area('chest', [0, cy, 0], [R * 1.3, R * 1.1, L * 0.66]);
  }

  // Neck and heads.
  const n = kinds.length;
  const up = c.neck[0] + (words.has('long-neck') ? 0.55 : 0);
  const ahead = c.neck[1];
  kinds.forEach((k, i) => {
    const side = n === 1 ? 0 : (i - (n - 1) / 2) * (0.34 * Math.max(1, wide));
    const from: V3 = [side * 0.55, y + chestR * 0.25, zf - chestR * 0.1];
    const skull = c.skull * (BUILDS[k] && n > 1 ? BUILDS[k].skull / c.skull : 1) * (n > 1 ? 0.92 : 1) * (words.has('big-mouth') && k !== 'frog' ? 1.15 : 1);
    const to: V3 = [side, topY + up - crouch * 1.4 - (n > 1 && i !== 1 && n === 3 ? 0.04 : 0), zf + ahead + (crouch ? 0.05 : 0) - Math.abs(side) * 0.2];
    const mid: V3 = [side * 0.8, from[1] + (to[1] - from[1]) * (up > 0.3 ? 0.62 : 0.55), from[2] + (to[2] - from[2]) * (up > 0.3 ? 0.42 : 0.5)];
    const suffix = n > 1 ? `${i}` : '';
    const look = k === 'dragon' && n > 1 ? { ...looks.accent, tex: 'scales' as const } : k === 'goat' && n > 1 ? { ...belly, tex: 'fur' as const } : skin;
    chain(m, look, { name: `neck${suffix}`, parent: 'chest', pts: [from, mid, add(to, [0, -skull * 0.25, -skull * 0.5])], r: [c.neckR * Math.sqrt(wide) * (n > 1 ? 0.95 : 1.15), c.neckR * Math.sqrt(wide), Math.min(c.neckR, skull * 0.85)], kind: 'neck', amp: 0.05, phase: i * 0.3 });
    const own: Brief = n > 1 ? { ...b, looks: { ...looks, skin: look } } : b;
    head(m, own, k, to, skull, { pitch: c.pitch ?? 0, yaw: side * 0.55, suffix, parent: `neck${suffix}2` });
    if ((words.has('mane') || words.has('crest')) && !['lion', 'cat', 'human', 'dragon'].includes(k)) {
      // A mane along the neck.
      const fire = words.has('flames');
      const hair: Look = fire ? looks.glow : looks.hair;
      const steps = b.fine ? 16 : 12;
      for (let j = 0; j < steps; j++) {
        const t = j / (steps - 1);
        const p = t < 0.5 ? add(from, [(mid[0] - from[0]) * t * 2, (mid[1] - from[1]) * t * 2, (mid[2] - from[2]) * t * 2]) : add(mid, [(to[0] - mid[0]) * (t * 2 - 1), (to[1] - mid[1]) * (t * 2 - 1), (to[2] - mid[2]) * (t * 2 - 1)]);
        const lean = kind === 'horse' || k === 'horse';
        const rise = c.neckR * (1 - t * 0.35);
        const top = add(p, [0, rise * (up > 0.3 ? 0.55 : 1), -rise * (up > 0.3 ? 0.85 : 0.2)]);
        const s = j % 2 ? 1 : -1;
        const l = lean ? 0.26 : 0.13;
        m.sweep({ ...hair, color: j % 3 ? hair.color : darker(hair.color, 0.2) }, lean && !fire ? [add(top, [0, -0.02, 0]), add(top, [s * 0.09, 0.05, -0.05]), add(top, [s * 0.17, -l * 0.7, -0.06]), add(top, [s * 0.15, -l * 1.2, -0.05])] : [add(top, [0, -0.03, 0.01]), add(top, [s * 0.015, l * 0.6, -0.05]), add(top, [s * 0.03, l * 1.15, -l])], lean && !fire ? [0.03, 0.045, 0.04, 0.005] : [0.035, 0.045, 0.005], { sides: 6 }, t < 0.45 ? `neck${suffix}1` : `neck${suffix}2`);
      }
    }
  });

  // Tail, wings and the rest.
  const cat = c.tail === 'cat';
  tail(m, b, { parent: 'body', at: [0, hipY + hipR * 0.35, zb - hipR * 0.92], r: 0.085 * Math.max(1, wide) * (c.tail === 'lizard' || c.tail === 'dragon' ? hipR * 7.5 : cat ? 0.75 : 1), long: c.tailLong ?? 0.6, usual: cat ? 'thin' : (c.tail ?? 'short') });
  const w = wingKind(b);
  if (w) wings(m, b, w, { parent: 'chest', at: [0, topY - chestR * 0.12, zf - chestR * 0.7], size: 1.15, lift: 0.42 });
  if (words.has('crest') && kind === 'shark') fin(m, looks.horn, [0, topY - 0.05, 0.28], [0, 0, 0], [0, topY - 0.07, -0.25], [0, topY + 0.42, -0.2], 0.05);
  if (words.has('tentacles')) pair((k) => {
    for (let i = 0; i < 2; i++) chain(m, skin, { name: `lash${i}${k > 0 ? 'l' : 'r'}`, parent: 'chest', pts: [[k * chestR * 0.5, topY - 0.08, zf * (0.4 - i * 0.6)], [k * 0.45, topY + 0.3, zf * (0.4 - i * 0.6)], [k * 0.7, topY + 0.55, zf * (0.7 - i * 0.6)], [k * 0.72, topY + 0.4, zf * (1.2 - i * 0.6)]], r: [0.07, 0.055, 0.04, 0.02], kind: 'arm', amp: 0.18, phase: i * 0.3 });
  });
  const spine: V3[] = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    spine.push([0, y + chestR * 0.93 + (hipY + hipR * 0.95 - y - chestR * 0.93) * t, zf - chestR * 0.5 + (zb - zf + chestR * 0.3) * t]);
  }
  decorate(m, b, { spine });
  m.motion.gait = kind === 'frog' || kind === 'rabbit' ? 'hop' : words.has('floating', 'flying') ? 'float' : 'walk';
  if (words.has('floating', 'flying')) m.motion.hover = 0.18;
  m.motion.strike = words.any('horns') || words.has('tusks', 'antlers', 'unicorn-horn') ? 'charge' : 'bite';
}
