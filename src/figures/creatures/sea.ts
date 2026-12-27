import type { Look, V3 } from '../sculpt';
import { orb } from '../sculpt';
import { sheet } from './model';
import { decorate } from './decorate';
import { head } from './heads';
import { chain, fin, fluke } from './limbs';
import { add, lerp, type Model, pair, shift } from './model';
import { type Brief, darker, lighter } from './words';

/** Fish and whales hang in the water, a little above the ground. Height 1 is about their back fin. */
export function aquatic(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, horn, eye, tooth, mouth } = looks;
  const kind = words.pick('fish', 'shark');
  const smooth: Look = { ...skin, tex: words.has('scales') ? 'scales' : words.has('slime') ? 'slime' : 'none', rough: 0.35 };
  const finLook: Look = { ...smooth, tex: 'none', color: darker(skin.color, 0.18) };
  const y = 0.55;
  m.bone('body', [0, y, 0], 'root');
  m.motion.gait = 'float';
  m.motion.hover = 0.05;
  const body = (pts: V3[], r: number[], from: number, amp = 0.07) => {
    // Joints forward to the head and back to the tail, both from the middle.
    const names = pts.map(() => 'body');
    let parent = 'body';
    for (let i = from + 1; i < pts.length; i++) names[i] = parent = m.bone(`tail${i}`, pts[i - 1], parent);
    m.motion.chains.push({ bones: names.slice(from + 1), kind: 'tail', amp, speed: 2.6, phase: 0 });
    m.tube(smooth, pts, r, names, { blend: 0.05 });
    pts.forEach((p, i) => m.area(names[i], p, r[i]));
    m.use('body');
    return names;
  };
  const under = (pts: V3[], r: number[]) => m.tube({ ...belly, tex: smooth.tex, rough: 0.4 }, pts.map((p, i) => add(p, [0, -r[i] * 0.85, 0])), r.map((v) => v * 0.8), undefined, { op: 'paint', blend: 0.03 });
  const bite = (at: V3, w: number, l: number, teeth: number, r = 0.05) => {
    const jaw = m.bone('jaw', add(at, [0, 0, -l]), 'body');
    m.motion.jaws.push({ bone: jaw, open: 0.45 });
    pair((k) => m.tube(belly, [add(at, [k * w * 0.9, -0.05, -l]), add(at, [k * w * 0.75, -0.11, -l * 0.4]), add(at, [0, -0.13, 0.0])], [r, r, r], undefined, { layer: 'jaw', blend: 0.03 }));
    m.ball(mouth, add(at, [0, -0.03, -l * 0.5]), [w * 0.85, 0.05, l * 0.55], { layer: 'gum' });
    for (let i = 0; i < teeth; i++) {
      const a = (i / (teeth - 1) - 0.5) * 2.6;
      const p = add(at, [Math.sin(a) * w * 0.82, -0.075, -l + Math.cos(a) * l * 0.95]);
      m.spike(tooth, p, add(p, [0, 0.075, 0]), 0.014, 4, jaw);
      m.spike(tooth, add(p, [0, 0.105, 0.02]), add(p, [0, 0.03, 0.03]), 0.015, 4, 'body');
    }
    m.use('body');
  };
  switch (kind) {
    case 'seahorse': {
      m.motion.gait = 'float';
      const pts: V3[] = [[0, 0.78, 0.02], [0, 0.6, 0.1], [0, 0.42, 0.06], [0, 0.26, -0.04], [0, 0.13, -0.03], [0, 0.1, 0.08], [0, 0.17, 0.11], [0, 0.18, 0.05]];
      const r = [0.075, 0.13, 0.12, 0.075, 0.048, 0.034, 0.024, 0.014];
      body(pts, r, 1, 0.05);
      for (let i = 0; i < 12; i++) { const q = 0.3 + i * 0.32; const k = Math.floor(q); const p = lerp(pts[k], pts[k + 1], q - k); const R = r[k] + (r[k + 1] - r[k]) * (q - k); m.torus({ ...belly, tex: 'none' }, p, R, 0.012, { bone: k < 2 ? 'body' : `tail${k + 1}`, rot: [k > 2 ? 0.5 : -0.1, 0, 0], blend: 0.01 }); }
      m.bone('head', [0, 0.84, 0.05], 'body');
      m.motion.heads.push('head');
      m.ball(smooth, [0, 0.87, 0.07], [0.08, 0.08, 0.1]);
      m.limb(smooth, [0, 0.85, 0.13], [0, 0.79, 0.3], 0.04, 0.032, { blend: 0.04 });
      m.ball(smooth, [0, 0.785, 0.31], 0.038);
      pair((k) => m.eye(eye, [k * 0.068, 0.89, 0.11], 0.026, [k, 0, 0.3]));
      for (let i = 0; i < 4; i++) m.spike(horn, [0, 0.94 - i * 0.015, 0.08 - i * 0.045], [0, 1.02 - i * 0.02, 0.05 - i * 0.075], 0.02, 5);
      m.use('body').solid(finLook, sheet((u, v) => [0, 0.66 - u * 0.24, -0.04 - v * 0.14 * Math.sin(Math.PI * (0.1 + u * 0.8))], 8, 3, 0.012));
      m.footprint = 0.25;
      break;
    }
    case 'ray': {
      m.motion.hover = 0.12;
      m.ball(smooth, [0, y, 0], [0.24, 0.12, 0.42]);
      m.ball(belly, [0, y - 0.12, 0], [0.3, 0.07, 0.5], { op: 'paint', blend: 0.02 });
      m.area('body', [0, y, 0], [0.24, 0.12, 0.4]);
      pair((k, s) => {
        const n = [m.bone(`wing0.${s}`, [k * 0.15, y, 0.05], 'body'), m.bone(`wing1.${s}`, [k * 0.5, y + 0.05, 0], `wing0.${s}`), m.bone(`wing2.${s}`, [k * 0.8, y + 0.08, -0.05], `wing1.${s}`)];
        for (let i = 0; i < 3; i++) {
          m.solid(i % 2 ? smooth : smooth, sheet((u, v) => {
            const t = Math.min(1, Math.max(0, (i - 0.12 + u * 1.12) / 3));
            const c = 0.42 * (1 - t ** 1.6);
            return [k * (0.12 + t * 0.95), y + 0.02 + Math.sin(t * 2.4) * 0.09, 0.16 - t * 0.22 + c - v * c * 1.9];
          }, 5, 8, 0.05 - i * 0.012), n[i]);
        }
        m.motion.wings.push({ bones: n, side: k, rate: 3 });
        m.use('body');
        m.eye(eye, [k * 0.13, y + 0.1, 0.33], 0.035, [k * 0.5, 0.5, 1]);
        m.limb(smooth, [k * 0.13, y, 0.36], [k * 0.12, y - 0.02, 0.54], 0.045, 0.02);
      });
      chain(m, smooth, { name: 'tail', parent: 'body', pts: [[0, y, -0.35], [0, y - 0.02, -0.7], [0, y + 0.05, -1.05], [0.05, y + 0.1, -1.4]], r: [0.06, 0.032, 0.02, 0.006], kind: 'tail', amp: 0.1 });
      bite([0, y - 0.03, 0.44], 0.13, 0.16, 7, 0.025);
      m.motion.gait = 'fly';
      m.footprint = 0.6;
      break;
    }
    case 'plesiosaur': {
      const pts: V3[] = [[0, 0.44, 0.3], [0, 0.42, 0], [0, 0.4, -0.3], [0, 0.4, -0.62], [0, 0.42, -0.9]];
      body(pts, [0.17, 0.25, 0.22, 0.1, 0.02], 1);
      under(pts, [0.17, 0.25, 0.22, 0.1, 0.02]);
      const neck: V3[] = [[0, 0.46, 0.32], [0, 0.56, 0.56], [0, 0.76, 0.66], [0, 0.92, 0.74]];
      chain(m, smooth, { name: 'neck', parent: 'body', pts: neck, r: [0.15, 0.09, 0.07, 0.055], kind: 'neck', amp: 0.08 });
      head(m, b, 'lizard', [0, 0.95, 0.79], 0.082, { parent: 'neck3', pitch: 0.2 });
      pair((k, s) => {
        for (const [i, z, l] of [[0, 0.24, 0.62], [1, -0.32, 0.5]] as const) {
          const n = m.bone(`flip${i}.${s}`, [k * 0.17, 0.36, z], 'body');
          m.solid(smooth, sheet((u, v) => [k * (0.14 + v * l), 0.35 - v * 0.16, z + 0.09 - v * 0.3 - u * 0.2 * (1 - v * 0.7)], 5, 8, 0.035), n);
          m.motion.wings.push({ bones: [n], side: k, rate: 2.2 });
        }
      });
      m.footprint = 0.5;
      break;
    }
    case 'eel': {
      const pts: V3[] = [[0, 0.52, 0.62], [0, 0.5, 0.3], [0, 0.48, 0], [0.1, 0.42, -0.35], [-0.02, 0.38, -0.72], [0.08, 0.4, -1.1], [0, 0.45, -1.4]];
      const r = [0.2, 0.24, 0.24, 0.18, 0.12, 0.07, 0.015];
      body(pts, r, 2, 0.09);
      under(pts, r);
      m.use('body');
      if (words.has('eyes:many')) for (let i = 0; i < 3; i++) m.eye(eye, [0, 0.66 - i * 0.012, 0.74 - i * 0.1], 0.042, [0, 0.8, 1], 'slit');
      else pair((k) => m.eye(eye, [k * 0.15, 0.6, 0.7], 0.035, [k, 0.2, 0.5]));
      bite([0, 0.5, 0.86], 0.15, 0.2, 9, 0.04);
      m.solid(finLook, sheet((u, v) => [Math.sin(u * 6) * 0.05 * u, 0.66 - u * 0.2 + v * 0.13 * Math.sin(Math.PI * (0.06 + u * 0.88)), 0.2 - u * 1.4], 14, 3, 0.014), 'tail4');
      if (words.has('tentacles')) pair((k) => { for (let i = 0; i < 2; i++) chain(m, smooth, { name: `lash${i}${k > 0 ? 'l' : 'r'}`, parent: 'body', pts: [[k * 0.18, 0.5 - i * 0.05, 0.32 - i * 0.18], [k * 0.45, 0.62 - i * 0.15, 0.5 - i * 0.2], [k * 0.62, 0.8 - i * 0.3, 0.75 - i * 0.2], [k * 0.52, 0.9 - i * 0.4, 1.0 - i * 0.2]], r: [0.06, 0.05, 0.035, 0.018], kind: 'arm', amp: 0.16, phase: i * 0.3 + (k > 0 ? 0 : 0.5) }); });
      m.footprint = 0.6;
      break;
    }
    case 'angler':
    case 'piranha': {
      const big = kind === 'angler' ? 1.15 : 0.95;
      const pts: V3[] = [[0, y, 0.34], [0, y + 0.01, 0.1], [0, y, -0.2], [0, y, -0.45], [0, y, -0.58]];
      const r = [0.2, 0.29, 0.23, 0.1, 0.045].map((v) => v * big);
      body(pts, r, 1, 0.1);
      under(pts, r);
      pair((k) => {
        m.ball(looks.dark, [k * 0.19 * big, y + 0.13, 0.37], 0.05, { layer: 'socket' });
        m.eye(eye, [k * 0.2 * big, y + 0.13, 0.4], 0.052, [k, 0, 0.8]);
        m.solid(finLook, sheet((u, v) => [k * (0.24 * big + v * 0.2), y - 0.08 - u * 0.1 - v * 0.05, 0.12 - v * 0.18 - u * 0.06], 4, 4, 0.016));
      });
      // A wide mouth full of teeth.
      m.ball(mouth, [0, y - 0.06, 0.55], [0.17 * big, 0.12, 0.16], { op: 'cut', blend: 0.03 });
      m.ball({ color: '#1a0a0c', rough: 0.5 }, [0, y - 0.05, 0.42], [0.16 * big, 0.1, 0.1], { layer: 'throat' });
      bite([0, y - 0.08, 0.6], 0.19 * big, 0.2, 9, 0.045);
      m.use('body').solid(finLook, sheet((u, v) => [0, y + 0.22 * big + v * 0.17 * Math.sin(Math.PI * (0.15 + u * 0.7)), 0.15 - u * 0.45 - v * 0.08], 8, 3, 0.016));
      fluke(m.use('tail4'), finLook, pts[4], 0.27);
      if (kind === 'angler') {
        const line: V3[] = [[0, y + 0.3, 0.25], [0, y + 0.55, 0.4], [0, y + 0.52, 0.72], [0, y + 0.38, 0.84]];
        const n = line.map((p, i) => (i ? m.bone(`lure${i}`, line[i - 1], i === 1 ? 'body' : `lure${i - 1}`) : 'body'));
        m.tube(smooth, line, [0.03, 0.02, 0.014, 0.012], n, { layer: 'lure' });
        m.use('lure3').solid({ ...looks.glow, color: lighter(looks.accent.color, 0.3) }, shift(orb(0.062, 8, 12), line[3]));
        m.motion.chains.push({ bones: n.slice(1), kind: 'hair', amp: 0.14, speed: 1.6, phase: 0 });
      }
      m.footprint = 0.45;
      break;
    }
    default: {
      const whale = kind === 'orca' || kind === 'whale';
      const g = (whale ? 1.25 : 1) * (words.has('heavy') ? 1.1 : 1);
      const pts: V3[] = [[0, y - 0.01, 0.82], [0, y, 0.55], [0, y, 0.15], [0, y, -0.3], [0, y, -0.72], [0, y + 0.02, -1.0]];
      const r = [whale ? 0.12 : 0.07, 0.175, 0.225, 0.18, 0.08, 0.035].map((v) => v * g);
      body(pts, r, 2, 0.07);
      under(pts, r);
      m.use('body');
      m.solid(finLook, sheet((u, v) => [0, y + 0.19 * g + v * 0.27 * g, 0.12 - u * 0.3 * (1 - v * 0.75) - v * 0.24], 5, 5, 0.032));
      pair((k) => {
        m.solid(finLook, sheet((u, v) => [k * (0.16 * g + v * 0.4), y - 0.08 * g - v * 0.12, 0.38 - v * 0.27 - u * 0.2 * (1 - v * 0.75)], 5, 6, 0.028));
        m.eye(whale ? { color: '#15110f', rough: 0.1 } : { ...eye, color: words.has('glow') ? eye.color : '#191513' }, [k * 0.135 * g, y + 0.045, 0.62], 0.024, [k, 0, 0.3]);
        if (kind === 'orca') m.ball({ color: '#f2f2ee', rough: 0.35 }, [k * 0.17 * g, y + 0.085, 0.53], [0.06, 0.045, 0.1], { op: 'paint', blend: 0.01 });
        else for (let i = 0; i < 4; i++) m.box({ color: darker(skin.color, 0.55), rough: 0.6 }, [k * 0.2 * g, y + 0.0, 0.42 - i * 0.045], [0.09, 0.15, 0.011], 0.004, { op: 'paint', blend: 0.004, rot: [0.2, 0, 0] });
      });
      if (!whale) {
        m.ball(mouth, [0, y - 0.15, 0.64], [0.12, 0.05, 0.11], { op: 'cut', blend: 0.03 });
        bite([0, y - 0.075, 0.74], 0.125, 0.2, 9, 0.035);
      } else bite([0, y - 0.05, 0.86], 0.12, 0.22, 7, 0.06);
      fluke(m.use('tail5'), finLook, pts[5], whale ? 0.36 : 0.34, whale);
      if (words.has('spikes')) for (let i = 0; i < 5; i++) m.spike(horn, [0, y + 0.2 * g, 0.45 - i * 0.2], [0, y + 0.33 * g, 0.38 - i * 0.2], 0.026, 5, 'body');
      m.footprint = 0.55;
      break;
    }
  }
  void fin;
  decorate(m, b, { skip: ['spikes'] });
  m.motion.strike = 'bite';
}

