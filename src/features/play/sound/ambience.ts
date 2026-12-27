import { randomSeed, seeded } from '@/core/random';

/**
 * Ambient sound without a single recording: noise, filters and oscillators, mixed live. Nothing has to be downloaded,
 * nothing repeats, and there is no licence to worry about.
 */

type Chance = () => number;

/** What a scene is built with. Everything it starts stops with it. */
interface Kit {
  ctx: AudioContext;
  out: AudioNode;
  /** The same sound in a large stone room. */
  hall: AudioNode;
  chance: Chance;
  noise(kind: 'white' | 'pink' | 'brown', gain: number, to?: AudioNode): AudioNode;
  filter(type: BiquadFilterType, frequency: number, q?: number, to?: AudioNode): BiquadFilterNode;
  gain(value: number, to?: AudioNode): GainNode;
  /** Moves a value slowly up and down around where it is. */
  sway(param: AudioParam, amount: number, seconds: number): void;
  tone(type: OscillatorType, frequency: number, gain: number, to?: AudioNode): OscillatorNode;
  /** Runs something again and again, with a random pause in seconds between. */
  now(run: (at: number) => void, from: number, to: number): void;
}

const buffers = new WeakMap<BaseAudioContext, Record<'white' | 'pink' | 'brown', AudioBuffer>>();

function noiseBuffers(ctx: AudioContext) {
  let made = buffers.get(ctx);
  if (made) return made;
  const chance = seeded(randomSeed());
  const length = ctx.sampleRate * 7;
  const white = ctx.createBuffer(2, length, ctx.sampleRate);
  const pink = ctx.createBuffer(2, length, ctx.sampleRate);
  const brown = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const [w, p, b] = [white, pink, brown].map((buffer) => buffer.getChannelData(channel)) as [Float32Array, Float32Array, Float32Array];
    let [b0, b1, b2, last] = [0, 0, 0, 0];
    for (let i = 0; i < length; i++) {
      const x = chance() * 2 - 1;
      w[i] = x;
      b0 = 0.99765 * b0 + x * 0.099046;
      b1 = 0.963 * b1 + x * 0.2965164;
      b2 = 0.57 * b2 + x * 1.0526913;
      p[i] = (b0 + b1 + b2 + x * 0.1848) * 0.22;
      last = (last + 0.02 * x) / 1.02;
      b[i] = last * 3.4;
    }
    // The end fades into the beginning, so the loop has no seam.
    const seam = Math.floor(ctx.sampleRate * 0.4);
    for (const data of [w, p, b]) {
      for (let i = 0; i < seam; i++) {
        const mix = i / seam;
        data[length - seam + i] = data[length - seam + i]! * Math.cos((mix * Math.PI) / 2) + data[i]! * Math.sin((mix * Math.PI) / 2);
      }
    }
  }
  made = { white, pink, brown };
  buffers.set(ctx, made);
  return made;
}

/** The echo of a large room, made from noise that dies away. */
function hallResponse(ctx: AudioContext, seconds = 3.2): AudioBuffer {
  const chance = seeded(41);
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let soft = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // High tones die first, as they do between stones.
      soft += (chance() * 2 - 1 - soft) * (0.75 - 0.6 * t);
      data[i] = soft * (1 - t) ** 3.2 * 0.5;
    }
  }
  return buffer;
}

type Scene = (kit: Kit) => void;

const wind =
  (strength: number, low = 320): Scene =>
  ({ noise, filter, gain, sway }) => {
    const body = gain(0.5 * strength);
    const band = filter('bandpass', low, 0.9, body);
    noise('pink', 1.5, band);
    sway(band.frequency, low * 0.45, 7.3);
    sway(body.gain, 0.24 * strength, 11);
    const whistle = gain(0.05 * strength);
    const high = filter('bandpass', low * 2.9, 7, whistle);
    noise('pink', 1.4, high);
    sway(high.frequency, low * 0.9, 13.7);
    sway(whistle.gain, 0.045 * strength, 6.1);
  };

