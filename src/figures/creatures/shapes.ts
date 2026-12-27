import type { Look, V3 } from '../sculpt';
import { block, extrude, gem, hoop, lathe, orb, place } from '../sculpt';
import { sheet } from './model';
import { decorate } from './decorate';
import { head } from './heads';
import { arm, chain, leg, wingKind, wings } from './limbs';
import { add, lerp, type Model, pair, shift } from './model';
import { type Brief, darker, lighter, mix } from './words';

const GOLD: Look = { color: '#d9b04a', rough: 0.25, metal: 1 };

/** A wide mouth with teeth, cut into the layer that is there. */
function maw(m: Model, b: Brief, at: V3, w: number, h: number, bone: string, teeth = 7, turn: V3 = [0, 0, 0]) {
  const { mouth, tooth } = b.looks;
  m.within(at, turn, 1, () => {
    m.ball({ ...mouth, color: darker(mouth.color, 0.4) }, [0, 0, 0.0], [w, h, w * 0.55], { bone, op: 'cut', blend: 0.02 });
    m.ball({ ...mouth, color: darker(mouth.color, 0.55) }, [0, 0, -w * 0.38], [w * 0.92, h * 0.95, w * 0.3], { bone, layer: 'throat' });
    for (let i = 0; i < teeth; i++) {
      const t = (i + 0.5) / teeth;
      const x = (t * 2 - 1) * w * 0.88;
      const c = Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
      const z = w * 0.3 * c;
      m.spike(tooth, [x, h * c * 0.95, z], [x * 0.96, h * c * 0.1, z + w * 0.05], w * 0.09, 5, bone);
      m.spike(tooth, [x + w * 0.05, -h * c * 0.95, z], [x * 0.96, -h * c * 0.2, z + w * 0.05], w * 0.085, 5, bone);
    }
  });
}

export function ooze(m: Model, b: Brief) {
  const { words, looks } = b;
  const { eye, belly, bone } = looks;
  const chaos = words.has('chaos', 'tentacles') || words.has('eyes:many');
  const tall = words.has('bloated') ? 0.62 : 0.5;
  const skin: Look = { ...looks.skin, tex: 'slime', rough: 0.1, glow: words.has('glow') ? 0.18 : 0 };
  m.bone('body', [0, 0.3, 0], 'root');
  m.ball(skin, [0, tall * 0.62, 0], [0.56, tall * 0.98, 0.5]);
  m.box(skin, [0, -1, 0], [4, 2, 4], 0, { op: 'cut', blend: 0.02 });
  m.area('body', [0, tall * 0.62, 0], [0.56, tall * 0.95, 0.5]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + b.random() * 0.4;
    const R = 0.42 + b.random() * 0.22;
    const s = 0.13 + b.random() * 0.12;
    m.ball(skin, [Math.sin(a) * R, s * 0.35, Math.cos(a) * R], [s * 1.35, s * 0.8, s * 1.25], { blend: 0.12 });
  }
  for (let i = 0; i < 6; i++) {
    const a = b.random() * 6.28;
    const s = 0.1 + b.random() * 0.11;
    m.ball(skin, [Math.sin(a) * 0.3, tall * (0.75 + b.random() * 0.6), Math.cos(a) * 0.26], s, { blend: 0.12 });
  }
  // A lump that reaches out.
  chain(m, skin, { name: 'reach', parent: 'body', pts: [[0.05, tall * 1.05, 0.02], [0.1, tall * 1.4, 0.03], [0.02, tall * 1.55, 0.05]], r: [0.27, 0.2, 0.11], kind: 'body', amp: 0.13, blend: 0.14 });
  m.use('body');
  if (words.has('bones-showing')) {
    m.within([-0.12, 0.42, 0.27], [0.2, -0.35, 0.3], 0.11, () => {
      m.ball(bone, [0, 0.2, 0], [0.88, 0.85, 1], { layer: 'bones' });
      m.ball(bone, [0, -0.3, 0.45], [0.55, 0.45, 0.45], { layer: 'bones', blend: 0.2 });
      pair((k) => m.ball(looks.dark, [k * 0.36, 0.05, 0.86], 0.25, { layer: 'holes' }));
    });
    for (const [a, c] of [[[0.14, 0.25, 0.32], [0.36, 0.42, 0.18]], [[-0.3, 0.2, 0.2], [-0.12, 0.16, 0.38]]] as [V3, V3][]) {
      m.limb(bone, a, c, 0.025, 0.025, { layer: 'bones' });
      m.ball(bone, a, 0.04, { layer: 'bones' }).ball(bone, c, 0.04, { layer: 'bones' });
    }
  }
  if (chaos || words.has('eyes:many')) for (let i = 0; i < 11; i++) {
    const y = 0.15 + b.random() * 0.75;
    const a = (b.random() - 0.5) * 3.4;
    const q = Math.sqrt(1 - y * y);
    const n: V3 = [Math.sin(a) * q, y, Math.cos(a) * q];
    const s = 0.035 + b.random() * 0.05;
    m.eye({ ...eye, glow: words.has('glow') ? 0.7 : 0.1, color: i % 3 ? eye.color : lighter(eye.color, 0.6) }, [n[0] * 0.58, tall * 0.62 + n[1] * tall * 0.98, n[2] * 0.52], s, n, 'round');
  }
  else if (words.has('eyes:glow')) pair((k) => m.eye(eye, [k * 0.14, tall * 1.0, 0.44], 0.055));
  if (words.has('many-mouths')) for (const [x, y, z, w, t] of [[0, 0.32, 0.47, 0.16, 0], [-0.36, 0.5, 0.26, 0.11, -0.95], [0.38, 0.38, 0.28, 0.12, 0.95]] as const) maw(m, b, [x, y * tall * 1.9, z], w, w * 0.6, 'body', 6, [-0.1, t, 0]);
  else if (words.has('big-mouth')) maw(m, b, [0, tall * 0.85, 0.44], 0.2, 0.1, 'body', 7);
  if (words.has('tentacles')) for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const o = (r: number, y: number, w = 0): V3 => [Math.sin(a + w) * r, y, Math.cos(a + w) * r];
    chain(m, { ...skin, color: mix(looks.skin.color, belly.color, 0.4) }, { name: `arm${i}-`, parent: 'body', pts: [o(0.35, tall * 0.9), o(0.62, tall * 1.3), o(0.76, tall * 1.9, 0.2), o(0.6, tall * 2.2, 0.45)], r: [0.085, 0.06, 0.04, 0.012], kind: 'arm', amp: 0.2, phase: i * 0.19 });
  }
  decorate(m, b, { skip: ['bones-showing'] });
  m.motion.gait = 'ooze';
  m.motion.strike = 'slam';
  m.footprint = 0.7;
}

export function cube(m: Model, b: Brief) {
  const { words, looks } = b;
  const { bone, dark, glow } = looks;
  m.bone('body', [0, 0.5, 0], 'root');
  if (words.has('cube:stone')) {
    // A block with a face, on short legs of its own.
    const skin: Look = { ...looks.skin, tex: 'stone', rough: 0.9 };
    m.box(skin, [0, 0.58, 0], [0.78, 0.76, 0.78], 0.05);
    for (const y of [0.32, 0.58, 0.84]) m.box(dark, [0, y, 0], [0.82, 0.02, 0.82], 0.005, { op: 'cut', blend: 0.015 });
    m.area('body', [0, 0.58, 0], [0.44, 0.44, 0.44]);
    m.bone('head', [0, 0.6, 0.3], 'body');
    m.box(dark, [0, 0.72, 0.41], [0.48, 0.12, 0.12], 0.02, { bone: 'body', op: 'cut', blend: 0.01 });
    pair((k) => m.box({ ...glow }, [k * 0.13, 0.72, 0.365], [0.1, 0.05, 0.04], 0.015, { layer: 'eyes' }));
    m.box({ ...glow, glow: 0.7 }, [0, 0.47, 0.386], [0.3, 0.03, 0.03], 0.01, { layer: 'eyes' });
    pair((k, s) => {
      leg(m, b, { name: `leg-.${s}`, parent: 'root', pts: [[k * 0.2, 0.3, 0], [k * 0.2, 0.18, 0.02], [k * 0.2, 0.09, 0]], r: [0.13, 0.12, 0.12], foot: 'stump', size: 0.16, phase: k > 0 ? 0 : 0.5, look: skin });
      arm(m, b, { side: k, parent: 'body', pts: [[k * 0.42, 0.72, 0], [k * 0.62, 0.52, 0.06], [k * 0.58, 0.3, 0.16]], r: [0.1, 0.09, 0.1], hand: 'fist', size: 0.13, look: skin });
    });
    m.motion.strike = 'slam';
    decorate(m, b, { skip: ['stone'] });
    m.footprint = 0.45;
    return;
  }
  // The last visitors. The clear jelly around them is a shape of its own, see the builder.
  m.area('body', [0, 0.5, 0], [0.45, 0.45, 0.45]);
  const inside = 'bones';
  m.within([0.1, 0.62, 0.1], [0.3, 0.5, 0.2], 0.11, () => {
    m.ball(bone, [0, 0.2, 0], [0.88, 0.85, 1], { layer: inside });
    m.ball(bone, [0, -0.3, 0.45], [0.55, 0.45, 0.45], { layer: inside, blend: 0.2 });
    pair((k) => m.ball(dark, [k * 0.36, 0.05, 0.86], 0.25, { layer: 'holes' }));
  });
  for (const [a, c] of [[[-0.25, 0.3, 0.1], [-0.05, 0.5, 0.25]], [[0.2, 0.25, -0.1], [0.32, 0.45, 0.1]], [[-0.3, 0.65, -0.15], [-0.1, 0.8, -0.05]]] as [V3, V3][]) {
    m.limb(bone, a, c, 0.022, 0.022, { layer: inside });
    m.ball(bone, a, 0.036, { layer: inside }).ball(bone, c, 0.036, { layer: inside });
  }
  m.sweep({ color: '#aeb4bc', metal: 1, rough: 0.3 }, [[-0.1, 0.15, -0.2], [0.25, 0.75, -0.28]], [0.028, 0.006], { flat: 0.3, sides: 4 });
  m.solid(GOLD, place(hoop(0.09, 0.02, 14, 6), [-0.2, 0.18, 0.28], [0.5, 0, 0.3]));
  m.motion.gait = 'ooze';
  m.motion.strike = 'slam';
  m.footprint = 0.5;
}

