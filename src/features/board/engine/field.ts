/** The shape of the ground: gentle slopes between natural cells, clean edges around built floors. */

import { fbm2, noise2 } from '../model/rng';
import { terrainByCode, VOID } from '../model/terrain';
import { STEP, type Board, type Point } from '../model/types';
import { decksOf, propCovers } from '../model/props';
import { groundLayer } from './layers';

/** How far the ground lies under the surface of each liquid. */
const DEPTH = { water: 0.26, deep: 0.85, swamp: 0.2, lava: 0.34, acid: 0.32 } as const;
/** How far the surface of each liquid lies under the level of the cell. */
const DROP = { water: 0.08, deep: 0.08, swamp: 0.05, lava: 0.12, acid: 0.1 } as const;

const ease = (t: number) => (t <= 0.22 ? 0 : ((t - 0.22) / 0.78) ** 1.55);

/** Order of the nine heights that shape a cell: rows from north to south, west to east. */
const MIDDLE = 4;

export class HeightField {
  readonly width: number;
  readonly depth: number;
  /** Nine heights for each cell. */
  private readonly nine: Float32Array;
  /** Nine strengths of the small bumps for each cell. */
  private readonly rough: Float32Array;
  /** The cell is one level square without bumps. */
  readonly plain: Uint8Array;
  /** Height of the slab the board is cut from. */
  readonly floor: number;
  /** Level of the liquid over each cell, or -Infinity. */
  readonly liquid: Float32Array;
  /** Highest ground on the board. */
  readonly top: number;
  readonly board: Board;

  constructor(board: Board) {
    this.board = board;
    const { width, depth, ground, height } = board;
    this.width = width;
    this.depth = depth;
    const n = width * depth;
    this.nine = new Float32Array(n * 9);
    this.rough = new Float32Array(n * 9);
    this.plain = new Uint8Array(n);
    this.liquid = new Float32Array(n).fill(-Infinity);
    const own = new Float32Array(n);
    const laid = new Uint8Array(n);
    const bumps = new Float32Array(n);
    let lowest = Infinity;
    let highest = -Infinity;
    let hollow = false;
    for (let i = 0; i < n; i++) {
      const terrain = terrainByCode(ground[i]);
      if (ground[i] === VOID) {
        hollow = true;
        laid[i] = 2;
        continue;
      }
      const base = height[i] * STEP;
      own[i] = base;
      if (terrain.liquid) {
        own[i] = base - DEPTH[terrain.liquid] - DROP[terrain.liquid];
        this.liquid[i] = base - DROP[terrain.liquid];
      }
      laid[i] = terrain.laid ? 1 : 0;
      bumps[i] = groundLayer(terrain).bumps ?? 0;
      lowest = Math.min(lowest, own[i]);
      highest = Math.max(highest, base);
    }
    this.top = highest === -Infinity ? 0 : highest;
    this.floor = (lowest === Infinity ? 0 : lowest) - (hollow ? 1.8 : 0.95);

    const joined = (a: number, b: number) =>
      laid[a] === 0 && laid[b] === 0 && Math.abs(height[a] - height[b]) <= 1;
    const at = (x: number, z: number) => (x < 0 || z < 0 || x >= width || z >= depth ? -1 : z * width + x);

    for (let z = 0; z < depth; z++)
      for (let x = 0; x < width; x++) {
        const i = z * width + x;
        if (laid[i] === 2) continue;
        const o = i * 9;
        for (let row = -1; row <= 1; row++)
          for (let col = -1; col <= 1; col++) {
            const k = o + (row + 1) * 3 + col + 1;
            if (!row && !col) {
              this.nine[k] = own[i];
              this.rough[k] = bumps[i] * 0.3;
              continue;
            }
            if (!row || !col) {
              const j = at(x + col, z + row);
              const joins = j >= 0 && joined(i, j);
              this.nine[k] = joins ? (own[i] + own[j]) / 2 : own[i];
              this.rough[k] = joins ? (bumps[i] + bumps[j]) / 2 : j >= 0 && laid[j] === 0 ? bumps[i] : 0;
              continue;
            }
            // A corner is the average of all cells around it that hang together with this one.
            const ring = [i, at(x + col, z), at(x + col, z + row), at(x, z + row)];
            const member = [true, false, false, false];
            for (let pass = 0; pass < 3; pass++)
              for (let a = 0; a < 4; a++) {
                const b = (a + 1) % 4;
                if (ring[a] < 0 || ring[b] < 0 || !joined(ring[a], ring[b])) continue;
                if (member[a]) member[b] = true;
                else if (member[b]) member[a] = true;
              }
            let sum = 0;
            let count = 0;
            let wild = 0;
            let clean = false;
            for (let a = 0; a < 4; a++) {
              if (ring[a] < 0 || laid[ring[a]]) clean = true;
              if (!member[a]) continue;
              sum += own[ring[a]];
              wild += bumps[ring[a]];
              count++;
            }
            this.nine[k] = sum / count;
            this.rough[k] = clean ? 0 : wild / count;
          }
        let plain = true;
        for (let k = 0; k < 9 && plain; k++) {
          plain = Math.abs(this.nine[o + k] - own[i]) < 1e-4 && this.rough[o + k] === 0;
        }
        this.plain[i] = plain ? 1 : 0;
      }
  }