const fire =
  (strength: number): Scene =>
  ({ ctx, noise, filter, gain, now, chance, sway }) => {
    const roar = gain(0.34 * strength);
    noise('brown', 0.9, filter('lowpass', 260, 0.4, roar));
    sway(roar.gain, 0.1 * strength, 2.7);
    noise('pink', 0.05 * strength, filter('highpass', 2600));
    now(
      (at) => {
        // A few small cracks close together, sometimes a loud one.
        const cracks = 1 + Math.floor(chance() * 4);
        const loud = chance() < 0.12;
        for (let i = 0; i < cracks; i++) {
          const start = at + chance() * 0.16;
          const pan = ctx.createStereoPanner();
          pan.pan.value = chance() * 1.2 - 0.6;
          const level = gain(0, pan);
          pan.connect(filter('highpass', 900 + chance() * 2400));
          level.gain.setValueAtTime((loud ? 0.5 : 0.09 + chance() * 0.16) * strength, start);
          level.gain.exponentialRampToValueAtTime(0.0006, start + 0.015 + chance() * (loud ? 0.09 : 0.035));
          burst(ctx, level, start, 0.14, chance);
        }
      },
      0.05,
      0.75,
    );
  };

/** A short piece of noise. */
function burst(ctx: AudioContext, to: AudioNode, at: number, seconds: number, chance: Chance) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffers(ctx).white;
  source.connect(to);
  source.start(at, chance() * 5, seconds);
}

const rain =
  (strength: number): Scene =>
  ({ ctx, noise, filter, gain, now, chance, sway }) => {
    const fall = gain(0.12 * strength);
    noise('white', 0.8, filter('highpass', 1400, 0.3, filter('lowpass', 7800, 0.3, fall)));
    sway(fall.gain, 0.03 * strength, 9.1);
    noise('pink', 0.24 * strength, filter('lowpass', 620, 0.4));
    now(
      (at) => {
        const pan = ctx.createStereoPanner();
        pan.pan.value = chance() * 1.8 - 0.9;
        pan.connect(filter('bandpass', 1500 + chance() * 3500, 5));
        const drop = gain(0, pan);
        drop.gain.setValueAtTime(0.25 * strength * chance(), at);
        drop.gain.exponentialRampToValueAtTime(0.0005, at + 0.05);
        burst(ctx, drop, at, 0.06, chance);
      },
      0.02,
      0.16,
    );
  };

const thunder: Scene = ({ ctx, hall, now, chance, gain }) =>
  now(
    (at) => {
      const far = 0.4 + chance() * 0.6;
      const level = gain(0, hall);
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.setValueAtTime(900 * (1.2 - far), at);
      low.frequency.exponentialRampToValueAtTime(70, at + 4);
      low.connect(level);
      level.gain.setValueAtTime(0.0001, at);
      level.gain.exponentialRampToValueAtTime(1.5 * (1.3 - far), at + 0.05 + far * 0.5);
      // It rolls: a few swells on the way down.
      for (let i = 1; i <= 4; i++) level.gain.exponentialRampToValueAtTime((0.9 / i) * (1.3 - far) * (0.5 + chance()), at + i * (0.7 + chance() * 0.5));
      level.gain.exponentialRampToValueAtTime(0.0005, at + 7);
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffers(ctx).brown;
      source.connect(low);
      source.start(at, chance() * 0.5, 6.4);
    },
    11,
    34,
  );

const birds =
  (often: number): Scene =>
  ({ ctx, out, now, chance, gain }) => {
    // Every bird has its own song, sung again and again.
    for (let bird = 0; bird < 4; bird++) {
      const base = 2100 + chance() * 2300;
      const notes = 2 + Math.floor(chance() * 5);
      const song = Array.from({ length: notes }, () => ({ rise: (chance() - 0.4) * 900, length: 0.05 + chance() * 0.13, gap: 0.03 + chance() * 0.09 }));
      const pan = ctx.createStereoPanner();
      pan.pan.value = chance() * 1.8 - 0.9;
      pan.connect(out);
      const near = 0.016 + chance() * 0.035;
      now(
        (at) => {
          let start = at;
          for (const note of song) {
            const voice = ctx.createOscillator();
            const level = gain(0, pan);
            voice.connect(level);
            voice.frequency.setValueAtTime(base, start);
            voice.frequency.exponentialRampToValueAtTime(Math.max(600, base + note.rise), start + note.length);
            level.gain.setValueAtTime(0.0001, start);
            level.gain.linearRampToValueAtTime(near, start + 0.012);
            level.gain.exponentialRampToValueAtTime(0.0003, start + note.length);
            voice.start(start);
            voice.stop(start + note.length + 0.02);
            start += note.length + note.gap;
          }
        },
        2.2 / often,
        9 / often,
      );
    }
  };

