/** Turns the time of day, the weather and the kind of ground into light, air and sky. */

import { Color, type PerspectiveCamera } from 'three';
import { createMotes, type MoodName, type MoteKind, type Motes, type Stage } from '@/three';
import { propDefOr } from '../model/catalog';
import { terrainByCode, VOID } from '../model/terrain';
import type { Board, Weather } from '../model/types';
import type { BoardLook } from './look';
import { shaftsFor, skyFor } from './skies';

interface Air {
  kind: MoteKind;
  /** For each 100 cells. */
  count: number;
  high: number;
  color?: string;
  brightness?: number;
}

const AIR: Partial<Record<Weather, Air[]>> = {
  rain: [{ kind: 'rain', count: 230, high: 9 }],
  storm: [{ kind: 'rain', count: 420, high: 9, brightness: 0.9 }],
  snow: [{ kind: 'snow', count: 190, high: 8 }],
  leaves: [
    { kind: 'snow', count: 14, high: 6, color: '#c2702a' },
    { kind: 'snow', count: 9, high: 6, color: '#d8a63a' },
  ],
  petals: [{ kind: 'snow', count: 26, high: 6, color: '#ffb7cf' }],
  embers: [{ kind: 'embers', count: 34, high: 6 }],
  ash: [
    { kind: 'snow', count: 60, high: 7, color: '#8d8784' },
    { kind: 'embers', count: 8, high: 6 },
  ],
  fireflies: [{ kind: 'fireflies', count: 16, high: 2.2 }],
  sand: [{ kind: 'dust', count: 130, high: 4, color: '#e0b877', brightness: 1.2 }],
  bubbles: [{ kind: 'magic', count: 26, high: 6, color: '#cfeeff', brightness: 1.4 }],
  motes: [{ kind: 'dust', count: 60, high: 5 }],
};

const HAZE: Partial<Record<Weather, number>> = { mist: 0.42, storm: 0.6, sand: 0.5, snow: 0.7, ash: 0.7, rain: 0.75 };

export interface Tally {
  lava: number;
  snow: number;
  green: number;
  strange: number;
  under: number;
}

function tally(board: Board): Tally {
  const out: Tally = { lava: 0, snow: 0, green: 0, strange: 0, under: 0 };
  let all = 0;
  for (const code of board.ground) {
    if (code === VOID) continue;
    all++;
    const { id } = terrainByCode(code);
    if (id === 'lava') out.lava++;
    else if (id === 'snow' || id === 'ice') out.snow++;
    else if (id === 'grass' || id === 'meadow' || id === 'forest' || id === 'jungle' || id === 'moss') out.green++;
    else if (id === 'astral' || id === 'crystal' || id === 'blight' || id === 'fungus') out.strange++;
    else if (id === 'seabed') out.under++;
  }
  for (const key of Object.keys(out) as (keyof Tally)[]) out[key] /= Math.max(1, all);
  return out;
}

interface Light {
  mood: MoodName;
  key: number;
  fill: number;
  around: number;
  exposure: number;
}

/** The mood of the shared 3D look that fits a board, with how strong its lights are here. */
export function lightFor(board: Board): Light {
  const { time, weather, table } = board.ambience;
  const share = tally(board);
  let trees = 0;
  for (const id in board.props) if (propDefOr(board.props[id].kind).group === 'trees') trees++;
  if (table === 'stars' || (share.strange > 0.35 && time === 'underground')) return { mood: 'astral', key: 0.75, fill: 0.9, around: 0.85, exposure: 1.02 };
  if (time === 'underground') {
    if (share.lava > 0.14) return { mood: 'volcano', key: 0.5, fill: 0.7, around: 0.65, exposure: 1.04 };
    if (share.under > 0.3) return { mood: 'crypt', key: 1.3, fill: 1.2, around: 1.1, exposure: 1.1 };
    return { mood: 'dungeon', key: 0.8, fill: 1.4, around: 1.45, exposure: 1.2 };
  }
  if (time === 'night') return { mood: share.lava > 0.08 ? 'volcano' : 'moonlight', key: 0.85, fill: 1.1, around: 1.1, exposure: 1.14 };
  if (time === 'dawn' || time === 'dusk') return { mood: 'twilight', key: weather === 'clear' ? 1 : 0.7, fill: 1, around: 1, exposure: 1 };
  if (share.lava > 0.08) return { mood: 'volcano', key: 1, fill: 1, around: 1, exposure: 1.05 };
  if (share.snow > 0.35) return { mood: 'snow', key: 0.92, fill: 0.9, around: 0.9, exposure: 0.96 };
  const dull = weather === 'rain' || weather === 'storm' || weather === 'mist' ? 0.45 : 1;
  if (share.green > 0.45 && trees / Math.max(1, board.ground.length) > 0.03) return { mood: 'forest', key: 0.92 * dull, fill: dull < 1 ? 1.25 : 1, around: dull < 1 ? 1.2 : 1, exposure: dull < 1 ? 1.08 : 1 };
  return { mood: 'day', key: 0.92 * dull, fill: dull < 1 ? 1.1 : 0.95, around: dull < 1 ? 1.05 : 0.95, exposure: 1 };
}

