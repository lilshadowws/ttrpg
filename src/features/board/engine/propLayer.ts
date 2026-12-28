/** All props on the board. Copies of the same model are drawn in one call. */

import { Color, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { propModel, type Flame, type Model } from '@/figures/props';
import { propDefOr } from '../model/catalog';
import { hash2 } from '../model/rng';
import type { Board, Id, Prop } from '../model/types';
import type { HeightField } from './field';
import type { BoardLook } from './look';

interface Crowd {
  signature: string;
  meshes: InstancedMesh[];
  movers: { group: Group; kind: Model['moving'][number]['kind']; axis: 'x' | 'y' | 'z'; speed: number; phase: number; rest: Matrix4 }[];
}

/** On large boards, copies are drawn in groups by region, so that those out of sight and out of the shadow's reach cost nothing. */
const REGION = 28;
const LARGE = 1800;
export function regionOf(field: Pick<HeightField, 'width' | 'depth'>, x: number, z: number): string {
  return field.width * field.depth > LARGE ? `@${Math.floor(x / REGION)},${Math.floor(z / REGION)}` : '';
}

const UP = new Vector3(0, 1, 0);

/** Height of a prop's foot. Long ones, such as bridges, rest on both of their ends. */
export function propFoot(field: HeightField, prop: Prop): number {
  const def = propDefOr(prop.kind);
  let y: number;
  if (def.span && def.box) {
    const half = (def.box[1] / 2) * prop.scale;
    const [s, c] = [Math.sin(prop.rot), Math.cos(prop.rot)];
    y = Math.max(field.at(prop.x + s * half, prop.z + c * half), field.at(prop.x - s * half, prop.z - c * half));
  } else {
    const cell = Math.floor(prop.z) * field.width + Math.floor(prop.x);
    const level = field.liquid[cell] ?? -Infinity;
    // Boats, lily pads and the like float.
    y = def.group === 'nautical' || prop.kind === 'lily-pads' ? Math.max(field.at(prop.x, prop.z), level) : field.at(prop.x, prop.z);
  }
  return y + (prop.y ?? 0);
}

export function propMatrix(prop: Prop, y: number): Matrix4 {
  return new Matrix4().compose(
    new Vector3(prop.x, y, prop.z),
    new Quaternion().setFromAxisAngle(UP, prop.rot),
    new Vector3(prop.scale, prop.scale, prop.scale),
  );
}

export class PropLayer {
  readonly group = new Group();
  private readonly look: BoardLook;
  private readonly crowds = new Map<string, Crowd>();
  private props: Board['props'] | null = null;
  private field: HeightField | null = null;
  flames: Flame[] = [];
  /** Heights of the feet, for picking. */
  readonly feet = new Map<Id, number>();

  constructor(look: BoardLook) {
    this.look = look;
    this.group.name = 'props';
  }

  /** Returns true when something changed. `ghosts` are drawn as if they were there. */
  set(props: Board['props'], field: HeightField): boolean {
    if (props === this.props && field === this.field) return false;
    this.props = props;
    this.field = field;
    this.feet.clear();
    this.flames = [];
    const heaps = new Map<string, { model: Model; at: { prop: Prop; matrix: Matrix4 }[] }>();
    for (const id in props) {
      const prop = props[id];
      const foot = propFoot(field, prop);
      this.feet.set(id, foot);
      const state = prop.state ?? propDefOr(prop.kind).states?.[0];
      const { key: name, model } = propModel(prop.kind, prop.seed, state);
      const key = name + regionOf(field, prop.x, prop.z);
      let heap = heaps.get(key);
      if (!heap) heaps.set(key, (heap = { model, at: [] }));
      const matrix = propMatrix(prop, foot);
      heap.at.push({ prop, matrix });
      for (const flame of model.flames) {
        const p = new Vector3(flame.x, flame.y, flame.z).applyMatrix4(matrix);
        this.flames.push({ x: p.x, y: p.y, z: p.z, size: flame.size * prop.scale, color: flame.color });
      }
    }
    for (const [key, crowd] of this.crowds) {
      if (heaps.has(key)) continue;
      this.drop(crowd);
      this.crowds.delete(key);
    }
    for (const [key, heap] of heaps) {
      const signature = heap.at.map(({ prop, matrix }) => `${matrix.elements.map((v) => Math.round(v * 500)).join()}${prop.tint ?? ''}${prop.hidden ? 'h' : ''}`).join(';');
      const known = this.crowds.get(key);
      if (known?.signature === signature) continue;
      if (known) this.drop(known);
      this.crowds.set(key, this.build(heap.model, heap.at, signature));
    }
    return true;
  }

  private build(model: Model, at: { prop: Prop; matrix: Matrix4 }[], signature: string): Crowd {
    const color = new Color();
    const crowd: Crowd = { signature, meshes: [], movers: [] };
    for (const part of model.parts) {
      const mesh = new InstancedMesh(part.geometry, this.look.part(part.material), at.length);
      at.forEach(({ prop, matrix }, i) => {
        mesh.setMatrixAt(i, matrix);
        if (part.dye) color.set(prop.tint ?? part.dye);
        else color.setScalar(0.9 + 0.2 * hash2(prop.x, prop.z, prop.seed));
        // What players don't see yet looks pale and cold to the game master.
        if (prop.hidden) color.lerp(GHOST, 0.65);
        mesh.setColorAt(i, color);
      });
      const airy = part.material === 'glow' || part.material === 'glass' || part.material === 'shine';
      mesh.castShadow = !airy;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      crowd.meshes.push(mesh);
      this.group.add(mesh);
    }
    for (const mover of model.moving) {
      for (const { prop, matrix } of at) {
        const group = new Group();
        for (const part of mover.parts) {
          const mesh = new InstancedMesh(part.geometry, this.look.part(part.material), 1);
          mesh.setMatrixAt(0, new Matrix4());
          mesh.setColorAt(0, color.set(part.dye ? (prop.tint ?? part.dye) : '#ffffff'));
          mesh.castShadow = part.material !== 'glow';
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          group.add(mesh);
        }
        group.matrixAutoUpdate = false;
        const rest = matrix.clone().multiply(new Matrix4().makeTranslation(...mover.at));
        crowd.movers.push({ group, kind: mover.kind, axis: mover.axis, speed: mover.speed, phase: mover.phase + prop.x, rest });
        this.group.add(group);
      }
    }
    return crowd;
  }

  update(time: number) {
    for (const { movers } of this.crowds.values())
      for (const { group, kind, axis, speed, phase, rest } of movers) {
        const t = time * speed + phase;
        if (kind === 'float') {
          TURN.makeRotationY(t * 0.6);
          TURN.setPosition(0, Math.sin(t) * 0.06, 0);
        } else {
          const angle = kind === 'spin' || kind === 'turn' ? t : Math.sin(t) * 0.95;
          if (axis === 'x') TURN.makeRotationX(angle);
          else if (axis === 'y') TURN.makeRotationY(angle);
          else TURN.makeRotationZ(angle);
        }
        group.matrix.multiplyMatrices(rest, TURN);
        group.matrixWorldNeedsUpdate = true;
      }
  }

  private drop(crowd: Crowd) {
    for (const mesh of crowd.meshes) {
      this.group.remove(mesh);
      mesh.dispose();
    }
    for (const { group } of crowd.movers) {
      this.group.remove(group);
      for (const child of group.children) (child as InstancedMesh).dispose();
    }
  }

  dispose() {
    for (const crowd of this.crowds.values()) this.drop(crowd);
    this.crowds.clear();
    this.props = null;
  }
}

const GHOST = new Color('#6f8fd8');
const TURN = new Matrix4();
