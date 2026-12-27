/** Moves the camera over the board: turn, tilt, zoom to the pointer, pan, and a flat view from above. */

import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { lessMotion } from '@/core/comfort';

export interface CameraPose {
  x: number;
  y: number;
  z: number;
  /** Distance to the point it looks at, for the normal lens. */
  distance: number;
  /** Turn around the upright axis. 0 looks north. */
  yaw: number;
  /** 0 looks along the ground, a quarter turn looks straight down. */
  pitch: number;
}

const LENS = 38;
const FLAT_LENS = 9;
const STEEPEST = Math.PI / 2 - 0.002;
const FLATTEST = 0.2;

const KEYS: Record<string, readonly [x: number, z: number, turn: number, tilt: number]> = {
  KeyW: [0, -1, 0, 0], ArrowUp: [0, -1, 0, 0],
  KeyS: [0, 1, 0, 0], ArrowDown: [0, 1, 0, 0],
  KeyA: [-1, 0, 0, 0], ArrowLeft: [-1, 0, 0, 0],
  KeyD: [1, 0, 0, 0], ArrowRight: [1, 0, 0, 0],
  KeyQ: [0, 0, -1, 0], KeyE: [0, 0, 1, 0],
  PageUp: [0, 0, 0, 1], PageDown: [0, 0, 0, -1],
};

export class CameraRig {
  readonly camera: PerspectiveCamera;
  readonly now: CameraPose = { x: 0, y: 0, z: 0, distance: 20, yaw: 0, pitch: 0.9 };
  readonly goal: CameraPose = { ...this.now };
  /** The point the camera looks at. */
  readonly focus = new Vector3();
  private readonly held = new Set<string>();
  private width = 10;
  private depth = 10;
  private flat = 0;
  private flatGoal = 0;
  private before: CameraPose | null = null;
  private shake = 0;
  /** Height of the ground, so that the camera follows hills. */
  ground: (x: number, z: number) => number = () => 0;

  constructor(camera: PerspectiveCamera) {
    this.camera = camera;
  }

  setBounds(width: number, depth: number) {
    this.width = width;
    this.depth = depth;
  }

  /** Shows the whole board. */
  fit(instant = false, aspect = this.camera.aspect) {
    const across = this.width / Math.max(0.4, aspect);
    const size = Math.max(across * 1.02, this.depth * 1.12) + 2;
    const distance = size / 2 / Math.tan(MathUtils.degToRad(LENS / 2)) / 1.02;
    Object.assign(this.goal, { x: this.width / 2, z: this.depth / 2 + this.depth * 0.03, distance: Math.min(distance, 110), yaw: 0 });
    if (!this.flatGoal) this.goal.pitch = 0.98;
    if (instant) this.jump();
  }

  look(x: number, z: number, distance?: number) {
    this.goal.x = x;
    this.goal.z = z;
    if (distance) this.goal.distance = distance;
    this.clamp();
    // Flying across the board makes some people dizzy.
    if (lessMotion()) this.jump();
  }

  /** Whether a place lies well inside the view already. */
  shows(x: number, z: number): boolean {
    const far = Math.hypot(x - this.goal.x, z - this.goal.z);
    return far < this.goal.distance * 0.2;
  }

  jump() {
    Object.assign(this.now, this.goal);
    this.flat = this.flatGoal;
  }

  get isFlat() {
    return this.flatGoal === 1;
  }

  /** The flat view looks straight down through a long lens, like a printed map. */
  setFlat(on: boolean) {
    if (on === this.isFlat) return;
    this.flatGoal = on ? 1 : 0;
    if (on) {
      this.before = { ...this.goal };
      this.goal.pitch = STEEPEST;
      this.goal.yaw = Math.round(this.goal.yaw / (Math.PI / 2)) * (Math.PI / 2);
    } else {
      this.goal.pitch = this.before?.pitch ?? 0.98;
      this.goal.yaw = this.before?.yaw ?? this.goal.yaw;
    }
  }

  turn(dx: number, dy: number) {
    this.goal.yaw -= dx * 0.0062;
    if (!this.flatGoal) this.goal.pitch = MathUtils.clamp(this.goal.pitch + dy * 0.0052, FLATTEST, STEEPEST);
  }

