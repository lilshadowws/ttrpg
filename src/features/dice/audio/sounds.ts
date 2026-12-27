/**
 * The sound of dice, made on the spot instead of played from files. A knock is a very short burst of noise and a few
 * ringing tones. Which tones, and for how long, depends on what the die is made of and on what it hits.
 */
import { seeded } from '@/core/random';
import { getPref, setPref } from '@/core/storage';
import { useOnline } from '@/features/online/state';
import type { FloorId, MaterialId, RimId } from '../design/types';

const PREF = 'dice.volume';
/** A second window on the same device stays quiet, because the first one plays the sounds already. */
export const getVolume = (): number => (useOnline.getState().guest?.visit.here ? 0 : getPref<number>(PREF, 0.7));
export const setVolume = (value: number) => setPref(PREF, Math.min(1, Math.max(0, value)));

interface Body {
  /** Main tone in Hz for a die of normal size. */
  pitch: number;
  /** Other tones, as multiples of the first. */
  tones: number[];
  /** Seconds until the ring has died away. */
  ring: number;
  /** Share of noise in the sound. */
  noise: number;
}

const DICE: Record<MaterialId, Body> = {
  resin: { pitch: 2100, tones: [1, 1.83, 2.71], ring: 0.045, noise: 0.55 },
  gem: { pitch: 3300, tones: [1, 2.32, 3.9], ring: 0.09, noise: 0.35 },
  glass: { pitch: 3700, tones: [1, 2.41, 4.2], ring: 0.14, noise: 0.28 },
  metal: { pitch: 2600, tones: [1, 2.76, 5.4, 8.93], ring: 0.32, noise: 0.25 },
  pearl: { pitch: 2300, tones: [1, 1.9, 2.9], ring: 0.05, noise: 0.5 },
  stone: { pitch: 1500, tones: [1, 1.7, 2.45], ring: 0.035, noise: 0.7 },
  wood: { pitch: 950, tones: [1, 1.58, 2.4], ring: 0.05, noise: 0.5 },
  bone: { pitch: 1700, tones: [1, 1.66, 2.6], ring: 0.04, noise: 0.55 },
};

interface Ground {
  /** Tone of the surface itself. 0 for soft ones. */
  pitch: number;
  ring: number;
  /** Highest frequency that gets through. Cloth swallows the high ones. */
  dull: number;
  loud: number;
}

const FLOORS: Record<FloorId, Ground> = {
  felt: { pitch: 120, ring: 0.05, dull: 1700, loud: 0.75 },
  velvet: { pitch: 110, ring: 0.05, dull: 1100, loud: 0.6 },
  leather: { pitch: 170, ring: 0.05, dull: 2600, loud: 0.8 },
  wood: { pitch: 320, ring: 0.11, dull: 6500, loud: 1 },
  parchment: { pitch: 240, ring: 0.05, dull: 3600, loud: 0.8 },
  stone: { pitch: 520, ring: 0.05, dull: 9000, loud: 1 },
  marble: { pitch: 760, ring: 0.07, dull: 12000, loud: 1 },
  obsidian: { pitch: 1100, ring: 0.09, dull: 13000, loud: 1 },
  metal: { pitch: 410, ring: 0.42, dull: 12000, loud: 1 },
  grass: { pitch: 90, ring: 0.05, dull: 800, loud: 0.6 },
  sand: { pitch: 80, ring: 0.04, dull: 700, loud: 0.55 },
  ice: { pitch: 1250, ring: 0.12, dull: 13000, loud: 0.95 },
  water: { pitch: 300, ring: 0.16, dull: 1800, loud: 0.9 },
  lava: { pitch: 90, ring: 0.09, dull: 900, loud: 0.75 },
  stars: { pitch: 980, ring: 0.16, dull: 12000, loud: 0.95 },
};

const RIMS: Record<RimId, Ground> = {
  wood: { pitch: 260, ring: 0.12, dull: 5200, loud: 1 },
  metal: { pitch: 620, ring: 0.4, dull: 12000, loud: 1 },
  leather: { pitch: 150, ring: 0.05, dull: 1900, loud: 0.7 },
  stone: { pitch: 430, ring: 0.05, dull: 7000, loud: 0.95 },
  marble: { pitch: 700, ring: 0.07, dull: 10000, loud: 1 },
  bone: { pitch: 480, ring: 0.06, dull: 7000, loud: 0.95 },
  crystal: { pitch: 1500, ring: 0.3, dull: 14000, loud: 0.9 },
};

let context: AudioContext | null = null;
let master: GainNode | null = null;
const samples = new Map<string, AudioBuffer[]>();

/** Browsers only allow sound after a click or a key. Until then this returns null. */
function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!context) {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
    context = new AudioContext({ latencyHint: 'interactive' });
    master = context.createGain();
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    master.connect(limiter);
    limiter.connect(context.destination);
  }
  if (context.state === 'suspended') void context.resume();
  return { ctx: context, out: master! };
}