export function orbs(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, glow, eye, horn, metal } = looks;
  const kind = words.pick('orb', 'eye');
  m.motion.gait = 'float';
  m.motion.hover = 0.18;
  const y = 0.55;
  m.bone('body', [0, y, 0], 'root');
  m.area('body', [0, y, 0], 0.4);
  switch (kind) {
    case 'wisp':
      // A drop of light that thins out upwards, with sparks circling it.
      m.solid({ ...glow, color: lighter(glow.color, 0.35), glow: 0.5 }, shift(orb(0.13, 12, 18), [0, y - 0.05, 0]));
      m.ball({ ...glow, glow: 0.16 }, [0, y - 0.05, 0], [0.24, 0.25, 0.24], { layer: 'light' });
      m.tube({ ...glow, glow: 0.16 }, [[0, y + 0.08, 0], [0.03, y + 0.26, -0.03], [-0.02, y + 0.42, -0.06]], [0.16, 0.08, 0.02], undefined, { layer: 'light', blend: 0.1 });
      m.motion.spins.push({ bone: m.bone('spin', [0, y, 0], 'body'), speed: 1.4, axis: 'y' });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.solid({ ...glow, glow: 0.6 }, shift(orb(0.02 + (i % 3) * 0.008, 6, 8), [Math.sin(a) * 0.38, y - 0.12 + (i % 3) * 0.13, Math.cos(a) * 0.38])); }
      break;
    case 'skull':
      head(m, b, 'skull', [0, y, 0], 0.4, { parent: 'body' });
      break;
    case 'pumpkin':
      head(m, b, 'pumpkin', [0, y, 0], 0.42, { parent: 'body' });
      break;
    case 'mouth': {
      m.ball({ ...skin, tex: 'slime', rough: 0.25 }, [0, y, 0], [0.42, 0.4, 0.4]);
      maw(m, b, [0, y - 0.1, 0.34], 0.27, 0.13, 'body', 10);
      m.ball(looks.dark, [0, y + 0.16, 0.34], 0.1, { layer: 'socket' });
      m.eye(eye, [0, y + 0.17, 0.36], 0.095);
      for (let i = 0; i < 9; i++) {
        const a = (i / 8 - 0.5) * 3.6;
        const o = (r: number, z: number): V3 => [Math.sin(a) * r, y + Math.cos(a) * r, z];
        const n = chain(m, { ...skin, tex: 'slime', rough: 0.25 }, { name: `stalk${i}-`, parent: 'body', pts: [o(0.34, 0), o(0.5, 0.05), o(0.6, 0.16)], r: [0.055, 0.035, 0.04], kind: 'arm', amp: 0.2, phase: i * 0.13 });
        m.use(n[2]).eye(eye, o(0.63, 0.19), 0.05, [Math.sin(a) * 0.4, Math.cos(a) * 0.4, 1]);
      }
      break;
    }
    case 'angel': {
      // Rings within rings, covered in eyes, around one great eye.
      m.solid({ color: '#f6f1e4', rough: 0.15 }, shift(orb(0.17, 12, 18), [0, y, 0]));
      m.eye({ ...eye, glow: 0.3 }, [0, y, 0.08], 0.115);
      for (let i = 0; i < 3; i++) {
        const n = m.bone(`ring${i}`, [0, y, 0], 'body');
        const R = 0.27 + i * 0.085;
        m.motion.spins.push({ bone: n, speed: [0.5, -0.4, 0.3][i], axis: (['x', 'z', 'y'] as const)[i] });
        m.within([0, y, 0], [[0, Math.PI / 2, 0.5][i], 0, [Math.PI / 2, 0, 0.3][i]], 1, () => {
          m.solid({ ...GOLD, color: mix(GOLD.color, skin.color, 0.3) }, hoop(R, 0.024, 40, 8), n);
          for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; m.eye({ ...eye, glow: 0.2 }, [Math.sin(a) * (R + 0.012), 0, Math.cos(a) * (R + 0.012)], 0.03, [Math.sin(a), 0, Math.cos(a)]); }
        });
      }
      break;
    }
    default: {
      const steel = kind === 'clockwork' || words.has('metal');
      const shell: Look = steel ? { ...metal, color: skin.color } : { color: '#efe6da', rough: 0.15 };
      m.ball(shell, [0, y, 0], 0.36);
      if (steel) {
        m.torus({ ...metal, color: belly.color }, [0, y, 0], 0.365, 0.028, { layer: 'trim' });
        m.torus({ ...metal, color: belly.color }, [0, y, 0.24], 0.27, 0.035, { layer: 'trim', rot: [Math.PI / 2, 0, 0] });
        for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; m.solid(GOLD, shift(orb(0.02, 5, 8), [Math.sin(a) * 0.27, y + Math.cos(a) * 0.27, 0.28])); }
      } else pair((k) => { for (let i = 0; i < 4; i++) m.sweep({ color: '#a83232', rough: 0.4 }, [[k * 0.12, y + 0.2 - i * 0.12, 0.31], [k * 0.28, y + 0.26 - i * 0.16, 0.2], [k * 0.35, y + 0.18 - i * 0.12, 0.05]], [0.004, 0.01, 0.012], { sides: 4 }); });
      m.ball(looks.dark, [0, y, 0.24], 0.17, { layer: 'socket' });
      m.eye({ ...eye, glow: words.has('glow') ? 0.45 : 0.1 }, [0, y, 0.265], 0.165);
      if (kind === 'clockwork') {
        const n = m.bone('spin', [0, y + 0.36, 0], 'body');
        m.motion.spins.push({ bone: n, speed: 9, axis: 'y' });
        m.limb(metal, [0, y + 0.34, 0], [0, y + 0.47, 0], 0.03, 0.02);
        for (const a of [0, 1, 2]) m.sweep(metal, [[0, y + 0.46, 0], [Math.sin(a * 2.09) * 0.38, y + 0.48, Math.cos(a * 2.09) * 0.38]], [0.03, 0.045], { flat: 0.15, sides: 6 });
        pair((k) => arm(m, b, { side: k, parent: 'body', pts: [[k * 0.35, y - 0.05, 0], [k * 0.54, y - 0.24, 0.08], [k * 0.46, y - 0.42, 0.26]], r: [0.04, 0.03, 0.03], hand: 'claw', size: 0.075, look: metal }));
      } else if (steel) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.spike(horn, [Math.sin(a) * 0.35, y, Math.cos(a) * -0.35], [Math.sin(a) * 0.55, y, Math.cos(a) * -0.55], 0.04, 6); }
    }
  }
  const w = wingKind(b);
  if (w) {
    wings(m, b, w, { parent: 'body', at: [0, y + 0.1, -0.12], size: 0.72, lift: 0.4 });
    if (words.has('wings:4')) wings(m, b, w, { parent: 'body', at: [0, y - 0.05, -0.14], size: 0.6, lift: -0.15, suffix: 'b' });
  }
  if (words.has('halo') && kind !== 'angel') m.solid({ color: '#ffe08a', glow: 1 }, shift(hoop(0.3, 0.02, 30), [0, y + 0.55, 0]));
  m.motion.strike = 'bite';
  m.footprint = 0.4;
  decorate(m, b);
}

