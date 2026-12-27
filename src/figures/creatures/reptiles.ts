import type { Look, V3 } from '../sculpt';
import { sheet } from './model';
import { headKinds } from './beasts';
import { decorate } from './decorate';
import { head } from './heads';
import { arm, chain, leg, tail, wingKind, wings } from './limbs';
import { add, lerp, type Model, pair } from './model';
import { type Brief, darker, mix } from './words';

/** Dragons, drakes, wyverns and hydras. The top of the raised head is near height 1. */
export function dragon(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, horn } = looks;
  const slim = words.has('slim');
  const young = b.hint.heightFeet < 5;
  const g = (words.has('heavy') ? 1.22 : 1) * (slim ? 0.84 : 1);
  const biped = words.has('two-legs');
  const kinds = headKinds(b, 'dragon');
  const n = kinds.length;
  const C = 0.165 * g * (n > 1 ? 1.12 : 1);
  const H = 0.135 * g;
  const y = biped ? 0.5 : 0.4;
  const hy = biped ? 0.42 : 0.37;
  const zf = 0.22;
  const zb = -0.24;
  m.bone('body', [0, hy, zb], 'root');
  m.ball(skin, [0, hy, zb], [H * 0.95, H, H * 1.25]);
  m.bone('chest', [0, (y + hy) / 2, 0], 'body');
  m.limb(skin, [0, hy, zb], [0, y, zf - 0.05], H * 0.95, C * 0.92, { blend: 0.08 });
  m.ball(skin, [0, y, zf - 0.04], [C * 0.92, C, C * 1.12], { blend: 0.08 });
  m.area('chest', [0, y, zf - 0.04], [C * 0.92, C, C * 1.12]).area('body', [0, hy, zb], [H * 0.95, H, H * 1.2]).area('chest', [0, (y + hy) / 2, -0.02], [C * 0.9, C * 0.92, 0.24]);

  // Necks rise in a curve.
  const size = (young ? 0.1 : 0.078) * (words.has('big-mouth') ? 1.2 : 1) * (n > 2 ? 0.82 : 1);
  kinds.forEach((kind, i) => {
    const s = n === 1 ? 0 : (i - (n - 1) / 2) / ((n - 1) / 2);
    const lift = n === 1 ? 0 : (1 - Math.abs(s)) * 0.12 - 0.05 + (i % 2) * 0.07;
    const long = words.has('long-neck') ? 1.12 : 1;
    const fan = n > 3 ? 0.62 : n > 2 ? 0.5 : 0.3;
    const stagger = n > 2 && i % 2 ? 0.07 : 0;
    const pts: V3[] = [
      [s * C * 0.6, y + 0.03, zf - 0.02 - Math.abs(s) * 0.04],
      [s * fan * 0.5, y + 0.15 - Math.abs(s) * 0.03, zf + 0.13 - Math.abs(s) * 0.05 + stagger],
      [s * fan * 0.86, y + 0.3 * long + lift, zf + 0.15 + stagger * 1.6],
      [s * fan, y + 0.42 * long + lift, zf + 0.24 + stagger * 2 - Math.abs(s) * 0.05],
    ];
    const r = [C * 0.72, C * 0.5, C * 0.4, C * 0.36].map((v) => v * (n > 3 ? 0.58 : n > 1 ? 0.75 : 1));
    const suffix = n > 1 ? `${i}` : '';
    chain(m, skin, { name: `neck${suffix}`, parent: 'chest', pts, r, kind: 'neck', amp: n > 1 ? 0.1 : 0.05, phase: i * 0.27, blend: n > 1 ? 0.02 : 0.06 });
    m.tube({ ...belly, tex: 'leather' }, pts.map((p, k) => add(p, [0, k < 2 ? -r[k] * 0.6 : 0, r[k] * (k < 1 ? 0.4 : 0.85)])), r.map((v) => v * 0.62), undefined, { op: 'paint', blend: 0.012 });
    const at = add(pts[3], [0, 0.03, 0.05]);
    head(m, b, kind, at, size, { pitch: 0.16, yaw: s * 0.5, suffix, parent: `neck${suffix}3` });
    // Spines down the neck.
    if (!words.has('frill') || words.has('spikes')) for (let k = 0; k < 7; k++) {
      const t = k / 7;
      const q = t * 3;
      const j = Math.min(2, Math.floor(q));
      const p = lerp(pts[j], pts[j + 1], q - j);
      const rr = r[j] + (r[j + 1] - r[j]) * (q - j);
      const root = add(p, [0, rr * (0.75 - t * 0.35), -rr * (0.35 + t * 0.5)]);
      m.spike(horn, root, add(root, [0, 0.045, -0.05]), 0.014, 5, `neck${suffix}${j + 1}`);
    }
  });
  // Belly plates.
  m.tube({ ...belly, tex: 'leather' }, [[0, hy - H * 0.95, zb], [0, (y + hy) / 2 - C, 0], [0, y - C * 0.92, zf - 0.02], [0, y - C * 0.2, zf + C]], [H * 0.55, C * 0.62, C * 0.66, C * 0.55], undefined, { op: 'paint', blend: 0.02 });

  const L = biped ? 1.35 : 1;
  pair((k, s) => {
    const h = [k * H * 0.72, hy - 0.01, zb + 0.02] as V3;
    leg(m, b, { name: `hind-.${s}`, parent: 'body', pts: [h, [k * (H + 0.07), hy * 0.62, zb + 0.13 * L], [k * (H + 0.05), hy * 0.33, zb - 0.06], [k * (H + 0.055), 0.03, zb + 0.02]], r: [0.085 * g, 0.056 * g, 0.034 * g, 0.034 * g], foot: 'claw', size: 0.068 * g, phase: k > 0 ? 0 : 0.5 });
    if (!biped) leg(m, b, { name: `fore-.${s}`, parent: 'chest', pts: [[k * C * 0.72, y - 0.02, zf], [k * (C + 0.05), y * 0.5, zf - 0.05], [k * (C + 0.04), 0.035, zf + 0.035]], r: [0.072 * g, 0.043 * g, 0.034 * g], foot: 'claw', size: 0.062 * g, phase: k > 0 ? 0.5 : 0, front: true });
  });
  const w = wingKind(b) ?? (words.has('wings:none') || (n > 1 && !words.any('wings')) ? null : 'bat');
  if (w) wings(m, b, w, { parent: 'chest', at: [0, y + C * 0.72, zf - 0.1], size: biped ? 0.78 : young ? 0.6 : 0.74, lift: 0.42, sweep: 0.3 });
  tail(m, b, { parent: 'body', at: [0, hy + 0.01, zb - H * 0.8], r: H * 0.78, long: words.has('long') ? 0.75 : 0.62, usual: 'dragon', bend: 0.45 });
  const spine: V3[] = [];
  for (let i = 0; i <= 5; i++) spine.push([0, y + C * 0.95 + (hy + H - y - C * 0.95) * (i / 5), zf - 0.08 + (zb - zf) * (i / 5)]);
  decorate(m, b, { spine: spine.map((p) => p), skip: words.has('spikes') ? [] : ['spikes'] });
  if (words.has('flying')) {
    m.motion.gait = 'fly';
    m.motion.hover = 0.12;
  }
  m.motion.strike = 'bite';
  m.footprint = 0.42;
}

