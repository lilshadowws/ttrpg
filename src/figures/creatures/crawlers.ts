import type { Look, V3 } from '../sculpt';
import { sheet } from '../sculpt';
import { decorate } from './decorate';
import { head } from './heads';
import { chain, leg, pincer, tail, wingKind, wings } from './limbs';
import { add, flat, lerp, type Model, pair } from './model';
import { type Brief, darker, lighter } from './words';

/** Snakes, nagas and merfolk. Height 1 is the top of the raised head, or of the person on it. */
export function serpent(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly } = looks;
  const person = words.has('torso:human');
  const fish = words.has('tail:fish');
  const g = words.has('heavy') ? 1.25 : words.has('slim') ? 0.85 : 1;
  const r = (person ? 0.088 : 0.078) * g;
  const flying = words.has('flying');
  const legs = words.has('claws') && !person;
  // From the raised neck down into one and a half coils.
  const top: V3 = person ? [0, 0.5, 0.06] : [0, 0.84, 0.16];
  const pts: V3[] = person ? [top, [0, 0.3, 0.0], [0.02, 0.12, 0.02]] : [top, [0, 0.62, 0.05], [0, 0.36, 0.0], [0.04, 0.15, 0.1]];
  const rr: number[] = person ? [0.082, 0.1 * g, r * 1.1] : [r * 0.72, r * 0.95, r * 1.05, r * 1.1];
  const turns = words.has('coiled') || !fish ? 1.35 : 0.8;
  const steps = Math.round(turns * 7);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = 0.7 + t * turns * Math.PI * 2;
    const R = 0.2 + 0.19 * t;
    pts.push([Math.sin(a) * R, r * (1.15 - t * 0.5) + (i < 2 ? 0.02 : 0), Math.cos(a) * R - 0.02]);
    rr.push(r * (1.12 - t * t * (fish ? 0.6 : 0.88)));
  }
  m.bone('body', [0, r, 0], 'root');
  // Joints run from the ground up, so the raised part sways over the coils.
  const rise = person ? 3 : 4;
  const up = pts.slice(0, rise).reverse();
  let parent = 'body';
  const names: string[] = [];
  up.forEach((p, i) => {
    parent = m.bone(i === up.length - 1 ? 'chest' : `rise${i}`, p, parent);
    names.push(parent);
  });
  m.motion.chains.push({ bones: names.slice(0, -1), kind: 'body', amp: 0.05, speed: 1, phase: 0 });
  const coil: string[] = [];
  parent = 'body';
  for (let i = rise; i < pts.length; i++) {
    parent = i % 2 === (rise % 2) ? m.bone(`coil${i}`, pts[i], parent) : parent;
    coil.push(parent);
  }
  m.motion.chains.push({ bones: [...new Set(coil)].slice(3), kind: 'tail', amp: 0.035, speed: 1.2, phase: 0.3 });
  m.tube(skin, pts, rr, [...names.slice().reverse(), ...coil], { blend: 0 });
  m.tube({ ...belly }, pts.map((p, i) => add(p, i < rise ? [0, 0, rr[i] * 0.8] : [0, -rr[i] * 0.8, 0])), rr.map((v) => v * 0.7), undefined, { op: 'paint', blend: 0.015 });
  pts.forEach((p, i) => {
    if (i > rise) m.area(coil[i - rise], p, rr[i]);
  });
  m.area(names[0], pts[rise - 1], rr[rise - 1]);
  const end = pts[pts.length - 1];
  const last = coil[coil.length - 1];
  if (fish) {
    const dir = flat(add(end, pts[pts.length - 2], -1));
    m.use(last).within(end, [-0.5, Math.atan2(-dir[0], -dir[2]), 0], 1, () => {
      for (const k of [1, -1]) m.solid({ ...belly, tex: 'none', color: lighter(looks.accent.color, 0.1) }, sheet((u, v) => [k * u * 0.17, 0.0 + u * 0.02, -(0.3 * u + v * (0.24 - 0.12 * u)) * 0.8], 5, 5, 0.012));
    });
    if (!person) pair((k) => m.use('chest').solid({ ...belly, tex: 'none' }, sheet((u, v) => [k * (0.04 + u * 0.16), 0.66 + v * 0.12 - u * 0.1, 0.02 - u * 0.12], 4, 4, 0.012)));
  }
  if (person) {
    m.grafts.push({ part: 'torso', bone: 'chest', at: [0, 0.53, 0.05], tall: 1.0 });
    m.motion.strike = 'swing';
  } else {
    if (words.has('fangs') && !words.has('feathers') && !words.any('horns')) {
      // The spread hood of a cobra.
      for (const k of [1, -1]) m.ball(skin, [k * 0.055, 0.74, 0.11], [0.07, 0.12, 0.035], { bone: 'chest', blend: 0.05, rot: [-0.25, 0, 0] });
      m.ball(belly, [0, 0.72, 0.16], [0.075, 0.13, 0.04], { bone: 'chest', op: 'paint', blend: 0.02 });
    }
    const kind = words.pick('head', 'snake');
    head(m, b, kind, add(top, [0, 0.055, 0.05]), kind === 'human' ? 0.085 : 0.1 * Math.sqrt(g), { parent: 'chest', pitch: 0.12 });
    m.motion.strike = 'bite';
  }
  if (legs) for (let i = 0; i < 6; i++) pair((k, s) => {
    const p = pts[rise + 1 + i];
    const o = flat([p[0], 0, p[2]]);
    const q = add(p, [o[0] * k * 0.12, 0.03, o[2] * k * 0.12]);
    m.use(coil[1 + i]);
    m.limb(skin, p, q, 0.032, 0.022, { layer: `legs${s}` });
    m.limb(skin, q, [q[0] + o[0] * k * 0.03, 0.015, q[2] + o[2] * k * 0.03], 0.022, 0.014, { layer: `legs${s}` });
    m.spike(looks.claw, [q[0] + o[0] * k * 0.03, 0.02, q[2] + o[2] * k * 0.03], [q[0] + o[0] * k * 0.075, 0.0, q[2] + o[2] * k * 0.075], 0.012);
  });
  const w = wingKind(b);
  if (w) wings(m, b, w, { parent: names[1], at: [0, 0.6, 0.02], size: 0.62, lift: 0.4 });
  if (words.has('flippers')) pair((k) => m.use(names[1]).solid({ ...belly, tex: 'none' }, sheet((u, v) => [k * (0.05 + v * 0.26), 0.46 - v * 0.14 - u * 0.09, 0.03 - v * 0.1 - u * 0.12 * (1 - v * 0.6)], 4, 6, 0.018)));
  const spine = pts.slice(1, 4).map((p, i) => add(p, [0, 0, -rr[i + 1] * 0.9]));
  decorate(m, b, { spine: words.has('spikes') ? spine : undefined });
  m.motion.gait = flying ? 'float' : 'slither';
  if (flying) m.motion.hover = 0.12;
  m.footprint = 0.45;
}