/** Octopuses, krakens, jellyfish and everything that is mostly arms. */
export function tentacled(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, eye, mouth, tooth, horn } = looks;
  const kind = words.pick('tentacled', 'octopus');
  const floats = words.has('floating', 'flying');
  const soft: Look = { ...skin, tex: words.has('stone') ? 'stone' : words.has('scales') ? 'scales' : 'slime', rough: words.has('stone') ? 0.9 : 0.3 };
  const ringTeeth = (at: V3, r: number, n: number, tilt = 0) => m.within(at, [tilt, 0, 0], 1, () => {
    m.ball(mouth, [0, 0, 0.02], [r, r, r * 0.4], { layer: 'gum' });
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; m.spike(tooth, [Math.sin(a) * r, Math.cos(a) * r, r * 0.25], [Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5, r * 0.62], r * 0.13, 5); }
  });
  const suckers = (pts: V3[], r: number[], names: string[], up: V3) => {
    for (let i = 0; i < pts.length - 1; i++) for (const t of b.fine ? [0.15, 0.4, 0.65, 0.9] : [0.25, 0.7]) {
      const p = lerp(pts[i], pts[i + 1], t);
      const R = r[i] + (r[i + 1] - r[i]) * t;
      m.ball({ ...belly, tex: 'none', rough: 0.35 }, add(p, up, R * 0.85), R * 0.42, { bone: names[Math.min(names.length - 1, i + 1)], layer: 'cups', blend: 0.004 });
    }
  };
  if (kind === 'jellyfish') {
    m.motion.gait = 'float';
    m.motion.hover = 0.1;
    m.bone('body', [0, 0.72, 0], 'root');
    m.solid({ ...skin, tex: 'none', rough: 0.12, glow: words.has('glow') ? 0.35 : 0.05 }, sheet((u, v) => { const a = u * Math.PI * 2; const c = v * 1.75; const w = 0.36 * Math.sin(c) * (1 + 0.05 * Math.sin(a * 8) * v); return [Math.sin(a) * w, 0.68 + 0.3 * Math.cos(c), Math.cos(a) * w]; }, 32, 9, 0.014));
    m.solid({ ...looks.glow, glow: words.has('glow') ? 0.8 : 0.2 }, shift(orb([0.14, 0.11, 0.14], 8, 14), [0, 0.76, 0]));
    m.area('body', [0, 0.72, 0], 0.3);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const inner = i % 3 === 0;
      const R = inner ? 0.12 : 0.3;
      const l = inner ? 0.42 : 0.56 + (i % 2) * 0.08;
      const pts: V3[] = [0, 1, 2, 3].map((k) => [Math.sin(a + k * 0.14) * R * (1 + k * 0.05), 0.66 - (k / 3) * l, Math.cos(a + k * 0.14) * R * (1 + k * 0.05)]);
      chain(m, inner ? { ...belly, tex: 'none', glow: 0.25 } : { ...skin, tex: 'none', glow: words.has('glow') ? 0.4 : 0, rough: 0.2 }, { name: `t${i}`, parent: 'body', pts, r: inner ? [0.05, 0.045, 0.035, 0.012] : [0.016, 0.012, 0.009, 0.005], kind: 'hair', amp: 0.16, phase: i * 0.13, layer: `t${i % 2}` });
    }
    m.footprint = 0.34;
    m.motion.strike = 'lash';
    decorate(m, b);
    return;
  }
  if (kind === 'roper' || kind === 'otyugh' || kind === 'grick') {
    m.bone('body', [0, 0, 0], 'root');
    if (kind === 'roper') {
      const pts: V3[] = [[0, 0.02, 0], [0, 0.3, 0], [0.01, 0.62, 0.01], [0, 0.95, 0]];
      const n = chain(m, soft, { name: 'coil', parent: 'body', pts, r: [0.27, 0.22, 0.15, 0.03], kind: 'body', amp: 0.02 });
      m.area(n[2], pts[1], 0.22).area(n[2], [0, 0.45, 0], 0.18);
      m.use(n[2]);
      m.ball(looks.dark, [0, 0.58, 0.15], 0.062, { layer: 'socket' });
      m.eye(eye, [0, 0.58, 0.175], 0.058);
      m.box(mouth, [0, 0.36, 0.2], [0.26, 0.09, 0.14], 0.04, { op: 'cut', blend: 0.03 });
      for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.035; const z = 0.215 - x * x * 1.5; m.spike(tooth, [x, 0.41, z], [x, 0.355, z + 0.015], 0.014, 5); m.spike(tooth, [x + 0.017, 0.31, z], [x + 0.017, 0.36, z + 0.015], 0.013, 5); }
      for (let i = 0; i < 6; i++) {
        const a = 0.65 + (i / 5) * (Math.PI * 2 - 1.3);
        const h = 0.42 + (i % 2) * 0.14;
        const o = (r: number, y: number, w = 0): V3 => [Math.sin(a + w) * r, y, Math.cos(a + w) * r];
        chain(m, soft, { name: `arm${i}-`, parent: n[2], pts: [o(0.15, h), o(0.42, h + 0.12), o(0.68, h - 0.05, 0.12), o(0.86, 0.12, 0.25)], r: [0.042, 0.032, 0.025, 0.01], kind: 'arm', amp: 0.16, phase: i * 0.21, layer: `t${i % 2}` });
      }
      m.motion.gait = 'slither';
    } else if (kind === 'grick') {
      const pts: V3[] = [[0.05, 0.1, -0.85], [-0.15, 0.1, -0.5], [0.1, 0.12, -0.15], [0, 0.3, 0.08], [0, 0.6, 0.12], [0, 0.78, 0.26]];
      const r = [0.03, 0.1, 0.14, 0.145, 0.125, 0.11];
      const n = chain(m, soft, { name: 'coil', parent: 'body', pts, r, kind: 'body', amp: 0.05, belly });
      pts.slice(1, 5).forEach((p, i) => m.area(n[i + 1], p, r[i + 1]));
      m.bone('head', [0, 0.8, 0.3], n[5]);
      m.motion.heads.push('head');
      m.cone(horn, [0, 0.8, 0.34], [0, 0.7, 0.52], 0.06, 0.012, 0.01, { layer: 'beak' });
      pair((k) => m.eye(eye, [k * 0.07, 0.87, 0.32], 0.026, [k, 0.2, 0.8]));
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; const o = (q: number, z: number): V3 => [Math.sin(a) * q, 0.78 + Math.cos(a) * q, z]; const p = [o(0.07, 0.32), o(0.26, 0.5), o(0.32, 0.75), o(0.22, 0.95)]; const t = chain(m, soft, { name: `arm${i}-`, parent: 'head', pts: p, r: [0.052, 0.042, 0.03, 0.01], kind: 'arm', amp: 0.16, phase: i * 0.25, layer: `t${i % 2}` }); suckers(p, [0.052, 0.042, 0.03, 0.01], t, [-Math.sin(a), -Math.cos(a), 0]); }
      m.motion.gait = 'slither';
    } else {
      m.bone('chest', [0, 0.45, 0], 'body');
      m.ball(soft, [0, 0.45, -0.02], [0.4, 0.32, 0.38]);
      m.area('chest', [0, 0.45, -0.02], [0.4, 0.32, 0.38]);
      m.ball(mouth, [0, 0.38, 0.36], [0.27, 0.12, 0.2], { op: 'cut', blend: 0.04 });
      m.ball({ color: '#200c0e', rough: 0.4 }, [0, 0.38, 0.2], [0.25, 0.12, 0.12], { layer: 'gum' });
      for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.055; const z = 0.36 - x * x * 1.1; m.spike(tooth, [x, 0.48, z], [x, 0.39, z + 0.02], 0.02, 5); m.spike(tooth, [x + 0.02, 0.29, z], [x + 0.02, 0.37, z + 0.02], 0.02, 5); }
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI; const n = `leg${i}`; m.bone(`${n}a`, [Math.sin(a) * 0.24, 0.3, Math.cos(a) * 0.24], 'body'); m.limb(soft, [Math.sin(a) * 0.24, 0.32, Math.cos(a) * 0.24], [Math.sin(a) * 0.32, 0.05, Math.cos(a) * 0.32], 0.14, 0.12, { blend: 0.05 }); for (const t of [-0.4, 0, 0.4]) m.ball(looks.claw, [Math.sin(a + t) * 0.43, 0.035, Math.cos(a + t) * 0.43], [0.04, 0.035, 0.04], { layer: 'nails' }); m.motion.legs.push({ bones: [`${n}a`, `${n}a`], phase: i / 3 }); }
      const stalk = chain(m, soft, { name: 'stalk', parent: 'chest', pts: [[0, 0.68, 0.08], [0, 0.86, 0.12], [0, 0.98, 0.2]], r: [0.07, 0.045, 0.06], kind: 'neck', amp: 0.12 });
      m.use(stalk[2]);
      for (const x of [-0.055, 0, 0.055]) m.eye(eye, [x, 1.0 + (x ? 0 : 0.03), 0.25], 0.033, [x * 5, 0.1, 1]);
      pair((k) => { const p: V3[] = [[k * 0.34, 0.52, 0.05], [k * 0.62, 0.72, 0.15], [k * 0.78, 0.6, 0.42], [k * 0.7, 0.5, 0.68]]; const t = chain(m, soft, { name: `arm${k}-`, parent: 'chest', pts: p, r: [0.08, 0.062, 0.05, 0.06], kind: 'arm', amp: 0.14, phase: k > 0 ? 0 : 0.5 }); m.use(t[3]).ball(soft, add(p[3], [0, 0, 0.06]), [0.09, 0.035, 0.14]); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.spike(horn, add(p[3], [Math.sin(a) * 0.07, 0.01, 0.06 + Math.cos(a) * 0.11]), add(p[3], [Math.sin(a) * 0.14, 0.03, 0.06 + Math.cos(a) * 0.2]), 0.016, 5); } });
    }
    m.motion.strike = 'lash';
    m.footprint = 0.42;
    decorate(m, b, { skip: ['shell'] });
    return;
  }
  // Octopus, squid and kraken: a mantle, two eyes and eight or ten arms.
  const kraken = kind === 'kraken';
  const squid = kind === 'squid';
  const n = squid ? 10 : 8;
  const lift = floats ? 0.12 : 0;
  const cy = 0.42 + lift;
  m.bone('body', [0, cy, 0], 'root');
  m.bone('head', [0, cy + 0.12, 0], 'body');
  m.motion.heads.push('head');
  const lean = squid || kraken ? -0.25 : -0.5;
  m.ball(soft, [0, cy + 0.02, 0.02], [0.21, 0.17, 0.2]);
  if (squid || kraken) {
    m.tube(soft, [[0, cy + 0.06, 0], [0, cy + 0.26, -0.06], [0, cy + 0.44, -0.12], [0, cy + 0.6, -0.17]], [0.18, 0.19, 0.14, 0.03], undefined, { blend: 0.08 });
    pair((k) => m.solid({ ...belly, tex: 'none', rough: 0.35 }, sheet((u, v) => [k * (0.08 + v * 0.24 * Math.sin(Math.PI * (0.1 + u * 0.8))), cy + 0.56 - u * 0.24 - v * 0.04, -0.15 + u * 0.05 - v * 0.02], 7, 4, 0.018)));
    m.area('head', [0, cy + 0.26, -0.06], [0.19, 0.22, 0.19]);
  } else {
    m.ball(soft, [0, cy + 0.26, -0.13], [0.22, 0.26, 0.25], { blend: 0.12, rot: [lean, 0, 0] });
    m.area('head', [0, cy + 0.26, -0.13], [0.22, 0.26, 0.25]);
  }
  pair((k) => {
    m.ball(soft, [k * 0.13, cy + 0.12, 0.13], 0.085, { blend: 0.05 });
    m.ball(looks.dark, [k * 0.155, cy + 0.12, 0.175], 0.05, { layer: 'socket' });
    m.eye(eye, [k * 0.16, cy + 0.12, 0.185], 0.048, [k * 0.6, 0.05, 1], 'flat');
    if (words.has('eyes:many')) for (const [x, y, z] of [[0.09, 0.24, 0.12], [0.16, 0.26, 0.05], [0.06, 0.33, 0.08]]) m.eye(eye, [k * x, cy + y, z], 0.026, [k * x * 3, 0.3, 1]);
  });
  if (words.has('big-mouth')) { m.use('head'); ringTeeth([0, cy - 0.02, 0.2], 0.1, 10); }
  if (words.has('crown')) m.within([0, cy + 0.5, -0.1], [-0.2, 0, 0], 0.17, () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.spike({ color: '#d9b04a', metal: 1, rough: 0.25 }, [Math.sin(a), 0, Math.cos(a)], [Math.sin(a) * 1.25, 1.2, Math.cos(a) * 1.25], 0.3, 4, 'head'); } m.torus({ color: '#d9b04a', metal: 1, rough: 0.25 }, [0, 0, 0], 1, 0.14, { bone: 'head', layer: 'gold' }); });
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const o = (r: number, y: number, w = 0): V3 => [Math.sin(a + w) * r, y, Math.cos(a + w) * r];
    const raised = kraken ? i % 2 === 0 : (i === 0 || i === n - 1) && !floats;
    const spin = i % 2 ? 0.35 : -0.35;
    const pts: V3[] = floats ? [o(0.12, cy - 0.06), o(0.2, cy - 0.22), o(0.22, cy - 0.38, spin * 0.5), o(0.3, cy - 0.5, spin)] : raised ? [o(0.14, cy - 0.06), o(0.36, 0.3), o(0.52, 0.52, spin * 0.3), o(0.5, 0.8, spin * 0.7), o(0.36, 0.9, spin)] : [o(0.14, cy - 0.06), o(0.32, 0.2), o(0.5, 0.055, spin * 0.3), o(0.72, 0.05, spin * 0.7), o(0.86, 0.1, spin * 1.15)];
    const r = floats ? [0.06, 0.045, 0.03, 0.008] : [0.09, 0.072, 0.055, 0.036, 0.01].map((v) => v * (words.has('heavy') || kraken ? 1.15 : 1));
    const names = chain(m, soft, { name: `arm${i}-`, parent: 'body', pts, r, kind: 'arm', amp: floats ? 0.16 : raised ? 0.14 : 0.05, phase: i * 0.17, blend: 0.05 });
    if (raised) suckers(pts, r, names, [-Math.sin(a), 0, -Math.cos(a)]);
  }
  if (words.has('webbed')) m.solid({ ...belly, tex: 'none', rough: 0.3 }, sheet((u, v) => { const a = u * Math.PI * 2; const w = 0.12 + v * (0.33 - 0.09 * Math.abs(Math.cos(a * 4))); return [Math.sin(a) * w, cy - 0.02 - v * 0.32, Math.cos(a) * w]; }, 40, 4, 0.012), 'body');
  if (floats) {
    m.motion.gait = 'float';
    m.motion.hover = 0.08;
  } else m.motion.gait = 'slither';
  m.motion.strike = 'lash';
  m.footprint = floats ? 0.3 : 0.62;
  decorate(m, b);
}