export function dinosaur(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly, horn } = looks;
  const kind = words.pick('dino', 'rex');
  const heavy = words.has('heavy') ? 1.12 : 1;
  if (kind === 'triceratops' || kind === 'ankylosaurus') {
    const ank = kind === 'ankylosaurus';
    // Height 1 is the top of the back.
    const R = (ank ? 0.36 : 0.33) * heavy;
    const y = 0.64;
    m.bone('body', [0, y, -0.35], 'root');
    m.bone('chest', [0, y, 0.1], 'body');
    m.ball(skin, [0, y, -0.08], [R * (ank ? 1.45 : 1.02), R * 1.05, 0.72]);
    m.ball(skin, [0, y + 0.08, -0.35], [R * 0.95, R, 0.42], { blend: 0.15 });
    m.ball({ ...belly }, [0, y - R, 0], [R * 1.1, R * 0.45, 0.7], { op: 'paint', blend: 0.06 });
    m.area('chest', [0, y, -0.08], [R * (ank ? 1.45 : 1.02), R * 1.05, 0.7]);
    pair((k, s) => {
      const x = R * (ank ? 1.1 : 0.74);
      leg(m, b, { name: `hind-.${s}`, parent: 'body', pts: [[k * x, y - 0.05, -0.45], [k * (x + 0.05), 0.34, -0.38], [k * (x + 0.04), 0.1, -0.45]], r: [0.2, 0.13, 0.115], foot: 'stump', size: 0.17, phase: k > 0 ? 0 : 0.5 });
      leg(m, b, { name: `fore-.${s}`, parent: 'chest', pts: [[k * x, y - 0.12, 0.34], [k * (x + 0.08), 0.3, 0.3], [k * (x + 0.03), 0.09, 0.34]], r: [0.16, 0.11, 0.1], foot: 'stump', size: 0.15, phase: k > 0 ? 0.5 : 0, front: true });
    });
    chain(m, skin, { name: 'neck', parent: 'chest', pts: [[0, y, 0.45], [0, y - 0.02, 0.62], [0, y - 0.04, 0.78]], r: [0.26, 0.2, 0.17], kind: 'neck', amp: 0.04 });
    if (ank) head(m, b, 'turtle', [0, y - 0.02, 0.88], 0.17, { parent: 'neck2', extras: false });
    else {
      m.bone('head', [0, y, 0.82], 'neck2');
      m.motion.heads.push('head');
      m.ball(skin, [0, y, 0.86], [0.18, 0.18, 0.22], { layer: 'head' });
      m.limb(skin, [0, y - 0.02, 0.95], [0, y - 0.13, 1.2], 0.14, 0.07, { layer: 'head', blend: 0.08 });
      m.cone(horn, [0, y - 0.12, 1.18], [0, y - 0.24, 1.3], 0.07, 0.02, 0.01, { layer: 'beak' });
      m.solid({ ...skin, color: mix(skin.color, b.looks.accent.color, 0.3) }, sheet((u, v) => {
        const a = (u - 0.5) * 3.6;
        const r = 0.12 + v * (0.34 + 0.03 * Math.cos(u * 40));
        return [Math.sin(a) * r, y + 0.06 + Math.cos(a) * r, 0.78 - v * 0.2 + v * v * 0.05];
      }, 22, 4, 0.045));
      for (let i = 0; i < 9; i++) {
        const a = (i / 8 - 0.5) * 3.5;
        const p: V3 = [Math.sin(a) * 0.46, y + 0.06 + Math.cos(a) * 0.46, 0.62];
        m.spike(horn, p, add(p, [Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0]), 0.03, 5);
      }
      pair((k) => {
        m.sweep(horn, [[k * 0.09, y + 0.12, 0.96], [k * 0.15, y + 0.28, 1.12], [k * 0.15, y + 0.36, 1.36]], [0.05, 0.035, 0.004], { sides: 8 });
        m.eye(looks.eye, [k * 0.155, y + 0.03, 0.97], 0.028, [k, 0.1, 0.4]);
      });
      m.spike(horn, [0, y + 0.0, 1.13], [0, y + 0.13, 1.22], 0.035);
    }
    tail(m, b, { parent: 'body', at: [0, y + 0.05, -0.72], r: 0.2, long: 0.72, usual: 'lizard', bend: 0.12 });
    const spine: V3[] = Array.from({ length: 6 }, (_, i) => [0, y + R * 0.98, 0.4 - i * 0.2]);
    decorate(m, b, { spine, skip: ank ? [] : ['spikes'] });
    m.motion.strike = 'charge';
    m.footprint = 0.75;
    return;
  }
  const kaiju = kind === 'kaiju';
  const g = heavy;
  // Two strong legs; a kaiju stands upright.
  const hip: V3 = [0, kaiju ? 0.42 : 0.52, -0.08];
  const chest: V3 = kaiju ? [0, 0.62, 0.05] : [0, 0.62, 0.2];
  m.bone('body', hip, 'root');
  m.ball(skin, hip, [0.14 * g, 0.16 * g, 0.18 * g]);
  m.bone('chest', lerp(hip, chest, 0.5), 'body');
  m.limb(skin, hip, chest, 0.145 * g, 0.125 * g, { blend: 0.08 });
  m.ball(skin, chest, [0.13 * g, 0.14 * g, 0.15 * g], { blend: 0.08 });
  m.area('chest', chest, 0.135 * g).area('body', hip, [0.14 * g, 0.16 * g, 0.18 * g]);
  const top: V3 = kaiju ? [0, 0.83, 0.17] : [0, 0.86, 0.42];
  chain(m, skin, { name: 'neck', parent: 'chest', pts: [add(chest, [0, 0.03, 0.04]), lerp(chest, top, 0.55), add(top, [0, -0.03, -0.04])], r: [0.115 * g, 0.092 * g, 0.08 * g], kind: 'neck', amp: 0.04 });
  m.tube({ ...belly, tex: 'leather' }, [add(hip, [0, -0.12, 0.08]), add(chest, [0, -0.08, 0.1]), add(top, [0, -0.09, 0])], [0.08, 0.09, 0.05], undefined, { op: 'paint', blend: 0.03 });
  const rex = kind !== 'raptor';
  head(m, b, words.pick('head', 'dragon'), add(top, [0, 0.03, 0.04]), kaiju ? 0.085 : rex ? 0.1 : 0.085, { parent: 'neck2', pitch: 0.05 });
  pair((k, s) => {
    const x = 0.12 * g;
    leg(m, b, { name: `hind-.${s}`, parent: 'body', pts: [[k * x, hip[1] - 0.02, hip[2]], [k * (x + 0.05), hip[1] * 0.6, hip[2] + 0.13], [k * (x + 0.03), hip[1] * 0.32, hip[2] - 0.06], [k * (x + 0.04), 0.045, hip[2] + 0.03]], r: [0.125 * g, 0.082 * g, 0.048 * g, 0.05 * g], foot: 'claw', size: 0.09 * g, phase: k > 0 ? 0 : 0.5 });
    const f = kaiju ? 1.75 : 1;
    const c = add(chest, [k * 0.1 * g, 0, 0.06]);
    arm(m, b, { side: k, parent: 'chest', pts: [c, add(c, [k * 0.03 * f, -0.07 * f, 0.04 * f]), add(c, [k * 0.02 * f, -0.08 * f, 0.12 * f])], r: [0.035 * f, 0.024 * f, 0.018 * f], hand: 'claw', size: 0.028 * f });
  });
  tail(m, b, { parent: 'body', at: add(hip, [0, 0.02, -0.12]), r: 0.13 * g, long: kaiju ? 0.62 : 0.55, usual: 'lizard', bend: 0.18 });
  const spine: V3[] = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5;
    return add(lerp(add(chest, [0, 0.08, 0]), hip, t), [0, 0.12 * g * (1 - t * 0.2), -0.1 * (0.4 + t)]);
  });
  if (kaiju && words.has('shell')) m.ball({ color: belly.color, tex: 'stone', rough: 0.6 }, add(lerp(hip, chest, 0.55), [0, 0.03, -0.08]), [0.2 * g, 0.24 * g, 0.17 * g], { layer: 'shell', bone: 'chest', rot: [0.35, 0, 0] });
  if (kaiju) for (const [i, p] of spine.entries()) {
    // Great plates down the back.
    const h = 0.17 * (1 - Math.abs(i - 2.2) * 0.17);
    m.solid(words.has('glow') ? { ...looks.glow, glow: 0.7 } : horn, sheet((u, v) => add(p, [0, (1 - v) * h * Math.sin(Math.PI * (0.12 + u * 0.76)) - 0.03, 0.05 - u * 0.12 - (1 - v) * h * 0.55]), 6, 4, 0.016), i < 3 ? 'chest' : 'body');
  }
  decorate(m, b, { spine, skip: kaiju ? ['shell'] : ['shell', 'spikes'] });
  m.motion.gait = 'walk';
  m.footprint = 0.36;
}

