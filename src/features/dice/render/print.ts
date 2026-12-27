/**
 * THE PRINT ON A DIE
 * Every number, rune and picture of a die is drawn once into one texture, a cell for each face. The texture holds
 * the distance to the edge of the ink instead of the ink itself. So the shader can draw sharp numbers at any size,
 * put an outline around them, let them glow and carve them into the material.
 */
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RedFormat,
  SRGBColorSpace,
  UnsignedByteType,
  type Texture,
} from 'three';
import { assets } from '@/core/storage';
import { ICONS, type IconId } from '../design/icons';
import type { DieDesign } from '../design/types';
import type { DieShape, PrintSlot, PrintWindow } from '../geometry/shapes';
import { cross, dot, sub } from '../geometry/vec';
import { canvasFont, loadDieFont } from './fonts';
import { facePrint, pipPlaces, type FaceKind, type FacePrint } from './labels';

export interface PrintOptions {
  shape: DieShape;
  kind: FaceKind;
  faces?: readonly string[];
  design: Pick<DieDesign, 'font' | 'numerals' | 'printSize' | 'faces'>;
}

export interface PrintAtlas {
  /** Distance to the ink: 0.5 on its edge, more inside. One step from 0 to 1 is `spread` cell widths. */
  texture: Texture;
  /** Coloured pictures, or null when the die has none. */
  picture: Texture | null;
  columns: number;
  rows: number;
  spread: number;
}

/** One step from 0 to 1 in a distance picture, in picture widths. */
export const SPREAD = 0.2;
const FAR = 1e20;

export const printKey = (options: PrintOptions): string =>
  JSON.stringify([
    options.shape.id,
    options.kind,
    options.faces ?? 0,
    options.design.font,
    options.design.numerals,
    options.design.printSize,
    options.design.faces[String(options.shape.sides)] ?? 0,
    options.design.faces.any ?? 0,
  ]);

const cache = new Map<string, Promise<PrintAtlas>>();

/** The print texture for a die. The same options give the same texture. */
export function printAtlas(options: PrintOptions): Promise<PrintAtlas> {
  const key = printKey(options);
  let job = cache.get(key);
  if (!job) {
    job = drawAtlas(options);
    cache.set(key, job);
    job.catch(() => cache.delete(key));
    if (cache.size > 90) {
      const [oldest] = cache.keys();
      void cache.get(oldest)?.then((atlas) => {
        atlas.texture.dispose();
        atlas.picture?.dispose();
      });
      cache.delete(oldest);
    }
  }
  return job;
}

const cellPixels = (count: number): number => (count <= 2 ? 384 : count <= 6 ? 256 : count <= 12 ? 208 : count <= 30 ? 176 : count <= 60 ? 112 : 96);

async function drawAtlas({ shape, kind, faces, design }: PrintOptions): Promise<PrintAtlas> {
  const { windows } = shape;
  const values = [...new Set(windows.flatMap((w) => w.slots.map((s) => s.value)))];
  const prints = new Map(values.map((v) => [v, facePrint(v, { sides: shape.sides, kind, faces, design })]));
  const all = [...prints.values()];
  const jobs: Promise<unknown>[] = [];
  if (all.some((p) => p.kind === 'text')) jobs.push(loadDieFont(design.font));
  if (all.some((p) => p.kind === 'runes')) jobs.push(loadDieFont('runes'));
  const pictures = new Map<string, ImageBitmap>();
  for (const print of all) {
    if (print.kind !== 'image') continue;
    jobs.push(
      (async () => {
        const blob = await assets.get(print.asset);
        if (blob) pictures.set(print.asset, await createImageBitmap(blob));
      })().catch(() => {}),
    );
  }
  await Promise.all(jobs);

  const size = cellPixels(windows.length);
  const columns = Math.ceil(Math.sqrt(windows.length));
  const rows = Math.ceil(windows.length / columns);
  const data = new Uint8Array(columns * size * rows * size);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const pen = new Pen(ctx, design, all, shape);
  let pictureCanvas: HTMLCanvasElement | null = null;
  if (pictures.size) {
    pictureCanvas = document.createElement('canvas');
    pictureCanvas.width = columns * size;
    pictureCanvas.height = rows * size;
  }

  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    for (const slot of w.slots) {
      const print = prints.get(slot.value)!;
      if (print.kind === 'image') {
        const image = pictures.get(print.asset);
        if (image && pictureCanvas) drawPicture(pictureCanvas, image, w, slot, (i % columns) * size, Math.floor(i / columns) * size, size);
        continue;
      }
      place(ctx, w, slot, size, 0, 0);
      pen.draw(print, slot);
    }
    writeDistance(ctx.getImageData(0, 0, size, size).data, size, data, columns * size, (i % columns) * size, Math.floor(i / columns) * size);
    // Many faces take a while. Give the page a chance to draw in between.
    if (i % 12 === 11) await new Promise((next) => setTimeout(next));
  }

  const texture = new DataTexture(data, columns * size, rows * size, RedFormat, UnsignedByteType);
  finish(texture);
  texture.unpackAlignment = 1;
  texture.colorSpace = NoColorSpace;
  let picture: CanvasTexture | null = null;
  if (pictureCanvas) {
    picture = new CanvasTexture(pictureCanvas);
    picture.flipY = false;
    finish(picture);
    picture.colorSpace = SRGBColorSpace;
  }
  for (const image of pictures.values()) image.close();
  return { texture, picture, columns, rows, spread: SPREAD };
}

