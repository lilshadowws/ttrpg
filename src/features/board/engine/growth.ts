/** Grass, flowers, reeds, pebbles and shells that grow by themselves on natural ground. */

import { Color, DoubleSide, Euler, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry } from 'three';
import { modelOf, shade, type Kit, type Tint } from '@/figures/props/kit';
import type { PropMaterial } from '@/figures/props/materials';
import { grassTuft, swaying } from '@/three';
import { propDefOr } from '../model/catalog';
import { hash2, noise2 } from '../model/rng';
import { terrainByCode, type TerrainDef } from '../model/terrain';
import type { Board } from '../model/types';
import type { HeightField } from './field';
import type { BoardLook } from './look';
import { regionOf } from './propLayer';

interface Sprout {
  /** Copies in each cell. */
  density: number;
  scale: readonly [number, number];
  colors?: readonly string[];
  shape: 'tuft' | ((k: Kit) => void);
  versions?: number;
  /** Grows in patches: how much of the ground is left bare. */
  bare?: number;
  tilt?: number;
  shadow?: boolean;
}

const flower = (petal: Tint, heart: Tint) => (k: Kit) => {
  k.tube('blade', [[0, 0, 0], [0.01, 0.09, 0.006], [0, 0.17, 0]], [0.005, 0.0035, 0.003], '#6d9440', { sides: 3, steps: 1 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    k.add(
      'blade',
      {
        position: [0, 0.17, 0, Math.cos(a - 0.45) * 0.026, 0.182, Math.sin(a - 0.45) * 0.026, Math.cos(a) * 0.04, 0.178, Math.sin(a) * 0.04, Math.cos(a + 0.45) * 0.026, 0.182, Math.sin(a + 0.45) * 0.026],
        normal: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
        index: [0, 2, 1, 0, 3, 2],
      },
      petal,
    );
  }
  k.ball('blade', [0.011, 0.008, 0.011], 0, 0.178, 0, { color: heart, sides: 5 });
};

const stone = (color: Tint) => (k: Kit) => k.rock('stone', 0.11, 0.07, 0.09, 0, -0.012, 0, { detail: 1, color });

const PLANTS: Record<NonNullable<TerrainDef['scatter']>, readonly Sprout[]> = {
  grass: [
    { density: 15, scale: [0.6, 1.25], colors: ['#4f7a2e', '#7da03f', '#95a94a'], shape: 'tuft', bare: 0.16, tilt: 0.14 },
    { density: 0.35, scale: [0.7, 1.1], shape: flower('#f7f3e6', '#f2c94c'), bare: 0.5 },
    { density: 0.18, scale: [0.4, 1.2], shape: stone('#c9c4ba'), versions: 3, shadow: true },
  ],
  meadow: [
    { density: 15, scale: [0.7, 1.45], colors: ['#5f8a33', '#8fae46', '#aab452'], shape: 'tuft', bare: 0.1, tilt: 0.16 },
    { density: 1.7, scale: [0.8, 1.35], shape: flower('#f7f3e6', '#f2c94c'), bare: 0.38 },
    { density: 1.1, scale: [0.8, 1.3], shape: flower('#d9527c', '#ffd9a0'), bare: 0.5 },
    { density: 1.1, scale: [0.8, 1.3], shape: flower('#7f74dd', '#fff0b0'), bare: 0.5 },
  ],
  dry: [
    { density: 11, scale: [0.6, 1.5], colors: ['#a8954a', '#c4ae5e', '#8d7a3a'], shape: 'tuft', bare: 0.26, tilt: 0.2 },
    { density: 0.3, scale: [0.4, 1.2], shape: stone('#c9b99a'), versions: 3, shadow: true },
  ],
  pebbles: [{ density: 1.5, scale: [0.35, 1.35], shape: stone('#c4bcae'), versions: 4, bare: 0.3, shadow: true }],
  reeds: [
    {
      density: 1.5,
      scale: [0.7, 1.3],
      bare: 0.46,
      versions: 3,
      shape: (k) => {
        for (let i = 0; i < 6; i++) {
          const [x, z] = [k.range(-0.1, 0.1), k.range(-0.1, 0.1)];
          const h = k.range(0.35, 0.62);
          k.tube('blade', [[x, -0.05, z], [x * 1.2, h * 0.5, z * 1.2], [x * 1.7, h, z * 1.7]], [0.009, 0.007, 0.003], shade('#7f9148', k.range(0.75, 1.15)), { sides: 3, steps: 2 });
          if (i < 3) k.ball('blade', [0.016, 0.06, 0.016], x * 1.68, h - 0.02, z * 1.68, { color: '#6d4426', sides: 5 });
        }
      },
    },
  ],
  leaves: [
    {
      density: 6,
      scale: [0.7, 1.5],
      versions: 6,
      tilt: 0.35,
      shape: (k) => {
        const c = k.pick(['#c4551d', '#d98a2b', '#a53a18', '#8a5a26', '#c9a03a']);
        k.add('paint', { position: [0, 0.006, 0, 0.03, 0.016, 0.018, 0.075, 0.008, 0, 0.03, 0.016, -0.018], normal: [0, 1, 0, 0, 1, 0.2, 0, 1, 0, 0, 1, -0.2], index: [0, 1, 2, 0, 2, 3] }, c);
      },
    },
    { density: 3, scale: [0.5, 1], colors: ['#7c7a3a', '#9a8c46'], shape: 'tuft', bare: 0.55, tilt: 0.2 },
  ],
  ferns: [
    { density: 8, scale: [0.6, 1.3], colors: ['#3f6d2c', '#5b8a38', '#74993e'], shape: 'tuft', bare: 0.34, tilt: 0.16 },
    {
      density: 0.6,
      scale: [0.6, 1.2],
      bare: 0.42,
      versions: 3,
      shape: (k) => {
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9 + k.random() * 0.3;
          const l = k.range(0.16, 0.26);
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const w = 0.035;
          k.add(
            'blade',
            {
              position: [0, 0.01, 0, c * l * 0.5 - s * w, l * 0.55, s * l * 0.5 + c * w, c * l * 0.5 + s * w, l * 0.55, s * l * 0.5 - c * w, c * l, l * 0.42, s * l],
              normal: [c * 0.3, 0.9, s * 0.3, 0, 1, 0, 0, 1, 0, 0, 1, 0],
              index: [0, 1, 2, 1, 3, 2],
            },
            shade('#5a8a38', k.range(0.75, 1.2)),
          );
        }
      },
    },
    { density: 0.3, scale: [0.5, 1.2], shape: stone('#aeb09a'), versions: 3, shadow: true },
  ],
  snow: [{ density: 0.5, scale: [0.6, 1.7], versions: 3, shape: (k) => k.ball('snow', [0.13, 0.045, 0.1], 0, 0, 0, { sides: 8 }), shadow: false }],
  shells: [
    { density: 0.5, scale: [0.6, 1.2], versions: 4, shadow: true, shape: (k) => k.lathe('paint', [[0.001, 0], [0.022, 0.008], [0.028, 0.02], [0.012, 0.045], [0.001, 0.06]], 0, 0.01, 0, { rx: 1.25, sides: 8, color: k.pick(['#f2ddc6', '#e8b9a4', '#d9c7e0', '#f6efe2']) }) },
    { density: 0.5, scale: [0.35, 1], shape: stone('#d8c7a4'), versions: 3, shadow: true },
  ],
  bones: [
    {
      density: 0.35,
      scale: [0.7, 1.2],
      versions: 3,
      shadow: true,
      shape: (k) => {
        const l = k.range(0.05, 0.09);
        k.rod('bone', [-l, 0.012, 0], [l, 0.014, 0.02], 0.009, 0.009, undefined, 5);
        for (const s of [-1, 1]) k.ball('bone', 0.015, s * l, 0.014, s * 0.008, { sides: 6 });
      },
    },
    { density: 1, scale: [0.35, 1.1], shape: stone('#8d8580'), versions: 3, shadow: true },
  ],
  crystals: [
    {
      density: 0.9,
      scale: [0.5, 1.4],
      versions: 4,
      bare: 0.4,
      shape: (k) => {
        for (let i = 0; i < 4; i++) k.gem('crystal', k.range(0.018, 0.034), k.range(0.1, 0.22), k.range(-0.05, 0.05), 0.02, k.range(-0.05, 0.05), { rx: k.range(-0.5, 0.5), rz: k.range(-0.5, 0.5), sides: 5, color: k.pick(['#b89dff', '#8fc6ff']) });
      },
    },
  ],
  sprouts: [
    { density: 4, scale: [0.5, 1.1], colors: ['#7a4f94', '#9a6bb0', '#5f7f8a'], shape: 'tuft', bare: 0.4, tilt: 0.2 },
    {
      density: 1.1,
      scale: [0.6, 1.5],
      versions: 4,
      bare: 0.35,
      shape: (k) => {
        const c = k.pick(['#6fe0c8', '#d08af0', '#8fb8ff']);
        k.tube('blade', [[0, -0.01, 0], [0.01, 0.07, 0]], [0.012, 0.009], '#e4dcd2', { sides: 5, steps: 1 });
        k.lathe('shine', [[0.008, 0], [0.045, -0.004], [0.03, 0.026], [0.001, 0.034]], 0.01, 0.068, 0, { sides: 8, color: c });
      },
    },
  ],
};