/** Birds, bats and flying reptiles. Height 1 is the top of the head. */
export function avian(m: Model, b: Brief) {
  const { words, looks } = b;
  const { skin, belly } = looks;
  const kinds = headKinds(b, words.has('crest') && words.has('scales') && !words.has('feathers') ? 'pteranodon' : words.has('crest') ? 'rooster' : 'bird');
  const kind = kinds[0];
  const flying = words.has('flying');
  const w = wingKind(b) ?? 'feather';
  const bat = w === 'bat';
  const long = words.has('long-legs');
  const goose = kind === 'goose';
  const owl = kind === 'owl';
  const y = long ? 0.52 : flying ? 0.5 : 0.46;
  const R = (owl ? 0.24 : long ? 0.17 : 0.2) * (words.has('heavy') ? 1.1 : 1) * (bat ? 0.8 : 1);
  m.bone('body', [0, y, 0], 'root');
  m.bone('chest', [0, y + 0.03, 0.02], 'body');
  if (flying) {
    m.ball(skin, [0, y, 0], [R * 0.85, R * 0.82, R * 1.55], { rot: [-0.35, 0, 0] });
    m.ball(belly, [0, y - R * 0.85, R * 0.4], [R * 0.75, R * 0.6, R * 1.5], { op: 'paint', blend: 0.05 });
  } else {
    m.ball(skin, [0, y, 0], [R * 0.92, R * 1.25, R * 1.12], { rot: [0.35, 0, 0] });
    m.ball(belly, [0, y - 0.02, R * 0.95], [R * 0.72, R * 1.2, R * 0.6], { op: 'paint', blend: 0.05 });
  }
  m.area('body', [0, y, 0], [R * 0.88, R, R * 1.2]);
  const skull = (owl ? 0.17 : kind === 'bat' ? 0.14 : goose ? 0.1 : 0.125) * (b.hint.heightFeet < 2 ? 1.25 : 1);
  const hunch = words.has('hunched');
  const neckTop: V3 = flying ? [0, y + (goose ? 0.3 : 0.2), R * (goose ? 1.9 : 1.75)] : hunch ? [0, y + 0.3, R * 1.75] : [0, 1 - skull * 1.1, goose || long ? R * 1.2 : R * 0.7];
  const base: V3 = flying ? [0, y + 0.06, R * 0.9] : [0, y + R * 0.7, R * 0.4];
  const neckR = goose || long ? R * 0.4 : owl ? R * 0.8 : R * 0.62;
  const neckLook: Look = kind === 'vulture' ? { ...belly, tex: 'none' } : skin;
  chain(m, neckLook, { name: 'neck', parent: 'chest', pts: [base, add(lerp(base, neckTop, 0.5), [0, 0.02, goose || hunch ? 0.05 : 0]), add(neckTop, [0, -skull * 0.3, -skull * 0.4])], r: [neckR * 1.25, neckR, Math.min(neckR, skull * 0.85)], kind: 'neck', amp: 0.05 });
  if (kind === 'rooster' || kind === 'pteranodon') {
    head(m, b, 'bird', neckTop, skull, { parent: 'neck2', extras: false });
    m.within(neckTop, [0, 0, 0], skull, () => {
      if (kind === 'rooster') {
        const red: Look = { color: '#b3282c', rough: 0.5 };
        for (let i = 0; i < 4; i++) m.sweep(red, [[0, 0.75, 0.6 - i * 0.35], [0, 1.45 - Math.abs(i - 1.4) * 0.12, 0.6 - i * 0.42]], [0.2, 0.09], { sides: 6, flat: 0.4, up: [1, 0, 0] });
        pair((k) => m.sweep(red, [[k * 0.15, -0.3, 0.85], [k * 0.18, -0.95, 0.85]], [0.12, 0.17], { sides: 6 }));
      } else m.sweep(looks.horn, [[0, 0.4, -0.2], [0, 0.95, -1.1], [0, 1.35, -2.1]], [0.4, 0.25, 0.03], { sides: 7, flat: 0.35, up: [1, 0, 0] });
    });
  } else head(m, b, kind, neckTop, skull, { parent: 'neck2' });
  // Legs, hanging down in flight.
  const legR = (long ? 0.03 : 0.028) * (words.has('heavy') ? 1.3 : 1);
  pair((k, s) => {
    const h: V3 = flying ? [k * R * 0.45, y - R * 0.45, -R * 0.4] : [k * R * 0.5, y - R * 0.8, 0];
    if (flying) {
      const size = 0.075;
      const pts: V3[] = [h, add(h, [k * 0.02, -0.09, 0.05]), add(h, [k * 0.02, -0.2, 0.0])];
      const names = pts.map((p, i) => m.bone(`foot${i}.${s}`, p, i ? `foot${i - 1}.${s}` : 'body'));
      m.limb(skin, pts[0], pts[1], R * 0.4, legR * 1.3, { bone: names[0] });
      m.limb({ color: (bat ? darker(skin.color, 0.3) : '#c79a42'), tex: 'scales' }, pts[1], pts[2], legR, legR * 0.8, { bone: names[1], layer: 'toes' });
      for (const a of [-0.6, 0, 0.6, Math.PI]) {
        const e = add(pts[2], [Math.sin(a) * size, -size * 0.7, Math.cos(a) * size]);
        m.limb({ color: (bat ? darker(skin.color, 0.3) : '#c79a42'), tex: 'scales' }, pts[2], e, legR * 0.7, legR * 0.5, { bone: names[2], layer: 'toes' });
        m.spike(looks.claw, e, add(e, [Math.sin(a) * size * 0.2, -size * 0.55, Math.cos(a) * size * 0.1]), legR * 0.45, 5);
      }
      m.motion.chains.push({ bones: names, kind: 'hair', amp: 0.08, speed: 1.6, phase: k > 0 ? 0 : 0.3 });
    } else {
      m.ball(skin, add(h, [0, 0, 0]), [R * 0.42, R * 0.6, R * 0.5]);
      leg(m, b, { name: `leg-.${s}`, parent: 'body', pts: [h, add(h, [k * 0.01, -(h[1] - 0.02) * 0.4, 0.06]), [h[0] + k * 0.015, 0.03, 0.02]], r: [R * 0.4, legR * 1.2, legR], foot: 'talon', size: long ? 0.1 : 0.085, phase: k > 0 ? 0 : 0.5, look: undefined });
      m.limb({ color: (bat ? darker(skin.color, 0.3) : '#c79a42'), tex: 'scales', rough: 0.55 }, add(h, [k * 0.01, -(h[1] - 0.02) * 0.42, 0.06]), [h[0] + k * 0.015, 0.03, 0.02], legR * 1.12, legR * 1.12, { op: 'paint', blend: 0.01, bone: `leg-1.${s}` });
    }
  });
  if (!bat && !words.has('tail')) tail(m, b, { parent: 'body', at: flying ? [0, y - 0.03, -R * 1.25] : [0, y - R * 0.4, -R * 0.85], r: 0.05, long: goose ? 0.35 : 0.42, usual: 'bird' });
  else if (words.any('tail')) tail(m, b, { parent: 'body', at: [0, y - R * 0.3, -R * 0.9], r: 0.05, long: 0.42, usual: 'lizard' });
  // The body of a bird that stands keeps its wings half open, so that everyone sees what it is.
  wings(m, b, w, { parent: 'chest', at: [0, y + R * (flying ? 0.4 : 0.6), flying ? 0.03 : -0.01], size: flying ? 0.82 : long ? 0.42 : 0.62, lift: flying ? 0.32 : 0.28, sweep: flying ? 0.1 : 0.4, rate: b.hint.heightFeet < 2 ? 11 : bat ? 8 : 4.6 });
  decorate(m, b, { skip: ['shaggy'] });
  if (flying) {
    m.motion.gait = 'fly';
    m.motion.hover = 0.12;
  }
  m.motion.strike = 'bite';
  m.footprint = 0.32;
}
