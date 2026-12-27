import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Fog,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  SpotLight,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { seeded } from '@/core/random';
import type { GameMeta } from '@/rules/types';
import { createMotes, createSurface, instanced, surface, type Placement, type Stage } from '@/three';

/** Half the width of the round tray that heroes stand on. */
export const TRAY = 2.75;

export interface PaintTable {
  /** The colours in the pots: the ones the figure is painted with. */
  setPaints(colors: readonly string[]): void;
  setAccent(color: string): void;
  update(delta: number, time: number): void;
  dispose(): void;
}

const lathe = (profile: readonly (readonly [number, number])[], segments = 48) => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);

/** Where the pots stand: x, z, size. Behind the tray, so that they never hide a figure. */
const POTS: [number, number, number][] = [
  [-4.0, -1.5, 1],
  [-4.75, -0.75, 0.94],
  [-3.45, -2.5, 0.97],
  [-4.55, -2.35, 1.03],
  [3.75, -2.25, 1],
  [4.65, -1.7, 0.95],
  [-5.45, -1.75, 1],
  [3.05, -3.05, 0.98],
];

/**
 * The hobby table where a hero is painted: cloth in the colour of the game, a polished tray that mirrors the
 * figure, pots with the figure's own colours, brushes, books, dice and candles under a warm lamp.
 */
