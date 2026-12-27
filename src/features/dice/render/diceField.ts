/**
 * All dice on one stage. Dice that look the same are drawn together, so a hundred dice cost little more than one.
 *
 *   const field = new DiceField(stage);
 *   await field.prepare(models);
 *   const die = field.add(model);
 *   die.position = [0, 1, 0];
 *   field.update();                  // once per frame, before drawing
 */
import {
  BufferGeometry,
  DataTexture,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  RGBAFormat,
  Vector3,
  type MeshStandardMaterial,
} from 'three';
import type { QualityLevel } from '@/three';
import type { DieDesign } from '../design/types';
import type { DieShape } from '../geometry/shapes';
import type { Q4, V3 } from '../geometry/vec';
import { dieGeometry, dieMaterial, makeDieLight, type DieLight } from './dieMaterial';
import type { FaceKind } from './labels';
import { printAtlas, printKey } from './print';

/** What a die looks like. */
export interface DieModel {
  shape: DieShape;
  kind: FaceKind;
  faces?: readonly string[];
  design: DieDesign;
}

/** One die on the stage. Change the fields, then call `update` on the field. */
export interface DieView {
  readonly model: DieModel;
  /** 0 to 1: where this die is cut out of its material, so that no two look the same. */
  readonly seed: number;
  position: V3;
  rotation: Q4;
  /** Radius in stage units. */
  radius: number;
  /** 0 to 1: lights the number and the edges. */
  glow: number;
  /** 0 to 1: greys the die out. */
  dim: number;
  /** 0 to 1: how much of it is there. */
  shown: number;
  /** 0 to 1: a short white flash. */
  flash: number;
}

interface Batch {
  key: string;
  mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  views: DieView[];
  seeds: number[];
  dirty: boolean;
}

const matrix = new Matrix4();
const place = new Vector3();
const turn = new Quaternion();
const size = new Vector3();

export class DiceField {
  readonly group = new Group();
  readonly light: DieLight = makeDieLight();
  private readonly batches = new Map<string, Batch>();
  private readonly blank = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat);
  private quality: QualityLevel;
  private readonly detail: 1 | 2;
  private seeds = 0;
  private keys = new WeakMap<DieModel, string>();
  private readonly homes = new WeakMap<DieView, Batch>();

  constructor(quality: QualityLevel, detail: 1 | 2 = 1) {
    this.quality = quality;
    this.detail = detail;
    this.blank.needsUpdate = true;
  }

  private keyOf(model: DieModel): string {
    let key = this.keys.get(model);
    if (!key) {
      key = `${this.quality}|${printKey(model)}|${JSON.stringify(model.design)}`;
      this.keys.set(model, key);
    }
    return key;
  }

  /** Draws the textures and makes the materials that these dice need. */
  async prepare(models: readonly DieModel[]): Promise<void> {
    const wanted = new Map(models.map((model) => [this.keyOf(model), model]));
    for (const [key, model] of wanted) {
      if (this.batches.has(key)) continue;
      const atlas = await printAtlas(model);
      if (this.batches.has(key)) continue;
      const material = dieMaterial({ design: model.design, shape: model.shape, atlas, light: this.light, quality: this.quality, blank: this.blank });
      this.batches.set(key, { key, mesh: this.makeMesh(model, material, 4), views: [], seeds: [], dirty: true });
    }
  }

  private makeMesh(model: DieModel, material: MeshStandardMaterial, room: number): Batch['mesh'] {
    const base = dieGeometry(model.shape, model.design.edge, this.detail);
    const geometry = new BufferGeometry();
    for (const [name, attribute] of Object.entries(base.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(base.getIndex());
    geometry.setAttribute('iSeed', new InstancedBufferAttribute(new Float32Array(room), 1));
    const state = new InstancedBufferAttribute(new Float32Array(room * 4), 4);
    state.setUsage(DynamicDrawUsage);
    geometry.setAttribute('iState', state);
    const mesh = new InstancedMesh(geometry, material, room);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  /** Puts a die on the stage. `prepare` must have run for its model. */
  add(model: DieModel, seed = (this.seeds = (this.seeds + 0.618034) % 1)): DieView {
    const batch = this.batches.get(this.keyOf(model));
    if (!batch) throw new Error('This die was not prepared');
    const view: DieView = { model, seed, position: [0, 0, 0], rotation: [0, 0, 0, 1], radius: 1, glow: 0, dim: 0, shown: 1, flash: 0 };
    if (batch.views.length >= batch.mesh.instanceMatrix.count) {
      const old = batch.mesh;
      batch.mesh = this.makeMesh(model, old.material, old.instanceMatrix.count * 2);
      this.group.remove(old);
      old.geometry.dispose();
      old.dispose();
    }
    batch.views.push(view);
    batch.seeds.push(seed);
    batch.dirty = true;
    this.homes.set(view, batch);
    return view;
  }

  remove(view: DieView) {
    const batch = this.homes.get(view);
    const at = batch?.views.indexOf(view) ?? -1;
    if (!batch || at < 0) return;
    batch.views.splice(at, 1);
    batch.seeds.splice(at, 1);
    batch.dirty = true;
  }

  clear() {
    for (const batch of this.batches.values()) {
      batch.views.length = 0;
      batch.seeds.length = 0;
      batch.dirty = true;
    }
  }

  get views(): DieView[] {
    return [...this.batches.values()].flatMap((batch) => batch.views);
  }

  /** Sends places and states to the graphics card. */
  update(time?: number) {
    if (time !== undefined) this.light.uDieTime.value = time;
    for (const batch of this.batches.values()) {
      const { mesh, views } = batch;
      mesh.count = views.length;
      mesh.visible = views.length > 0;
      if (!views.length) continue;
      const seed = mesh.geometry.getAttribute('iSeed') as InstancedBufferAttribute;
      const state = mesh.geometry.getAttribute('iState') as InstancedBufferAttribute;
      views.forEach((view, i) => {
        place.set(...view.position);
        turn.set(...view.rotation);
        size.setScalar(Math.max(1e-4, view.radius));
        mesh.setMatrixAt(i, matrix.compose(place, turn, size));
        state.setXYZW(i, view.glow, view.dim, view.shown, view.flash);
        if (batch.dirty) seed.setX(i, batch.seeds[i]);
      });
      mesh.instanceMatrix.needsUpdate = true;
      state.needsUpdate = true;
      if (batch.dirty) seed.needsUpdate = true;
      batch.dirty = false;
    }
  }

  /** Throws away materials that no die on the stage uses. */
  tidy(keep = 24) {
    if (this.batches.size <= keep) return;
    for (const [key, batch] of this.batches) {
      if (this.batches.size <= keep) break;
      if (batch.views.length) continue;
      this.drop(key, batch);
    }
  }

  /** Dice that are added from now on use this quality. */
  setQuality(quality: QualityLevel) {
    if (quality === this.quality) return false;
    this.quality = quality;
    this.keys = new WeakMap();
    return true;
  }

  private drop(key: string, batch: Batch) {
    this.batches.delete(key);
    this.group.remove(batch.mesh);
    batch.mesh.geometry.dispose();
    batch.mesh.material.dispose();
    batch.mesh.dispose();
  }

  dispose() {
    for (const [key, batch] of [...this.batches]) this.drop(key, batch);
    this.blank.dispose();
  }
}