/** Great worms that burst out of the ground. */
export function worm(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, horn } = looks;
  if (words.has('insect:centipede')) return insect(m, b);
  const pts: V3[] = [[0, -0.12, -0.16], [0, 0.18, -0.2], [0, 0.46, -0.16], [0, 0.7, -0.03], [0, 0.82, 0.16], [0, 0.82, 0.32]];
  const rr = [0.2, 0.185, 0.17, 0.155, 0.14, 0.135];
  m.bone('body', [0, 0, -0.18], 'root');
  const names = chain(m, skin, { name: 'coil', parent: 'body', pts, r: rr, kind: 'body', amp: 0.07, speed: 0.9 });
  // Rings.
  for (let i = 0; i < 13; i++) {
    const q = (i / 13) * 4.6 + 0.3;
    const k = Math.min(4, Math.floor(q));
    const p = lerp(pts[k], pts[k + 1], q - k);
    const d = flat(add(pts[k + 1], pts[k], -1));
    const R = rr[k] + (rr[k + 1] - rr[k]) * (q - k);
    m.torus(words.has('plates') ? { ...belly, tex: 'stone', rough: 0.6 } : { ...skin, color: darker(skin.color, 0.14) }, p, R * 0.95, words.has('plates') ? 0.034 : 0.022, { bone: names[k + 1], blend: 0.012, rot: [Math.atan2(d[2], d[1]), 0, 0] });
  }
  m.tube({ ...belly, tex: 'leather' }, pts.map((p, i) => add(p, [0, i > 3 ? -rr[i] * 0.8 : 0, i > 3 ? 0 : rr[i] * 0.85])), rr.map((r) => r * 0.55), undefined, { op: 'paint', blend: 0.03 });
  pts.slice(1, 5).forEach((p, i) => m.area(names[i + 1], p, rr[i + 1]));
  head(m, b, 'lamprey', [0, 0.82, 0.36], 0.15, { parent: names[5], extras: false });
  if (words.has('tentacles')) for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const c: V3 = [Math.sin(a) * 0.13, 0.82 + Math.cos(a) * 0.13, 0.4];
    chain(m, skin, { name: `feeler${i}`, parent: 'head', pts: [c, add(c, [Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.14]), add(c, [Math.sin(a) * 0.1, Math.cos(a) * 0.1 - 0.05, 0.34])], r: [0.035, 0.024, 0.008], kind: 'arm', amp: 0.2, phase: i * 0.21, layer: `f${i % 2}` });
  }
  // Broken ground around the hole.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + b.random() * 0.2;
    const R = 0.27 + b.random() * 0.08;
    const s = 0.05 + b.random() * 0.06;
    m.box({ color: words.has('dust') ? '#a48c62' : '#5c4c3c', tex: 'stone', rough: 0.95 }, [Math.sin(a) * R, s * 0.3, Math.cos(a) * R - 0.18], [s * 1.5, s * 1.1, s * 1.3], 0.012, { bone: 'root', layer: 'rubble', rot: [b.random(), b.random() * 3, b.random()] });
  }
  if (words.has('tail:stinger')) {
    const c: V3[] = [[0.22, -0.03, -0.5], [0.3, 0.2, -0.58], [0.34, 0.42, -0.48], [0.32, 0.52, -0.33]];
    chain(m, skin, { name: 'sting', parent: 'body', pts: c, r: [0.1, 0.085, 0.065, 0.045], kind: 'stinger', amp: 0.1, layer: 'sting' });
    m.sweep(horn, [c[3], [0.32, 0.53, -0.24], [0.31, 0.44, -0.16]], [0.035, 0.025, 0.003]);
  }
  decorate(m, b, { spine: undefined, skip: ['plates'] });
  m.motion.gait = 'slither';
  m.footprint = 0.4;
}