const crickets: Scene = ({ ctx, out, now, chance, gain }) => {
  for (let i = 0; i < 3; i++) {
    const pitch = 3900 + chance() * 900;
    const pan = ctx.createStereoPanner();
    pan.pan.value = [-0.7, 0.1, 0.75][i]!;
    pan.connect(out);
    const near = [0.011, 0.006, 0.014][i]!;
    now(
      (at) => {
        const pulses = 3 + Math.floor(chance() * 3);
        for (let pulse = 0; pulse < pulses; pulse++) {
          const start = at + pulse * 0.052;
          const voice = ctx.createOscillator();
          const level = gain(0, pan);
          voice.frequency.value = pitch;
          voice.connect(level);
          level.gain.setValueAtTime(0.0001, start);
          level.gain.linearRampToValueAtTime(near, start + 0.01);
          level.gain.linearRampToValueAtTime(0.0001, start + 0.036);
          voice.start(start);
          voice.stop(start + 0.04);
        }
      },
      0.42,
      0.95 + i * 0.5,
    );
  }
};

const owl: Scene = ({ ctx, hall, now, chance, gain }) =>
  now(
    (at) => {
      for (const [when, length] of [[0, 0.24], [0.42, 0.16], [0.68, 0.7]] as const) {
        const voice = ctx.createOscillator();
        const level = gain(0, hall);
        voice.type = 'sine';
        voice.frequency.setValueAtTime(372, at + when);
        voice.frequency.linearRampToValueAtTime(338, at + when + length);
        voice.connect(level);
        level.gain.setValueAtTime(0.0001, at + when);
        level.gain.linearRampToValueAtTime(0.055 + chance() * 0.02, at + when + 0.06);
        level.gain.linearRampToValueAtTime(0.0001, at + when + length);
        voice.start(at + when);
        voice.stop(at + when + length + 0.05);
      }
    },
    14,
    45,
  );

const drips: Scene = ({ ctx, hall, now, chance, gain }) =>
  now(
    (at) => {
      const pitch = 700 + chance() * 900;
      const voice = ctx.createOscillator();
      const pan = ctx.createStereoPanner();
      pan.pan.value = chance() * 1.6 - 0.8;
      pan.connect(hall);
      const level = gain(0, pan);
      voice.connect(level);
      voice.frequency.setValueAtTime(pitch, at);
      voice.frequency.exponentialRampToValueAtTime(pitch * 1.9, at + 0.05);
      level.gain.setValueAtTime(0.0001, at);
      level.gain.linearRampToValueAtTime(0.06 + chance() * 0.09, at + 0.004);
      level.gain.exponentialRampToValueAtTime(0.0004, at + 0.09);
      voice.start(at);
      voice.stop(at + 0.12);
    },
    0.5,
    4.2,
  );

/** Voices in another room: tones shaped like vowels, with the rhythm of speech and no words. */
const murmur =
  (voices: number, strength: number): Scene =>
  ({ ctx, out, hall, now, chance, gain, filter }) => {
    const room = gain(0.5 * strength, hall);
    const near = filter('lowpass', 1500, 0.4, gain(strength, out));
    for (let i = 0; i < voices; i++) {
      const pitch = 92 + chance() * 125;
      const pan = ctx.createStereoPanner();
      pan.pan.value = chance() * 1.7 - 0.85;
      pan.connect(room);
      pan.connect(near);
      const first = ctx.createBiquadFilter();
      const second = ctx.createBiquadFilter();
      for (const formant of [first, second]) {
        formant.type = 'bandpass';
        formant.Q.value = 5;
        formant.connect(pan);
      }
      now(
        (at) => {
          let start = at;
          const syllables = 3 + Math.floor(chance() * 9);
          const mood = 0.85 + chance() * 0.4;
          for (let s = 0; s < syllables; s++) {
            const length = 0.09 + chance() * 0.15;
            const voice = ctx.createOscillator();
            voice.type = 'sawtooth';
            const tone = pitch * mood * (1 + (chance() - 0.5) * 0.22) * (1 - (s / syllables) * 0.12);
            voice.frequency.setValueAtTime(tone, start);
            voice.frequency.linearRampToValueAtTime(tone * (0.94 + chance() * 0.1), start + length);
            first.frequency.setTargetAtTime(320 + chance() * 480, start, 0.03);
            second.frequency.setTargetAtTime(900 + chance() * 1100, start, 0.03);
            const level = ctx.createGain();
            voice.connect(level);
            level.connect(first);
            level.connect(second);
            level.gain.setValueAtTime(0.0001, start);
            level.gain.linearRampToValueAtTime(0.05 + chance() * 0.05, start + length * 0.3);
            level.gain.linearRampToValueAtTime(0.0001, start + length);
            voice.start(start);
            voice.stop(start + length + 0.02);
            start += length + chance() * 0.08;
          }
        },
        0.8,
        5.5,
      );
    }
  };

