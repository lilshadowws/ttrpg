import type { Look, V3 } from '../sculpt';
import { gem } from '../sculpt';
import { add, flat, type Model, pair } from './model';
import { type Brief, darker, lighter, mix } from './words';

interface Spot {
  bone: string;
  at: V3;
  out: V3;
  r: number;
}

/** Random points on the round parts of the body, mostly on its upper side. */
function spots(m: Model, b: Brief, count: number, lowest = -0.2): Spot[] {
  const areas = m.skinAreas;
  if (!areas.length) return [];
  const weights = areas.map((a) => a.r[0] * a.r[1] + a.r[1] * a.r[2] + a.r[0] * a.r[2]);
  const total = weights.reduce((x, y) => x + y, 0);
  const out: Spot[] = [];
  for (let tries = 0; out.length < count && tries < count * 8; tries++) {
    let pick = b.random() * total;
    let i = 0;
    while (i < areas.length - 1 && pick > weights[i]) pick -= weights[i++];
    const a = areas[i];
    const y = lowest + (1 - lowest) * b.random();
    const t = b.random() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - y * y));
    const n: V3 = [Math.sin(t) * s, y, Math.cos(t) * s];
    const at: V3 = [a.at[0] + n[0] * a.r[0], a.at[1] + n[1] * a.r[1], a.at[2] + n[2] * a.r[2]];
    // Not inside a neighbouring part.
    if (areas.some((c, k) => k !== i && Math.hypot((at[0] - c.at[0]) / c.r[0], (at[1] - c.at[1]) / c.r[1], (at[2] - c.at[2]) / c.r[2]) < 0.94)) continue;
    out.push({ bone: a.bone, at, out: flat([n[0] / a.r[0], n[1] / a.r[1], n[2] / a.r[2]]), r: Math.min(...a.r) });
  }
  return out;
}

