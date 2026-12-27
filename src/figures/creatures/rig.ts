import type { Bone, Vector3 } from 'three';
import type { Motion } from './model';

const TAU = Math.PI * 2;
const ease = (t: number) => t * t * (3 - 2 * t);
/** Up and down again: 0 at both ends, 1 at `peak`. */
const bump = (t: number, peak = 0.4) => (t <= 0 || t >= 1 ? 0 : t < peak ? ease(t / peak) : ease((1 - t) / (1 - peak)));

const SHOTS: Record<string, number> = { attack: 0.85, cast: 1.1, hurt: 0.5, cheer: 1.5 };

/**
 * Moves a creature by formulas: every joint swings with the stride, the breath and the current
 * action. That works for two legs, eight legs, wings, coils and tentacles alike.
 */
export class Rig {
  private readonly bones: Record<string, Bone>;
  private readonly motion: Motion;
  private readonly rest = new Map<string, Vector3>();
  private readonly turn = new Map<string, [number, number, number]>();
  private readonly offset: number;
  private walking = false;
  private walk = 0;
  private stride = 0;
  private fallen = false;
  private lying = 0;
  private shot: { kind: string; t: number; long: number; onDone?: () => void } | null = null;
  /** Hit flash, 0 to 1. */
  flash = 0;
  private readonly height: number;

  constructor(bones: Record<string, Bone>, motion: Motion, height: number, seed: number) {
    this.bones = bones;
    this.motion = motion;
    this.height = height;
    this.offset = (seed % 97) * 0.37;
    for (const [name, bone] of Object.entries(bones)) this.rest.set(name, bone.position.clone());
  }

  get down() {
    return this.fallen;
  }

  play(animation: string, o: { loop?: boolean; onDone?: () => void } = {}) {
    if (animation === 'fall' || animation === 'rise') {
      this.fallen = animation === 'fall';
      this.shot = null;
      if (o.onDone) this.shot = { kind: 'wait', t: 0, long: 0.9, onDone: o.onDone };
      return;
    }
    if (animation === 'walk' || animation === 'idle') {
      this.walking = animation === 'walk';
      if (!o.loop) o.onDone?.();
      return;
    }
    if (animation === 'hurt') this.flash = 1;
    this.shot = { kind: animation, t: 0, long: SHOTS[animation] ?? 0.9, onDone: o.onDone };
  }

  private add(name: string | undefined, x: number, y = 0, z = 0) {
    if (!name) return;
    const t = this.turn.get(name);
    if (t) {
      t[0] += x;
      t[1] += y;
      t[2] += z;
    } else this.turn.set(name, [x, y, z]);
  }