export function plant(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, accent, eye, glow } = looks;
  const kind = words.pick('plant', 'shrub');
  const bark: Look = { ...skin, tex: 'bark', rough: 0.92 };
  const green: Look = { color: belly.color, tex: 'fur', rough: 0.9 };
  m.bone('body', [0, 0.3, 0], 'root');
  switch (kind) {
    case 'tumbleweed': {
      m.motion.hover = 0;
      const n = m.bone('spin', [0, 0.48, 0], 'body');
      const c: V3 = [0, 0.48, 0];
      for (let i = 0; i < 46; i++) {
        const a = b.random() * 6.28;
        const t = Math.acos(b.random() * 2 - 1);
        const p = (k: number): V3 => { const q = a + k * 1.3; const w = t + k * 0.8; const R = 0.33 + b.random() * 0.13; return [c[0] + Math.sin(w) * Math.cos(q) * R, c[1] + Math.cos(w) * R, c[2] + Math.sin(w) * Math.sin(q) * R]; };
        const line = [p(0), p(0.7), p(1.4), p(2.1)];
        m.sweep({ ...bark, color: i % 3 ? skin.color : darker(skin.color, 0.3) }, line, [0.022, 0.02, 0.016, 0.005], { sides: 5, steps: 3 }, n);
        if (words.has('spikes')) for (const q of line.slice(0, 3)) m.spike(looks.horn, q, add(q, add(q, c, -1), 0.28), 0.011, 4, n);
      }
      pair((k) => m.eye({ ...eye, glow: 1 }, [k * 0.13, 0.55, 0.36], 0.045));
      m.motion.gait = 'hop';
      m.motion.strike = 'charge';
      m.footprint = 0.45;
      return;
    }
    case 'mushroom': {
      const big = words.has('big-fists', 'heavy');
      const legs = words.has('two-legs') || big || b.words.has('dust');
      const base = legs ? 0.2 : 0;
      const stalk: Look = { ...belly, tex: 'none', rough: 0.75 };
      const w = big ? 0.24 : 0.17;
      m.limb(stalk, [0, base + w * 0.8, 0], [0, 0.6, 0], w, w * 0.78);
      m.area('body', [0, 0.4, 0], [w, 0.22, w]);
      m.bone('chest', [0, 0.55, 0], 'body');
      m.bone('head', [0, 0.62, 0], 'chest');
      m.motion.heads.push('head');
      const R = big ? 0.42 : 0.34;
      m.ball({ ...skin, tex: 'none', rough: 0.45 }, [0, 0.66, 0], [R, 0.32, R], { layer: 'cap' });
      m.box(stalk, [0, 0.36, 0], [2, 0.6, 2], 0, { layer: 'cap', op: 'cut', blend: 0.05 });
      m.ball(stalk, [0, 0.6, 0], [R * 0.9, 0.07, R * 0.9], { layer: 'gills' });
      for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; m.solid({ ...stalk, color: darker(belly.color, 0.15) }, place(block([0.008, 0.045, R * 0.6]), [Math.sin(a) * R * 0.55, 0.605, Math.cos(a) * R * 0.55], [0, a, 0]), 'head'); }
      if (words.has('spots')) for (let i = 0; i < 13; i++) { const y = 0.25 + b.random() * 0.75; const a = b.random() * 6.28; const q = Math.sqrt(1 - y * y); m.ball({ color: lighter(accent.color, 0.35), rough: 0.7, glow: words.has('glow') ? 0.5 : 0 }, [Math.sin(a) * q * R * 0.99, 0.66 + y * 0.315, Math.cos(a) * q * R * 0.99], 0.035 + b.random() * 0.035, { layer: 'dots', blend: 0.005 }); }
      m.use('chest');
      if (words.has('big-mouth')) maw(m, b, [0, 0.4, w * 0.82], w * 0.7, 0.08, 'body', 6);
      if (!words.has('tentacles')) pair((k) => m.eye(eye, [k * w * 0.42, 0.45, w * 0.84], 0.04));
      if (legs) pair((k, s) => {
        leg(m, b, { name: `leg-.${s}`, parent: 'body', pts: [[k * w * 0.5, 0.26, 0], [k * w * 0.62, 0.14, 0.02], [k * w * 0.6, 0.04, 0]], r: [w * 0.48, w * 0.36, w * 0.36], foot: 'stump', size: w * 0.52, phase: k > 0 ? 0 : 0.5, look: stalk });
        arm(m, b, { side: k, parent: 'chest', pts: [[k * w * 0.75, 0.5, 0], [k * (w + 0.13), 0.38, 0.04], [k * (w + 0.12), 0.24, 0.12]], r: [w * 0.33, w * 0.28, w * 0.28], hand: big ? 'fist' : 'open', size: big ? 0.12 : 0.055, look: stalk });
      });
      if (words.has('tentacles')) for (let i = 0; i < 4; i++) { const a = 0.4 + i * 1.57; const o = (r: number, y: number): V3 => [Math.sin(a) * r, y, Math.cos(a) * r]; chain(m, { ...skin, tex: 'none' }, { name: `arm${i}-`, parent: 'body', pts: [o(w * 0.8, 0.3), o(0.42, 0.42), o(0.66, 0.3), o(0.8, 0.45)], r: [0.05, 0.04, 0.03, 0.012], kind: 'arm', amp: 0.18, phase: i * 0.25 }); }
      for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.8; const h = 0.09 + b.random() * 0.1; const p: V3 = [Math.sin(a) * (w + 0.09), 0, Math.cos(a) * (w + 0.09)]; if (legs) break; m.cone(stalk, p, add(p, [0, h, 0]), 0.022, 0.018, 0, { bone: 'root', layer: 'small' }); m.ball({ ...skin, tex: 'none' }, add(p, [0, h, 0]), [0.06, 0.035, 0.06], { bone: 'root', layer: 'smallcap' }); }
      m.motion.gait = legs ? 'walk' : 'slither';
      m.motion.strike = 'slam';
      m.footprint = 0.32;
      return;
    }
    case 'flower': {
      const stem: Look = { ...green, tex: 'none', rough: 0.55 };
      const pts: V3[] = [[0, 0.05, -0.05], [0.04, 0.32, -0.14], [-0.02, 0.58, -0.1], [0, 0.74, 0.04]];
      const n = chain(m, stem, { name: 'neck', parent: 'body', pts, r: [0.07, 0.055, 0.05, 0.06], kind: 'neck', amp: 0.08 });
      m.bone('head', [0, 0.76, 0.08], n[3]);
      m.motion.heads.push('head');
      // A trap of two toothed halves inside a ring of petals.
      const half = (k: 1 | -1, bone: string) => {
        m.use(bone).ball({ ...skin, tex: 'none', rough: 0.4 }, [0, 0.78 + k * 0.1, 0.2], [0.18, 0.1, 0.2], { layer: `half${k}`, rot: [k * -0.32, 0, 0] });
        m.ball(looks.mouth, [0, 0.78 + k * 0.045, 0.22], [0.15, 0.06, 0.17], { layer: `half${k}`, op: 'paint', blend: 0.01 });
        for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 3; const p: V3 = [Math.sin(a) * 0.16, 0.78 + k * 0.1, 0.2 + Math.cos(a) * 0.17]; m.spike(looks.tooth, p, add(p, [0, -k * 0.09, 0.03]), 0.013, 5); }
      };
      half(1, 'head');
      const jaw = m.bone('jaw', [0, 0.76, 0.06], 'head');
      m.motion.jaws.push({ bone: jaw, open: 0.5 });
      half(-1, jaw);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const d = (r: number, z: number): V3 => [Math.sin(a) * r, 0.78 + Math.cos(a) * r, z]; m.sweep({ color: i % 2 ? accent.color : lighter(accent.color, 0.2), rough: 0.6 }, [d(0.1, 0.05), d(0.26, 0.08), d(0.38, 0.0)], [0.04, 0.085, 0.02], { sides: 6, flat: 0.2, up: [0, 0, 1] }, 'head'); }
      m.area('body', [0, 0.1, 0], 0.2);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const o = (r: number, y: number, t = 0): V3 => [Math.sin(a + t) * r, y, Math.cos(a + t) * r]; m.sweep({ ...green, tex: 'none', color: i % 2 ? green.color : darker(green.color, 0.2) }, [o(0.03, 0.06), o(0.26, 0.24), o(0.5, 0.1)], [0.03, 0.12, 0.015], { sides: 6, flat: 0.18, up: [0, 1, 0], steps: 4 }, 'root'); if (i < 4) chain(m, stem, { name: `arm${i}-`, parent: 'body', pts: [o(0.06, 0.12, 0.4), o(0.36, 0.3, 0.4), o(0.58, 0.3, 0.6), o(0.62, 0.52, 0.8)], r: [0.035, 0.03, 0.022, 0.008], kind: 'arm', amp: 0.18, phase: i * 0.27 }); }
      m.motion.gait = 'slither';
      m.motion.strike = 'bite';
      m.footprint = 0.42;
      decorate(m, b, { skip: ['leaves'] });
      return;
    }
    default: {
      // Shrubs, mounds and tangles that walk like people.
      const mound = kind === 'mound' || words.has('heavy');
      const cactus = words.has('spikes') && !words.has('leaves');
      const g = mound ? 1.35 : 1;
      const look: Look = cactus ? { ...skin, tex: 'none', rough: 0.55 } : kind === 'mound' ? { ...skin, tex: 'fur', rough: 0.95 } : bark;
      const tiny = words.has('tiny-legs');
      const hy = tiny ? 0.2 : 0.38;
      m.bone('chest', [0, 0.55, 0], 'body');
      m.limb(look, [0, hy, 0], [0, 0.72, 0], 0.15 * g, 0.17 * g, { bone: 'chest', blend: 0.08 });
      m.area('chest', [0, 0.55, 0], [0.17 * g, 0.24, 0.16 * g]);
      m.bone('head', [0, 0.75, 0.05], 'chest');
      m.motion.heads.push('head');
      m.ball(look, [0, 0.82, 0.05], [0.14 * g, 0.14, 0.13 * g], { blend: 0.08 });
      m.area('head', [0, 0.84, 0.03], 0.13 * g);
      pair((k) => {
        m.ball(looks.dark, [k * 0.055, 0.82, 0.05 + 0.115 * g], 0.034, { layer: 'socket' });
        m.eye({ ...eye, glow: words.has('eyes:glow') ? 1 : eye.glow }, [k * 0.055, 0.82, 0.05 + 0.128 * g], 0.027);
      });
      m.box(looks.dark, [0, 0.74, 0.06 + 0.13 * g], [0.1, 0.018, 0.05], 0.006, { layer: 'socket' });
      const long = words.has('long-arms') ? 1.35 : 1;
      pair((k, s) => {
        leg(m, b, { name: `leg-.${s}`, parent: 'body', pts: [[k * 0.09 * g, hy, 0], [k * 0.13 * g, hy * 0.52, 0.04], [k * 0.12 * g, 0.04, 0]], r: [0.09 * g, 0.065 * g, 0.06 * g], foot: cactus ? 'stump' : 'stump', size: 0.085 * g, phase: k > 0 ? 0 : 0.5, look });
        arm(m, b, { side: k, parent: 'chest', pts: cactus ? [[k * 0.13, 0.62, 0], [k * 0.34, 0.6, 0.03], [k * 0.36, 0.62 + 0.24 * long, 0.05]] : [[k * 0.17 * g, 0.66, 0], [k * 0.31 * g, 0.46, 0.02], [k * 0.3 * g, 0.46 - 0.24 * long, 0.12]], r: [0.065 * g, 0.055 * g, 0.05 * g], hand: words.has('big-fists') ? 'fist' : cactus ? 'none' : 'open', size: words.has('big-fists') ? 0.11 : 0.065, look });
      });
      if (cactus) { for (const a of [-0.5, 0, 0.5]) m.sweep({ color: accent.color, rough: 0.6 }, [[0, 0.95, 0.05], [a * 0.12, 1.03, 0.05 + Math.abs(a) * 0.04]], [0.035, 0.03], { sides: 6 }, 'head'); }
      else {
        const leaf = (p: V3, d: V3, l: number, bone: string, i: number) => m.sweep({ color: i % 3 ? green.color : darker(green.color, 0.25), rough: 0.7 }, [p, add(p, d, l * 0.55), add(add(p, d, l), [0, -l * 0.2, 0])], [l * 0.12, l * 0.32, l * 0.03], { sides: 6, flat: 0.2, up: [d[2], 0.4, -d[0]] }, bone);
        for (let i = 0; i < (b.fine ? 80 : 52); i++) {
          const a = b.random() * 6.28;
          const y = b.random();
          const top = i % 2 === 0;
          const c: V3 = top ? [0, 0.86, 0.02] : [0, 0.58, -0.02];
          const R = top ? 0.13 * g : 0.17 * g;
          const n: V3 = [Math.sin(a), top ? 0.25 + y : 0.1, Math.cos(a)];
          if (n[2] > 0.55 && (!top || n[1] < 0.8)) continue;
          leaf([c[0] + n[0] * R, c[1] + (top ? n[1] * 0.12 : (y - 0.5) * 0.4), c[2] + n[2] * R], n, 0.13 + b.random() * 0.07, top ? 'head' : 'chest', i);
        }
        for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.5; const p: V3 = [Math.sin(a) * 0.05, 0.92, Math.cos(a) * 0.05]; const q = add(p, [Math.sin(a) * 0.13, 0.16, Math.cos(a) * 0.13]); m.sweep(bark, [p, lerp(p, q, 0.5), q], [0.025, 0.016, 0.005], { sides: 5 }, 'head'); }
      }
      if (kind === 'vines' || mound) for (let i = 0; i < 6; i++) { const a = i * 1.05; const y = 0.72 - i * 0.06; m.sweep({ ...green, tex: 'none', rough: 0.6 }, [0, 1, 2, 3].map((k): V3 => [Math.sin(a + k * 0.8) * 0.2 * g, y - k * 0.06, Math.cos(a + k * 0.8) * 0.19 * g]), [0.022, 0.024, 0.02, 0.008], { sides: 6 }, 'chest'); }
      if (words.has('glow')) m.ball(glow, [0, 0.58, 0.15 * g], 0.04, { bone: 'chest', layer: 'heart' });
      decorate(m, b, { skip: ['leaves'] });
      m.motion.strike = 'slam';
      m.footprint = 0.3;
    }
  }
}

