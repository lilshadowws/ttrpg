import { mixHex } from './color';
import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';
import { seeded } from '@/core/random';
import type { FaceMap } from './head';
import { browAt } from './real/strands';
import type { HumanoidLook } from './types';

/**
 * Faces are painted on a canvas and laid over the head like a decal, so eyes and mouths stay crisp at
 * any size and can blink. Coordinates run from -1 to 1 across the face, with y up.
 */
type Ctx = CanvasRenderingContext2D;
type Layer = 'color' | 'glow' | 'gloss';

export interface FaceTextures {
  color: Texture;
  glow?: Texture;
  gloss?: Texture;
  /** Two pictures side by side: eyes open, eyes closed. */
  setBlink(closed: boolean): void;
  dispose(): void;
}

function shift(hex: string, k: number): string {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6), 16) || 0;
  const f = (v: number) =>
    Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f((n >> 16) & 255)} ${f((n >> 8) & 255)} ${f(n & 255)})`;
}
function alpha(hex: string, a: number): string {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6), 16) || 0;
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${a})`;
}

export function paintFace(
  look: HumanoidLook,
  map: FaceMap,
  size: number,
): FaceTextures | undefined {
  if (typeof document === 'undefined') return undefined;
  const make = (layer: Layer): Texture => {
    const canvas = document.createElement('canvas');
    canvas.width = size * 2;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      for (const closed of [false, true]) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(closed ? size : 0, 0, size, size);
        ctx.clip();
        ctx.translate(size * (closed ? 1.5 : 0.5), size * 0.5);
        ctx.scale(size / 2, -size / 2);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (layer === 'gloss') {
          ctx.fillStyle = 'rgb(0 150 0)';
          ctx.fillRect(-1, -1, 2, 2);
        }
        drawFace(ctx, look, map, layer, closed);
        ctx.restore();
      }
    }
    const t = new CanvasTexture(canvas);
    if (layer !== 'gloss') t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    t.repeat.set(0.5, 1);
    return t;
  };
  const color = make('color');
  const glow = look.face.eyeGlow > 0.02 || look.skin.glow > 0.02 ? make('glow') : undefined;
  const gloss = size >= 256 ? make('gloss') : undefined;
  const all = [color, glow, gloss].filter((t) => t !== undefined);
  return {
    color,
    ...(glow ? { glow } : {}),
    ...(gloss ? { gloss } : {}),
    setBlink: (closed) => all.forEach((t) => t.offset.set(closed ? 0.5 : 0, 0)),
    dispose: () => all.forEach((t) => t.dispose()),
  };
}

function drawFace(ctx: Ctx, look: HumanoidLook, m: FaceMap, layer: Layer, closed: boolean) {
  const f = look.face;
  const er = m.eyeR * (1 + 0.24 * f.eyeSize);
  if (layer === 'color') {
    skinDetails(ctx, look, m);
    warPaint(ctx, look, m, er);
  }
  if (layer === 'glow' && look.skin.glow > 0.02) {
    ctx.globalAlpha = look.skin.glow;
    warPaint(ctx, look, m, er);
    ctx.globalAlpha = 1;
  }
  if (!m.ballEyes && m.eyeR > 0) {
    const second = f.eyeColor2 || f.eyeColor;
    if (f.eyeCount === 1)
      eye(ctx, look, 0, m.eyeY + 0.03, er * 1.65, 1, f.eyeColor, layer, closed, true);
    else {
      eye(ctx, look, m.eyeX, m.eyeY, er, 1, f.eyeColor, layer, closed);
      eye(ctx, look, m.eyeX, m.eyeY, er, -1, second, layer, closed);
      if (f.eyeCount === 3)
        eye(ctx, look, 0, m.eyeY + er * 2.6, er * 0.72, 1, f.eyeColor, layer, closed, true);
    }
  }
  if (layer !== 'color') return;
  if (!m.ballEyes && m.eyeR > 0) brows(ctx, look, m, er);
  if (m.paintMouth) mouth(ctx, look, m);
  scars(ctx, look, m, er);
}