  update(delta: number, clock: number) {
    const { motion, bones } = this;
    const time = clock + this.offset;
    const d = Math.min(delta, 0.1);
    this.walk += ((this.walking && !this.fallen ? 1 : 0) - this.walk) * (1 - Math.exp(-d * 9));
    this.lying += ((this.fallen ? 1 : 0) - this.lying) * (1 - Math.exp(-d * (this.fallen ? 5.5 : 4)));
    if (Math.abs(this.lying - (this.fallen ? 1 : 0)) < 0.002) this.lying = this.fallen ? 1 : 0;
    this.flash = Math.max(0, this.flash - d * 3.2);
    const pace = 1.75 / Math.sqrt(Math.max(0.3, this.height));
    this.stride += d * pace * (motion.gait === 'scuttle' ? 1.7 : 1);
    let kind = '';
    let p = 0;
    if (this.shot) {
      const s = this.shot;
      s.t += d;
      p = Math.min(1, s.t / s.long);
      kind = s.kind;
      if (p >= 1) {
        this.shot = null;
        s.onDone?.();
      }
    }
    for (const t of this.turn.values()) t[0] = t[1] = t[2] = 0;

    const alive = 1 - this.lying;
    const w = this.walk * alive;
    const breath = Math.sin(time * 1.7);
    const hit = kind === 'hurt' ? bump(p, 0.25) : 0;
    const cheer = kind === 'cheer' ? bump(p, 0.3) : 0;
    const cast = kind === 'cast' ? bump(p, 0.45) : 0;
    // A blow winds up, strikes and settles.
    const wind = kind === 'attack' ? bump(Math.min(1, p / 0.45), 0.7) : 0;
    const strike = kind === 'attack' ? bump(Math.max(0, (p - 0.28) / 0.72), 0.22) : 0;
    const root = bones.root;
    let up = 0;
    let ahead = 0;
    let squash = 1;

    const s = this.stride;
    // Legs.
    for (const leg of motion.legs) {
      const a = (s + leg.phase) * TAU;
      const swing = Math.sin(a);
      const lift = Math.max(0, Math.cos(a));
      if (leg.out) {
        this.add(leg.bones[0], 0, -leg.out * swing * 0.36 * w, leg.out * lift * 0.3 * w);
        this.add(leg.bones[1], 0, 0, -leg.out * lift * 0.22 * w);
        if (strike && leg.front) this.add(leg.bones[0], 0, -leg.out * 0.3 * strike, leg.out * 0.35 * wind);
      } else if (motion.gait === 'hop') {
        const j = Math.sin(s * TAU);
        this.add(leg.bones[0], (leg.front ? 0.5 : -0.75) * Math.max(0, j) * w);
        this.add(leg.bones[1], (leg.front ? -0.3 : 0.9) * Math.max(0, j) * w);
      } else {
        const g = leg.bones.length > 3 ? 1 : 0.9;
        this.add(leg.bones[0], -swing * 0.46 * w);
        this.add(leg.bones[1], lift * (leg.front ? 0.75 : 0.55) * w * g);
        if (leg.bones.length > 3) this.add(leg.bones[2], -lift * 0.75 * w);
        this.add(leg.bones[leg.bones.length - 1], (swing * 0.3 + lift * 0.25) * w);
        if (leg.front && motion.strike === 'claw') this.add(leg.bones[0], -0.9 * strike * (leg.phase < 0.5 ? 1 : 0.3));
        this.add(leg.bones[0], (leg.front ? -0.25 : 0.12) * wind);
      }
    }
    // Body.
    const bob = motion.gait === 'walk' ? Math.abs(Math.sin(s * TAU)) * 0.028 : motion.gait === 'scuttle' ? Math.abs(Math.sin(s * TAU * 2)) * 0.014 : 0;
    up += bob * w;
    this.add('body', 0, Math.sin(s * TAU) * 0.035 * w, Math.sin(s * TAU) * 0.025 * w);
    this.add('chest', breath * 0.012 * alive);
    if (motion.gait === 'hop') {
      up += Math.max(0, Math.sin(s * TAU)) * 0.34 * w;
      this.add('body', -Math.sin(s * TAU) * 0.2 * w);
    }
    if (motion.gait === 'float' || motion.gait === 'fly') {
      up += (motion.hover + Math.sin(time * 1.6) * 0.045) * alive;
      this.add('body', 0.14 * w);
      ahead += 0;
    }
    if (motion.gait === 'ooze') {
      const wave = Math.sin(time * 1.4);
      squash = 1 + (wave * 0.035 + Math.sin(s * TAU * 0.9) * 0.1 * w - hit * 0.14 + (wind * -0.18 + strike * 0.24)) * alive - this.lying * 0.72;
    }
    // Chains: tails, necks, coils, tentacles.
    for (const c of motion.chains) {
      const n = c.bones.length;
      const lively = 0.35 + 0.65 * alive;
      for (let i = 0; i < n; i++) {
        const q = time * c.speed + (c.phase - i * 0.13) * TAU;
        const reach = 0.5 + (i / n) * 0.8;
        const y = Math.sin(q) * c.amp * reach;
        const x = Math.cos(q * 0.7 + 0.8) * c.amp * 0.5 * reach;
        switch (c.kind) {
          case 'tail':
            this.add(c.bones[i], x * lively, (y + Math.sin((s + c.phase) * TAU - i * 0.6) * 0.1 * w - strike * 0.18) * lively, 0);
            break;
          case 'stinger':
            this.add(c.bones[i], (x * 0.5 - wind * 0.2 + strike * 0.42) * lively, y * lively, 0);
            break;
          case 'neck':
            this.add(c.bones[i], (x + Math.cos(s * TAU * 2) * 0.03 * w - wind * 0.24 + strike * 0.36 - cheer * 0.25 + this.lying * 0.2) * lively, y * lively, 0);
            break;
          case 'body': {
            const crawl = Math.sin(s * TAU * 0.8 - i * 0.9) * 0.2 * w;
            this.add(c.bones[i], (x * 0.5 - wind * 0.1 + strike * 0.16) * lively, (y + crawl) * lively, 0);
            break;
          }
          case 'arm':
            this.add(c.bones[i], (x * 1.4 - wind * 0.3 + strike * 0.5 - cast * 0.3) * lively, y * lively, (y * 0.6 + Math.sin(time * 0.9 + i) * 0.04) * lively);
            break;
          case 'hair':
            this.add(c.bones[i], x * lively, y * 0.5 * lively, y * lively);
            break;
        }
      }
    }
    for (const spin of motion.spins) this.add(spin.bone, spin.axis === 'x' ? time * spin.speed : 0, spin.axis === 'y' ? time * spin.speed : 0, spin.axis === 'z' ? time * spin.speed : 0);
    // Heads look around and bite, jaws open.
    motion.heads.forEach((name, i) => {
      const look = Math.sin(time * 0.43 + i * 2.1) * Math.sin(time * 0.17 + i);
      this.add(name, (breath * 0.02 - wind * 0.3 + strike * 0.28 + hit * 0.35 - cheer * 0.4 - cast * 0.25) * alive, look * 0.32 * alive * (1 - w * 0.7), hit * 0.15);
    });
    for (const jaw of motion.jaws) this.add(jaw.bone, jaw.open * (wind * 0.9 - strike * 0.5 + cheer * 0.8 + cast * 0.7 + (1 + Math.sin(time * 1.1)) * 0.04) + (jaw.open === 0 ? 0 : this.lying * 0.2));
    // Wings.
    const flying = motion.gait === 'fly';
    for (const wing of motion.wings) {
      const beat = flying || (motion.gait === 'float' && wing.rate > 20) ? 1 : 0.1 + 0.25 * w + cheer * 0.8 + wind * 0.5 + cast * 0.5;
      const a = time * wing.rate * (flying ? 1 + w * 0.35 : wing.rate > 20 ? 1 : 0.4);
      const flap = Math.sin(a) * beat * alive;
      const tuck = this.lying * 0.75;
      if (wing.bones.length === 1) this.add(wing.bones[0], 0, wing.side * 0.1 * flap, wing.side * (flap * 0.5 - tuck));
      else {
        this.add(wing.bones[0], 0, 0, wing.side * (flap * 0.52 - tuck + (flying ? 0.05 : 0)));
        this.add(wing.bones[1], 0, 0, wing.side * (Math.sin(a - 0.7) * beat * 0.3 * alive - tuck * 0.5));
        this.add(wing.bones[2], 0, 0, wing.side * (Math.sin(a - 1.3) * beat * 0.36 * alive - tuck * 0.4));
      }
      if (flying) up += Math.sin(a + 2.6) * 0.016 * alive;
    }
    // Arms swing with the walk; the main one strikes.
    motion.arms.forEach((arm, i) => {
      const [a, f] = arm.bones;
      if (arm.bones.length === 1) {
        // Mandibles.
        this.add(a, 0, arm.side * (Math.sin(time * 2.2) * 0.08 + wind * 0.45 - strike * 0.3));
        return;
      }
      const swing = Math.sin(s * TAU + (arm.side > 0 ? Math.PI : 0) + i * 0.4) * 0.4 * w;
      const one = motion.arms.length === 2 && motion.strike === 'swing' && !arm.main && motion.arms.some((o) => o.main) ? 0.25 : 1;
      this.add(a, (swing + breath * 0.02) * alive - wind * 1.5 * one + strike * 0.5 * one - cast * 1.1 - cheer * 1.8 + this.lying * 0.3, 0, arm.side * (breath * 0.02 + cheer * 0.25 + hit * 0.25));
      this.add(f, -Math.max(0, -swing) * 0.5 - wind * 0.5 * one + strike * 0.25 * one - cast * 0.3);
    });
    // The whole body leans into it.
    const lean = motion.strike === 'slam' || motion.strike === 'swing' ? 0.16 : 0.1;
    this.add('chest', -wind * lean + strike * lean * 1.4 - cheer * 0.12 + hit * -0.08);
    ahead += (strike * (motion.strike === 'charge' ? 0.32 : 0.16) - wind * 0.09 - hit * 0.08) * this.height * 0.6;
    if (motion.strike === 'charge') this.add('body', wind * -0.05 + strike * 0.07);
    if (cheer && motion.gait !== 'ooze') up += Math.abs(Math.sin(p * TAU * 1.5)) * 0.08 * cheer;

    for (const [name, [x, y, z]] of this.turn) bones[name]?.rotation.set(x, y, z);
    if (!root) return;
    const l = ease(this.lying);
    root.position.set(0, up * this.height, ahead);
    root.rotation.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    if (motion.gait === 'ooze') root.scale.set(1 / Math.sqrt(Math.max(0.2, squash)), squash, 1 / Math.sqrt(Math.max(0.2, squash)));
    else if (l > 0) this.collapse(root, l);
  }

  /** Falls on its side, or drops to the ground. */
  private collapse(root: Bone, l: number) {
    const { gait } = this.motion;
    if (gait === 'slither' || gait === 'still') {
      root.scale.set(1 + l * 0.12, 1 - l * 0.55, 1 + l * 0.12);
      root.rotation.z = l * 0.12;
    } else if (gait === 'scuttle') {
      // On its back, legs in the air.
      root.rotation.z = l * Math.PI;
      root.position.y += l * this.height * 0.82;
    } else {
      root.rotation.z = l * 1.42;
      root.position.y += l * this.height * 0.14;
      root.position.x = l * this.height * 0.35;
    }
  }
}