/** Trees that walk. */
export function tree(m: Model, b: Brief) {
  const { words, looks, fine } = b;
  const { skin, belly, eye, dark } = looks;
  if (words.has('torso:human')) {
    // A dryad: a person who grows out of roots and blossom.
    const bark: Look = { ...skin, tex: 'bark', rough: 0.9 };
    m.bone('body', [0, 0.1, 0], 'root');
    m.bone('chest', [0, 0.42, 0], 'body');
    m.tube(bark, [[0, 0.02, 0], [0.01, 0.22, 0], [0, 0.4, 0.0], [0, 0.52, 0.0]], [0.16, 0.085, 0.075, 0.07], ['body', 'body', 'chest', 'chest']);
    m.area('body', [0, 0.22, 0], [0.09, 0.2, 0.09]);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; const o = (r: number, y: number, t = 0): V3 => [Math.sin(a + t) * r, y, Math.cos(a + t) * r]; m.sweep(bark, [o(0.05, 0.12), o(0.18, 0.05), o(0.34, 0.015, 0.3)], [0.055, 0.04, 0.008], { sides: 6 }, 'body'); }
    for (let i = 0; i < 16; i++) { const a = i * 2.4; const y = 0.46 - (i / 16) * 0.26; m.sweep({ color: i % 4 ? belly.color : looks.accent.color, rough: 0.7 }, [[Math.sin(a) * 0.07, y, Math.cos(a) * 0.07], [Math.sin(a) * 0.15, y - 0.03, Math.cos(a) * 0.15], [Math.sin(a) * 0.17, y - 0.13, Math.cos(a) * 0.17]], [0.02, 0.045, 0.006], { sides: 6, flat: 0.2, up: [Math.sin(a), 0.5, Math.cos(a)] }, 'chest'); }
    m.grafts.push({ part: 'torso', bone: 'chest', at: [0, 0.5, 0], tall: 0.98 });
    m.motion.gait = 'slither';
    m.motion.strike = 'swing';
    m.footprint = 0.3;
    decorate(m, b, { skip: ['leaves', 'bark'] });
    return;
  }
  const young = b.hint.heightFeet < 9;
  const g = words.has('heavy') ? 1.2 : words.has('slim') ? 0.78 : 1;
  const bark: Look = { ...skin, tex: 'bark', rough: 0.93 };
  m.bone('body', [0, 0.26, 0], 'root');
  m.bone('chest', [0, 0.42, 0], 'body');
  m.limb(bark, [0, 0.27, 0], [0, 0.62, 0], 0.115 * g, 0.105 * g, { bone: 'chest' });
  m.area('chest', [0, 0.45, 0], [0.12 * g, 0.2, 0.12 * g]);
  // Knots and roots.
  for (let i = 0; i < 7; i++) { const a = i * 2.4; m.limb(bark, [Math.sin(a) * 0.08 * g, 0.28 + i * 0.045, Math.cos(a) * 0.08 * g], [Math.sin(a + 0.4) * 0.09 * g, 0.42 + i * 0.03, Math.cos(a + 0.4) * 0.09 * g], 0.03, 0.022, { bone: 'chest', blend: 0.02 }); }
  // A face in the bark.
  const fz = 0.1 * g;
  m.bone('head', [0, 0.55, 0], 'chest');
  m.motion.heads.push('head');
  m.ball(bark, [0, 0.6, 0.01], [0.115 * g, 0.12, 0.11 * g], { blend: 0.06 });
  pair((k) => {
    m.limb(bark, [k * 0.015, 0.625, fz + 0.012], [k * 0.08 * g, 0.65, fz - 0.015], 0.02, 0.022, { blend: 0.02 });
    m.ball(dark, [k * 0.042 * g, 0.607, fz + 0.005], 0.022, { layer: 'socket' });
    m.eye({ ...eye, glow: words.has('eyes:glow') ? 1 : 0.35 }, [k * 0.042 * g, 0.607, fz + 0.014], 0.017);
  });
  m.limb(bark, [0, 0.61, fz + 0.01], [0, 0.555, fz + 0.045], 0.016, 0.022, { blend: 0.015 });
  m.box(dark, [0, 0.52, fz + 0.005], [0.085 * g, 0.022, 0.05], 0.008, { op: 'cut', blend: 0.01 });
  if (words.has('beard')) for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.016 * g; m.sweep({ color: mix(belly.color, '#8a9a5a', 0.4), tex: 'hair', rough: 0.95 }, [[x, 0.5, fz + 0.005], [x * 1.4, 0.43, fz + 0.03], [x, 0.36 + Math.abs(i - 4) * 0.015, fz + 0.01]], [0.013, 0.018, 0.003], { sides: 5 }); }
  const big = words.has('big-fists') ? 1.35 : 1;
  const long = words.has('long-arms') ? 1.12 : 1;
  pair((k, s) => {
    leg(m, b, { name: `leg-.${s}`, parent: 'body', pts: [[k * 0.07 * g, 0.27, 0], [k * 0.115 * g, 0.15, 0.02], [k * 0.12 * g, 0.035, 0]], r: [0.078 * g, 0.062 * g, 0.066 * g], foot: 'point', size: 0, phase: k > 0 ? 0 : 0.5, look: bark });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + 0.3; const c: V3 = [k * 0.12 * g, 0, 0]; m.sweep(bark, [add(c, [Math.sin(a) * 0.03, 0.05, Math.cos(a) * 0.03]), add(c, [Math.sin(a) * 0.09, 0.02, Math.cos(a) * 0.09]), add(c, [Math.sin(a + 0.2) * 0.15, 0.004, Math.cos(a + 0.2) * 0.15])], [0.034 * g, 0.024 * g, 0.005], { sides: 6 }, `leg-2.${s}`); }
    arm(m, b, { side: k, parent: 'chest', pts: [[k * 0.1 * g, 0.63, 0], [k * 0.27 * g * long, 0.5, 0.0], [k * 0.29 * g * long, 0.3, 0.1]], r: [0.05 * g, 0.036 * g * big, 0.034 * g * big], hand: 'open', size: 0.075 * big * g, look: bark });
    // A twig on the arm.
    m.sweep(bark, [[k * 0.2 * g, 0.56, 0], [k * 0.29 * g, 0.64, -0.03], [k * 0.33 * g, 0.71, -0.02]], [0.018, 0.012, 0.004], { sides: 5 }, `arm0.${s}`);
  });
  // The crown: boughs with clouds of leaves.
  const boughs = young ? 6 : 9;
  const tufts: { at: V3; r: number; bone: string }[] = [];
  for (let i = 0; i < boughs; i++) {
    const a = (i / boughs) * Math.PI * 2 + b.random() * 0.4;
    const out = (i % 2 ? 0.17 : 0.26) * (young ? 0.75 : 1);
    const h = 0.78 + b.random() * 0.12 + (i % 2) * 0.05;
    const tip: V3 = [Math.sin(a) * out, h, Math.cos(a) * out - 0.02];
    const n = m.bone(`bough${i}`, [0, 0.67, 0], 'head');
    m.sweep(bark, [[0, 0.63, 0], [Math.sin(a) * out * 0.45, 0.71, Math.cos(a) * out * 0.45], tip], [0.045 * g, 0.03, 0.01], { sides: 6 }, n);
    m.motion.chains.push({ bones: [n], kind: 'hair', amp: 0.035, speed: 1.2, phase: i * 0.17 });
    tufts.push({ at: tip, r: (young ? 0.095 : 0.135) * (0.85 + b.random() * 0.4), bone: n });
  }
  tufts.push({ at: [0, 0.9, -0.02], r: young ? 0.11 : 0.16, bone: 'head' });
  const leafs = words.has('leaves', 'moss');
  if (leafs) for (const t of tufts) {
    m.ball({ color: darker(belly.color, 0.3), tex: 'fur', rough: 0.95 }, t.at, [t.r * 0.82, t.r * 0.62, t.r * 0.82], { bone: t.bone, layer: 'crown', blend: 0.03 });
    for (let i = 0; i < (fine ? 46 : 26); i++) {
      const y = b.random() * 1.5 - 0.5;
      const a = b.random() * 6.28;
      const q = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(y)) ** 2));
      const d: V3 = [Math.sin(a) * q, Math.min(1, y), Math.cos(a) * q];
      const p: V3 = [t.at[0] + d[0] * t.r * 0.75, t.at[1] + d[1] * t.r * 0.55, t.at[2] + d[2] * t.r * 0.75];
      const l = 0.05 + b.random() * 0.03;
      m.sweep({ color: b.random() > 0.35 ? belly.color : mix(belly.color, looks.accent.color, 0.35), rough: 0.7 }, [p, add(p, d, l * 0.6), add(add(p, d, l), [0, -l * 0.3, 0])], [l * 0.14, l * 0.38, l * 0.04], { sides: 5, steps: 2, flat: 0.2, up: [d[2], 0.3, -d[0]] }, t.bone);
    }
  }
  decorate(m, b, { skip: ['leaves', 'bark'] });
  m.motion.strike = 'slam';
  m.footprint = 0.3;
}