export class Scenery {
  private motes: Motes[] = [];
  private key = '';
  private haze = 1;
  private storm = false;
  private flash = 0;
  private next = 6;
  private light: Light = { mood: 'day', key: 1, fill: 1, around: 1, exposure: 1 };
  private strength = 1;
  private board: Board | null = null;
  private readonly fogColor = new Color();
  private near = 1;
  private far = 1;
  private base = 1;
  private readonly stage: Stage;
  private readonly look: BoardLook;

  constructor(stage: Stage, look: BoardLook) {
    this.stage = stage;
    this.look = look;
  }

  /** Extra light on everything, for people who find a dungeon too dark. 1 is as intended. */
  set brightness(value: number) {
    this.strength = value;
    this.apply();
  }

  set(board: Board) {
    const { ambience, width, depth } = board;
    const light = lightFor(board);
    const key = [JSON.stringify(light), JSON.stringify(ambience), width, depth].join('|');
    if (key === this.key) return;
    this.key = key;
    this.light = light;
    this.board = board;
    this.look.uniforms.bdLift.value = ambience.time === 'underground' || ambience.time === 'night' ? 0.32 : 0.05;
    this.haze = HAZE[ambience.weather] ?? 1;
    this.storm = ambience.weather === 'storm';
    this.look.uniforms.bdWet.value = ambience.weather === 'rain' || ambience.weather === 'storm' ? 1 : 0;
    this.look.uniforms.bdSnow.value = ambience.weather === 'snow' ? 0.8 : 0;
    this.apply();
    for (const motes of this.motes) {
      this.stage.scene.remove(motes);
      motes.dispose();
    }
    this.motes = [];
    const under = ambience.time === 'underground' && ambience.weather === 'clear';
    const air = under ? ([{ kind: 'dust', count: 22, high: 4, brightness: 0.45 }] satisfies Air[]) : (AIR[ambience.weather] ?? []);
    air.forEach(({ kind, count, high, color, brightness }, i) => {
      const many = Math.min(2600, Math.round((count * (width + 4) * (depth + 4) * this.stage.quality.density) / 100));
      const motes = createMotes({ kind, count: many, size: [width + 4, high, depth + 4], color, brightness, seed: 7 + i });
      motes.position.set(width / 2, 0, depth / 2);
      motes.renderOrder = 6;
      this.motes.push(motes);
      this.stage.scene.add(motes);
    });
  }

  private apply() {
    const { stage, light } = this;
    stage.setMood(light.mood);
    if (this.board) stage.setSky(skyFor(this.board, light.mood));
    stage.key.intensity *= light.key * this.strength;
    stage.fill.intensity *= light.fill * this.strength;
    stage.scene.environmentIntensity *= light.around * this.strength;
    stage.setGrade(stage.grade, { exposure: stage.grade.exposure * light.exposure * (0.6 + 0.4 * this.strength) });
    const { fog } = stage.scene;
    if (fog && 'near' in fog) {
      this.fogColor.copy(fog.color);
      this.near = fog.near;
      this.far = fog.far;
    }
    this.base = stage.key.intensity;
    this.shafts();
  }

  /** Sunlight that shows in the air between the trees, or in mist. The card spends its steps only near the ground. */
  private shafts() {
    const { stage, light, board } = this;
    const shafts = board && shaftsFor(board, light.mood);
    if (shafts) stage.addBeam(stage.key, { strength: (shafts.strength * this.strength) / Math.max(0.1, stage.volumetrics.strength), between: [this.floor, this.floor + shafts.top], settle: shafts.settle, forward: 0.5, haze: 0.8, distance: 400, open: true });
    else stage.volumetrics.remove(stage.key);
  }
  private floor = 0;

  /** How bright the day is, for things in the air that have no light of their own. */
  get daylight(): number {
    const { stage } = this;
    return Math.min(1, 0.12 + stage.key.intensity * 0.17 + stage.fill.intensity * 0.12);
  }

  get mist(): Color {
    return this.fogColor;
  }

  /** Keeps the air as thick around the board as the mood means it, however far away the camera is. */
  update(delta: number, time: number, distance: number, camera: PerspectiveCamera) {
    const { fog } = this.stage.scene;
    if (fog && 'near' in fog) {
      const lens = 38 / camera.fov;
      const reach = distance * lens;
      fog.near = reach + Math.max(6, distance * 0.35) * (this.near / 14) ** 0.3 * this.haze;
      fog.far = fog.near + (30 + distance * 1.8) * (this.far / 65) ** 0.5 * this.haze * this.haze;
    }
    for (const motes of this.motes) motes.update(time);
    if (this.storm) {
      this.next -= delta;
      if (this.next <= 0) {
        this.flash = 1;
        this.next = 5 + ((time * 7.13) % 9);
      }
      if (this.flash > 0) {
        this.flash = Math.max(0, this.flash - delta * 2.4);
        const beat = this.flash > 0.75 || (this.flash > 0.4 && this.flash < 0.58) ? 1 : this.flash * 0.3;
        this.stage.key.intensity = this.base * (1 + beat * 5);
      }
    }
  }

  dispose() {
    for (const motes of this.motes) motes.dispose();
    this.motes = [];
  }
}