interface Lid {
  w: number;
  up: number;
  down: number;
  inner: number;
  outer: number;
  /** Where along the eye the upper lid peaks, from -1 (inner) to 1 (outer). */
  peak: number;
}
const LIDS: Record<HumanoidLook['face']['eyes'], Lid> = {
  round: { w: 1.02, up: 1.02, down: 0.8, inner: -0.02, outer: 0.04, peak: 0 },
  soft: { w: 1.14, up: 0.9, down: 0.66, inner: -0.08, outer: 0.06, peak: 0.08 },
  almond: { w: 1.26, up: 0.74, down: 0.5, inner: -0.14, outer: 0.16, peak: 0.15 },
  narrow: { w: 1.28, up: 0.48, down: 0.36, inner: -0.06, outer: 0.12, peak: 0.1 },
  sleepy: { w: 1.16, up: 0.44, down: 0.66, inner: 0.04, outer: -0.08, peak: 0.2 },
  fierce: { w: 1.26, up: 0.62, down: 0.52, inner: -0.26, outer: 0.24, peak: 0.45 },
  oval: { w: 0.74, up: 1.26, down: 1.1, inner: 0, outer: 0, peak: 0 },
  button: { w: 0.6, up: 0.74, down: 0.7, inner: 0, outer: 0, peak: 0 },
};