/** Spirits of fire, water, earth, air and the rest. */
export function elemental(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, accent, glow, eye } = looks;
  const solid = words.has('earth', 'ice', 'magma') || (words.has('stone') && !words.has('fire'));
  m.bone('body', [0, 0.3, 0], 'root');
  m.bone('chest', [0, 0.55, 0], 'body');
  if (words.has('chaos')) {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const y = 0.2 + (i / 16) * 0.7;
      const r = 0.12 + 0.16 * Math.sin((i / 16) * Math.PI);
      const n = m.bone(`shard${i}`, [0, y, 0], i < 8 ? 'body' : 'chest');
      m.motion.spins.push({ bone: n, speed: (i % 2 ? 1 : -1) * (0.3 + b.random() * 0.4), axis: 'y' });
      m.solid({ color: [skin.color, belly.color, accent.color][i % 3], rough: 0.12, glow: i % 3 === 2 ? 0.8 : 0.25 }, place(gem(0.05 + b.random() * 0.05, 0.2 + b.random() * 0.16, 6, 0.4), [Math.sin(a) * r, y, Math.cos(a) * r], [b.random() * 2, b.random() * 3, b.random() * 2]), n);
    }
    m.use('chest').solid({ ...glow, color: lighter(accent.color, 0.4) }, shift(orb(0.13, 8, 14), [0, 0.6, 0]));
    m.area('chest', [0, 0.55, 0], 0.25);
    m.motion.gait = 'float';
    m.motion.hover = 0.1;
    m.footprint = 0.35;
    return;
  }
  if (solid) {
    // Boulders, ice or cooling lava in the shape of a giant.
    const ice = words.has('ice');
    const magma = words.has('magma');
    const rock: Look = ice ? { color: skin.color, rough: 0.08, metal: 0.05, glow: 0.08 } : { ...skin, tex: 'stone', rough: 0.95 };
    if (words.has('eyes:many') && words.has('big-mouth')) {
      // A barrel of stone with three legs, three arms and a mouth on top.
      m.cone(rock, [0, 0.2, 0], [0, 0.78, 0], 0.27, 0.3, 0.1);
      m.area('body', [0, 0.5, 0], [0.3, 0.3, 0.3]);
      m.ball(looks.mouth, [0, 0.86, 0], [0.2, 0.12, 0.2], { op: 'cut', blend: 0.03 });
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.28; m.spike(looks.tooth, [Math.sin(a) * 0.2, 0.78, Math.cos(a) * 0.2], [Math.sin(a) * 0.13, 0.9, Math.cos(a) * 0.13], 0.03, 5, 'body'); }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * 6.28;
        m.ball(looks.dark, [Math.sin(a) * 0.28, 0.56, Math.cos(a) * 0.28], 0.075, { bone: 'body', layer: 'socket' });
        m.use('body').eye(eye, [Math.sin(a) * 0.3, 0.56, Math.cos(a) * 0.3], 0.07, [Math.sin(a), 0, Math.cos(a)]);
        const c = a + 1.05;
        const o = (r: number, y: number): V3 => [Math.sin(c) * r, y, Math.cos(c) * r];
        const n = [m.bone(`leg${i}0`, o(0.2, 0.28), 'body'), m.bone(`leg${i}1`, o(0.34, 0.14), `leg${i}0`)];
        m.limb(rock, o(0.2, 0.28), o(0.36, 0.05), 0.12, 0.1, { bone: n[0] });
        m.motion.legs.push({ bones: n, phase: i / 3 });
        const arm2: V3[] = [o(0.28, 0.66), o(0.52, 0.6), o(0.66, 0.8)];
        const an = [m.bone(`limb${i}0`, arm2[0], 'body'), m.bone(`limb${i}1`, arm2[1], `limb${i}0`)];
        m.limb(rock, arm2[0], arm2[1], 0.075, 0.06, { bone: an[0] }).limb(rock, arm2[1], arm2[2], 0.06, 0.055, { bone: an[1] });
        for (const t of [-0.4, 0, 0.4]) m.spike(looks.claw, arm2[2], add(arm2[2], [Math.sin(c + t) * 0.13, 0.1, Math.cos(c + t) * 0.13]), 0.028, 6, an[1]);
        m.motion.chains.push({ bones: an, kind: 'arm', amp: 0.08, speed: 1.3, phase: i * 0.3 });
      }
      m.motion.gait = 'scuttle';
      m.footprint = 0.4;
      decorate(m, b);
      return;
    }
    const lump = (at: V3, s: V3, bone: string, i: number) => {
      if (ice) m.solid({ ...rock, color: i % 2 ? skin.color : lighter(skin.color, 0.3) }, place(gem(0.5, 1, 7, 0.45), at, [b.random() * 0.5, b.random() * 3, b.random() * 0.6 - 0.3], [s[0] * 2, s[1] * 2, s[2] * 2]), bone);
      m.box({ ...rock, color: i % 2 ? skin.color : darker(skin.color, 0.12) }, at, [s[0] * 1.8, s[1] * 1.8, s[2] * 1.8], Math.min(...s) * 0.45, { bone, layer: `rock${i % 3}`, blend: 0.01, rot: [b.random() * 0.5 - 0.25, b.random() * 0.8 - 0.4, b.random() * 0.4 - 0.2] });
    };
    lump([0, 0.62, 0], [0.24, 0.17, 0.17], 'chest', 0);
    lump([0.09, 0.72, -0.05], [0.14, 0.12, 0.13], 'chest', 1);
    lump([-0.1, 0.73, -0.03], [0.13, 0.1, 0.12], 'chest', 2);
    lump([0, 0.42, 0], [0.16, 0.11, 0.14], 'body', 1);
    m.area('chest', [0, 0.62, 0], [0.26, 0.2, 0.19]);
    m.bone('head', [0, 0.8, 0.06], 'chest');
    m.motion.heads.push('head');
    lump([0, 0.86, 0.09], [0.1, 0.085, 0.1], 'head', 0);
    pair((k) => m.eye({ ...eye, color: magma ? '#ffd060' : accent.color, glow: 1 }, [k * 0.045, 0.87, 0.195], 0.02));
    if (words.has('crown') || ice) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; m.spike({ color: accent.color, rough: 0.1, glow: 0.4 }, [Math.sin(a) * 0.08, 0.93, 0.08 + Math.cos(a) * 0.08], [Math.sin(a) * 0.12, 1.06, 0.07 + Math.cos(a) * 0.12], 0.022, 5, 'head'); }
    pair((k, s) => {
      const A: V3[] = [[k * 0.3, 0.7, 0], [k * 0.4, 0.5, 0.03], [k * 0.42, 0.3, 0.1]];
      const n = A.map((p, i) => m.bone(`arm${i}.${s}`, p, i ? `arm${i - 1}.${s}` : 'chest'));
      lump([k * 0.33, 0.7, 0], [0.11, 0.11, 0.12], n[0], 1);
      lump([k * 0.39, 0.54, 0.01], [0.075, 0.1, 0.08], n[0], 2);
      lump([k * 0.41, 0.38, 0.06], [0.09, 0.11, 0.09], n[1], 0);
      lump([k * 0.42, 0.24, 0.11], words.has('big-fists') ? [0.125, 0.1, 0.12] : [0.095, 0.08, 0.095], n[2], 1);
      m.motion.arms.push({ bones: n, side: k });
      const L: V3[] = [[k * 0.12, 0.36, 0], [k * 0.15, 0.2, 0.02], [k * 0.15, 0.06, 0]];
      const l = L.map((p, i) => m.bone(`leg${i}.${s}`, p, i ? `leg${i - 1}.${s}` : 'body'));
      lump([k * 0.135, 0.28, 0.01], [0.085, 0.09, 0.09], l[0], 2);
      lump([k * 0.15, 0.11, 0.02], [0.1, 0.12, 0.12], l[1], 0);
      m.motion.legs.push({ bones: l, phase: k > 0 ? 0 : 0.5 });
    });
    // Light between the stones.
    if (magma || words.has('glow', 'cracks')) m.limb({ ...glow, color: ice ? lighter(accent.color, 0.3) : accent.color, glow: 1 }, [0, 0.4, 0], [0, 0.78, 0.02], 0.13, 0.12, { bone: 'chest', layer: 'core' });
    decorate(m, b, { layer: 'rock0' });
    m.motion.strike = 'slam';
    m.footprint = 0.4;
    return;
  }
  // Fire, water and air: a torso that rises out of a whirl.
  const fire = words.has('fire', 'lightning');
  const air = words.has('air');
  const flow: Look = fire ? { color: mix(skin.color, accent.color, 0.3), rough: 0.6, glow: 0.75 } : { color: skin.color, tex: air ? 'none' : 'slime', rough: air ? 0.7 : 0.05, glow: air ? 0.12 : 0.06 };
  m.tube(flow, [[0, 0.05, 0], [0.05, 0.2, 0.03], [-0.02, 0.38, 0], [0, 0.6, 0]], [0.26, 0.15, 0.12, 0.2], ['root', 'body', 'body', 'chest'], { blend: 0.06 });
  m.ball(flow, [0, 0.64, 0], [0.23, 0.15, 0.14], { bone: 'chest', blend: 0.08 });
  m.area('chest', [0, 0.62, 0], [0.22, 0.18, 0.15]).area('body', [0, 0.3, 0], 0.15);
  m.bone('head', [0, 0.78, 0.02], 'chest');
  m.motion.heads.push('head');
  m.ball(flow, [0, 0.86, 0.03], [0.085, 0.1, 0.09], { blend: 0.06 });
  pair((k) => m.eye({ color: fire ? '#fff4c0' : lighter(accent.color, 0.5), glow: 1 }, [k * 0.035, 0.87, 0.112], 0.018));
  const curl: Look = fire ? { ...glow, color: accent.color, glow: 1 } : { ...flow, color: lighter(belly.color, 0.2) };
  for (let i = 0; i < 9; i++) {
    // Tongues of flame, or spray, on head and shoulders.
    const a = (i / 9) * 6.28;
    const top = i % 3 === 0;
    const p: V3 = top ? [Math.sin(a) * 0.05, 0.92, 0.02 + Math.cos(a) * 0.05] : [Math.sin(a) * 0.2, 0.7, Math.cos(a) * 0.12];
    const h = (top ? 0.2 : 0.14) * (0.8 + b.random() * 0.5) * (air ? 0.7 : 1);
    m.sweep(curl, [p, add(p, [Math.sin(a) * h * 0.3, h * 0.5, -h * 0.2]), add(p, [Math.sin(a + 0.6) * h * 0.25, h, -h * 0.45])], [0.05, 0.04, 0.004], { sides: 6 }, top ? 'head' : 'chest');
  }
  // The whirl around the foot.
  for (let r = 0; r < 3; r++) {
    const n = m.bone(`whirl${r}`, [0, 0.1 + r * 0.12, 0], 'body');
    m.motion.spins.push({ bone: n, speed: 2.4 - r * 0.4, axis: 'y' });
    const R = 0.33 - r * 0.07;
    for (let i = 0; i < 3; i++) m.sweep(curl, [0, 1, 2, 3, 4].map((k): V3 => { const a = i * 2.09 + k * 0.45; return [Math.sin(a) * R * (1 - k * 0.05), 0.05 + r * 0.12 + k * 0.024, Math.cos(a) * R * (1 - k * 0.05)]; }), [0.005, 0.035, 0.045, 0.035, 0.005], { sides: 6 }, n);
  }
  pair((k) => arm(m, b, { side: k, parent: 'chest', pts: [[k * 0.2, 0.68, 0], [k * 0.36, 0.54, 0.05], [k * 0.38, 0.5, 0.27]], r: [0.08, 0.065, 0.075], hand: 'fist', size: 0.09, look: flow }));
  decorate(m, b, { skip: ['cracks'] });
  m.motion.gait = 'float';
  m.motion.hover = 0;
  m.motion.strike = 'slam';
  m.footprint = 0.36;
}