function finish(texture: Texture) {
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
}

/** Puts the origin in the middle of a slot, y up along the slot, one unit is one die radius. */
function place(ctx: CanvasRenderingContext2D, w: PrintWindow, slot: PrintSlot, size: number, x: number, y: number) {
  const offset = sub(slot.centre, w.centre);
  const px = size / 2 / w.half;
  const [ux, uy] = [dot(slot.up, w.right), dot(slot.up, w.up)];
  const n = cross(w.right, w.up);
  const slotRight = cross(slot.up, n);
  const [rx, ry] = [dot(slotRight, w.right), dot(slotRight, w.up)];
  ctx.setTransform(rx * px, -ry * px, -ux * px, uy * px, x + size / 2 + dot(offset, w.right) * px, y + size / 2 - dot(offset, w.up) * px);
}

function drawPicture(canvas: HTMLCanvasElement, image: ImageBitmap, w: PrintWindow, slot: PrintSlot, x: number, y: number, size: number) {
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  place(ctx, w, slot, size, x, y);
  // Pictures may fill the face: the shader cuts them off at its edge.
  const box = Math.max(slot.size * 1.7, w.half * 1.6);
  const fit = box / Math.max(image.width, image.height);
  ctx.drawImage(image, (-image.width * fit) / 2, (-image.height * fit) / 2, image.width * fit, image.height * fit);
  ctx.restore();
}

/** Draws labels so that all numbers of a die have the same height. */
class Pen {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly design: PrintOptions['design'];
  /** Font height for a box of height 1. */
  private readonly unit: number;
  private readonly aspect: number;

  constructor(ctx: CanvasRenderingContext2D, design: PrintOptions['design'], prints: FacePrint[], shape: DieShape) {
    this.ctx = ctx;
    this.design = design;
    // The same box that the shape reserved for its numbers.
    const digits = String(shape.sides).length;
    this.aspect = shape.body === 'tetrahedron' ? 1.05 : digits <= 1 ? 0.86 : digits === 2 ? 1.28 : 1.8;
    let unit = Infinity;
    for (const print of prints) {
      if (print.kind !== 'text' && print.kind !== 'runes') continue;
      if (print.kind === 'text' && print.text.length > 4) continue;
      unit = Math.min(unit, this.fit(print));
    }
    this.unit = Number.isFinite(unit) ? unit : 1;
  }

  private measure(print: Extract<FacePrint, { kind: 'text' | 'runes' }>) {
    this.ctx.font = canvasFont(print.kind === 'runes' ? 'runes' : this.design.font, 100);
    this.ctx.textAlign = 'left';
    this.ctx.textBaseline = 'alphabetic';
    const m = this.ctx.measureText(print.text);
    return { left: -m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, top: m.actualBoundingBoxAscent, bottom: -m.actualBoundingBoxDescent };
  }

  /** Font size that fits the text into a box of height 1. */
  private fit(print: Extract<FacePrint, { kind: 'text' | 'runes' }>): number {
    const m = this.measure(print);
    const [width, height] = [Math.max(1, m.right - m.left), Math.max(1, m.top - m.bottom)];
    return Math.min((this.aspect * 100) / width, 100 / height, 100 / 60);
  }