function eye(
  ctx: Ctx,
  look: HumanoidLook,
  x: number,
  y: number,
  r: number,
  side: 1 | -1,
  color: string,
  layer: Layer,
  closed: boolean,
  centred = false,
) {
  const f = look.face;
  const L = LIDS[f.eyes];
  const ink = '#24151a';
  ctx.save();
  ctx.translate(side * x, y);
  ctx.scale(side * r, r);
  const w = L.w;
  const inner = centred ? 0 : L.inner;
  const outer = centred ? 0 : L.outer;
  const peak = centred ? 0 : L.peak;
  const upper = (o: number) => {
    ctx.bezierCurveTo(
      -w * 0.62 + peak * 0.3,
      L.up * 1.3 + o,
      w * 0.5 + peak * 0.3,
      L.up * 1.3 + o,
      w,
      outer + o * 0.3,
    );
  };
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(-w, inner);
    upper(0);
    ctx.bezierCurveTo(w * 0.66, -L.down * 1.3, -w * 0.6, -L.down * 1.3, -w, inner);
    ctx.closePath();
  };
  if (closed) {
    if (layer === 'color') {
      ctx.strokeStyle = f.eyes === 'oval' ? alpha(color, 0.9) : ink;
      ctx.lineWidth = 0.15;
      ctx.beginPath();
      ctx.moveTo(-w * 0.95, -0.1);
      ctx.quadraticCurveTo(0, -L.down * 0.86, w * 0.98, -0.06);
      ctx.stroke();
      if (f.lashes) lashes(ctx, w, -0.1, ink, -1);
    }
    ctx.restore();
    return;
  }
  if (layer === 'gloss') {
    outline();
    ctx.fillStyle = 'rgb(0 18 0)';
    ctx.fill();
    ctx.restore();
    return;
  }
  if (f.eyes === 'oval') {
    // Shining eyes without white or pupil.
    const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.3);
    g.addColorStop(0, shift(color, 0.7));
    g.addColorStop(0.55, color);
    g.addColorStop(1, shift(color, -0.25));
    outline();
    ctx.fillStyle = g;
    ctx.globalAlpha = layer === 'glow' ? Math.max(0.25, f.eyeGlow) : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
    return;
  }
  if (layer === 'color') {
    // A soft shadow in the socket.
    const g = ctx.createRadialGradient(0, 0.1, 0.5, 0, 0.1, 1.75);
    g.addColorStop(0, 'rgb(50 16 22 / 0.3)');
    g.addColorStop(1, 'rgb(50 16 22 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-2, -2, 4, 4);
  }
  if (f.eyes === 'button') {
    if (layer === 'color') {
      outline();
      ctx.fillStyle = f.eyeColor === '#ffffff' ? '#ffffff' : ink;
      ctx.fill();
      shine(ctx, side, 0.62);
    }
    ctx.restore();
    return;
  }
  ctx.save();
  outline();
  ctx.clip();
  if (layer === 'color') {
    ctx.fillStyle = f.eyeWhite;
    ctx.fillRect(-2, -2, 4, 4);
  }
  const ir = 0.78;
  const cy = 0.04;
  const g = ctx.createRadialGradient(0, cy - 0.2, 0.08, 0, cy, ir);
  g.addColorStop(0, shift(color, 0.28));
  g.addColorStop(0.55, color);
  g.addColorStop(0.86, shift(color, -0.42));
  g.addColorStop(1, shift(color, -0.75));
  ctx.beginPath();
  ctx.arc(0, cy, ir, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.globalAlpha = layer === 'glow' ? f.eyeGlow : 1;
  ctx.fill();
  // Fine rays in the iris.
  if (layer === 'color') {
    ctx.strokeStyle = shift(color, 0.45);
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 0.022;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 0.36, cy + Math.sin(a) * 0.36);
      ctx.lineTo(Math.cos(a) * 0.66, cy + Math.sin(a) * 0.66);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  if (f.pupils !== 'none') {
    ctx.fillStyle = '#0b070b';
    ctx.beginPath();
    if (f.pupils === 'slit') ctx.ellipse(0, cy, 0.13, 0.62, 0, 0, Math.PI * 2);
    else if (f.pupils === 'square') ctx.rect(-0.46, cy - 0.16, 0.92, 0.32);
    else if (f.pupils === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const q = i % 2 ? 0.17 : 0.42;
        if (i === 0) ctx.moveTo(Math.cos(a) * q, cy + Math.sin(a) * q);
        else ctx.lineTo(Math.cos(a) * q, cy + Math.sin(a) * q);
      }
      ctx.closePath();
    } else ctx.arc(0, cy, 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
  if (layer === 'color') {
    // The lid throws a shadow on the eye.
    const s = ctx.createLinearGradient(0, L.up, 0, L.up * 0.1);
    s.addColorStop(0, 'rgb(30 10 22 / 0.62)');
    s.addColorStop(1, 'rgb(30 10 22 / 0)');
    ctx.fillStyle = s;
    ctx.fillRect(-2, -2, 4, 4);
    shine(ctx, side, 1);
  }
  ctx.restore();
  if (layer === 'color') {
    // Upper lash line, thicker toward the outside, and a faint lower one.
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(-w - 0.04, inner - 0.04);
    upper(0.17);
    ctx.lineTo(w + (centred ? 0.04 : 0.2), outer + (centred ? 0 : 0.14));
    ctx.lineTo(w * 0.96, outer - 0.06);
    ctx.bezierCurveTo(
      w * 0.5 + peak * 0.3,
      L.up * 1.28,
      -w * 0.62 + peak * 0.3,
      L.up * 1.28,
      -w - 0.04,
      inner - 0.04,
    );
    ctx.fill();
    ctx.strokeStyle = alpha('#3a1c20', 0.55);
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(w * 0.98, outer - 0.03);
    ctx.bezierCurveTo(w * 0.66, -L.down * 1.32, -w * 0.5, -L.down * 1.3, -w * 0.72, -L.down * 0.5);
    ctx.stroke();
    ctx.strokeStyle = alpha('#3a1c20', 0.34);
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.moveTo(-w * 0.72, inner + L.up * 0.86);
    ctx.quadraticCurveTo(peak * 0.4, L.up * 1.5 + 0.08, w * 0.94, outer + 0.46);
    ctx.stroke();
    if (f.lashes) lashes(ctx, w, outer, ink, 1);
  }
  ctx.restore();
}

function shine(ctx: Ctx, side: number, k: number) {
  // The light comes from the same side in both eyes.
  ctx.fillStyle = 'rgb(255 255 255 / 0.95)';
  ctx.beginPath();
  ctx.ellipse(side * 0.26 * k, 0.32 * k, 0.17 * k, 0.21 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(255 255 255 / 0.6)';
  ctx.beginPath();
  ctx.arc(-side * 0.26 * k, -0.26 * k, 0.085 * k, 0, Math.PI * 2);
  ctx.fill();
}

function lashes(ctx: Ctx, w: number, y: number, ink: string, up: number) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = 0.085;
  for (const [x, l, a] of [
    [0.98, 0.42, 0.62],
    [0.8, 0.4, 0.95],
    [0.56, 0.32, 1.2],
  ] as const) {
    ctx.beginPath();
    const px = w * x;
    const py = y + (1 - x) * 0.95 * up;
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l * up);
    ctx.stroke();
  }
}

function brows(ctx: Ctx, look: HumanoidLook, m: FaceMap, er: number) {
  const f = look.face;
  if (f.brows === 'none') return;
  const color = shift(look.hair.color, -0.28);
  const thick =
    { soft: 0.2, straight: 0.2, arched: 0.17, thick: 0.34, angry: 0.24, thin: 0.11 }[f.brows] *
    er *
    1.25;
  const tilt =
    { soft: 0.0, straight: -0.02, arched: 0.12, thick: 0, angry: 0.34, thin: 0.08 }[f.brows] * er;
  const arch =
    { soft: 0.24, straight: 0.06, arched: 0.42, thick: 0.18, angry: 0.12, thin: 0.36 }[f.brows] *
    er;
  const lift = LIDS[f.eyes].up * er * 1.02 + er * 0.5;
  ctx.fillStyle = color;
  const sides = f.eyeCount === 1 ? [0] : [1, -1];
  for (const s of sides) {
    ctx.save();
    const cx = s === 0 ? 0 : m.eyeX * 0.98;
    ctx.scale(s === 0 ? 1 : s, 1);
    ctx.translate(cx, m.eyeY + lift * (s === 0 ? 1.45 : 1));
    const w = er * (s === 0 ? 2.1 : 1.28);
    ctx.beginPath();
    ctx.moveTo(-w, -tilt - thick * 0.4);
    ctx.quadraticCurveTo(w * 0.1, arch * 1.5 - thick * 0.4, w, tilt * 0.6 - arch * 0.3);
    ctx.quadraticCurveTo(w * 0.1, arch * 1.5 + thick * 0.9, -w, -tilt + thick * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function mouth(ctx: Ctx, look: HumanoidLook, m: FaceMap) {
  const f = look.face;
  const w = m.mouthW;
  const y = m.mouthY;
  const ink = '#4a1f1f';
  const teeth = look.head.teeth;
  ctx.lineWidth = 0.026;
  ctx.strokeStyle = alpha(ink, 0.88);
  const curve = {
    smile: 0.075,
    neutral: 0.008,
    smirk: 0.05,
    grin: 0.1,
    frown: -0.075,
    cat: 0.05,
    open: 0.03,
  }[f.mouth];
  if (f.lips && f.mouth !== 'grin' && f.mouth !== 'open') {
    ctx.fillStyle = alpha(f.lips, 0.62);
    ctx.beginPath();
    ctx.moveTo(-w * 0.86, y + curve * 0.7);
    ctx.quadraticCurveTo(-w * 0.3, y + 0.075, 0, y + 0.036 - curve * 0.4);
    ctx.quadraticCurveTo(w * 0.3, y + 0.075, w * 0.86, y + curve * 0.7);
    ctx.quadraticCurveTo(0, y - 0.15 - curve, -w * 0.86, y + curve * 0.7);
    ctx.fill();
  }
  ctx.beginPath();
  if (f.mouth === 'grin' || f.mouth === 'open') {
    const open = f.mouth === 'grin' ? 0.17 : 0.13;
    const ww = f.mouth === 'grin' ? w * 1.12 : w * 0.55;
    ctx.moveTo(-ww, y + 0.055);
    ctx.quadraticCurveTo(0, y - 0.02, ww, y + 0.055);
    ctx.quadraticCurveTo(ww * 0.62, y - open, 0, y - open);
    ctx.quadraticCurveTo(-ww * 0.62, y - open, -ww, y + 0.055);
    ctx.closePath();
    ctx.fillStyle = '#4b1518';
    ctx.fill();
    ctx.save();
    ctx.clip();
    if (f.mouth === 'grin') {
      ctx.fillStyle = '#fbf4e6';
      ctx.fillRect(-ww, y - 0.052, ww * 2, 0.12);
      ctx.fillStyle = '#b4504e';
      ctx.beginPath();
      ctx.ellipse(0, y - open * 1.02, ww * 0.6, open * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.stroke();
  } else if (f.mouth === 'cat') {
    ctx.moveTo(-w * 0.8, y + 0.03);
    ctx.quadraticCurveTo(-w * 0.5, y - 0.1, 0, y + 0.03);
    ctx.quadraticCurveTo(w * 0.5, y - 0.1, w * 0.8, y + 0.03);
    ctx.stroke();
  } else {
    const right = f.mouth === 'smirk' ? curve * 1.7 : curve;
    const left = f.mouth === 'smirk' ? 0 : curve;
    ctx.moveTo(-w, y + left);
    ctx.quadraticCurveTo(0, y - curve * 0.95, w, y + right);
    ctx.stroke();
    if (curve > 0.02) {
      ctx.lineWidth = 0.018;
      ctx.strokeStyle = alpha(ink, 0.5);
      ctx.beginPath();
      ctx.arc(w * 1.04, y + right, 0.03, -1.1, 1.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-w * 1.04, y + left, 0.03, Math.PI - 1.1, Math.PI + 1.1);
      ctx.stroke();
    }
    // A soft shade under the lower lip.
    ctx.strokeStyle = alpha(ink, 0.2);
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, y - 0.12);
    ctx.quadraticCurveTo(0, y - 0.145, w * 0.34, y - 0.12);
    ctx.stroke();
  }
  if (teeth === 'fangs') {
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = alpha(ink, 0.5);
    ctx.lineWidth = 0.01;
    for (const s of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(s * w * 0.38, y - curve * 0.35);
      ctx.lineTo(s * w * 0.66, y - curve * 0.05);
      ctx.lineTo(s * w * 0.5, y - 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}

function skinDetails(ctx: Ctx, look: HumanoidLook, m: FaceMap) {
  const f = look.face;
  const rnd = seeded(look.seed + 77);
  if (f.blush > 0.01) {
    for (const s of [1, -1]) {
      const g = ctx.createRadialGradient(s * 0.54, m.eyeY - 0.36, 0, s * 0.54, m.eyeY - 0.36, 0.3);
      g.addColorStop(0, `rgb(226 74 62 / ${0.42 * f.blush})`);
      g.addColorStop(1, 'rgb(226 74 62 / 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
    }
    const g = ctx.createRadialGradient(0, m.noseY + 0.02, 0, 0, m.noseY + 0.02, 0.17);
    g.addColorStop(0, `rgb(226 74 62 / ${0.3 * f.blush})`);
    g.addColorStop(1, 'rgb(226 74 62 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
  }
  if (f.freckles) {
    const glow = look.skin.glow > 0.1;
    ctx.fillStyle = glow ? look.skin.second : alpha('#7a3b1c', 0.55);
    for (let i = 0; i < 46; i++) {
      const x = (rnd() + rnd() - 1) * 0.86;
      const y = m.eyeY - 0.3 + (rnd() - 0.5) * 0.3 + Math.abs(x) * 0.08;
      ctx.beginPath();
      ctx.arc(x, y, 0.008 + rnd() * 0.011, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (f.age > 0.05) {
    ctx.strokeStyle = `rgb(60 24 20 / ${0.42 * f.age})`;
    ctx.lineWidth = 0.02;
    const line = (...p: number[]) => {
      for (const s of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(s * p[0]!, p[1]!);
        ctx.quadraticCurveTo(s * p[2]!, p[3]!, s * p[4]!, p[5]!);
        ctx.stroke();
      }
    };
    line(0.16, m.noseY + 0.02, 0.33, m.noseY - 0.08, 0.34, m.mouthY - 0.02);
    line(0.26, m.eyeY - 0.3, 0.42, m.eyeY - 0.37, 0.56, m.eyeY - 0.28);
    line(0.68, m.eyeY + 0.02, 0.76, m.eyeY + 0.06, 0.82, m.eyeY + 0.12);
    line(0.68, m.eyeY - 0.05, 0.77, m.eyeY - 0.07, 0.84, m.eyeY - 0.08);
    for (const y of [0.56, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(-0.36, m.eyeY + y);
      ctx.quadraticCurveTo(0, m.eyeY + y + 0.06, 0.36, m.eyeY + y);
      ctx.stroke();
    }
  }
  if (look.hair.beard === 'stubble') {
    ctx.fillStyle = alpha(look.hair.beardColor || look.hair.color, 0.5);
    for (let i = 0; i < 620; i++) {
      const x = (rnd() - 0.5) * 1.6;
      const y = m.mouthY + 0.2 - rnd() * 0.66;
      if (Math.abs(x) < 0.5 && y > m.mouthY + 0.14) continue;
      if (Math.abs(x) < m.mouthW && Math.abs(y - m.mouthY) < 0.055) continue;
      ctx.fillRect(x, y, 0.011, 0.02);
    }
  }
}

function warPaint(ctx: Ctx, look: HumanoidLook, m: FaceMap, er: number) {
  const f = look.face;
  if (f.paint === 'none') return;
  ctx.fillStyle = alpha(f.paintColor, 0.86);
  ctx.strokeStyle = alpha(f.paintColor, 0.9);
  const y = m.eyeY;
  const both = (draw: () => void) => {
    for (const s of [1, -1]) {
      ctx.save();
      ctx.scale(s, 1);
      draw();
      ctx.restore();
    }
  };
  switch (f.paint) {
    case 'band':
      ctx.beginPath();
      ctx.moveTo(-1, y + er * 0.9);
      ctx.quadraticCurveTo(0, y + er * 1.2, 1, y + er * 0.9);
      ctx.lineTo(1, y - er * 1.1);
      ctx.quadraticCurveTo(0, y - er * 0.7, -1, y - er * 1.1);
      ctx.fill();
      break;
    case 'half':
      ctx.fillRect(-1, -1, 2, m.noseY + 0.92);
      break;
    case 'stripes':
      both(() => {
        for (const i of [0, 1, 2]) {
          ctx.beginPath();
          ctx.moveTo(0.34, m.noseY + 0.05 - i * 0.12);
          ctx.lineTo(0.92, m.noseY + 0.17 - i * 0.14);
          ctx.lineTo(0.92, m.noseY + 0.1 - i * 0.14);
          ctx.closePath();
          ctx.fill();
        }
      });
      break;
    case 'tears':
      both(() => {
        ctx.beginPath();
        ctx.moveTo(m.eyeX - er * 0.45, y - er * 0.6);
        ctx.lineTo(m.eyeX + er * 0.45, y - er * 0.6);
        ctx.lineTo(m.eyeX, y - er * 3.4);
        ctx.closePath();
        ctx.fill();
      });
      break;
    case 'dots':
      both(() => {
        for (const i of [0, 1, 2, 3]) {
          ctx.beginPath();
          ctx.arc(
            0.2 + i * 0.15,
            y - er * 1.7 - Math.sin(i * 0.8) * 0.045,
            0.034 - i * 0.004,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      });
      ctx.beginPath();
      ctx.arc(0, y + er * 2.5, 0.045, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'claw':
      for (const i of [-1, 0, 1]) {
        ctx.save();
        ctx.translate(0.36 + i * 0.13, y);
        ctx.rotate(-0.25);
        ctx.beginPath();
        ctx.ellipse(0, 0, 0.028, 0.5 - Math.abs(i) * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    case 'swirl':
      ctx.lineWidth = 0.035;
      both(() => {
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = i * 0.28;
          const r = 0.014 + i * 0.0042;
          const px = 0.56 + Math.cos(a) * r;
          const py = m.noseY - 0.08 + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      break;
    case 'chin':
      for (const i of [-1, 0, 1])
        ctx.fillRect(i * 0.1 - 0.022, m.mouthY - 0.4, 0.044, 0.26 - Math.abs(i) * 0.05);
      break;
    case 'crescent':
      ctx.beginPath();
      ctx.arc(0, y + er * 2.9, 0.12, Math.PI * 1.12, Math.PI * 1.88);
      ctx.arc(0, y + er * 2.9 + 0.055, 0.105, Math.PI * 1.88, Math.PI * 1.12, true);
      ctx.closePath();
      ctx.fill();
      both(() => {
        ctx.beginPath();
        ctx.arc(m.eyeX, y - er * 1.55, 0.026, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
  }
}

function scars(ctx: Ctx, look: HumanoidLook, m: FaceMap, er: number) {
  const s = look.face.scar;
  if (s === 'none') return;
  const cut = (x0: number, y0: number, x1: number, y1: number, ticks = 0) => {
    ctx.strokeStyle = 'rgb(110 36 34 / 0.6)';
    ctx.lineWidth = 0.052;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.strokeStyle = 'rgb(255 214 200 / 0.75)';
    ctx.lineWidth = 0.024;
    ctx.stroke();
    ctx.lineWidth = 0.02;
    ctx.strokeStyle = 'rgb(120 44 40 / 0.6)';
    const l = Math.hypot(x1 - x0, y1 - y0);
    for (let i = 1; i <= ticks; i++) {
      const t = i / (ticks + 1);
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const nx = (-(y1 - y0) / l) * 0.05;
      const ny = ((x1 - x0) / l) * 0.05;
      ctx.beginPath();
      ctx.moveTo(px - nx, py - ny);
      ctx.lineTo(px + nx, py + ny);
      ctx.stroke();
    }
  };
  if (s === 'eye') {
    cut(m.eyeX + 0.06, m.eyeY + er * 2.2, m.eyeX + 0.01, m.eyeY + er * 0.95);
    cut(m.eyeX - 0.02, m.eyeY - er * 0.9, m.eyeX - 0.08, m.eyeY - er * 2.4);
  } else if (s === 'cheek') cut(-0.32, m.noseY - 0.1, -0.74, m.noseY + 0.1, 3);
  else if (s === 'nose') cut(-0.24, m.noseY + 0.2, 0.22, m.noseY + 0.14);
  else if (s === 'lip') cut(0.12, m.mouthY + 0.15, 0.17, m.mouthY - 0.12);
  else {
    cut(0.42, m.noseY + 0.08, 0.7, m.noseY - 0.18);
    cut(0.7, m.noseY + 0.06, 0.44, m.noseY - 0.2);
  }
}

/** Where the features of the neutral anatomical head lie, on a square of two decimetres around (0, 7.15). */
export const REAL_FACE: FaceMap = { cx: 0, cy: 7.15, half: 1, z: [0, 0], eyeX: 0.33, eyeY: 0.13, eyeR: 0.12, noseY: -0.23, mouthY: -0.54, mouthW: 0.27, ballEyes: true, paintMouth: false };

/** Make-up, war paint, freckles and scars for real skin, and what shines or stands out: lips and scars. */
export function paintRealFace(look: HumanoidLook, size: number): FaceTextures | undefined {
  if (typeof document === 'undefined') return undefined;
  const make = (draw: (ctx: Ctx) => void): CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.translate(size / 2, size / 2);
      ctx.scale(size / 2, -size / 2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      draw(ctx);
    }
    const t = new CanvasTexture(canvas);
    t.anisotropy = 8;
    t.premultiplyAlpha = true;
    return t;
  };
  const soft = (ctx: Ctx, px: number, draw: () => void) => {
    ctx.save();
    ctx.filter = `blur(${(px * size) / 1024}px)`;
    draw();
    ctx.restore();
  };
  const upper = (ctx: Ctx) => {
    ctx.beginPath();
    ctx.moveTo(-0.25, -0.54);
    ctx.quadraticCurveTo(-0.14, -0.465, -0.062, -0.43);
    ctx.quadraticCurveTo(-0.03, -0.425, 0, -0.447);
    ctx.quadraticCurveTo(0.03, -0.425, 0.062, -0.43);
    ctx.quadraticCurveTo(0.14, -0.465, 0.25, -0.54);
    ctx.quadraticCurveTo(0, -0.56, -0.25, -0.54);
    ctx.fill();
  };
  const lower = (ctx: Ctx) => {
    ctx.beginPath();
    ctx.moveTo(-0.24, -0.543);
    ctx.quadraticCurveTo(-0.15, -0.645, 0, -0.655);
    ctx.quadraticCurveTo(0.15, -0.645, 0.24, -0.543);
    ctx.quadraticCurveTo(0, -0.53, -0.24, -0.543);
    ctx.fill();
  };
  const f = look.face;
  const human = look.skin.texture === 'skin';
  const color = make((ctx) => {
    if (f.brows !== 'none') {
      // Skin shows darker between the hairs of a brow.
      const kind = f.brows;
      soft(ctx, 7, () => {
        ctx.fillStyle = alpha(mixHex(look.hair.color, '#1a1009', 0.45), 0.6);
        for (const s of [1, -1]) {
          const line = Array.from({ length: 13 }, (_, i) => browAt(kind, i / 12));
          ctx.beginPath();
          for (const { x, y, w } of line) ctx.lineTo(s * x, y + w * 0.75 - 7.15);
          for (const { x, y, w } of line.toReversed()) ctx.lineTo(s * x, y - w * 0.75 - 7.15);
          ctx.fill();
        }
      });
    }
    if (human) {
      const own = mixHex(look.skin.color, '#a4383c', 0.42);
      soft(ctx, 9, () => {
        ctx.fillStyle = f.lips ? alpha(f.lips, 0.82) : alpha(own, 0.62);
        upper(ctx);
        lower(ctx);
      });
      soft(ctx, 3, () => {
        ctx.strokeStyle = 'rgb(50 12 14 / 0.6)';
        ctx.lineWidth = 0.007;
        ctx.beginPath();
        ctx.moveTo(-0.24, -0.54);
        ctx.quadraticCurveTo(0, -0.548, 0.24, -0.54);
        ctx.stroke();
      });
    }
    skinDetails(ctx, { ...look, face: { ...f, age: 0 }, hair: { ...look.hair, beard: 'none' } }, REAL_FACE);
    soft(ctx, 2, () => {
      warPaint(ctx, look, REAL_FACE, REAL_FACE.eyeR);
      scars(ctx, look, REAL_FACE, REAL_FACE.eyeR);
    });
  });
  color.colorSpace = SRGBColorSpace;
  const gloss = make((ctx) => {
    soft(ctx, 10, () => {
      ctx.fillStyle = f.lips ? 'rgb(255 0 0 / 0.9)' : 'rgb(255 0 0 / 0.5)';
      upper(ctx);
      lower(ctx);
    });
  });
  return { color, gloss, setBlink: () => {}, dispose: () => [color, gloss].forEach((t) => t.dispose()) };
}