  private blend(values: Float32Array, cell: number, u: number, v: number): number {
    const o = cell * 9;
    const s = ease(Math.abs(u - 0.5) * 2);
    const t = ease(Math.abs(v - 0.5) * 2);
    const side = u < 0.5 ? 0 : 2;
    const mix = (row: number) => {
      const middle = values[o + row + 1];
      return middle + (values[o + row + side] - middle) * s;
    };
    const middle = mix(3);
    return t === 0 ? middle : middle + (mix(v < 0.5 ? 0 : 6) - middle) * t;
  }

  /** Height inside one cell; `u` and `v` run from 0 to 1. */
  inCell(cell: number, u: number, v: number): number {
    const base = this.blend(this.nine, cell, u, v);
    if (this.plain[cell]) return base;
    const amount = this.blend(this.rough, cell, u, v);
    if (amount < 0.01) return base;
    const x = (cell % this.width) + u;
    const z = Math.floor(cell / this.width) + v;
    return base + amount * ((noise2(x * 1.25, z * 1.25, 5) - 0.5) * 0.12 + (noise2(x * 3.6, z * 3.6, 9) - 0.5) * 0.055);
  }

  isVoid(x: number, z: number): boolean {
    return x < 0 || z < 0 || x >= this.width || z >= this.depth || this.board.ground[z * this.width + x] === VOID;
  }

  /** Height of the bare ground at any place on the board. */
  at(x: number, z: number): number {
    const cx = Math.min(this.width - 1, Math.max(0, Math.floor(x)));
    const cz = Math.min(this.depth - 1, Math.max(0, Math.floor(z)));
    const cell = cz * this.width + cx;
    if (this.board.ground[cell] === VOID) return 0;
    return this.inCell(cell, Math.min(1, Math.max(0, x - cx)), Math.min(1, Math.max(0, z - cz)));
  }

  /** Height where things float, stand or walk: the water, a bridge or the ground. */
  surface(p: Point): number {
    let y = this.at(p.x, p.z);
    const cx = Math.floor(p.x);
    const cz = Math.floor(p.z);
    if (cx >= 0 && cz >= 0 && cx < this.width && cz < this.depth) {
      const cell = cz * this.width + cx;
      const level = this.liquid[cell];
      // Waders stand on the bottom of shallow water; swimmers sink in to the shoulders.
      if (level > -Infinity) y = Math.max(y, level - 0.42);
    }
    for (const deck of decksOf(this.board)) {
      if (propCovers(deck.prop, deck.def, p, 0.05)) y = Math.max(y, deck.top);
    }
    return y;
  }

  /** What the pointer meets first at a place: the ground, or the water over it. */
  cover(x: number, z: number): number {
    const cx = Math.min(this.width - 1, Math.max(0, Math.floor(x)));
    const cz = Math.min(this.depth - 1, Math.max(0, Math.floor(z)));
    return Math.max(this.at(x, z), this.liquid[cz * this.width + cx]);
  }

  /** Level height of a cell, without slopes. */
  level(cell: number): number {
    return this.nine[cell * 9 + MIDDLE];
  }
}

/** Pushes cliff faces in and out so that they look like broken rock. */
export function crag(x: number, y: number, z: number): [number, number] {
  return [
    (fbm2(x * 1.3 + y * 0.9 + 40, z * 1.3 - y * 1.7, 21, 3) - 0.5) * 0.5,
    (fbm2(z * 1.3 - y * 1.1 + 90, x * 1.3 + y * 1.6, 33, 3) - 0.5) * 0.5,
  ];
}