/** Everything the words put on a body, whatever its shape: patterns, spikes, crystals, moss, wounds. */
export function decorate(m: Model, b: Brief, o: { layer?: string; spine?: V3[]; skip?: string[] } = {}) {
  const { words, looks, fine } = b;
  const { skin, belly, accent, glow, horn, bone } = looks;
  const layer = o.layer ?? 'body';
  const has = (w: string) => words.has(w) && !o.skip?.includes(w);
  const paint = (look: Look, s: Spot, r: number | V3, rot?: V3) => m.ball({ tex: skin.tex, rough: skin.rough, ...look }, s.at, r, { bone: s.bone, layer, op: 'paint', blend: 0.02, ...(rot ? { rot } : {}) });
  const second: Look = { ...belly, tex: skin.tex };

  if (has('stripes')) {
    const dark = { ...second, color: belly.color };
    for (const a of m.skinAreas) {
      const n = Math.max(2, Math.round((a.r[2] / Math.max(a.r[0], 0.05)) * 3.4));
      for (let i = 0; i < n; i++) {
        const z = a.at[2] + a.r[2] * (((i + 0.5) / n) * 2 - 1) * 0.92;
        pair((k) => m.box(dark, [a.at[0] + k * a.r[0] * 0.62, a.at[1] + a.r[1] * 0.45, z], [a.r[0] * 0.95, a.r[1] * 1.5, a.r[2] * 0.09 + 0.012], 0.01, { bone: a.bone, layer, op: 'paint', blend: 0.018, rot: [k * 0.05 + (i % 2 ? 0.12 : -0.08), k * 0.22, 0] }));
      }
    }
  }
  if (has('spots')) for (const s of spots(m, b, fine ? 70 : 46)) paint(second, s, s.r * (0.12 + b.random() * 0.13));
  if (has('patches')) for (const s of spots(m, b, 16)) paint(second, s, s.r * (0.3 + b.random() * 0.4));
  if (has('two-tone')) for (const a of m.skinAreas) m.ball(second, add(a.at, [0, a.r[1] * 0.75, 0]), [a.r[0] * 0.9, a.r[1] * 0.6, a.r[2]], { bone: a.bone, layer, op: 'paint', blend: 0.03 });
  if (has('rotting')) {
    for (const s of spots(m, b, 14, -0.7)) paint({ color: b.random() > 0.5 ? '#5a2a26' : darker(skin.color, 0.5), rough: 0.3, tex: 'slime' }, s, s.r * (0.18 + b.random() * 0.25));
  }
  if (has('bones-showing') || has('gaunt')) {
    // Ribs on the longest part.
    const chest = [...m.skinAreas].sort((x, y) => y.r[0] * y.r[1] - x.r[0] * x.r[1])[0];
    if (chest && chest.r[2] > chest.r[0] * 0.8) for (let i = 0; i < 5; i++) {
      const z = chest.at[2] + chest.r[2] * (0.62 - i * 0.24);
      const w = Math.sqrt(Math.max(0.1, 1 - ((z - chest.at[2]) / chest.r[2]) ** 2)) * 1.02;
      pair((k) => m.sweep(has('bones-showing') ? bone : { ...skin, color: lighter(skin.color, 0.12) }, [-0.15, 0.3, 0.75, 1.2, 1.75].map((a): V3 => [chest.at[0] + k * Math.sin(a) * chest.r[0] * w, chest.at[1] + Math.cos(a) * chest.r[1] * w, z - a * 0.02]), [0.014, 0.02, 0.022, 0.02, 0.01], { sides: 5 }, chest.bone));
    }
  }
  if (has('cracks') || has('runes')) {
    const line: Look = words.has('glow', 'flames', 'embers', 'magma') || has('runes') ? { ...glow, glow: 1 } : { color: darker(skin.color, 0.6), rough: 0.9 };
    if (has('cracks')) for (const s of spots(m, b, 20, -0.7)) {
      // A crooked line over the surface.
      const side = flat([s.out[2] + 0.01, b.random() - 0.5, -s.out[0]]);
      const up = flat([s.out[1] * side[2] - s.out[2] * side[1], s.out[2] * side[0] - s.out[0] * side[2], s.out[0] * side[1] - s.out[1] * side[0]]);
      let p = add(s.at, [0, 0, 0]);
      for (let i = 0; i < 3; i++) {
        const q = add(add(p, up, s.r * (0.22 + b.random() * 0.16)), side, s.r * (b.random() - 0.5) * 0.4);
        const sunk = add(q, s.out, -s.r * 0.035 * (i + 1));
        m.limb({ ...line, tex: 'none' }, p, sunk, s.r * 0.055, s.r * 0.035, { bone: s.bone, layer, op: 'paint', blend: 0.004 });
        p = sunk;
      }
    }
    if (has('runes')) for (const s of spots(m, b, 10, -0.3)) {
      const q = s.r * 0.2;
      const turn: V3 = [Math.atan2(Math.hypot(s.out[0], s.out[2]), s.out[1]), Math.atan2(s.out[0], s.out[2]), 0];
      const c = add(s.at, s.out, 0.004);
      m.within(c, [turn[0], turn[1], 0], 1, () => {
        const kind = Math.floor(b.random() * 3);
        const bar = (x1: number, z1: number, x2: number, z2: number) => m.limb({ ...line, tex: 'none' }, [x1 * q, 0, z1 * q], [x2 * q, 0, z2 * q], q * 0.17, q * 0.17, { bone: s.bone, layer, op: 'paint', blend: 0.003 });
        if (kind === 0) {
          bar(0, -1, 0, 1);
          bar(0, -0.6, 0.7, 0);
          bar(0, 0, 0.7, 0.6);
        } else if (kind === 1) {
          bar(-0.6, -1, 0.6, 0);
          bar(0.6, 0, -0.6, 1);
        } else m.torus({ ...line, tex: 'none' }, [0, 0, 0], q * 0.75, q * 0.16, { bone: s.bone, layer, op: 'paint', blend: 0.003 });
      });
    }
  }
  if (has('stitches')) for (const s of spots(m, b, 6, -0.4)) {
    const side = flat([s.out[2] + 0.01, 0.2, -s.out[0]]);
    const up = flat([s.out[1] * side[2] - s.out[2] * side[1], s.out[2] * side[0] - s.out[0] * side[2], s.out[0] * side[1] - s.out[1] * side[0]]);
    for (let i = -2; i <= 2; i++) {
      const c = add(add(s.at, side, i * s.r * 0.16), s.out, -s.r * 0.02 * i * i * 0.6);
      m.sweep({ color: '#241c1c', rough: 0.8 }, [add(c, up, -s.r * 0.13), add(c, s.out, s.r * 0.05), add(c, up, s.r * 0.13)], [s.r * 0.025, s.r * 0.03, s.r * 0.025], { sides: 5 }, s.bone);
    }
  }
  if (has('spikes') || has('quills')) {
    const quill = has('quills');
    const row = o.spine;
    if (row && !quill) {
      for (let i = 0; i < row.length; i++) {
        const next = row[i + 1] ?? row[i];
        for (const t of [0, 0.5]) {
          const p: V3 = [row[i][0] + (next[0] - row[i][0]) * t, row[i][1] + (next[1] - row[i][1]) * t, row[i][2] + (next[2] - row[i][2]) * t];
          const near = nearestBone(m, p);
          const h = 0.13 * (1 - Math.abs(i / row.length - 0.45) * 0.9);
          m.spike(horn, add(p, [0, -0.02, 0]), add(p, [0, h, -h * 0.55]), h * 0.32, 5, near);
        }
      }
    }
    for (const s of spots(m, b, quill ? (fine ? 90 : 60) : row ? 14 : 26, quill ? 0.05 : 0)) {
      const l = s.r * (quill ? 1.15 : 0.42) * (0.75 + b.random() * 0.5);
      const d = flat(add(s.out, [0, 0.1, quill ? -0.75 : -0.25]));
      m.spike(quill ? { ...horn, color: b.random() > 0.5 ? horn.color : darker(horn.color, 0.5) } : horn, add(s.at, d, -0.01), add(s.at, d, l), l * (quill ? 0.055 : 0.2), 5, s.bone);
    }
  }
  if (has('crystals')) for (const s of spots(m, b, 13, 0.1)) {
    const l = s.r * (0.45 + b.random() * 0.6);
    const g = gem(l * 0.2, l, 6, 0.25);
    const turn: V3 = [Math.atan2(Math.hypot(s.out[0], s.out[2]), s.out[1]), Math.atan2(s.out[0], s.out[2]), 0];
    m.use(s.bone).within(s.at, turn, 1, () => m.solid({ color: accent.color, rough: 0.08, glow: words.has('glow') ? 0.7 : 0.22 }, g, s.bone));
  }
  if (has('moss') || has('leaves') || has('mushrooms')) {
    if (has('moss')) for (const s of spots(m, b, 18, 0.35)) m.ball({ color: mix('#5f7d34', belly.color, 0.25), tex: 'fur', rough: 0.95 }, s.at, [s.r * 0.34, s.r * 0.14, s.r * 0.34], { bone: s.bone, layer: 'moss', blend: 0.05 });
    if (has('leaves')) for (const s of spots(m, b, fine ? 44 : 28, 0)) {
      const l = 0.055 + b.random() * 0.05;
      const d = flat(add(s.out, [b.random() - 0.5, 0.2, b.random() - 0.5]));
      m.sweep({ color: mix(b.random() > 0.4 ? belly.color : '#6b8f3a', '#2f4a20', b.random() * 0.3), rough: 0.7 }, [s.at, add(s.at, d, l * 0.55), add(add(s.at, d, l), [0, -l * 0.25, 0])], [l * 0.12, l * 0.34, l * 0.03], { sides: 6, flat: 0.18, up: s.out }, s.bone);
    }
    if (has('mushrooms')) for (const s of spots(m, b, 7, 0.45)) {
      const h = s.r * (0.25 + b.random() * 0.3);
      m.cone({ color: '#e6dcc4', rough: 0.7 }, s.at, add(s.at, [0, h, 0]), h * 0.16, h * 0.13, 0.004, { bone: s.bone, layer: 'fungi' });
      m.ball({ color: accent.color, rough: 0.5, glow: words.has('glow') ? 0.5 : 0 }, add(s.at, [0, h, 0]), [h * 0.5, h * 0.3, h * 0.5], { bone: s.bone, layer: 'caps' });
    }
  }
  if (has('shaggy')) for (const s of spots(m, b, fine ? 150 : 95, -0.95)) {
    const l = s.r * (0.34 + b.random() * 0.3);
    const d = flat([s.out[0] * 0.5, -0.75, s.out[2] * 0.4 - 0.45]);
    m.sweep({ ...skin, tex: 'hair', color: b.random() > 0.6 ? darker(skin.color, 0.2) : b.random() > 0.7 ? mix(skin.color, belly.color, 0.35) : skin.color }, [add(s.at, s.out, -0.01), add(add(s.at, d, l * 0.5), s.out, l * 0.16), add(s.at, d, l)], [l * 0.24, l * 0.24, l * 0.03], { sides: 5, steps: 2, flat: 0.5, up: s.out }, s.bone);
  }
  if (has('plates') && !words.has('shell')) for (const s of spots(m, b, fine ? 34 : 24, 0.15)) {
    m.within(s.at, [Math.atan2(Math.hypot(s.out[0], s.out[2]), s.out[1]), Math.atan2(s.out[0], s.out[2]), 0], 1, () => m.ball({ ...belly, tex: words.has('metal') ? 'metal' : 'stone', rough: words.has('metal') ? 0.35 : 0.6, metal: belly.metal }, [0, 0, 0], [s.r * 0.34, s.r * 0.09, s.r * 0.36], { bone: s.bone, layer: 'plates', blend: 0.004 }));
  }
  if (has('bandages')) for (const a of m.skinAreas) for (let i = 0; i < 4; i++) m.torus({ color: '#d8c9a2', tex: 'cloth', rough: 0.95 }, add(a.at, [0, 0, a.r[2] * (i * 0.42 - 0.62)]), a.r[0] * (0.98 - Math.abs(i - 1.5) * 0.08), a.r[0] * 0.1, { bone: a.bone, layer: 'wraps', rot: [Math.PI / 2 + (i % 2 ? 0.2 : -0.15), 0, 0], scale: [1, 1.2, a.r[1] / a.r[0]], blend: 0.01 });
  if (has('jewellery')) {
    const gold: Look = { color: '#d9b04a', rough: 0.25, metal: 1 };
    const s = m.skinAreas[0];
    if (s) m.torus(gold, add(s.at, [0, s.r[1] * 0.2, s.r[2] * 0.78]), s.r[0] * 0.72, s.r[0] * 0.07, { bone: s.bone, layer: 'gold', rot: [1, 0, 0] });
  }
}

export function nearestBone(m: Model, p: V3): string {
  let best = 'root';
  let d = Infinity;
  for (const b of m.bones) {
    if (b.name.startsWith('head') || b.name.startsWith('jaw') || b.name.startsWith('wing')) continue;
    const e = Math.hypot(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]);
    if (e < d) {
      d = e;
      best = b.name;
    }
  }
  return best;
}
