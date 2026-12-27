/**
 * Pictures of dice sets and trays for shelves and buttons. One small stage that nobody sees draws them all, one
 * after the other. It goes away by itself when there is nothing left to draw.
 */
import { Mesh, PlaneGeometry, ShadowMaterial, Vector3 } from 'three';
import type { RolledDie } from '@/core/dice/types';
import { Stage, whenSurfacesReady } from '@/three';
import type { CollectionLook } from '../design/clean';
import { trayDie, type TrayDie } from '../design/collection';
import { arenaFor, rimHeight, rimWidth } from '../design/trayShapes';
import type { TrayDesign } from '../design/types';
import type { V3 } from '../geometry/vec';
import { DiceField } from './diceField';
import { restingPose } from './pose';
import { buildTray } from './tray';

const WIDTH = 512;
const HEIGHT = 320;
/** Pictures that are kept. */
const KEEP = 160;

interface Job {
  key: string;
  /** Pictures that are asked for together are drawn in order, the newest group first. */
  group: number;
  draw: (stage: Stage) => Promise<Blob | null>;
  done: (url: string | null) => void;
}

const pictures = new Map<string, Promise<string | null>>();
const jobs: Job[] = [];
let stage: Stage | null = null;
let working = false;
let idle = 0;

function openStage(): Stage {
  if (stage) return stage;
  stage = new Stage({ background: 'transparent', shadowArea: 11, fov: 24, near: 1, far: 200, onDemand: true });
  const ratio = Math.min(globalThis.devicePixelRatio || 1, stage.quality.pixelRatio);
  stage.resize(WIDTH / ratio, HEIGHT / ratio);
  return stage;
}

/** A pause between two pictures, so that the page stays quick. */
const breathe = () => new Promise<void>((done) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => done(), { timeout: 200 }) : setTimeout(done, 16)));

async function work() {
  if (working) return;
  working = true;
  clearTimeout(idle);
  while (jobs.length) {
    const newest = Math.max(...jobs.map((job) => job.group));
    const [job] = jobs.splice(jobs.findIndex((one) => one.group === newest), 1);
    let blob: Blob | null = null;
    try {
      blob = await job.draw(openStage());
    } catch (error) {
      console.error('This picture could not be drawn', error);
    }
    if (!blob) pictures.delete(job.key);
    job.done(blob ? URL.createObjectURL(blob) : null);
    await breathe();
  }
  working = false;
  idle = window.setTimeout(() => {
    if (working) return;
    stage?.dispose();
    stage = null;
  }, 12_000);
}

function picture(key: string, draw: Job['draw']): Promise<string | null> {
  const known = pictures.get(key);
  if (known) return known;
  const made = new Promise<string | null>((done) => jobs.push({ key, group: Math.round(performance.now() / 250), draw, done }));
  pictures.set(key, made);
  if (pictures.size > KEEP) {
    const [oldest, url] = pictures.entries().next().value!;
    pictures.delete(oldest);
    // The picture may still be on the screen, so its address lives a little longer.
    void url.then((u) => u && setTimeout(() => URL.revokeObjectURL(u), 60_000));
  }
  void work();
  return made;
}

/** Nobody waits for this picture any more. */
export function forgetPicture(key: string) {
  const at = jobs.findIndex((job) => job.key === key);
  if (at < 0) return;
  const [job] = jobs.splice(at, 1);
  pictures.delete(key);
  job.done(null);
}

const shoot = (from: Stage): Promise<Blob | null> => {
  from.render();
  return new Promise((done) => from.canvas.toBlob(done, 'image/webp', 0.9));
};

/* --------------------------------------------------------------------------------------------- dice */

const die = (sides: number, value: number, role?: string): RolledDie => ({ id: '', sides, value, kept: true, sign: 1, wave: 0, ...(role ? { role } : {}) });

/** Five dice that show a set at its best. The first stands in front. */
function group(look: CollectionLook): TrayDie[] {
  const pair = look.slots.hope !== undefined || look.slots.fear !== undefined;
  const dice = pair ? [die(12, 12, 'hope'), die(12, 12, 'fear'), die(20, 20), die(8, 8), die(6, 6)] : [die(20, 20), die(12, 12), die(8, 8), die(6, 6), die(10, 10)];
  return dice.map((d) => trayDie(look, d));
}

const SPOTS: { at: V3; turn: number }[] = [
  { at: [-0.62, 0, 0.62], turn: 0.1 },
  { at: [1.72, 0, 0.35], turn: -0.12 },
  { at: [-2.95, 0, -0.2], turn: 0.3 },
  { at: [3.75, 0, -0.55], turn: -0.35 },
  { at: [0.55, 0, -1.95], turn: 0.18 },
];

export const diceKey = (look: CollectionLook) => `d${JSON.stringify([look.design, look.slots, look.cuts])}`;

export function dicePicture(look: CollectionLook): Promise<string | null> {
  return picture(diceKey(look), async (on) => {
    on.setMood('studio');
    const field = new DiceField(on.quality.level, 1);
    const floor = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.42 }));
    floor.receiveShadow = true;
    try {
      const dice = group(look);
      await field.prepare(dice.map((d) => d.model));
      dice.forEach((d, i) => {
        const pose = restingPose(d, 1.12, SPOTS[i].at, SPOTS[i].turn);
        const view = field.add(d.model, (i * 0.37 + 0.21) % 1);
        view.position = pose.position;
        view.rotation = pose.rotation;
        view.radius = pose.radius;
        view.glow = 0.25;
      });
      field.light.uSunDir.value.copy(on.key.position).sub(on.key.target.position).normalize();
      on.scene.add(field.group, floor);
      field.update(2.4);
      look3d(on, [0.42, 0.62, -0.1], 40, 12.6);
      return await shoot(on);
    } finally {
      on.scene.remove(field.group, floor);
      floor.geometry.dispose();
      floor.material.dispose();
      field.dispose();
    }
  });
}

/* -------------------------------------------------------------------------------------------- trays */

export const trayKey = (design: TrayDesign) => `t${JSON.stringify(design)}`;

export function trayPicture(design: TrayDesign): Promise<string | null> {
  return picture(trayKey(design), async (on) => {
    const tray = await buildTray(on, design, { table: false });
    try {
      on.render();
      await whenSurfacesReady();
      tray.update(0.016, 3.2);
      // As close as the whole tray allows.
      const { outline } = arenaFor(design);
      const wide = rimWidth(design) + 0.5;
      const points = outline.flatMap(([x, z]) => {
        const l = Math.hypot(x, z) || 1;
        const [ox, oz] = [x + (x / l) * wide, z + (z / l) * wide];
        return [new Vector3(ox, rimHeight(design) + (design.ornament === 'candles' ? 1.4 : 0.2), oz), new Vector3(ox, -0.6, oz)];
      });
      let [near, far] = [16, 120];
      for (let i = 0; i < 18; i++) {
        const mid = (near + far) / 2;
        look3d(on, [0, 0, 0.2], 52, mid);
        const fits = points.every((p) => {
          const v = p.clone().project(on.camera);
          return Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.95;
        });
        if (fits) far = mid;
        else near = mid;
      }
      look3d(on, [0, 0, 0.2], 52, far);
      return await shoot(on);
    } finally {
      tray.dispose();
    }
  });
}

function look3d({ camera }: Stage, at: V3, height: number, distance: number) {
  const e = (height * Math.PI) / 180;
  camera.position.set(at[0], at[1] + Math.sin(e) * distance, at[2] + Math.cos(e) * distance);
  camera.up.set(0, 1, 0);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
}