  draw(print: FacePrint, slot: PrintSlot) {
    const { ctx } = this;
    const size = slot.size * this.design.printSize;
    ctx.fillStyle = '#000';
    if (print.kind === 'none' || print.kind === 'image') return;
    if (print.kind === 'pips') {
      const r = print.count > 9 ? 0.13 : print.count > 6 ? 0.155 : 0.18;
      const spread = size * 0.56;
      for (const [x, y] of pipPlaces(print.count)) {
        ctx.beginPath();
        ctx.arc(x * spread, -y * spread, r * size, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (print.kind === 'icon') {
      const icon = ICONS[print.icon as IconId];
      if (!icon) return;
      const s = (size * 1.22) / 512;
      ctx.scale(s, s);
      ctx.translate(-256, -256);
      ctx.fill(new Path2D(icon.path));
      return;
    }
    const long = print.kind === 'text' && print.text.length > 4;
    const px = (long ? Math.min(this.fit(print), this.unit) : this.unit) * size;
    const m = this.measure(print);
    const s = px / 100;
    ctx.scale(s, s);
    const lift = print.kind === 'text' && print.underline ? 7 : 0;
    ctx.fillText(print.text, -(m.left + m.right) / 2, (m.top + m.bottom) / 2 - lift);
    if (print.kind === 'text' && print.underline) {
      const width = Math.min(m.right - m.left, 70) * 0.8;
      ctx.fillRect(-width / 2, (m.top - m.bottom) / 2 + 5 - lift, width, 9);
    }
  }
}

/* ------------------------------------------------------------------------------------------- distance */

let scratch: { outer: Float64Array; inner: Float64Array; f: Float64Array; z: Float64Array; v: Uint16Array } | null = null;

/** Turns a drawing of any size into one distance picture, for emblems. */
export function distancePicture(ctx: CanvasRenderingContext2D, size: number): DataTexture {
  const data = new Uint8Array(size * size);
  writeDistance(ctx.getImageData(0, 0, size, size).data, size, data, size, 0, 0);
  const texture = new DataTexture(data, size, size, RedFormat, UnsignedByteType);
  finish(texture);
  texture.unpackAlignment = 1;
  texture.colorSpace = NoColorSpace;
  return texture;
}

/** Turns ink into distance (Felzenszwalb and Huttenlocher), keeping the soft edge of the canvas for accuracy. */
function writeDistance(pixels: Uint8ClampedArray, size: number, out: Uint8Array, stride: number, x0: number, y0: number) {
  const total = size * size;
  if (!scratch || scratch.outer.length < total) {
    scratch = {
      outer: new Float64Array(total),
      inner: new Float64Array(total),
      f: new Float64Array(size),
      z: new Float64Array(size + 1),
      v: new Uint16Array(size),
    };
  }
  const { outer, inner } = scratch;
  let some = false;
  for (let i = 0; i < total; i++) {
    const a = pixels[i * 4 + 3] / 255;
    if (a === 0) {
      outer[i] = FAR;
      inner[i] = 0;
      continue;
    }
    some = true;
    if (a === 1) {
      outer[i] = 0;
      inner[i] = FAR;
    } else {
      const d = 0.5 - a;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  if (!some) return;
  transform(outer, size);
  transform(inner, size);
  const range = SPREAD * size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const d = Math.sqrt(inner[i]) - Math.sqrt(outer[i]);
      // The last pixels stay empty, so that neighbours in the texture do not touch.
      const border = Math.min(x, y, size - 1 - x, size - 1 - y);
      const value = Math.round(255 * Math.min(1, Math.max(0, 0.5 + d / range)));
      out[(y0 + y) * stride + x0 + x] = border < 2 ? Math.min(value, 90) : value;
    }
  }
}

function transform(grid: Float64Array, n: number) {
  const { f, z, v } = scratch!;
  for (let x = 0; x < n; x++) line(grid, x, n, n, f, z, v);
  for (let y = 0; y < n; y++) line(grid, y * n, 1, n, f, z, v);
}

function line(grid: Float64Array, offset: number, step: number, n: number, f: Float64Array, z: Float64Array, v: Uint16Array) {
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  f[0] = grid[offset];
  for (let q = 1, k = 0; q < n; q++) {
    let s: number;
    f[q] = grid[offset + q * step];
    const q2 = q * q;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  for (let q = 0, k = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k];
    grid[offset + q * step] = f[r] + (q - r) * (q - r);
  }
}