  /** Moves the board under the pointer, in units on the ground. */
  shift(dx: number, dz: number) {
    this.goal.x += dx;
    this.goal.z += dz;
    this.now.x += dx;
    this.now.z += dz;
    this.clamp();
  }

  /** Zooms in on a place, so that it stays under the pointer. */
  zoom(amount: number, at?: { x: number; z: number }) {
    const old = this.goal.distance;
    const next = MathUtils.clamp(old * Math.exp(amount), 2.6, 130);
    this.goal.distance = next;
    if (at) {
      const k = 1 - next / old;
      this.goal.x += (at.x - this.goal.x) * k;
      this.goal.z += (at.z - this.goal.z) * k;
      this.clamp();
    }
  }

  private clamp() {
    this.goal.x = MathUtils.clamp(this.goal.x, -2, this.width + 2);
    this.goal.z = MathUtils.clamp(this.goal.z, -2, this.depth + 2);
  }

  key(code: string, down: boolean): boolean {
    if (!KEYS[code]) return false;
    if (down) this.held.add(code);
    else this.held.delete(code);
    return true;
  }

  releaseKeys() {
    this.held.clear();
  }

  /** A short knock, for heavy blows. */
  knock(strength = 1) {
    if (lessMotion()) return;
    this.shake = Math.min(1, this.shake + strength * 0.5);
  }

  update(delta: number, time: number) {
    const { goal, now } = this;
    if (this.held.size) {
      let [x, z, turn, tilt] = [0, 0, 0, 0];
      for (const code of this.held) {
        const k = KEYS[code];
        x += k[0];
        z += k[1];
        turn += k[2];
        tilt += k[3];
      }
      const speed = (3 + goal.distance * 0.75) * delta;
      const [s, c] = [Math.sin(goal.yaw), Math.cos(goal.yaw)];
      goal.x += (x * c + z * s) * speed;
      goal.z += (-x * s + z * c) * speed;
      goal.yaw += turn * delta * 1.9;
      if (!this.flatGoal) goal.pitch = MathUtils.clamp(goal.pitch + tilt * delta, FLATTEST, STEEPEST);
      this.clamp();
    }
    goal.y = this.ground(MathUtils.clamp(goal.x, 0, this.width - 0.01), MathUtils.clamp(goal.z, 0, this.depth - 0.01));
    const k = 1 - Math.exp(-delta * 11);
    now.x += (goal.x - now.x) * k;
    now.y += (goal.y - now.y) * k * 0.5;
    now.z += (goal.z - now.z) * k;
    now.distance += (goal.distance - now.distance) * k;
    now.pitch += (goal.pitch - now.pitch) * k;
    now.yaw += (goal.yaw - now.yaw) * k;
    this.flat += (this.flatGoal - this.flat) * k;
    if (Math.abs(this.flat - this.flatGoal) < 0.002) this.flat = this.flatGoal;

    const lens = MathUtils.lerp(LENS, FLAT_LENS, this.flat);
    const reach = (now.distance * Math.tan(MathUtils.degToRad(LENS / 2))) / Math.tan(MathUtils.degToRad(lens / 2));
    const flat = Math.cos(now.pitch) * reach;
    this.focus.set(now.x, now.y, now.z);
    const { camera } = this;
    camera.position.set(now.x + Math.sin(now.yaw) * flat, now.y + Math.sin(now.pitch) * reach, now.z + Math.cos(now.yaw) * flat);
    // Never dip below the ground.
    const floor = this.ground(MathUtils.clamp(camera.position.x, 0, this.width - 0.01), MathUtils.clamp(camera.position.z, 0, this.depth - 0.01));
    camera.position.y = Math.max(camera.position.y, floor + 0.7);
    camera.up.set(-Math.sin(now.yaw) * Math.sin(now.pitch), Math.cos(now.pitch) + 1e-4, -Math.cos(now.yaw) * Math.sin(now.pitch)).normalize();
    camera.lookAt(this.focus);
    if (this.shake > 0.002) {
      this.shake *= Math.exp(-delta * 9);
      const amount = this.shake * 0.012 * Math.min(12, now.distance);
      camera.position.x += Math.sin(time * 91) * amount * 0.4;
      camera.position.y += Math.sin(time * 77 + 1) * amount * 0.5;
    }
    if (camera.fov !== lens) camera.fov = lens;
    camera.near = Math.max(0.1, reach * 0.02);
    camera.far = reach + 190;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