/** Golems and machines. Height 1 is the top of the head. */
export function construct(m: Model, b: Brief) {
  const { words, looks } = b;
  const { belly, glow, dark, eye } = looks;
  const kind = words.pick('golem', words.has('clockwork') ? 'clockwork' : words.has('metal') ? 'iron' : 'stone');
  const metal = words.has('metal') || kind === 'iron' || kind === 'clockwork';
  const skin: Look = { ...looks.skin, ...(metal ? { tex: 'metal' as const, rough: 0.36, metal: 0.85 } : kind === 'stone' ? { tex: 'stone' as const, rough: 0.92, metal: 0 } : kind === 'clay' ? { tex: 'none' as const, rough: 0.85, metal: 0 } : kind === 'wood' ? { tex: 'wood' as const, rough: 0.8, metal: 0 } : { tex: 'none' as const, rough: 0.4, metal: 0 }) };
  const trim: Look = { ...skin, color: belly.color };
  const hard = kind === 'stone' || metal || kind === 'wood';
  if (words.has('legs:12')) {
    // A turret on many legs.
    m.bone('body', [0, 0.5, 0], 'root');
    m.cone(skin, [0, 0.42, 0], [0, 0.62, 0], 0.3, 0.26, 0.05);
    m.area('body', [0, 0.52, 0], [0.28, 0.12, 0.28]);
    const n = m.bone('head', [0, 0.65, 0], 'body');
    m.motion.heads.push('head');
    m.ball(skin, [0, 0.72, 0], [0.24, 0.2, 0.24], { layer: 'dome' }).box(skin, [0, 0.45, 0], [2, 0.36, 2], 0, { layer: 'dome', op: 'cut', blend: 0.01 });
    m.cone(trim, [0, 0.75, 0.18], [0, 0.79, 0.62], 0.075, 0.06, 0.01, { layer: 'gun' }).torus(trim, [0, 0.79, 0.6], 0.062, 0.022, { layer: 'gun', rot: [Math.PI / 2 - 0.09, 0, 0] }).ball(glow, [0, 0.79, 0.6], 0.048, { layer: 'fire' });
    m.eye({ ...eye, glow: 1 }, [0.12, 0.84, 0.17], 0.035);
    void n;
    for (let i = 0; i < 6; i++) pair((k, s) => {
      const a = (i / 5 - 0.5) * 2.2;
      const o = (r: number, y: number): V3 => [k * Math.cos(a) * r, y, Math.sin(a) * r];
      leg(m, b, { name: `walk${i}-.${s}`, parent: 'body', pts: [o(0.24, 0.48), o(0.46, 0.58), o(0.56, 0.02)], r: [0.035, 0.03, 0.012], foot: 'point', size: 0, phase: (i * 0.33 + (k > 0 ? 0 : 0.5)) % 1, out: k, look: trim, layer: `legs${i % 2}` });
    });
    decorate(m, b, { skip: ['plates', 'metal'] });
    m.motion.gait = 'scuttle';
    m.motion.strike = 'charge';
    m.footprint = 0.55;
    return;
  }
  const g = (words.has('heavy') ? 1.16 : 1) * (words.has('slim') ? 0.85 : 1);
  const boxy = words.has('boxy');
  const sentry = kind === 'clockwork' && !words.has('big-fists') && !words.has('arms:4');
  const w = sentry ? 0.8 : 1;
  m.bone('body', [0, 0.42, 0], 'root');
  m.bone('chest', [0, 0.52, 0], 'body');
  const hipY = 0.4;
  const piece = (at: V3, size: V3, bone: string, look = skin, layer = 'body', rot?: V3) => {
    if (hard) m.box(look, at, size, Math.min(...size) * (boxy || kind === 'wood' ? 0.12 : 0.28), { bone, layer, blend: 0.012, rot });
    else m.ball(look, at, [size[0] * 0.55, size[1] * 0.58, size[2] * 0.58], { bone, layer, blend: 0.07, rot });
  };
  if (boxy) {
    piece([0, 0.62, 0], [0.42 * g, 0.42, 0.34 * g], 'chest');
    piece([0, 0.62, 0.15 * g], [0.32 * g, 0.32, 0.08], 'chest', trim, 'panel');
    m.torus({ ...glow, glow: 1 }, [0, 0.62, 0.198 * g], 0.07, 0.014, { bone: 'chest', layer: 'light', rot: [Math.PI / 2, 0, 0] });
  } else {
    piece([0, 0.68, 0], [0.4 * g * w, 0.24, 0.26 * g * w], 'chest');
    piece([0, 0.52, 0.0], [0.27 * g * w, 0.18, 0.2 * g * w], 'body', trim);
    if (kind === 'clockwork') {
      // An open chest with turning wheels.
      m.ball(dark, [0, 0.67, 0.14 * g * w], [0.1, 0.09, 0.06], { bone: 'chest', op: 'cut', blend: 0.01 });
      for (const [x, y, r, sp] of [[0.03, 0.69, 0.055, 1.6], [-0.045, 0.64, 0.04, -2.2]] as const) {
        const n = m.bone(`gear${sp}`, [x, y, 0.115 * g * w], 'chest');
        m.motion.spins.push({ bone: n, speed: sp, axis: 'z' });
        m.solid(GOLD, place(gear(r, 9), [x, y, 0.115 * g * w]), n);
      }
      m.use('chest');
    }
  }
  m.area('chest', [0, 0.66, 0], [0.22 * g * w, 0.17, 0.15 * g * w]);
  // Head.
  m.bone('head', [0, 0.82, 0.02], 'chest');
  m.motion.heads.push('head');
  const hs = sentry ? 0.085 : 0.075 * g;
  if (kind === 'wood') {
    // A mill: the sails turn behind it.
    piece([0, 0.9, 0.03], [0.16, 0.17, 0.16], 'head');
    m.solid({ ...trim, color: darker(belly.color, 0.2) }, place(gem(0.15, 0.16, 4, 0), [0, 0.98, 0.03]), 'head');
    const n = m.bone('sails', [0, 0.72, -0.2], 'chest');
    m.motion.spins.push({ bone: n, speed: 0.8, axis: 'z' });
    m.limb(skin, [0, 0.72, -0.1], [0, 0.72, -0.24], 0.04, 0.03, { bone: 'chest' });
    for (let i = 0; i < 4; i++) m.within([0, 0.72, -0.23], [0, 0, (i * Math.PI) / 2 + 0.4], 1, () => { m.solid(skin, shift(block([0.025, 0.52, 0.025]), [0, 0.26, 0]), n); m.solid({ color: '#d8cba8', tex: 'cloth', rough: 0.95 }, shift(block([0.13, 0.38, 0.008]), [0.07, 0.32, 0.01]), n); for (let k = 0; k < 5; k++) m.solid(skin, shift(block([0.14, 0.01, 0.015]), [0.07, 0.15 + k * 0.085, 0.0]), n); });
  } else if (kind === 'wax') {
    m.ball(skin, [0, 0.88, 0.02], [0.085, 0.1, 0.09], { bone: 'head', blend: 0.05 });
    m.use('head').limb({ color: '#241a14' }, [0, 0.96, 0.02], [0.01, 1.01, 0.02], 0.01, 0.007, { layer: 'wick' });
    m.sweep({ ...glow, color: '#ffc860', glow: 1 }, [[0.01, 1.0, 0.02], [0.012, 1.05, 0.02], [0.0, 1.13, 0.02]], [0.022, 0.03, 0.003], { sides: 8 });
    for (let i = 0; i < 22; i++) { const a = b.random() * 6.28; const y = 0.55 + b.random() * 0.33; const R = y > 0.78 ? 0.085 : 0.2 * g; const l = 0.05 + b.random() * 0.1; m.limb({ ...skin, color: lighter(skin.color, 0.15) }, [Math.sin(a) * R, y, Math.cos(a) * R * 0.75], [Math.sin(a) * R * 1.04, y - l, Math.cos(a) * R * 0.78], 0.013, 0.019, { bone: y > 0.78 ? 'head' : 'chest', blend: 0.015 }); }
  } else {
    if (boxy) piece([0, 0.9, 0.03], [hs * 2.4, hs * 1.9, hs * 2.2], 'head');
    else {
      m.ball(skin, [0, 0.89, 0.03], [hs * 1.02, hs * 1.2, hs * 1.1], { bone: 'head', blend: 0.04 });
      if (hard) m.box(skin, [0, 0.855, 0.045], [hs * 1.5, hs * 1.1, hs * 2], 0.012, { bone: 'head', blend: 0.015 });
    }
  }
  m.use('head');
  if (kind !== 'wood' || words.has('eyes:glow')) {
    const z = 0.03 + hs * (boxy ? 1.1 : 1.05);
    if (words.has('eyes:one')) m.ball(dark, [0, 0.895, z - 0.012], hs * 0.52, { layer: 'socket' }).eye({ ...eye, glow: 1 }, [0, 0.895, z + 0.005], hs * 0.42);
    else {
      m.box(dark, [0, 0.9, z], [hs * 1.35, hs * 0.36, hs * 0.5], 0.004, { layer: 'socket' });
      pair((k) => m.eye({ color: accentLight(looks.accent.color), glow: words.has('glow', 'eyes:glow', 'flames') ? 1 : 0.4 }, [k * hs * 0.4, 0.9, z + hs * 0.24], hs * 0.15));
    }
    if (words.has('big-mouth')) m.box(dark, [0, 0.845, z - 0.01], [hs, hs * 0.3, hs * 0.5], 0.004, { layer: 'socket' });
  }
  if (words.has('helmet')) { m.ball(trim, [0, 0.93, 0.02], [hs * 1.2, hs * 0.95, hs * 1.25], { layer: 'helmet' }).box(trim, [0, 0.8, 0.03], [1, 0.22, 1], 0, { layer: 'helmet', op: 'cut', blend: 0.004 }); m.sweep({ color: looks.accent.color, tex: 'hair' }, [[0, 1.0, 0.08], [0, 1.05, 0.0], [0, 0.98, -0.12]], [0.02, 0.035, 0.012], { flat: 0.5, sides: 6, up: [1, 0, 0] }); }
  if (words.has('crown')) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; m.spike(GOLD, [Math.sin(a) * hs, 0.95, 0.03 + Math.cos(a) * hs], [Math.sin(a) * hs * 1.25, 1.05, 0.03 + Math.cos(a) * hs * 1.25], 0.02, 4); }
  if (words.has('cloak')) m.solid({ color: darker(belly.color, 0.2), tex: 'cloth', rough: 0.9 }, sheet((u, v) => { const a = (u - 0.5) * 2.4; const r = 0.24 * g + v * 0.12; return [Math.sin(a) * r, 0.8 - v * 0.7, -Math.cos(a) * r * 0.75 + Math.sin(u * 22) * 0.016 * v + 0.03]; }, 18, 8, 0.014), 'chest');
  if (kind === 'iron' && words.has('flames', 'smoke')) pair((k) => m.cone(trim, [k * 0.1 * g, 0.76, -0.1], [k * 0.12 * g, 0.97, -0.15], 0.04, 0.034, 0.005, { bone: 'chest', layer: 'pipes' }));
  if (words.has('flames') && kind !== 'wax') m.box({ ...glow, color: '#ff8a2a', glow: 1 }, [0, 0.64, 0.13 * g], [0.16 * g, 0.09, 0.03], 0.012, { bone: 'chest', layer: 'grate' });
  // Limbs.
  const fists = words.has('big-fists') ? 1.35 : 1;
  const rows = words.has('arms:4') ? 2 : 1;
  const armed = (b.hint.held ?? []).length > 0;
  pair((k, s) => {
    for (let r = 0; r < rows; r++) {
      const y = 0.74 - r * 0.12;
      const x = 0.23 * g * w - r * 0.02;
      const main = armed && k < 0 && r === 0;
      const A: V3[] = main ? [[k * x, y, 0], [k * (x + 0.08), y - 0.2, 0.02], [k * (x + 0.06), y - 0.25, 0.2]] : [[k * x, y, 0], [k * (x + 0.09), y - 0.2 + r * 0.05, 0.02], [k * (x + 0.08), y - 0.4 + r * 0.14, 0.09 + r * 0.05]];
      const tag = r ? `low${r}` : 'arm';
      const n = A.map((p, i) => m.bone(`${tag}${i}.${s}`, p, i ? `${tag}${i - 1}.${s}` : 'chest'));
      m.ball(trim, A[0], [0.085 * g * w, 0.08 * g * w, 0.085 * g * w], { bone: n[0], layer: 'joint', blend: 0.01 });
      const thick = (sentry ? 0.036 : 0.055) * g;
      m.limb(sentry ? trim : skin, A[0], A[1], thick, thick * 0.9, { bone: n[0], layer: 'arms' });
      if (hard && !sentry) m.within(lerp(A[1], A[2], 0.5), [0, 0, 0], 1, () => { const d = add(A[2], A[1], -1); m.box(skin, [0, 0, 0], [thick * 2.5, Math.hypot(...d) * 1.05, thick * 2.5], thick * 0.5, { bone: n[1], layer: 'arms', rot: [Math.PI - Math.atan2(d[2], -d[1]), 0, 0], blend: 0.012 }); });
      else m.limb(skin, A[1], A[2], thick * 1.05, thick * 1.2, { bone: n[1], layer: 'arms' });
      m.ball(skin, A[2], [thick * 1.5 * fists, thick * 1.5 * fists, thick * 1.6 * fists], { bone: n[2], layer: 'arms', blend: 0.02 });
      for (const t of [-0.6, -0.2, 0.2, 0.6]) m.ball(skin, add(A[2], [k * -0.01, -thick * 1.25 * fists, t * thick * 1.6 * fists + 0.01]), thick * 0.5 * fists, { bone: n[2], layer: 'arms', blend: 0.01 });
      m.motion.arms.push({ bones: n, side: k, main });
      if (main) weapon(m, b, b.hint.held![0], A[2], n[2]);
      else if (armed && b.hint.held![1] && k > 0 && r === 0) weapon(m, b, b.hint.held![1], A[2], n[2]);
    }
    const lx = 0.105 * g * (boxy ? 1.15 : 1) * w;
    const lr = (sentry ? 0.045 : 0.07) * g;
    const l = [[k * lx, hipY, 0], [k * (lx + 0.02), 0.22, 0.02], [k * (lx + 0.02), 0.05, 0]].map((p, i) => m.bone(`leg${i}.${s}`, p as unknown as V3, i ? `leg${i - 1}.${s}` : 'body'));
    m.limb(sentry ? trim : skin, [k * lx, hipY, 0], [k * (lx + 0.02), 0.22, 0.02], lr, lr * 0.85, { bone: l[0], layer: 'legs' });
    if (hard) m.box(skin, [k * (lx + 0.02), 0.13, 0.01], [lr * 2.2, 0.2, lr * 2.3], lr * 0.4, { bone: l[1], layer: 'legs', blend: 0.012 });
    else m.limb(skin, [k * (lx + 0.02), 0.22, 0.02], [k * (lx + 0.02), 0.06, 0], lr * 0.9, lr * 1.05, { bone: l[1], layer: 'legs' });
    m.box(trim, [k * (lx + 0.02), 0.028, 0.03], [lr * 2.4, 0.056, lr * 3.4], 0.016, { bone: l[2], layer: 'feet' });
    m.motion.legs.push({ bones: l, phase: k > 0 ? 0 : 0.5 });
  });
  if (kind === 'flesh') pair((k) => m.solid(looks.metal, place(orb([0.03, 0.012, 0.012], 6, 8), [k * 0.075, 0.82, 0.02]), 'head'));
  decorate(m, b, { skip: ['plates'] });
  m.motion.strike = 'slam';
  if (armed) m.motion.strike = 'swing';
  m.footprint = 0.34 * g;
}
const accentLight = (c: string) => lighter(c, 0.15);

