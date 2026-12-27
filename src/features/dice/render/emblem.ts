/** Draws the picture in the middle of a tray, and the band of runes for its rim. */
import { DataTexture, NoColorSpace, RedFormat, SRGBColorSpace, CanvasTexture, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter, type Texture } from 'three';
import { assets } from '@/core/storage';
import { seeded } from '@/core/random';
import { ICONS, type IconId } from '../design/icons';
import type { TrayDesign } from '../design/types';
import { canvasFont, loadDieFont } from './fonts';
import { distancePicture } from './print';

const SIZE = 640;

export interface Emblem {
  /** Distance picture, see print.ts. */
  mark: Texture | null;
  /** A picture of the player's own, in colour. */
  picture: Texture | null;
}

const emblemKey = (d: TrayDesign) => JSON.stringify([d.emblem, d.emblemRing]);
const cache = new Map<string, Promise<Emblem>>();

export function emblemFor(design: TrayDesign): Promise<Emblem> {
  const key = emblemKey(design);
  let job = cache.get(key);
  if (!job) {
    job = draw(design);
    cache.set(key, job);
    job.catch(() => cache.delete(key));
    if (cache.size > 16) cache.delete(cache.keys().next().value!);
  }
  return job;
}

async function draw({ emblem, emblemRing }: TrayDesign): Promise<Emblem> {
  if (emblem.kind === 'none' && emblemRing === 'none') return { mark: null, picture: null };
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.scale(SIZE / 2, SIZE / 2);
  ctx.fillStyle = ctx.strokeStyle = '#000';
  let picture: Texture | null = null;
  const inner = emblemRing === 'none' ? 0.92 : emblemRing === 'rays' ? 0.6 : 0.64;

  if (emblem.kind === 'icon') {
    const icon = ICONS[emblem.icon as IconId];
    if (icon) {
      ctx.save();
      const s = (inner * 1.55) / 512;
      ctx.scale(s, s);
      ctx.translate(-256, -256);
      ctx.fill(new Path2D(icon.path));
      ctx.restore();
    }
  } else if (emblem.kind === 'text' && emblem.text.trim()) {
    await loadDieFont('cinzel');
    ctx.save();
    ctx.font = canvasFont('cinzel', 100);
    const words = emblem.text.trim().slice(0, 40).split(/\s+/);
    // Up to three lines of about the same length.
    const lines: string[] = [];
    const wanted = Math.min(3, Math.ceil(words.join(' ').length / 11));
    const per = words.join(' ').length / wanted;
    for (const word of words) {
      const last = lines.at(-1);
      if (last === undefined || (last.length + word.length / 2 > per && lines.length < wanted)) lines.push(word);
      else lines[lines.length - 1] = `${last} ${word}`;
    }
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
    const s = Math.min((inner * 1.8) / width, (inner * 1.5) / (lines.length * 100));
    ctx.scale(s, s);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * 102 + 4));
    ctx.restore();
  } else if (emblem.kind === 'image') {
    picture = await loadPicture(emblem.asset, inner);
  }

  if (emblemRing !== 'none') {
    ctx.lineWidth = 0.022;
    circle(ctx, 0.93);
    if (emblemRing === 'line') {
      ctx.lineWidth = 0.01;
      circle(ctx, 0.875);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4 + 0.125) * Math.PI * 2;
        diamond(ctx, Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.055, a);
      }
    } else if (emblemRing === 'rays') {
      ctx.lineWidth = 0.012;
      circle(ctx, 0.68);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const long = i % 2 === 0;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0.71, -0.028);
        ctx.lineTo(long ? 0.9 : 0.82, 0);
        ctx.lineTo(0.71, 0.028);
        ctx.fill();
        ctx.restore();
      }
    } else {
      ctx.lineWidth = 0.012;
      circle(ctx, 0.72);
      await loadDieFont('runes');
      const letters = [...'ᚠᚢᚦᚬᚱᚴᚼᚾᛁᛅᛋᛏᛒᛚᛘᛦᛮᛯᛰᛟᛞᛇᛈᛉ'];
      ctx.font = canvasFont('runes', 100);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      letters.forEach((letter, i) => {
        ctx.save();
        ctx.rotate((i / letters.length) * Math.PI * 2);
        ctx.translate(0, -0.825);
        ctx.scale(0.0013, 0.0013);
        ctx.fillText(letter, 0, 6);
        ctx.restore();
      });
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { mark: distancePicture(ctx, SIZE), picture };
}

function circle(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(0, r * 0.7);
  ctx.lineTo(-r, 0);
  ctx.lineTo(0, -r * 0.7);
  ctx.fill();
  ctx.restore();
}

async function loadPicture(asset: string, inner: number): Promise<Texture | null> {
  try {
    const blob = await assets.get(asset);
    if (!blob) return null;
    const image = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;
    const box = 1024 * inner;
    ctx.beginPath();
    ctx.arc(512, 512, box / 2, 0, Math.PI * 2);
    ctx.clip();
    const fit = box / Math.min(image.width, image.height);
    ctx.drawImage(image, 512 - (image.width * fit) / 2, 512 - (image.height * fit) / 2, image.width * fit, image.height * fit);
    image.close();
    const texture = new CanvasTexture(canvas);
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  } catch {
    return null;
  }
}

let runeBand: Promise<{ texture: Texture; count: number }> | null = null;

/** Sixteen runes next to each other, each in a square of its own. */
export function runeStrip(): Promise<{ texture: Texture; count: number }> {
  runeBand ??= (async () => {
    await loadDieFont('runes');
    const letters = [...'ᚠᚢᚦᚱᚾᛁᛏᛒᛚᛘᛟᛞᛇᛈᛉᛋ'];
    const cell = 96;
    const data = new Uint8Array(cell * cell * letters.length);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = cell;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    letters.forEach((letter, i) => {
      ctx.clearRect(0, 0, cell, cell);
      ctx.font = canvasFont('runes', cell * 0.72);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, cell / 2, cell / 2 + 4);
      const picture = distancePicture(ctx, cell);
      const pixels = picture.image.data as unknown as Uint8Array;
      for (let y = 0; y < cell; y++) data.set(pixels.subarray(y * cell, (y + 1) * cell), y * cell * letters.length + i * cell);
      picture.dispose();
    });
    const texture = new DataTexture(data, cell * letters.length, cell, RedFormat, UnsignedByteType);
    texture.unpackAlignment = 1;
    texture.colorSpace = NoColorSpace;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return { texture, count: letters.length };
  })();
  return runeBand;
}

/** A steady order of runes for a tray. */
export function runeOrder(count: number, letters: number, seed: number): number[] {
  const random = seeded(seed);
  let last = -1;
  return Array.from({ length: count }, () => {
    let next = Math.floor(random() * letters);
    if (next === last) next = (next + 1) % letters;
    last = next;
    return next;
  });
}