export function buildPaintTable(stage: Stage, game: GameMeta): PaintTable {
  const { scene } = stage;
  // The far end of the table disappears in the dark of the room.
  const dark = new Color(game.theme.primary).lerp(new Color('#05060a'), 0.9);
  const fog = new Fog(dark, 10, 22);
  const own: { dispose(): void }[] = [];
  const root = new Group();
  scene.add(root);
  const chance = seeded(11);
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    own.push(thing);
    return thing;
  };
  const add = (geometry: BufferGeometry, material: Material, cast = true) => {
    const mesh = new Mesh(keep(geometry), material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  const cloth = add(new PlaneGeometry(46, 46).rotateX(-Math.PI / 2), keep(createSurface('felt', { mapping: 'world', color: game.theme.primary })), false);
  cloth.position.y = -0.24;

  // The tray: a dark rim with a brass band and a mirror-smooth top.
  const wood = keep(createSurface('wood', { mapping: 'triplanar', color: '#4a2f1f', roughness: 0.42 }));
  add(lathe([[0, -0.24], [TRAY - 0.12, -0.24], [TRAY, -0.18], [TRAY + 0.03, -0.08], [TRAY, 0.012], [TRAY - 0.05, 0.03], [TRAY - 0.1, 0.012], [TRAY - 0.12, -0.02]], 128), wood);
  const band = add(new CylinderGeometry(TRAY + 0.036, TRAY + 0.036, 0.05, 128, 1, true), surface('gold', { mapping: 'triplanar' }));
  band.position.y = -0.11;
  const top = add(new CircleGeometry(TRAY - 0.1, 96).rotateX(-Math.PI / 2), keep(createSurface('wood', { mapping: 'world', color: '#5d3a24', roughness: 0.2, relief: 0.35, tileSize: 5 })), false);
  const mirror = stage.addReflection(top);
  const inlay = keep(createSurface('gold', { mapping: 'triplanar', color: game.theme.secondary }));
  for (const radius of [0.98, 2.42]) {
    const ring = add(new CylinderGeometry(radius, radius, 0.014, 128, 1, true), inlay, false);
    ring.position.y = 0.001;
    const flat = add(lathe([[radius - 0.022, 0.004], [radius, 0.006], [radius + 0.022, 0.004]], 128), inlay, false);
    flat.position.y = 0;
  }

  // Pots of paint. Glass, paint and lid are one instanced mesh each.
  const glass = keep(createSurface('plain', { color: '#dfe8ea', roughness: 0.08, opacity: 0.32, physical: { clearcoat: 1 } }));
  glass.depthWrite = false;
  const paint = keep(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.28 }));
  const places: Placement[] = POTS.map(([x, z, scale], i) => ({ x, y: -0.24, z, scale, turn: i * 1.3 }));
  const jar = keep(lathe([[0, 0], [0.4, 0], [0.46, 0.05], [0.46, 0.72], [0.4, 0.82], [0.4, 0.92], [0.36, 0.92]], 40));
  const inside = keep(lathe([[0, 0.03], [0.4, 0.03], [0.425, 0.07], [0.425, 0.63], [0.405, 0.665], [0, 0.66]], 40));
  const pots = instanced(jar, glass, places, { castShadow: false });
  pots.renderOrder = 2;
  const paints = instanced(inside, paint, places.map((place) => ({ ...place, color: '#888888' })));
  const closed = places.filter((_, i) => i % 3 !== 0).map((place) => ({ ...place, y: -0.24 + 0.8 * place.scale }));
  const lids = instanced(keep(lathe([[0, 0.2], [0.4, 0.2], [0.44, 0.17], [0.44, 0], [0.41, 0]], 40)), surface('iron', { mapping: 'triplanar' }), closed);
  root.add(paints, pots, lids);

  // Brushes in a cup, each dipped into one of the paints.
  const cup = add(lathe([[0, 0], [0.42, 0], [0.45, 0.04], [0.4, 0.95], [0.44, 1.02], [0.36, 1], [0.34, 0.1], [0, 0.08]], 40), surface('bronze', { mapping: 'triplanar' }));
  cup.position.set(5.15, -0.24, -3.05);
  const tips: Color[] = [];
  const handles = new InstancedMesh(keep(new CylinderGeometry(0.035, 0.022, 1.9, 10).translate(0, 0.95, 0)), wood, 7);
  const ferrules = new InstancedMesh(keep(new CylinderGeometry(0.04, 0.038, 0.24, 12).translate(0, 1.98, 0)), surface('steel', { mapping: 'triplanar' }), 7);
  const bristles = new InstancedMesh(keep(lathe([[0, 0], [0.04, 0], [0.062, 0.12], [0.045, 0.24], [0.012, 0.36], [0, 0.38]], 14).translate(0, 2.08, 0)), paint, 7);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const lean = 0.12 + chance() * 0.1;
    const at = new Matrix4().compose(
      new Vector3(5.15 + Math.cos(angle) * 0.18, -0.1, -3.05 + Math.sin(angle) * 0.18),
      new Quaternion().setFromAxisAngle(new Vector3(Math.sin(angle), 0, -Math.cos(angle)), lean),
      new Vector3(1, 0.85 + chance() * 0.35, 1),
    );
    for (const mesh of [handles, ferrules, bristles]) mesh.setMatrixAt(i, at);
    bristles.setColorAt(i, new Color('#888'));
    tips.push(new Color());
  }
  for (const mesh of [handles, ferrules, bristles]) {
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }

  // A stack of old books.
  const pages = keep(new BoxGeometry(1, 1, 1));
  let height = -0.24;
  [[1.9, 0.3], [1.75, 0.36], [1.6, 0.24]].forEach(([length, thick], i) => {
    const colors = ['#5d2430', '#27424f', '#59481f'];
    const leather = keep(createSurface('leather', { mapping: 'triplanar', color: colors[i] }));
    const turn = [0.32, 0.12, 0.5][i]!;
    for (const [w, h, d, y, material] of [
      [length!, 0.035, 1.25, height + 0.018, leather],
      [length!, 0.035, 1.25, height + thick! - 0.018, leather],
      [0.05, thick!, 1.25, height + thick! / 2, leather],
      [length! - 0.09, thick! - 0.07, 1.17, height + thick! / 2, surface('parchment', { mapping: 'triplanar' })],
    ] as [number, number, number, number, Material][]) {
      const part = new Mesh(pages, material);
      part.castShadow = part.receiveShadow = true;
      part.scale.set(w, h, d);
      const shift = w === 0.05 ? -length! / 2 + 0.025 : w < length! ? 0.02 : 0;
      part.position.set(-6.1 + Math.cos(-turn) * shift, y, -4.0 + Math.sin(-turn) * shift);
      part.rotation.y = turn;
      root.add(part);
    }
    height += thick!;
  });

  // Dice that somebody left there.
  const resin = [game.theme.secondary, game.theme.accent, '#efe7d6'].map((color) => keep(createSurface('plain', { color, roughness: 0.16, flatShading: true, physical: { clearcoat: 1 } })));
  const die = keep(new IcosahedronGeometry(0.36, 0));
  ([[3.45, -0.75, 0.4], [4.05, -0.35, 1.7], [-3.35, 0.4, 2.2]] as const).forEach(([x, z, turn], i) => {
    const mesh = new Mesh(die, resin[i]);
    mesh.castShadow = mesh.receiveShadow = true;
    // Lies on one of its faces.
    mesh.rotation.set(0.3649 + (i === 1 ? Math.PI : 0), turn, 0, 'YXZ');
    mesh.position.set(x, -0.24 + 0.36 * 0.7947, z);
    root.add(mesh);
  });

  // Candles far behind, for depth.
  const wax = keep(new MeshStandardMaterial({ color: '#f2e3c4', roughness: 0.45, emissive: '#c46a20', emissiveIntensity: 0.16 }));
  const fire = keep(new MeshStandardMaterial({ color: '#000', emissive: '#ff9d3c', emissiveIntensity: 7 }));
  const flameShape = keep(lathe([0, 0.055, 0.075, 0.062, 0.034, 0.012, 0].map((r, i) => [r, i * 0.045] as const), 16));
  const flames: { mesh: Mesh; light?: PointLight; seed: number; size: number }[] = [];
  ([[-6.6, -4.1, 0.75, 1.0, true], [6.1, -3.9, 2.1, 0.32, true], [6.95, -4.6, 1.35, 0.36, false], [-8.3, -5.4, 2.3, 0.36, false], [-7.7, -4.7, 1.3, 0.3, false]] as const).forEach(([x, z, tall, r, lit], i) => {
    const onBooks = i === 0;
    const radius = onBooks ? 0.24 : r;
    const foot = onBooks ? height : -0.24;
    const at = onBooks ? ([-6.15, -4.05] as const) : ([x, z] as const);
    const candle = add(lathe([[0, 0], [radius * 1.08, 0], [radius, 0.05], [radius, tall - 0.04], [radius * 0.9, tall], [radius * 0.72, tall - 0.05], [0, tall - 0.07]], 32), wax);
    candle.position.set(at[0], foot, at[1]);
    const mesh = new Mesh(flameShape, fire);
    mesh.position.set(at[0], foot + tall - 0.04, at[1]);
    root.add(mesh);
    const flame: (typeof flames)[number] = { mesh, seed: i * 7.3, size: 1.25 };
    if (lit) {
      const light = new PointLight('#ffae5e', 9, 8, 1.9);
      light.position.set(at[0], foot + tall + 0.2, at[1]);
      root.add(light);
      stage.addGlow(light);
      flame.light = light;
    }
    flames.push(flame);
  });

  // The lamp over the table, and light in the hero's own colour from behind.
  const key = new SpotLight('#ffe7c4', 190, 18, 0.36, 0.7, 1.8);
  key.position.set(-3.4, 7.2, 4.2);
  key.target.position.set(0, 0.7, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.018;
  const rim = new SpotLight(game.theme.accent, 90, 14, 0.62, 0.8, 1.6);
  rim.position.set(3.4, 4.1, -4.2);
  rim.target.position.set(0, 0.9, 0);
  // A soft light from the viewer's side, so that a face under a hat can still be seen.
  const fill = new SpotLight('#ffeeda', 46, 14, 0.42, 1, 1.5);
  fill.position.set(1.1, 1.25, 6.4);
  fill.target.position.set(0, 1.1, 0);
  root.add(key, key.target, rim, rim.target, fill, fill.target);
  stage.addBeam(key, { strength: 0.5 });
  const dust = createMotes({ kind: 'dust', count: 150, size: [11, 5, 8] });
  scene.add(dust);
  keep(dust);

  let wanted = '';
  return {
    setPaints(colors) {
      const list = colors.filter(Boolean);
      if (!list.length || list.join() === wanted) return;
      wanted = list.join();
      const color = new Color();
      POTS.forEach((_, i) => paints.setColorAt(i, color.set(list[i % list.length]!)));
      tips.forEach((_, i) => bristles.setColorAt(i, color.set(list[(i * 2 + 1) % list.length]!)));
      paints.instanceColor!.needsUpdate = true;
      bristles.instanceColor!.needsUpdate = true;
      stage.invalidate();
    },
    setAccent: (color) => {
      rim.color.set(color);
      stage.invalidate();
    },
    update(_delta, time) {
      // A new mood brings its own sky and fog.
      if (scene.fog !== fog) {
        scene.fog = fog;
        scene.background = dark;
      }
      for (const { mesh, light, seed, size } of flames) {
        const flicker = 0.86 + 0.09 * Math.sin(time * 9.7 + seed) + 0.07 * Math.sin(time * 23.1 + seed * 2.1);
        mesh.scale.set(size * (0.95 + flicker * 0.06), size * (0.75 + flicker * 0.42), size * (0.95 + flicker * 0.06));
        if (light) light.intensity = 9 * flicker;
      }
      dust.update(time);
    },
    dispose() {
      stage.removeReflection(mirror);
      for (const thing of own) thing.dispose();
      root.removeFromParent();
      dust.removeFromParent();
    },
  };
}