function gear(r: number, n: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2;
    const q = i % 4 < 2 ? r : r * 0.78;
    pts.push([Math.sin(a) * q, Math.cos(a) * q]);
  }
  const hole: [number, number][] = Array.from({ length: 10 }, (_, i) => [Math.sin(-(i / 10) * 6.283) * r * 0.32, Math.cos(-(i / 10) * 6.283) * r * 0.32]);
  return extrude(pts, r * 0.3, r * 0.04, [hole]);
}

/** A big weapon in a big hand, held upright and a little forward. */
export function weapon(m: Model, b: Brief, kind: string, at: V3, bone: string) {
  const steel: Look = { color: '#b4bac4', tex: 'metal', rough: 0.28, metal: 0.95 };
  const wood: Look = { color: '#6a4a2e', tex: 'wood', rough: 0.8 };
  const edge: Look = b.words.has('glow') ? { ...b.looks.glow, glow: 0.7 } : steel;
  m.within(at, [0.35, 0, 0], 1, () => {
    const pole = (from: number, to: number, r = 0.014) => m.sweep(wood, [[0, from, 0], [0, to, 0]], [r, r], { sides: 8 }, bone);
    if (/sword|scimitar/.test(kind)) {
      pole(-0.05, 0.05, 0.016);
      m.solid(steel, shift(block([0.02, 0.022, 0.15], 0.006), [0, 0.055, 0]), bone);
      m.solid(steel, extrudeYZ([[-0.035, 0.06], [0.035, 0.06], [0.03, 0.55], [0, 0.63], [-0.03, 0.55]], 0.02), bone);
      m.solid(edge, extrudeYZ([[-0.008, 0.08], [0.008, 0.08], [0.004, 0.52], [-0.004, 0.52]], 0.024), bone);
    } else if (/maul|hammer|mace|club/.test(kind)) {
      pole(-0.12, 0.42, 0.018);
      m.solid(steel, shift(block([0.11, 0.12, 0.2], 0.02), [0, 0.45, 0]), bone);
      m.solid(edge, shift(block([0.114, 0.03, 0.204], 0.006), [0, 0.45, 0]), bone);
    } else if (/axe/.test(kind)) {
      pole(-0.12, 0.48, 0.017);
      for (const k of [1, -1]) m.solid(steel, extrudeYZ([[k * 0.01, 0.34], [k * 0.13, 0.28], [k * 0.16, 0.39], [k * 0.13, 0.5], [k * 0.01, 0.44]], 0.024), bone);
    } else {
      pole(-0.4, 0.5);
      m.solid(steel, shift(gem(0.03, 0.17, 4, 0.2), [0, 0.52, 0]), bone);
    }
  });
}
function extrudeYZ(outline: [number, number][], depth: number) {
  return place(extrude(outline, depth, depth * 0.3), [0, 0, 0], [0, -Math.PI / 2, 0]);
}