/** Legs of insects, spiders and crabs: up, out and down to a point. */
function jointed(m: Model, b: Brief, o: { side: 1 | -1; i: number; from: V3; reach: number; ahead: number; up: number; r: number; phase: number; look?: Look; front?: boolean }) {
  const { side: k, from } = o;
  const s = k > 0 ? 'L' : 'R';
  const knee: V3 = [from[0] + k * o.reach * 0.42, from[1] + o.up, from[2] + o.ahead * 0.45];
  const shin: V3 = [from[0] + k * o.reach * 0.82, Math.max(0.1, from[1] * 0.45), from[2] + o.ahead * 0.85];
  const tip: V3 = [from[0] + k * o.reach, 0.005, from[2] + o.ahead];
  leg(m, b, { name: `walk${o.i}-.${s}`, parent: 'body', pts: [from, knee, shin, tip], r: [o.r * 1.15, o.r, o.r * 0.72, o.r * 0.22], foot: 'point', size: 0, phase: o.phase, out: k, look: o.look, layer: `legs${o.i % 2}`, front: o.front });
  m.ball(o.look ?? b.looks.skin, knee, o.r * 1.18, { bone: `walk${o.i}-1.${s}`, layer: `legs${o.i % 2}` });
}

export function spider(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, horn, eye } = looks;
  const scorpion = words.has('spider:scorpion');
  const person = words.has('torso:human');
  // Height 1 is the top of the knees or the back; a drider's is the head of the person.
  const S = person ? 0.55 : scorpion ? 0.8 : 1;
  m.within([0, 0, person ? -0.1 : 0], [0, 0, 0], S, () => {
    m.bone('body', [0, 0.45, 0], 'root');
    m.bone('chest', [0, 0.45, 0.1], 'body');
    m.ball(skin, [0, 0.45, 0.18], [0.24, 0.18, 0.28], { bone: 'body' });
    m.area('body', [0, 0.45, 0.18], [0.24, 0.18, 0.28]);
    const fur = words.has('fur');
    if (scorpion) {
      const shell: Look = { ...skin, tex: 'none', rough: 0.3 };
      for (let i = 0; i < 6; i++) m.ball(shell, [0, 0.42 - i * 0.012, 0.08 - i * 0.13], [0.27 - Math.abs(i - 2) * 0.02, 0.15, 0.1], { bone: 'body', layer: `seg${i % 2}`, blend: 0.01 });
      m.area('body', [0, 0.42, -0.25], [0.26, 0.15, 0.4]);
      const pts: V3[] = [[0, 0.42, -0.68], [0, 0.55, -1.0], [0, 0.95, -1.2], [0, 1.35, -1.05], [0, 1.55, -0.7], [0, 1.5, -0.42]];
      const names = chain(m, shell, { name: 'tail', parent: 'body', pts, r: [0.13, 0.115, 0.1, 0.09, 0.08, 0.07], kind: 'stinger', amp: 0.05 });
      for (let i = 0; i < 5; i++) for (const t of [0.25, 0.75]) m.ball(shell, lerp(pts[i], pts[i + 1], t), 0.128 - i * 0.012, { bone: names[i + 1], blend: 0.012 });
      m.use(names[5]).ball(shell, [0, 1.48, -0.38], [0.11, 0.11, 0.13]);
      m.sweep(horn, [[0, 1.48, -0.28], [0, 1.44, -0.12], [0, 1.24, -0.04]], [0.065, 0.045, 0.004], { sides: 6 });
      pair((k, s) => {
        const pts2: V3[] = [[k * 0.18, 0.42, 0.38], [k * 0.52, 0.5, 0.62], [k * 0.42, 0.42, 0.98]];
        const names2 = pts2.map((p, i) => m.bone(`arm${i}.${s}`, p, i ? `arm${i - 1}.${s}` : 'body'));
        m.limb(shell, pts2[0], pts2[1], 0.065, 0.07, { bone: names2[0], layer: 'arms' });
        m.limb(shell, pts2[1], pts2[2], 0.07, 0.08, { bone: names2[1], layer: 'arms' });
        pincer(m, shell, pts2[2], [-k * 0.12, -0.05, 1], 0.36, names2[2], k);
        m.motion.arms.push({ bones: names2, side: k });
      });
      m.motion.strike = 'sting';
    } else {
      m.bone('abdomen', [0, 0.47, -0.06], 'body');
      m.ball(skin, [0, 0.58, -0.42], [0.34, 0.31, 0.42], { bone: 'abdomen', blend: 0.03 });
      m.ball(belly, [0, 0.8, -0.45], [0.12, 0.16, 0.26], { bone: 'abdomen', op: 'paint', blend: 0.02 });
      m.area('abdomen', [0, 0.58, -0.42], [0.34, 0.31, 0.42]);
      m.motion.chains.push({ bones: ['abdomen'], kind: 'tail', amp: 0.04, speed: 1.6, phase: 0 });
      m.cone(horn, [0, 0.5, -0.8], [0, 0.44, -0.9], 0.05, 0.015, 0.01, { bone: 'abdomen' });
      m.use('body');
    }
    m.bone('head', [0, 0.44, 0.42], 'body');
    if (!person) {
      m.motion.heads.push('head');
      if (!scorpion) m.ball(skin, [0, 0.44, 0.46], [0.16, 0.15, 0.14], { blend: 0.05 });
      const at = scorpion ? 0.44 : 0.58;
      for (const [x, y, r] of [[0.05, 0.5, 0.042], [0.12, 0.5, 0.03], [0.045, 0.58, 0.028], [0.11, 0.57, 0.024]] as const) pair((k) => m.eye({ ...eye, glow: Math.max(eye.glow ?? 0, words.has('shadow') ? 1 : 0) }, [k * x, y, at - x * 0.35], r, [k * x * 2, 0.1, 1], 'none'));
      if (!scorpion) pair((k, s) => {
        const fang = `fang.${s}`;
        m.bone(fang, [k * 0.06, 0.38, 0.55], 'head');
        m.limb(skin, [k * 0.06, 0.4, 0.54], [k * 0.07, 0.3, 0.64], 0.055, 0.045, { layer: 'fangs' });
        m.sweep({ color: '#1c1210', rough: 0.2 }, [[k * 0.07, 0.29, 0.66], [k * 0.07, 0.2, 0.7], [k * 0.045, 0.12, 0.64]], [0.03, 0.022, 0.003]);
        m.motion.arms.push({ bones: [fang], side: k });
        m.use('head');
        // Feelers.
        m.tube(skin, [[k * 0.13, 0.4, 0.5], [k * 0.2, 0.48, 0.68], [k * 0.17, 0.26, 0.82]], [0.032, 0.028, 0.022], undefined, { layer: 'feelers', bone: 'head' });
      });
      if (words.has('crown')) m.within([0, 0.6, 0.42], [-0.2, 0, 0], 0.13, () => { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; m.spike({ color: '#d9b04a', metal: 1, rough: 0.25 }, [Math.sin(a), 0, Math.cos(a)], [Math.sin(a) * 1.3, 1.5, Math.cos(a) * 1.3], 0.25, 4, 'head'); } });
    }
    for (let i = 0; i < 4; i++) pair((k) => {
      const t = i / 3;
      jointed(m, b, { side: k, i, from: [k * 0.17, 0.44, 0.32 - t * 0.32], reach: scorpion ? 0.62 : 0.86, ahead: (scorpion ? 0.35 : 0.78) - t * (scorpion ? 0.9 : 1.6), up: scorpion ? 0.18 : i === 0 || i === 3 ? 0.48 : 0.42, r: scorpion ? 0.045 : 0.052, phase: (i * 0.25 + (k > 0 ? 0 : 0.5)) % 1, front: i === 0 });
    });
    if (fur) for (const a of m.skinAreas.slice()) for (let i = 0; i < (b.fine ? 50 : 30); i++) {
      const y = b.random();
      const t = b.random() * Math.PI * 2;
      const q = Math.sqrt(1 - y * y);
      const n: V3 = [Math.sin(t) * q, y, Math.cos(t) * q];
      const inv = 1 / S;
      const c: V3 = [a.at[0] * inv + n[0] * a.r[0] * inv, a.at[1] * inv + n[1] * a.r[1] * inv, (a.at[2] - (person ? -0.1 : 0)) * inv + n[2] * a.r[2] * inv];
      m.spike({ ...skin, tex: 'hair', color: i % 3 ? darker(skin.color, 0.25) : lighter(skin.color, 0.15) }, c, add(c, flat([n[0], n[1] + 0.2, n[2] - 0.6]), 0.09), 0.009, 4, a.bone);
    }
  });
  if (person) {
    m.grafts.push({ part: 'torso', bone: 'chest', at: [0, 0.36, 0.14], tall: 1.12 });
    m.motion.strike = 'swing';
  }
  decorate(m, b, { skip: ['plates', 'shell', 'crown'] });
  m.motion.gait = 'scuttle';
  m.footprint = scorpion ? 0.6 : 0.7 * S;
}

