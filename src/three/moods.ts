import {
  BackSide,
  BoxGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { GradeName } from './pipeline/grade';

/**
 * MOODS
 * One word sets the whole light of a scene: the surroundings that metal and gloss reflect, the main
 * light, the fill, fog, visible beams and the colour grade.
 */
export interface Mood {
  label: string;
  grade: GradeName;
  /** Sky from top to bottom, also the background when the stage shows one. */
  sky: [top: string, middle: string, bottom: string];
  /** Strength of the light from all around. */
  ambient: number;
  key: { color: string; intensity: number; from: [number, number, number]; softness: number };
  fill: { sky: string; ground: string; intensity: number };
  fog?: { color: string; near: number; far: number };
  /** Strength of the visible beams. 0 for none. */
  beams: number;
  /** Bright panels in the surroundings: colour, strength, direction and size. They give gloss something to show. */
  panels: [color: string, power: number, x: number, y: number, z: number, size: number][];
}

export const MOODS = {
  studio: {
    label: 'Studio', grade: 'neutral', sky: ['#5b6170', '#3a3f4b', '#1f222a'], ambient: 0.85,
    key: { color: '#fff4e4', intensity: 3.2, from: [4, 7, 5], softness: 4 },
    fill: { sky: '#cfdcf2', ground: '#4b4038', intensity: 0.5 }, beams: 0,
    panels: [['#ffffff', 9, 4, 6, 3, 3], ['#cfe0ff', 5, -6, 3, 2, 2.5], ['#ffd9b0', 4, 0, 3, -7, 3]],
  },
  tavern: {
    label: 'Tavern', grade: 'tavern', sky: ['#2a1c16', '#3b2417', '#120b08'], ambient: 0.6,
    key: { color: '#ffd2a0', intensity: 2.9, from: [5, 9, 4], softness: 5 },
    fill: { sky: '#7a5a45', ground: '#2a1a10', intensity: 0.65 }, fog: { color: '#1c120c', near: 24, far: 90 }, beams: 0.6,
    panels: [['#ffb066', 16, 5, 4, 2, 1.4], ['#ff9a4d', 12, -5, 3, -3, 1.2], ['#8fb0ff', 4, -3, 6, 6, 2], ['#ffcf90', 8, 1, 7, -4, 1.6]],
  },
  day: {
    label: 'Daylight', grade: 'daylight', sky: ['#4f8fd6', '#b9d8ee', '#7d8a6a'], ambient: 0.75,
    key: { color: '#fff1d2', intensity: 3.8, from: [9, 14, 6], softness: 2.5 },
    fill: { sky: '#bcd8ff', ground: '#6d6a48', intensity: 0.8 }, fog: { color: '#c3d9e6', near: 40, far: 150 }, beams: 0.35,
    panels: [['#fff6e0', 30, 6, 9, 4, 1.4], ['#dcecff', 3, -6, 6, -4, 5]],
  },
  forest: {
    label: 'Forest', grade: 'daylight', sky: ['#6f9b6a', '#a9c48a', '#33402a'], ambient: 0.6,
    key: { color: '#ffeec0', intensity: 3.6, from: [6, 13, -5], softness: 3 },
    fill: { sky: '#b5d3a0', ground: '#3f4427', intensity: 0.65 }, fog: { color: '#8fa983', near: 18, far: 85 }, beams: 1.1,
    panels: [['#fff0c0', 20, 5, 9, -4, 1.4], ['#a5d49a', 3, -5, 4, 4, 4]],
  },
  twilight: {
    label: 'Twilight', grade: 'twilight', sky: ['#23375f', '#d9826b', '#2a3246'], ambient: 0.7,
    key: { color: '#ffb68a', intensity: 3.1, from: [-9, 7, 5], softness: 3.5 },
    fill: { sky: '#6f8fd0', ground: '#4a3a4a', intensity: 0.75 }, fog: { color: '#8d6f82', near: 28, far: 110 }, beams: 0.8,
    panels: [['#ff9a6a', 18, -8, 2.5, 3, 2.2], ['#5a8bd8', 4, 5, 7, -4, 4], ['#ffd6a8', 6, -4, 5, -6, 2]],
  },
  moonlight: {
    label: 'Moonlight', grade: 'moonlight', sky: ['#0d1a38', '#22375f', '#0a0e18'], ambient: 0.55,
    key: { color: '#b5ccff', intensity: 2.4, from: [-6, 12, -4], softness: 3 },
    fill: { sky: '#5470b0', ground: '#1b2130', intensity: 0.6 }, fog: { color: '#1a2746', near: 20, far: 95 }, beams: 0.9,
    panels: [['#cfe0ff', 16, -5, 9, -3, 1.2], ['#4a66b0', 3, 6, 3, 5, 4]],
  },
  dungeon: {
    label: 'Dungeon', grade: 'dungeon', sky: ['#14161c', '#1d2027', '#0a0a0c'], ambient: 0.42,
    key: { color: '#cfe0f5', intensity: 1.7, from: [3, 11, 3], softness: 4 },
    fill: { sky: '#4c5d78', ground: '#241c16', intensity: 0.5 }, fog: { color: '#101318', near: 14, far: 65 }, beams: 1.2,
    panels: [['#ff9f55', 14, 5, 2.5, 3, 1], ['#ff9f55', 10, -5, 2.5, -4, 1], ['#9fc0ff', 5, 0, 9, 0, 2]],
  },
  crypt: {
    label: 'Crypt', grade: 'dungeon', sky: ['#0e1a1a', '#16302c', '#080c0b'], ambient: 0.45,
    key: { color: '#b8ffe2', intensity: 1.6, from: [-3, 11, 4], softness: 4 },
    fill: { sky: '#4f8f84', ground: '#1a1f1a', intensity: 0.5 }, fog: { color: '#0e1c1a', near: 12, far: 60 }, beams: 1.3,
    panels: [['#7dffcf', 10, -4, 3, 4, 1.2], ['#c8a0ff', 6, 5, 4, -4, 1.4]],
  },
  volcano: {
    label: 'Volcano', grade: 'ember', sky: ['#2a0f12', '#7a2413', '#140606'], ambient: 0.55,
    key: { color: '#ffb27a', intensity: 2.5, from: [6, 10, -6], softness: 3.5 },
    fill: { sky: '#8a3a2a', ground: '#ff5a1a', intensity: 0.8 }, fog: { color: '#3a1410', near: 18, far: 80 }, beams: 0.9,
    panels: [['#ff5a1a', 16, 0, -3, 5, 4], ['#ff8a3a', 10, 6, 3, -4, 1.6], ['#ffd0a0', 6, -5, 7, 2, 1.6]],
  },
  snow: {
    label: 'Snowfield', grade: 'frost', sky: ['#8fb4d8', '#dfeaf3', '#a9bccb'], ambient: 0.8,
    key: { color: '#fff6ea', intensity: 3, from: [-8, 11, 7], softness: 3 },
    fill: { sky: '#d5e7fa', ground: '#93a9bd', intensity: 0.8 }, fog: { color: '#cbdbe8', near: 26, far: 100 }, beams: 0.5,
    panels: [['#ffffff', 16, -6, 8, 5, 1.6], ['#bcd8f5', 4, 6, 5, -5, 4]],
  },
  astral: {
    label: 'Astral', grade: 'hopeFear', sky: ['#160c33', '#4a2a86', '#0b0719'], ambient: 0.6,
    key: { color: '#ffe0a8', intensity: 2.7, from: [5, 10, 5], softness: 4 },
    fill: { sky: '#8a6ae0', ground: '#2a1a4a', intensity: 0.7 }, fog: { color: '#1d1140', near: 22, far: 90 }, beams: 1,
    panels: [['#ffcf7a', 14, 5, 5, 3, 1.5], ['#8a5cff', 10, -6, 4, -2, 2], ['#5ad0ff', 5, 0, 4, -7, 2]],
  },
} as const satisfies Record<string, Mood>;

export type MoodName = keyof typeof MOODS;
export const mood = (name: MoodName): Mood => MOODS[name];

/** A mood that suits each game when nothing else is chosen. */
export function moodForGame(gameId: string | null | undefined): MoodName {
  if (gameId === 'daggerheart') return 'astral';
  if (gameId === 'twilight-sword') return 'twilight';
  return 'tavern';
}

/** Draws the surroundings of a mood into a light map that every PBR material reads. */
export function environmentFor(renderer: WebGLRenderer, name: MoodName): Texture {
  const { sky, panels } = mood(name);
  const scene = new Scene();
  const dome = new Mesh(
    new SphereGeometry(20, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { a: { value: new Color(sky[0]) }, b: { value: new Color(sky[1]) }, c: { value: new Color(sky[2]) } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `varying vec3 vDir; uniform vec3 a; uniform vec3 b; uniform vec3 c;
        void main() { float h = normalize( vDir ).y;
          gl_FragColor = vec4( h > 0.0 ? mix( b, a, pow( h, 0.6 ) ) : mix( b, c, pow( -h, 0.45 ) ), 1.0 ); }`,
    }),
  );
  scene.add(dome);
  const box = new BoxGeometry(1, 1, 0.1);
  for (const [color, power, x, y, z, size] of panels) {
    const panel = new Mesh(box, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    panel.scale.setScalar(size);
    scene.add(panel);
  }
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.02, 0.1, 60);
  generator.dispose();
  scene.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose();
      (object.material as MeshBasicMaterial).dispose();
    }
  });
  return target.texture;
}