export function thing(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, accent, glow, eye, dark, tooth, mouth, metal } = looks;
  const wood: Look = { color: skin.color, tex: 'wood', rough: 0.8 };
  const iron: Look = { ...metal, color: belly.color };
  const kind = words.pick('object', 'chest');
  m.motion.gait = 'still';
  switch (kind) {
    case 'sword': {
      m.bone('body', [0, 0.55, 0], 'root');
      m.motion.gait = 'float';
      m.motion.hover = 0.12;
      const steel: Look = { color: mix(skin.color, '#c4cad4', 0.6), tex: 'metal', rough: 0.22, metal: 1 };
      m.within([0, 0.52, 0], [0.35, 0, Math.PI], 1, () => {
        m.solid(steel, extrudeYZ([[-0.05, 0], [0.05, 0], [0.042, 0.5], [0, 0.6], [-0.042, 0.5]], 0.026));
        m.solid({ ...glow }, extrudeYZ([[-0.01, 0.03], [0.01, 0.03], [0.006, 0.46], [-0.006, 0.46]], 0.031));
        m.solid(GOLD, block([0.034, 0.036, 0.26], 0.012));
        m.sweep({ color: '#4a2e22', tex: 'leather' }, [[0, -0.02, 0], [0, -0.17, 0]], [0.021, 0.019], { sides: 8 });
        m.solid(GOLD, shift(orb(0.034, 7, 10), [0, -0.19, 0]));
        m.solid(glow, shift(orb(0.018, 6, 8), [0.02, 0, 0]));
      });
      m.motion.strike = 'charge';
      m.footprint = 0.2;
      return;
    }
    case 'rug': {
      m.motion.gait = 'float';
      m.motion.hover = 0.05;
      m.bone('body', [0, 0.35, -0.1], 'root');
      const names = ['body', m.bone('fold1', [0, 0.5, 0], 'body'), m.bone('fold2', [0, 0.72, 0], 'fold1')];
      const at = (u: number, v: number): V3 => [(u - 0.5) * 0.72, 0.98 - v * 0.86 + 0.03 * Math.sin(u * 7), 0.3 * Math.sin(v * 2.9 + 0.5) * (1 - v * 0.2) - 0.14 + Math.sin(u * 6 + v * 4) * 0.025];
      const g = sheet(at, 30, 34, 0.02);
      const color: number[] = [];
      const base = 31;
      for (let i = 0; i < g.position.length / 3; i++) {
        const q = i % (base * 35);
        const u = (q % base) / 30;
        const v = Math.floor(q / base) / 34;
        const edge = Math.min(u, 1 - u, (v * 86) / 72, ((1 - v) * 86) / 72);
        const d = Math.abs(u - 0.5) * 1.6 + Math.abs(v - 0.5) * 1.3;
        const alt = edge < 0.06 || (edge > 0.1 && edge < 0.125) || (d > 0.3 && d < 0.36) || d < 0.1 || (Math.floor(u * 9) + Math.floor(v * 11)) % 4 === 0;
        color.push(...(alt ? [1.9, 1.5, 0.75] : [1, 1, 1]));
      }
      g.color = color;
      m.solid({ color: skin.color, tex: 'cloth', rough: 0.95 }, g, 'fold1', Array.from({ length: g.position.length / 3 }, (_, i) => { const y = g.position[i * 3 + 1]; return y > 0.68 ? [[names[2], 1] as const] : y > 0.4 ? [[names[1], 1] as const] : [[names[0], 1] as const]; }));
      for (let i = 0; i < 16; i++) for (const v of [0, 1]) { const p = at((i + 0.5) / 16, v); m.sweep({ color: belly.color, tex: 'hair' }, [p, add(p, [0, v ? -0.06 : 0.06, 0.01])], [0.012, 0.007], { sides: 5 }, v ? names[0] : names[2]); }
      m.motion.chains.push({ bones: names.slice(1), kind: 'body', amp: 0.22, speed: 1.5, phase: 0 });
      m.motion.strike = 'slam';
      m.footprint = 0.4;
      return;
    }
    case 'hut': {
      // A cottage on bird legs.
      m.motion.gait = 'walk';
      m.bone('body', [0, 0.42, 0], 'root');
      m.box(wood, [0, 0.56, 0], [0.46, 0.26, 0.4], 0.01);
      for (let i = 0; i < 6; i++) m.solid({ ...wood, color: darker(skin.color, i % 2 ? 0.1 : 0.25) }, shift(block([0.5, 0.036, 0.44], 0.008), [0, 0.45 + i * 0.044, 0]));
      m.area('body', [0, 0.56, 0], [0.24, 0.16, 0.22]);
      const straw: Look = { color: mix(belly.color, '#8f7a45', 0.5), tex: 'hair', rough: 0.95 };
      pair((k) => { for (let r = 0; r < 6; r++) for (let i = 0; i < 9; i++) { const y = 0.96 - r * 0.052; const x = k * (0.02 + r * 0.05); const z = -0.27 + i * 0.066 + (r % 2) * 0.02; m.sweep({ ...straw, color: darker(straw.color, b.random() * 0.25) }, [[x, y, z], [x + k * 0.055, y - 0.055, z], [x + k * 0.1, y - 0.125, z + 0.005]], [0.03, 0.036, 0.012], { sides: 5, flat: 0.5, steps: 2, up: [k, 1, 0] }); } });
      m.plate(wood, [[-0.24, 0.69, 0.19], [0.24, 0.69, 0.19], [0, 0.95, 0.19]], 0.03, { layer: 'gable' }).plate(wood, [[-0.24, 0.69, -0.19], [0.24, 0.69, -0.19], [0, 0.95, -0.19]], 0.03, { layer: 'gable' });
      m.box(dark, [0, 0.53, 0.225], [0.12, 0.2, 0.02], 0.01, { layer: 'door' });
      pair((k) => m.box({ ...glow, color: mix(glow.color, '#ffb850', 0.5), glow: 1 }, [k * 0.145, 0.6, 0.225], [0.07, 0.075, 0.02], 0.008, { layer: 'light' }));
      m.cone({ color: '#7a6f68', tex: 'stone' }, [0.13, 0.8, -0.08], [0.13, 1.03, -0.08], 0.045, 0.04, 0.005, { layer: 'chimney' });
      pair((k, s) => leg(m, b, { name: `leg-.${s}`, parent: 'root', pts: [[k * 0.13, 0.44, 0], [k * 0.17, 0.27, -0.09], [k * 0.15, 0.035, 0.03]], r: [0.055, 0.035, 0.026], foot: 'talon', size: 0.1, phase: k > 0 ? 0 : 0.5, look: { color: '#c79a42', tex: 'scales', rough: 0.55 } }));
      m.footprint = 0.36;
      decorate(m, b, { skip: ['leaves'] });
      return;
    }
    case 'statue': {
      // A heavy door with a face.
      m.bone('body', [0, 0.02, 0], 'root');
      m.box({ color: '#77716a', tex: 'stone', rough: 0.95 }, [0, 0.5, -0.04], [0.72, 1.0, 0.14], 0.03, { layer: 'frame' });
      m.box({ ...wood, tex: 'wood' }, [0, 0.47, 0.02], [0.54, 0.88, 0.1], 0.02, { layer: 'door' });
      for (const x of [-0.18, 0, 0.18]) m.box(dark, [x + 0.09, 0.47, 0.075], [0.008, 0.88, 0.02], 0, { layer: 'door', op: 'cut', blend: 0.004 });
      for (const y of [0.16, 0.8]) { m.box(iron, [0, y, 0.075], [0.56, 0.06, 0.02], 0.006, { layer: 'iron' }); for (const x of [-0.22, -0.07, 0.07, 0.22]) m.solid(iron, shift(orb(0.016, 5, 8), [x, y, 0.09])); }
      m.bone('head', [0, 0.55, 0.07], 'body');
      pair((k) => { m.limb(wood, [k * 0.04, 0.69, 0.1], [k * 0.2, 0.72, 0.08], 0.028, 0.024, { layer: 'brow' }); m.ball(dark, [k * 0.12, 0.62, 0.07], 0.045, { layer: 'socket' }); m.eye({ ...eye, glow: 1 }, [k * 0.12, 0.62, 0.09], 0.036); });
      m.ball(iron, [0, 0.53, 0.09], [0.05, 0.07, 0.05], { layer: 'nose' }).torus(iron, [0, 0.46, 0.125], 0.055, 0.011, { layer: 'ring', rot: [Math.PI / 2 - 0.15, 0, 0] });
      m.ball({ color: '#1c0d0d' }, [0, 0.31, 0.07], [0.19, 0.09, 0.03], { layer: 'gum' });
      for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.04; const c = Math.sqrt(1 - (x / 0.2) ** 2) * 0.085; m.spike(tooth, [x, 0.31 + c, 0.095], [x, 0.31 + c * 0.1, 0.105], 0.018, 4); m.spike(tooth, [x + 0.018, 0.31 - c, 0.095], [x + 0.018, 0.31 - c * 0.2, 0.105], 0.017, 4); }
      m.motion.heads.push('head');
      m.motion.strike = 'slam';
      m.footprint = 0.42;
      return;
    }
    case 'mortar': {
      // A big wooden bowl to ride in.
      m.bone('body', [0, 0.3, 0], 'root');
      m.motion.gait = 'float';
      m.motion.hover = 0.14;
      const wood: Look = { ...skin, tex: 'wood', rough: 0.7 };
      m.solid(wood, lathe([[0.2, 0], [0.3, 0.03], [0.26, 0.1], [0.36, 0.3], [0.47, 0.72], [0.52, 1], [0.44, 1], [0.38, 0.7], [0.02, 0.5]], 26));
      for (const [r, y] of [[0.42, 0.45], [0.52, 0.95]] as const) m.torus({ ...metal, color: belly.color }, [0, y, 0], r, 0.025, { layer: 'hoops', rot: [Math.PI / 2, 0, 0] });
      m.footprint = 0.5;
      break;
    }
    case 'hand': {
      // Walks on its fingers.
      m.bone('body', [0, 0.55, -0.1], 'root');
      m.motion.gait = 'scuttle';
      m.motion.strike = 'slam';
      m.ball(skin, [0, 0.62, -0.05], [0.3, 0.2, 0.32]);
      m.limb(skin, [0, 0.66, -0.25], [0, 0.72, -0.72], 0.2, 0.17);
      m.ball({ color: '#7a1f24', rough: 0.4 }, [0, 0.72, -0.82], [0.14, 0.14, 0.05], { layer: 'cut' });
      m.area('body', [0, 0.62, -0.05], [0.3, 0.2, 0.32]);
      for (let i = 0; i < 5; i++) {
        const thumb = i === 4;
        const x = thumb ? 0.36 : -0.27 + i * 0.17;
        const out = thumb ? 0.62 : x * 1.5;
        const z = thumb ? -0.02 : 0.2;
        const n = [m.bone(`leg0.${i}`, [x * 0.8, 0.62, z], 'body'), m.bone(`leg1.${i}`, [out * 0.9, 0.68, z + (thumb ? 0.12 : 0.3)], `leg0.${i}`)];
        m.limb(skin, [x * 0.8, 0.62, z], [out * 0.9, 0.66, z + (thumb ? 0.12 : 0.3)], 0.1, 0.085, { bone: n[0] });
        m.limb(skin, [out * 0.9, 0.66, z + (thumb ? 0.12 : 0.3)], [out, 0.07, z + (thumb ? 0.2 : 0.42)], 0.085, 0.07, { bone: n[1] });
        m.ball(looks.claw, [out, 0.1, z + (thumb ? 0.26 : 0.48)], [0.05, 0.07, 0.03], { bone: n[1], layer: 'nails' });
        m.motion.legs.push({ bones: n, phase: (i * 0.37) % 1, out: x < 0 ? -1 : 1 });
      }
      m.footprint = 0.45;
      break;
    }
    case 'book': {
      m.motion.gait = 'float';
      m.motion.hover = 0.25;
      m.bone('body', [0, 0.5, 0], 'root');
      pair((k, s) => { const n = m.bone(`wing0.${s}`, [0, 0.5, 0], 'body'); m.solid({ color: '#e8dcc0', rough: 0.9 }, sheet((u, v) => [k * (0.01 + u * 0.36), 0.5 + 0.06 * Math.sin(u * 2.6) + 0.04, 0.24 - v * 0.48], 8, 4, 0.04), n); m.solid({ color: skin.color, tex: 'leather' }, sheet((u, v) => [k * u * 0.4, 0.5 + 0.05 * Math.sin(u * 2.4) - 0.01, 0.27 - v * 0.54], 6, 3, 0.02), n); m.motion.wings.push({ bones: [n], side: k, rate: 5 }); });
      m.solid(glow, shift(orb(0.04, 8, 10), [0, 0.62, 0]), 'body');
      m.footprint = 0.3;
      return;
    }
    case 'wagon':
    case 'armour':
    default: {
      // A treasure chest that bites.
      m.motion.gait = 'hop';
      m.bone('body', [0, 0.1, 0], 'root');
      m.box(wood, [0, 0.28, 0], [0.9, 0.46, 0.58], 0.02);
      m.box(dark, [0, 0.45, 0], [0.8, 0.3, 0.48], 0.02, { op: 'cut', blend: 0.01 });
      m.area('body', [0, 0.28, 0], [0.45, 0.25, 0.3]);
      for (const x of [-0.36, 0.36]) m.box(iron, [x, 0.28, 0], [0.08, 0.49, 0.61], 0.012, { layer: 'iron' }).box(dark, [x, 0.5, 0], [0.2, 0.36, 0.49], 0, { layer: 'iron', op: 'cut', blend: 0.004 });
      m.ball(mouth, [0, 0.44, 0.0], [0.38, 0.09, 0.22], { layer: 'gum' });
      const lid = m.bone('jaw', [0, 0.5, -0.27], 'body');
      m.within([0, 0.5, -0.27], [-0.62, 0, 0], 1, () => {
        m.use(lid).solid(wood, sheet((u, v) => { const a = v * Math.PI; return [(u - 0.5) * 0.9, 0.02 + Math.sin(a) * 0.22, 0.29 + Math.cos(a) * 0.29]; }, 6, 12, 0.035));
        for (const x of [-0.36, 0.36]) m.solid(iron, sheet((u, v) => { const a = v * Math.PI; return [x + (u - 0.5) * 0.08, 0.02 + Math.sin(a) * 0.235, 0.29 + Math.cos(a) * 0.305]; }, 2, 12, 0.03));
        pair((k) => m.plate(wood, [0, 0.25, 0.5, 0.75, 1].map((t): V3 => [k * 0.44, 0.02 + Math.sin(t * Math.PI) * 0.21, 0.29 + Math.cos(t * Math.PI) * 0.28]), 0.03, { layer: 'side' }));
        for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.095; m.spike(tooth, [x, 0.03, 0.57], [x, -0.12 - (i % 2) * 0.04, 0.58], 0.032, 5); }
        pair((k) => { for (let i = 0; i < 4; i++) m.spike(tooth, [k * 0.42, 0.03, 0.44 - i * 0.1], [k * 0.42, -0.07, 0.44 - i * 0.1], 0.026, 5); });
        if (words.any('eyes')) for (const [x, y, z] of [[-0.17, 0.07, 0.42], [0.15, 0.08, 0.4], [0.02, 0.1, 0.32]]) m.eye({ ...eye, glow: 0.8 }, [x, y, z], 0.05, [0, -0.2, 1]);
      });
      m.motion.jaws.push({ bone: lid, open: -0.4 });
      m.use('body');
      for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.095 + 0.04; if (i < 8) m.spike(tooth, [x, 0.48, 0.265], [x, 0.63 - (i % 2) * 0.04, 0.275], 0.032, 5); }
      m.box(GOLD, [0, 0.36, 0.3], [0.13, 0.15, 0.03], 0.012, { layer: 'lock' });
      {
        const t: V3[] = [[0.02, 0.44, 0.1], [0.06, 0.52, 0.34], [0.08, 0.34, 0.52], [0.2, 0.2, 0.72], [0.12, 0.24, 0.86]];
        chain(m, { ...mouth, color: '#a8394a', tex: 'slime', rough: 0.2 }, { name: 'tongue', parent: 'body', pts: t, r: [0.1, 0.09, 0.08, 0.06, 0.025], kind: 'arm', amp: 0.12, layer: 'tongue' });
        if (words.has('tentacles')) pair((k) => chain(m, { ...skin, tex: 'slime', rough: 0.25, color: mix(skin.color, accent.color, 0.25) }, { name: `arm${k}-`, parent: 'body', pts: [[k * 0.4, 0.2, 0.1], [k * 0.68, 0.32, 0.2], [k * 0.78, 0.6, 0.3], [k * 0.62, 0.78, 0.42]], r: [0.08, 0.07, 0.05, 0.016], kind: 'arm', amp: 0.16, phase: k > 0 ? 0 : 0.5 }));
      }
      for (const x of [-0.35, 0.35]) for (const z of [-0.2, 0.2]) m.ball(iron, [x, 0.03, z], 0.06, { bone: 'body', layer: 'feet' });
      m.footprint = 0.5;
    }
  }
}