export function crab(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, horn, eye } = looks;
  const lobster = words.has('crab:lobster');
  const shell: Look = { ...skin, tex: words.has('plates', 'cracks') ? 'stone' : 'none', rough: words.has('plates') ? 0.75 : 0.32 };
  m.bone('body', [0, 0.52, 0], 'root');
  m.bone('chest', [0, 0.52, 0], 'body');
  if (lobster) {
    // Tall front, fan tail behind.
    m.limb(shell, [0, 0.5, -0.2], [0, 0.72, 0.22], 0.2, 0.22, { bone: 'chest' });
    m.area('chest', [0, 0.62, 0], [0.22, 0.24, 0.35]);
    const pts: V3[] = [[0, 0.5, -0.25], [0, 0.44, -0.5], [0, 0.32, -0.74], [0, 0.16, -0.92]];
    const names = chain(m, shell, { name: 'tail', parent: 'body', pts, r: [0.2, 0.17, 0.14, 0.1], kind: 'tail', amp: 0.05 });
    for (let i = 0; i < 6; i++) { const q = (i / 6) * 2.99; const k = Math.floor(q); m.ball({ ...shell, color: darker(skin.color, 0.12) }, add(lerp(pts[k], pts[k + 1], q - k), [0, 0.03, 0]), [0.2 - i * 0.017, 0.15 - i * 0.012, 0.075], { bone: names[k + 1], layer: 'plates', rot: [-0.3, 0, 0] }); }
    for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) m.sweep(shell, [pts[3], add(pts[3], [Math.sin(a) * 0.12, -0.05, -Math.cos(a) * 0.12]), add(pts[3], [Math.sin(a) * 0.26, -0.1, -Math.cos(a) * 0.24])], [0.04, 0.075, 0.03], { flat: 0.3, sides: 6 }, names[3]);
  } else {
    m.ball(shell, [0, 0.54, 0], [0.62, 0.27, 0.44], { bone: 'chest' });
    m.ball({ ...belly, tex: 'none' }, [0, 0.36, 0], [0.6, 0.12, 0.42], { bone: 'chest', op: 'paint', blend: 0.06 });
    m.area('chest', [0, 0.54, 0], [0.6, 0.27, 0.43]);
    pair((k) => { for (let i = 0; i < 4; i++) m.spike(shell, [k * (0.36 + i * 0.075), 0.56, 0.36 - i * 0.1], [k * (0.42 + i * 0.09), 0.58, 0.47 - i * 0.09], 0.04, 5, 'chest'); });
  }
  const hz = lobster ? 0.42 : 0.4;
  const hy = lobster ? 0.76 : 0.6;
  m.bone('head', [0, hy, hz], 'chest');
  m.motion.heads.push('head');
  if (lobster) m.ball(shell, [0, hy, hz - 0.02], [0.14, 0.12, 0.14], { bone: 'head' });
  pair((k) => {
    const e: V3 = [k * 0.12, hy + 0.17, hz + 0.04];
    m.limb(shell, [k * 0.1, hy, hz - 0.02], e, 0.028, 0.026, { bone: 'head', layer: 'stalks' });
    m.eye(eye, add(e, [0, 0.03, 0]), 0.05, [k * 0.3, 0, 1]);
    m.sweep(horn, [[k * 0.05, hy, hz + 0.04], [k * 0.2, hy + 0.25, hz + 0.3], [k * 0.4, hy + 0.2, hz + 0.62]], [0.014, 0.01, 0.003], { sides: 4 }, 'head');
  });
  if (words.has('tentacles:face')) for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.06;
    chain(m, { ...belly, tex: 'slime', rough: 0.2 }, { name: `feel${i}`, parent: 'head', pts: [[x, hy - 0.06, hz + 0.08], [x * 1.6, hy - 0.2, hz + 0.16], [x * 2, hy - 0.36, hz + 0.1]], r: [0.03, 0.022, 0.006], kind: 'hair', amp: 0.2, phase: i * 0.2, layer: `t${i % 2}` });
  }
  pair((k, s) => {
    const a: V3[] = lobster ? [[k * 0.18, 0.66, 0.24], [k * 0.44, 0.74, 0.36], [k * 0.4, 0.72, 0.68]] : [[k * 0.42, 0.48, 0.26], [k * 0.72, 0.6, 0.44], [k * 0.56, 0.56, 0.72]];
    const names = a.map((p, i) => m.bone(`arm${i}.${s}`, p, i ? `arm${i - 1}.${s}` : 'chest'));
    m.limb(shell, a[0], a[1], 0.075, 0.075, { bone: names[0], layer: 'arms' });
    m.limb(shell, a[1], a[2], 0.075, 0.095, { bone: names[1], layer: 'arms' });
    pincer(m, shell, a[2], [-k * 0.25, 0.05, 1], k > 0 ? 0.42 : 0.36, names[2], k);
    m.motion.arms.push({ bones: names, side: k });
    for (let i = 0; i < 3; i++) jointed(m, b, { side: k, i, from: [k * (lobster ? 0.17 : 0.4), 0.46, 0.12 - i * 0.16], reach: lobster ? 0.5 : 0.56, ahead: 0.16 - i * 0.24, up: 0.14, r: 0.05, phase: (i * 0.33 + (k > 0 ? 0 : 0.5)) % 1, look: shell });
  });
  decorate(m, b, { skip: ['plates', 'shell'] });
  m.motion.gait = 'scuttle';
  m.footprint = 0.7;
}