/** Four versions of one knock, so that a roll does not sound like a machine. */
function knock(ctx: AudioContext, key: string, body: Body, ground: Ground): AudioBuffer[] {
  let made = samples.get(key);
  if (made) return made;
  made = [];
  const rate = ctx.sampleRate;
  const random = seeded(key.length * 7919 + key.charCodeAt(0) * 31 + key.charCodeAt(key.length - 1));
  for (let version = 0; version < 4; version++) {
    const seconds = Math.max(body.ring, ground.ring) * 3.2 + 0.03;
    const buffer = ctx.createBuffer(1, Math.ceil(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    const shift = 0.94 + random() * 0.12;
    const tones = body.tones.map((t, i) => ({
      w: (2 * Math.PI * body.pitch * t * shift * (1 + (random() - 0.5) * 0.02)) / rate,
      // High tones die away first, and soft floors swallow them.
      gain: (1 / (i + 1.4)) * Math.min(1, ground.dull / (body.pitch * t)) ** 1.4,
      decay: 1 / (rate * (body.ring / (1 + i * 0.7))),
      phase: random() * 6.28,
    }));
    const groundTone = { w: (2 * Math.PI * ground.pitch * (0.96 + random() * 0.08)) / rate, decay: 1 / (rate * ground.ring) };
    const smooth = Math.min(1, (2 * Math.PI * ground.dull) / rate);
    let low = 0;
    let lower = 0;
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      low += (random() * 2 - 1 - low) * smooth;
      lower += (low - lower) * smooth;
      let v = lower * body.noise * Math.exp(-i / (rate * 0.006)) * 1.6;
      for (const t of tones) v += Math.sin(t.w * i + t.phase) * t.gain * Math.exp(-i * t.decay) * (1 - body.noise) * 0.7;
      v += Math.sin(groundTone.w * i) * Math.exp(-i * groundTone.decay) * 0.55;
      v *= Math.min(1, i / (rate * 0.0006));
      data[i] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    for (let i = 0; i < data.length; i++) data[i] *= 0.8 / Math.max(peak, 1e-3);
    made.push(buffer);
  }
  samples.set(key, made);
  return made;
}

export interface Knock {
  material: MaterialId;
  against: 'floor' | 'wall' | 'die';
  floor: FloorId;
  rim: RimId;
  /** 0 to 1. */
  force: number;
  /** Small dice sound higher. 1 is a d20. */
  size: number;
  /** -1 left to 1 right. */
  pan: number;
}

let turn = 0;
let last = 0;
let crowd = 0;

export function playKnock(k: Knock) {
  const volume = getVolume();
  if (volume <= 0.01 || k.force < 0.02) return;
  const a = audio();
  if (!a) return;
  const now = a.ctx.currentTime;
  // Many knocks at the same moment melt into one.
  crowd = now - last < 0.012 ? crowd + 1 : 0;
  if (crowd > 3) return;
  last = now;
  const body = DICE[k.material];
  const other = DICE[k.material];
  const ground: Ground =
    k.against === 'floor' ? FLOORS[k.floor] : k.against === 'wall' ? RIMS[k.rim] : { pitch: other.pitch * 0.72, ring: other.ring, dull: 14000, loud: 0.9 };
  const versions = knock(a.ctx, `${k.material}|${k.against}|${k.against === 'floor' ? k.floor : k.against === 'wall' ? k.rim : ''}`, body, ground);
  const source = a.ctx.createBufferSource();
  source.buffer = versions[turn++ % versions.length];
  source.playbackRate.value = (0.92 + ((turn * 37) % 17) / 100) / Math.max(0.6, k.size) ** 0.55;
  const gain = a.ctx.createGain();
  gain.gain.value = volume * ground.loud * Math.min(1, 0.05 + k.force ** 1.35);
  const pan = a.ctx.createStereoPanner();
  pan.pan.value = Math.max(-0.8, Math.min(0.8, k.pan));
  source.connect(gain).connect(pan).connect(a.out);
  source.start();
}

/** A short chord for the result: bright for a triumph, dark for a disaster. */
export function playResult(tone: 'triumph' | 'good' | 'hope' | 'fear' | 'bad' | 'disaster') {
  const volume = getVolume();
  if (volume <= 0.01) return;
  const a = audio();
  if (!a) return;
  const { ctx } = a;
  const chords: Record<string, { notes: number[]; step: number; type: OscillatorType; length: number; loud: number }> = {
    triumph: { notes: [523.25, 659.25, 783.99, 1046.5, 1318.5], step: 0.07, type: 'triangle', length: 1.5, loud: 0.2 },
    good: { notes: [523.25, 783.99], step: 0.06, type: 'triangle', length: 0.7, loud: 0.13 },
    hope: { notes: [587.33, 739.99, 880], step: 0.06, type: 'triangle', length: 1, loud: 0.15 },
    fear: { notes: [146.83, 155.56, 220], step: 0.03, type: 'sine', length: 1.3, loud: 0.26 },
    bad: { notes: [196, 185], step: 0.1, type: 'sine', length: 0.7, loud: 0.2 },
    disaster: { notes: [110, 116.54, 155.56, 164.81], step: 0.09, type: 'sine', length: 1.7, loud: 0.3 },
  };
  const chord = chords[tone];
  chord.notes.forEach((frequency, i) => {
    const start = ctx.currentTime + 0.04 + i * chord.step;
    const oscillator = ctx.createOscillator();
    oscillator.type = chord.type;
    oscillator.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime((volume * chord.loud) / Math.sqrt(chord.notes.length), start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + chord.length);
    oscillator.connect(gain).connect(a.out);
    oscillator.start(start);
    oscillator.stop(start + chord.length + 0.05);
  });
}

/** Lets the first knock sound at once. Call it from a click. */
export const wakeSound = () => {
  audio();
};