const clinks: Scene = ({ ctx, hall, now, chance, gain }) =>
  now(
    (at) => {
      const base = 1900 + chance() * 1500;
      for (const [ratio, level] of [[1, 0.03], [2.32, 0.018], [4.25, 0.008]] as const) {
        const voice = ctx.createOscillator();
        const out = gain(0, hall);
        voice.frequency.value = base * ratio;
        voice.connect(out);
        out.gain.setValueAtTime(level * (0.5 + chance()), at);
        out.gain.exponentialRampToValueAtTime(0.0002, at + 0.35 / ratio + 0.1);
        voice.start(at);
        voice.stop(at + 0.6);
      }
    },
    2.5,
    11,
  );

const drone =
  (notes: readonly number[], strength: number): Scene =>
  ({ tone, filter, gain, sway, hall }) => {
    const level = gain(strength, hall);
    const low = filter('lowpass', 190, 1.1, level);
    sway(low.frequency, 90, 17);
    sway(level.gain, strength * 0.35, 23);
    for (const note of notes) {
      tone('sawtooth', note, 0.16, low);
      tone('sawtooth', note * 1.006, 0.13, low);
    }
  };

/** Something heavy moves, far away. */
const groans: Scene = ({ ctx, hall, now, chance, gain }) =>
  now(
    (at) => {
      const length = 1.6 + chance() * 2.4;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = 16;
      const pitch = 170 + chance() * 330;
      band.frequency.setValueAtTime(pitch, at);
      band.frequency.linearRampToValueAtTime(pitch * (0.7 + chance() * 0.7), at + length);
      const level = gain(0, hall);
      band.connect(level);
      level.gain.setValueAtTime(0.0001, at);
      level.gain.linearRampToValueAtTime(0.5, at + length * 0.4);
      level.gain.linearRampToValueAtTime(0.0001, at + length);
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffers(ctx).pink;
      source.connect(band);
      source.start(at, chance() * 2, length);
    },
    9,
    26,
  );

const drums: Scene = ({ ctx, out, hall, now, chance, gain }) => {
  const BEAT = 60 / 92 / 2;
  const PATTERNS = [
    [1, 0, 0.4, 0, 0.8, 0, 0.4, 0.5],
    [1, 0, 0.4, 0.4, 0.8, 0.3, 0, 0.6],
    [1, 0.5, 0, 0.5, 0.9, 0, 0.5, 0.5],
  ];
  const hit = (at: number, power: number, deep: boolean) => {
    const voice = ctx.createOscillator();
    const level = gain(0, out);
    const echo = gain(0.35, hall);
    voice.connect(level);
    level.connect(echo);
    voice.frequency.setValueAtTime(deep ? 118 : 178, at);
    voice.frequency.exponentialRampToValueAtTime(deep ? 46 : 88, at + 0.13);
    level.gain.setValueAtTime(0.0001, at);
    level.gain.linearRampToValueAtTime(0.62 * power, at + 0.004);
    level.gain.exponentialRampToValueAtTime(0.0008, at + (deep ? 0.55 : 0.28));
    voice.start(at);
    voice.stop(at + 0.6);
    const skin = gain(0, level);
    skin.gain.setValueAtTime(0.5 * power, at);
    skin.gain.exponentialRampToValueAtTime(0.0008, at + 0.03);
    burst(ctx, skin, at, 0.04, chance);
  };
  now(
    (at) => {
      const pattern = PATTERNS[Math.floor(chance() * PATTERNS.length)]!;
      pattern.forEach((power, step) => {
        if (power) hit(at + step * BEAT + (chance() - 0.5) * 0.008, power * (0.85 + chance() * 0.25), step % 4 === 0);
      });
    },
    BEAT * 8,
    BEAT * 8,
  );
};