const helper = { p: new Vector3(), q: new Quaternion(), s: new Vector3(), e: new Euler() };

export class Growth {
  readonly group = new Group();
  private readonly look: BoardLook;
  private readonly density: number;
  private readonly tuftMaterial: MeshStandardMaterial;
  private key = '';

  constructor(look: BoardLook, density: number) {
    this.look = look;
    this.density = density;
    this.group.name = 'growth';
    this.tuftMaterial = look.thin(look.adopt(swaying(new MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: DoubleSide }), 1.4)), 0.55);
  }

  /** Grows everything again when the ground or the big props changed. */
  set(board: Board, field: HeightField) {
    const { width, depth, ground } = board;
    const blocked = new Uint8Array(width * depth * 9);
    let props = '';
    for (const id in board.props) {
      const prop = board.props[id];
      const def = propDefOr(prop.kind);
      // Trees and bushes may have grass around them; floors, tents and houses may not.
      if (def.group === 'plants' || def.group === 'light' || (def.radius < 0.24 && !def.box)) continue;
      const r = (def.group === 'trees' ? def.radius * 0.5 : def.box ? Math.max(def.box[0], def.box[1]) / 2 : def.radius) * prop.scale;
      props += `${prop.kind}${prop.x.toFixed(1)},${prop.z.toFixed(1)},${prop.rot.toFixed(1)};`;
      const [s, c] = [Math.sin(prop.rot), Math.cos(prop.rot)];
      for (let j = Math.floor((prop.z - r) * 3); j <= (prop.z + r) * 3; j++)
        for (let i = Math.floor((prop.x - r) * 3); i <= (prop.x + r) * 3; i++) {
          if (i < 0 || j < 0 || i >= width * 3 || j >= depth * 3) continue;
          const [dx, dz] = [(i + 0.5) / 3 - prop.x, (j + 0.5) / 3 - prop.z];
          const inside = def.box
            ? Math.abs(dx * c - dz * s) <= (def.box[0] / 2) * prop.scale && Math.abs(dx * s + dz * c) <= (def.box[1] / 2) * prop.scale
            : Math.hypot(dx, dz) <= r;
          if (inside) blocked[j * width * 3 + i] = 1;
        }
    }
    const key = `${width}|${ground.join()}|${board.height.join()}|${props}`;
    if (key === this.key) return;
    this.key = key;
    this.clear();

    const places = new Map<string, { sprout: Sprout; version: number; at: number[] }>();
    // Large boards get thinner growth, so that they stay quick.
    const thin = this.density * Math.min(1, 1500 / Math.max(1, ground.length)) ** 0.5;
    for (let cell = 0; cell < ground.length; cell++) {
      const { scatter } = terrainByCode(ground[cell]);
      if (!scatter) continue;
      const x0 = cell % width;
      const z0 = Math.floor(cell / width);
      PLANTS[scatter].forEach((sprout, which) => {
        const expected = sprout.density * thin * (sprout.shape === 'tuft' ? 1 : Math.max(1, 0.5 / Math.max(0.2, thin)));
        const count = Math.floor(expected) + (hash2(cell, which, 77) < expected % 1 ? 1 : 0);
        for (let i = 0; i < count; i++) {
          const x = x0 + hash2(cell, i, which * 13 + 1);
          const z = z0 + hash2(cell, i, which * 13 + 2);
          const patch = noise2(x * 0.55 + which * 9, z * 0.55, 31) * 0.7 + noise2(x * 1.9, z * 1.9 + which * 5, 32) * 0.3;
          if (patch < (sprout.bare ?? 0) + 0.08) continue;
          if (blocked[Math.floor(z * 3) * width * 3 + Math.floor(x * 3)]) continue;
          const y = field.at(x, z);
          const level = field.liquid[cell];
          if (level > -Infinity && scatter !== 'reeds' && scatter !== 'shells') continue;
          if (level > -Infinity && level - y > 0.34) continue;
          const version = Math.floor(hash2(cell, i, which * 13 + 3) * (sprout.versions ?? 1));
          const id = `${scatter}${which}|${version}${regionOf(field, x, z)}`;
          let list = places.get(id);
          if (!list) places.set(id, (list = { sprout, version, at: [] }));
          list.at.push(x, y, z, hash2(cell, i, which * 13 + 4), hash2(cell, i, which * 13 + 5), hash2(cell, i, which * 13 + 6));
        }
      });
    }
    for (const [id, { sprout, version, at }] of places) this.plant(id, sprout, version, at);
  }

  private plant(id: string, sprout: Sprout, version: number, at: number[]) {
    const count = at.length / 6;
    const parts: { geometry: BufferGeometry; material: MeshStandardMaterial; kind: PropMaterial | 'tuft' }[] =
      sprout.shape === 'tuft'
        ? [{ geometry: grassTuft(), material: this.tuftMaterial, kind: 'tuft' }]
        : modelOf(`growth|${id.split('@')[0]}`, version * 19 + 3, sprout.shape).parts.map((part) => ({ geometry: part.geometry, material: this.look.part(part.material), kind: part.material }));
    const matrix = new Matrix4();
    const color = new Color();
    const other = new Color();
    for (const { geometry, material, kind } of parts) {
      const mesh = new InstancedMesh(geometry, material, count);
      for (let i = 0; i < count; i++) {
        const [x, y, z, turn, size, tone] = at.slice(i * 6, i * 6 + 6);
        const scale = sprout.scale[0] + (sprout.scale[1] - sprout.scale[0]) * size;
        helper.e.set((tone - 0.5) * 2 * (sprout.tilt ?? 0), turn * Math.PI * 2, 0, 'YXZ');
        matrix.compose(helper.p.set(x, y - 0.004, z), helper.q.setFromEuler(helper.e), helper.s.setScalar(scale));
        mesh.setMatrixAt(i, matrix);
        if (kind === 'tuft' && sprout.colors) {
          const t = tone * (sprout.colors.length - 1);
          const k = Math.min(sprout.colors.length - 2, Math.floor(t));
          mesh.setColorAt(i, color.set(sprout.colors[k]).lerp(other.set(sprout.colors[k + 1]), t - k));
        }
      }
      mesh.castShadow = sprout.shadow === true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    }
  }

  private clear() {
    for (const child of this.group.children) (child as InstancedMesh).dispose();
    this.group.clear();
  }

  dispose() {
    this.clear();
    this.key = '';
    this.tuftMaterial.dispose();
  }
}