export function insect(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, horn } = looks;
  const kind = words.pick('insect', words.has('wings:insect') ? 'wasp' : 'beetle');
  const hard: Look = { ...skin, tex: words.has('metal') ? 'metal' : words.has('fur') ? 'fur' : words.has('scales') ? 'scales' : 'none', rough: words.has('metal') ? 0.32 : words.has('fur') ? 0.9 : 0.28, metal: words.has('metal') ? 0.85 : 0 };
  const flying = words.has('flying');
  const w = wingKind(b);
  if (kind === 'centipede') {
    const pts: V3[] = [];
    const n = 13;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      pts.push([Math.sin(t * 5.2) * 0.34 * Math.min(1, t * 3), i < 3 ? 0.78 - i * 0.24 + (i === 2 ? 0.06 : 0) : 0.17, 0.7 - t * 1.95 + (i < 2 ? -0.02 : 0)]);
    }
    m.bone('body', pts[4], 'root');
    let parent = 'body';
    const seg: string[] = [];
    for (let i = 0; i < n; i++) seg.push('');
    for (let i = 4; i >= 0; i--) seg[i] = parent = m.bone(`seg${i}`, pts[i], parent);
    parent = 'body';
    for (let i = 5; i < n; i++) seg[i] = parent = m.bone(`seg${i}`, pts[i], parent);
    m.motion.chains.push({ bones: seg.slice(5), kind: 'body', amp: 0.05, speed: 1.3, phase: 0 }, { bones: [seg[3], seg[2], seg[1]], kind: 'neck', amp: 0.05, phase: 0.2, speed: 1.2 });
    for (let i = 0; i < n - 1; i++) for (const t of [0, 0.5]) {
      const p = lerp(pts[i], pts[i + 1], t);
      const d = flat(add(pts[i], pts[i + 1], -1));
      const s = 1 - (i / n) * 0.35;
      m.ball({ ...hard, color: (i * 2 + (t ? 1 : 0)) % 2 ? skin.color : darker(skin.color, 0.16) }, p, [0.17 * s, 0.12 * s, 0.11], { bone: seg[i], layer: t ? 'a' : 'b', rot: [-Math.asin(d[1]), Math.atan2(d[0], d[2]), 0], blend: 0.01 });
      m.area(seg[i], p, [0.16 * s, 0.11 * s, 0.1]);
      if (t || i < 1) continue;
      pair((k, s2) => {
        const side = flat([d[2] * k, 0, -d[0] * k]);
        const a = add(p, side, 0.13 * s);
        const c = add(add(a, side, 0.17), [0, 0.06, 0]);
        const e: V3 = i < 3 ? add(c, [side[0] * 0.05, -0.2, 0.1]) : [c[0] + side[0] * 0.09, 0.01, c[2] + side[2] * 0.09];
        const nm = [m.bone(`w${i}0.${s2}`, a, seg[i]), m.bone(`w${i}1.${s2}`, c, `w${i}0.${s2}`)];
        m.limb({ ...looks.accent, color: words.has('frill') ? belly.color : looks.accent.color, rough: 0.35 }, a, c, 0.03, 0.026, { bone: nm[0], layer: 'walk' });
        m.limb({ ...looks.accent, rough: 0.35 }, c, e, 0.026, 0.007, { bone: nm[1], layer: 'walk' });
        m.motion.legs.push({ bones: nm, out: k, phase: (i * 0.17 + (k > 0 ? 0 : 0.5)) % 1 });
      });
    }
    head(m, b, 'insect', add(pts[0], [0, 0.04, 0.1]), 0.145, { parent: seg[0] });
    if (words.has('frill')) pair((k) => m.use(seg[1]).solid({ ...looks.accent, glow: words.has('glow') ? 0.6 : 0 }, sheet((u, v) => [k * (0.1 + v * 0.32) * Math.sin(0.4 + u * 1.9), 0.72 + (0.1 + v * 0.34) * Math.cos(0.4 + u * 1.9), 0.55 - v * 0.14], 9, 3, 0.012)));
    decorate(m, b, { skip: ['plates', 'spikes'] });
    m.motion.gait = 'scuttle';
    m.footprint = 0.6;
    return;
  }
  const mantis = kind === 'mantis';
  const beetle = kind === 'beetle' || kind === 'ant';
  // Shape of the body: abdomen, thorax, head.
  const y = mantis ? 0.5 : beetle ? 0.5 : 0.52;
  m.bone('body', [0, y, 0], 'root');
  if (beetle) {
    m.bone('chest', [0, y, 0.2], 'body');
    if (kind === 'ant') {
      m.ball(hard, [0, y + 0.06, -0.5], [0.25, 0.25, 0.36], { bone: 'body' });
      m.ball(hard, [0, y + 0.02, -0.08], [0.09, 0.09, 0.1], { bone: 'body', blend: 0.05 });
      m.ball(hard, [0, y + 0.05, 0.16], [0.16, 0.16, 0.24], { bone: 'chest', blend: 0.05 });
      m.area('body', [0, y + 0.06, -0.5], [0.25, 0.25, 0.36]);
    } else {
      m.ball({ ...belly, tex: 'none', rough: 0.4 }, [0, y - 0.05, -0.2], [0.36, 0.2, 0.56], { bone: 'body', layer: 'under' });
      // Two wing cases with a seam.
      pair((k) => m.ball(hard, [k * 0.17, y + 0.1, -0.24], [0.27, 0.3, 0.58], { bone: 'body', layer: `case${k}`, rot: [0, k * -0.05, 0] }));
      m.ball(hard, [0, y + 0.07, 0.3], [0.34, 0.25, 0.22], { bone: 'chest', layer: 'neck-shield' });
      m.area('body', [0, y + 0.1, -0.24], [0.42, 0.3, 0.56]);
      if (words.has('horns')) m.sweep(horn, [[0, y + 0.18, 0.45], [0, y + 0.38, 0.75], [0, y + 0.66, 0.86]], [0.075, 0.055, 0.008], { sides: 8 }, 'chest');
      if (words.has('glow')) pair((k) => m.ball(looks.glow, [k * 0.2, y + 0.2, 0.36], [0.07, 0.05, 0.07], { bone: 'chest', layer: 'lamps' }));
    }
    head(m, b, 'insect', [0, y - 0.02, 0.6], 0.17, { parent: 'chest', extras: words.has('antlers', 'crown') });
    if (words.has('tail')) tail(m, b, { parent: 'body', at: [0, y, -0.72], r: 0.08, long: 0.6, usual: 'thin' });
  } else {
    m.bone('chest', [0, y + 0.02, 0.1], 'body');
    m.ball(hard, [0, y + 0.02, 0.1], [0.15, 0.16, 0.22], { bone: 'chest' });
    m.area('chest', [0, y + 0.02, 0.1], [0.15, 0.16, 0.22]);
    const down = kind === 'mosquito' ? 0.12 : kind === 'wasp' ? 0.2 : mantis ? -0.02 : 0.1;
    const pts: V3[] = [[0, y, -0.1], [0, y - down * 0.2, -0.3], [0, y - down * 0.9, -0.58], [0, y - down * 1.7, -0.86]];
    const fat = kind === 'mosquito' ? 0.75 : kind === 'moth' ? 1.25 : 1;
    const names = chain(m, hard, { name: 'tail', parent: 'body', pts, r: [0.05, 0.15, 0.145, 0.035].map((r) => r * fat), kind: 'tail', amp: 0.05, layer: 'abdomen' });
    m.area(names[2], pts[1], 0.14 * fat).area(names[3], pts[2], 0.13 * fat);
    if (words.has('stripes') || kind === 'moth' || kind === 'wasp') for (let i = 0; i < 5; i++) {
      const p = lerp(pts[1], pts[3], i / 5);
      m.torus({ ...belly, tex: hard.tex }, p, 0.12 * fat * (1 - i * 0.13), 0.03, { bone: names[i < 3 ? 2 : 3], layer: 'abdomen', op: 'paint', rot: [Math.PI / 2 - down, 0, 0], blend: 0.01, scale: [1.4, 1, 1.4] });
    }
    if (words.has('tail:stinger') || kind === 'wasp') m.spike(horn, pts[3], add(pts[3], [0, -0.1, -0.14]), 0.022, 6, names[3]);
    else if (words.has('tail:spiked')) tail(m, b, { parent: names[3], at: pts[2], r: 0.09, long: 0.45, usual: 'spiked' });
    const neckTop: V3 = mantis ? [0, 0.88, 0.36] : [0, y + 0.08, 0.4];
    if (mantis) chain(m, hard, { name: 'neck', parent: 'chest', pts: [[0, y + 0.05, 0.16], [0, 0.68, 0.28], [0, 0.83, 0.32]], r: [0.11, 0.075, 0.05], kind: 'neck', amp: 0.05 });
    head(m, b, kind === 'moth' ? 'moth' : 'insect', neckTop, kind === 'moth' ? 0.14 : mantis ? 0.115 : 0.12, { parent: mantis ? 'neck2' : 'chest' });
    if (kind === 'mosquito') m.sweep(horn, [[0, y + 0.02, 0.5], [0, y - 0.12, 0.72], [0, y - 0.3, 0.88]], [0.028, 0.016, 0.004], { sides: 6 }, 'head');
    if (mantis) pair((k, s) => {
      // Folded, toothed forelegs.
      const a: V3[] = [[k * 0.08, 0.68, 0.28], [k * 0.22, 0.62, 0.5], [k * 0.2, 0.84, 0.62], [k * 0.17, 0.58, 0.74]];
      const n2 = a.slice(0, 3).map((p, i) => m.bone(`arm${i}.${s}`, p, i ? `arm${i - 1}.${s}` : 'neck1'));
      m.limb(hard, a[0], a[1], 0.034, 0.04, { bone: n2[0], layer: 'arms' });
      m.limb(hard, a[1], a[2], 0.05, 0.036, { bone: n2[1], layer: 'arms' });
      m.sweep(horn, [a[2], lerp(a[2], a[3], 0.5), a[3]], [0.034, 0.03, 0.004], { sides: 6, flat: 0.5 }, n2[2]);
      for (let i = 0; i < 4; i++) { const p = lerp(a[2], a[3], 0.2 + i * 0.18); m.spike(horn, p, add(p, [0, -0.05, -0.05]), 0.011, 4, n2[2]); }
      m.motion.arms.push({ bones: n2, side: k });
    });
  }
  const legs = words.number('legs', 6) / 2;
  const count = mantis && legs === 3 ? 2 : legs;
  if (flying && !mantis) for (let i = 0; i < 3; i++) pair((k, s) => {
    // Dangling in flight.
    const a: V3 = [k * 0.1, y - 0.08, 0.2 - i * 0.12];
    const c = add(a, [k * 0.16, 0.02, 0.06 - i * 0.09]);
    const e = add(c, [k * 0.03, -0.24, -0.04 - i * 0.05]);
    const n2 = [m.bone(`w${i}0.${s}`, a, 'chest'), m.bone(`w${i}1.${s}`, c, `w${i}0.${s}`)];
    m.limb(hard, a, c, 0.022, 0.018, { bone: n2[0], layer: 'walk' });
    m.limb(hard, c, e, 0.018, 0.006, { bone: n2[1], layer: 'walk' });
    m.motion.chains.push({ bones: n2, kind: 'hair', amp: 0.1, speed: 2, phase: i * 0.2 });
  });
  else for (let i = 0; i < count; i++) pair((k) => {
    const t = count === 1 ? 0.5 : i / (count - 1);
    jointed(m, b, { side: k, i, from: [k * (beetle ? 0.24 : 0.1), y - 0.08, (beetle ? 0.32 : 0.16) - t * 0.42], reach: beetle ? 0.5 : 0.5, ahead: 0.4 - t * 0.85, up: 0.2, r: 0.045, phase: (i * 0.5 + (k > 0 ? 0 : 0.5)) % 1, look: hard, front: i === 0 });
  });
  if (w) wings(m, b, w, { parent: 'chest', at: [0, y + (beetle ? 0.3 : 0.15), beetle ? 0.1 : 0.08], size: kind === 'moth' ? 0.95 : 0.85, lift: 0.35, rate: kind === 'moth' ? 7 : w === 'bat' ? 18 : 42 });
  decorate(m, b, { skip: ['plates', 'shell', 'crown'] });
  if (flying) {
    m.motion.gait = 'fly';
    m.motion.hover = 0.16;
  } else m.motion.gait = 'scuttle';
  m.motion.strike = kind === 'wasp' ? 'sting' : 'bite';
  m.footprint = 0.6;
}