/** Slow notes of one scale that ring into each other, so that nothing ever sounds wrong. */
const shimmer: Scene = ({ ctx, hall, out, now, chance, gain }) => {
  const SCALE = [220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26];
  now(
    (at) => {
      const note = SCALE[Math.floor(chance() * SCALE.length)]!;
      const length = 5 + chance() * 5;
      const level = gain(0, hall);
      level.connect(out);
      for (const [ratio, share] of [[1, 1], [2.002, 0.35], [0.5, 0.5]] as const) {
        const voice = ctx.createOscillator();
        voice.type = ratio === 1 ? 'triangle' : 'sine';
        voice.frequency.value = note * ratio;
        const part = ctx.createGain();
        part.gain.value = share;
        voice.connect(part);
        part.connect(level);
        voice.start(at);
        voice.stop(at + length + 0.1);
      }
      level.gain.setValueAtTime(0.0001, at);
      level.gain.linearRampToValueAtTime(0.055, at + length * 0.35);
      level.gain.linearRampToValueAtTime(0.0001, at + length);
    },
    0.9,
    3,
  );
  now(
    (at) => {
      const voice = ctx.createOscillator();
      const level = gain(0, hall);
      voice.frequency.value = SCALE[Math.floor(chance() * SCALE.length)]! * 4;
      voice.connect(level);
      level.gain.setValueAtTime(0.02, at);
      level.gain.exponentialRampToValueAtTime(0.0002, at + 1.6);
      voice.start(at);
      voice.stop(at + 1.7);
    },
    1.5,
    7,
  );
};

const stream: Scene = ({ noise, filter, gain, sway }) => {
  for (const [frequency, q, level, seconds] of [[480, 1.4, 0.32, 3.1], [950, 2, 0.24, 2.3], [1700, 2.4, 0.15, 1.7], [3100, 1.6, 0.07, 4.3]] as const) {
    const out = gain(level);
    const band = filter('bandpass', frequency, q, out);
    noise('white', 0.42, band);
    sway(band.frequency, frequency * 0.2, seconds);
    sway(out.gain, level * 0.35, seconds * 1.9);
  }
};

const waves: Scene = ({ ctx, out, now, chance, gain, noise, filter }) => {
  noise('brown', 0.3, filter('lowpass', 180, 0.5));
  now(
    (at) => {
      const length = 7 + chance() * 3;
      const pan = ctx.createStereoPanner();
      pan.pan.value = chance() * 1.2 - 0.6;
      pan.connect(out);
      const level = gain(0, pan);
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.setValueAtTime(320, at);
      tone.frequency.linearRampToValueAtTime(2600, at + length * 0.42);
      tone.frequency.exponentialRampToValueAtTime(420, at + length);
      tone.connect(level);
      level.gain.setValueAtTime(0.0001, at);
      level.gain.linearRampToValueAtTime(0.5 + chance() * 0.25, at + length * 0.42);
      level.gain.exponentialRampToValueAtTime(0.002, at + length);
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffers(ctx).pink;
      source.loop = true;
      source.connect(tone);
      source.start(at, chance() * 4);
      source.stop(at + length + 0.05);
    },
    4.2,
    6.4,
  );
};

const SCENES: Record<string, readonly Scene[]> = {
  tavern: [fire(0.7), murmur(7, 0.9), clinks],
  campfire: [fire(1), crickets, wind(0.14)],
  forest: [birds(1), wind(0.24, 420)],
  meadow: [birds(0.6), wind(0.32, 380), crickets],
  night: [crickets, owl, wind(0.16)],
  rain: [rain(1)],
  storm: [rain(1.35), wind(0.7, 260), thunder],
  wind: [wind(1)],
  river: [stream, birds(0.3)],
  sea: [waves, wind(0.22)],
  cave: [drips, drone([55], 0.35), wind(0.12, 180)],
  dread: [drone([41.2, 48.99], 0.75), groans, drips],
  battle: [drums, drone([55, 82.4], 0.5)],
  wonder: [shimmer, drone([55, 110], 0.18)],
};

const FADE = 2.4;

/** One device's loudspeaker: plays one scene at a time and fades from one to the next. */
class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private current: { name: string; stop: () => void } | null = null;
  private wanted: string | null = null;
  private level = 0.5;

  /** `name` is one of SOUNDS, or null for quiet. */
  play(name: string | null) {
    this.wanted = name && SCENES[name] ? name : null;
    this.follow();
  }

  volume(level: number) {
    this.level = level;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(level * level, this.ctx.currentTime, 0.08);
    this.follow();
  }

  private follow() {
    const name = this.level > 0 ? this.wanted : null;
    if (name === (this.current?.name ?? null)) return;
    this.current?.stop();
    this.current = null;
    if (!name) return;
    const ctx = this.open();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      // Browsers only play after a click. The first one anywhere on the page is enough.
      void ctx.resume();
      const wake = () => void ctx.resume();
      window.addEventListener('pointerdown', wake, { once: true });
      window.addEventListener('keydown', wake, { once: true });
    }
    this.current = { name, stop: this.start(ctx, SCENES[name]!) };
  }

  private open(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof AudioContext === 'undefined') return null;
    try {
      this.ctx = new AudioContext({ latencyHint: 'playback' });
    } catch {
      return null;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.level * this.level;
    const limit = this.ctx.createDynamicsCompressor();
    limit.threshold.value = -16;
    limit.ratio.value = 6;
    this.master.connect(limit).connect(this.ctx.destination);
    return this.ctx;
  }

  private start(ctx: AudioContext, scenes: readonly Scene[]): () => void {
    const chance = seeded(randomSeed());
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE);
    bus.connect(this.master!);
    const hall = ctx.createConvolver();
    hall.buffer = hallResponse(ctx);
    hall.connect(bus);

    const sources = new Set<AudioScheduledSourceNode>();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const keep = <T extends AudioScheduledSourceNode>(source: T): T => {
      sources.add(source);
      source.start();
      return source;
    };
    const gain: Kit['gain'] = (value, to = bus) => {
      const node = ctx.createGain();
      node.gain.value = value;
      node.connect(to);
      return node;
    };
    const kit: Kit = {
      ctx,
      out: bus,
      hall,
      chance,
      gain,
      filter(type, frequency, q = 0.7, to = bus) {
        const node = ctx.createBiquadFilter();
        node.type = type;
        node.frequency.value = frequency;
        node.Q.value = q;
        node.connect(to);
        return node;
      },
      noise(kind, level, to = bus) {
        const source = ctx.createBufferSource();
        source.buffer = noiseBuffers(ctx)[kind];
        source.loop = true;
        const out = gain(level, to);
        source.connect(out);
        keep(source);
        return out;
      },
      tone(type, frequency, level, to = bus) {
        const voice = ctx.createOscillator();
        voice.type = type;
        voice.frequency.value = frequency;
        voice.connect(gain(level, to));
        return keep(voice);
      },
      sway(param, amount, seconds) {
        // Two slow waves that never line up feel like chance.
        for (const [share, speed] of [[0.65, 1], [0.35, 2.618]] as const) {
          const voice = ctx.createOscillator();
          voice.frequency.value = speed / seconds;
          const depth = ctx.createGain();
          depth.gain.value = amount * share;
          voice.connect(depth).connect(param);
          keep(voice);
        }
      },
      now(run, from, to) {
        // Planned a little ahead on the clock of the sound card, so a busy page never makes it stumble.
        let next = ctx.currentTime + 0.15 + chance() * Math.min(from, 3);
        const plan = () => {
          while (next < ctx.currentTime + 0.6) {
            // After a long sleep of the page, go on from here instead of catching up.
            if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
            run(next);
            next += from + chance() * (to - from);
          }
        };
        plan();
        timers.add(setInterval(plan, 200));
      },
    };
    for (const scene of scenes) scene(kit);

    return () => {
      const at = ctx.currentTime;
      bus.gain.cancelScheduledValues(at);
      bus.gain.setValueAtTime(bus.gain.value, at);
      bus.gain.linearRampToValueAtTime(0, at + FADE);
      for (const timer of timers) clearInterval(timer);
      setTimeout(
        () => {
          for (const source of sources) source.stop();
          bus.disconnect();
        },
        (FADE + 0.2) * 1000,
      );
    };
  }
}

export const ambience = new Ambience();
