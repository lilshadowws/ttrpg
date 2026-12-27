import { useRef } from 'react';
import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Shape,
  SpotLight,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { seeded, seedFrom } from '@/core/random';
import { buildFigure, type Figure, type FigureSpec } from '@/figures';
import type { GameMeta } from '@/rules/types';
import { Batch, createMotes, createSurface, StageView, surface, type MoodName, type Stage } from '@/three';

export interface TableFigure {
  spec: FigureSpec;
  color: string;
}

const roundedSlab = (w: number, d: number, h: number, r: number) => {
  const shape = new Shape();
  const [x, y] = [w / 2, d / 2];
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return new ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 })
    .rotateX(-Math.PI / 2)
    .translate(0, 0.03, 0);
};

/** Where people stand on the little ruin, best places first: x, z, turn. */
const SPOTS: [number, number, number][] = [
  [0.5, 0.9, -0.5],
  [-0.9, 0.35, -0.2],
  [1.7, 0.2, -0.9],
  [-0.1, -0.7, 0.1],
  [-1.9, 1.05, 0.2],
];

/** A game in progress on a real table: a ruin, the party, dice and candles, in the colours of the game. */
export function TableScene({ game, figures, mood, className }: { game: GameMeta; figures: readonly TableFigure[]; mood: MoodName; className?: string }) {
  const latest = useRef({ game, figures });

  const onStage = (stage: Stage) => {
    const { game, figures } = latest.current;
    const { scene } = stage;
    const own: { dispose(): void }[] = [];
    const add = (geometry: BufferGeometry, material: Material, parent: Object3D = scene, cast = true) => {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      parent.add(mesh);
      own.push(geometry);
      return mesh;
    };

    // The table, polished by many elbows.
    const table = add(new PlaneGeometry(40, 26).rotateX(-Math.PI / 2), createSurface('wood', { mapping: 'world', color: '#7a4a2c' }), scene, false);
    own.push(table.material as Material);
    stage.addReflection(table);

    // The mat in the colour of the game.
    const mat = add(roundedSlab(8.6, 5.8, 0.03, 0.5), surface('felt', { mapping: 'world', color: game.theme.primary }));
    mat.position.set(0.1, 0, 0);

    // A ruin on a slab of its own, as people build them from foam and paint.
    const ruin = new Group();
    ruin.position.set(0.25, 0.07, -0.1);
    scene.add(ruin);
    const stone = surface('flagstone', { mapping: 'triplanar' });
    add(roundedSlab(6, 3.9, 0.16, 0.12), stone, ruin);
    const chance = seeded(seedFrom(game.id));
    const unit = new BoxGeometry(1, 1, 1);
    own.push(unit);
    const blocks = surface('blocks', { mapping: 'triplanar' });
    const stones = new Batch();
    const put = (batch: Batch, geometry: BufferGeometry, material: Material, place: (mesh: Mesh) => void) => {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      place(mesh);
      batch.addObject(mesh);
    };
    const wall = (x: number, z: number, length: number, along: 'x' | 'z', heights: number[]) => {
      const step = length / heights.length;
      heights.forEach((height, i) => {
        if (height <= 0) return;
        const at = -length / 2 + step * (i + 0.5);
        put(stones, unit, blocks, (mesh) => {
          mesh.scale.set(along === 'x' ? step + 0.004 : 0.3, height, along === 'x' ? 0.3 : step + 0.004);
          mesh.position.set(x + (along === 'x' ? at : 0), 0.2 + height / 2, z + (along === 'z' ? at : 0));
        });
      });
    };
    wall(0, -1.7, 5.4, 'x', [1.5, 1.7, 1.7, 1.25, 0.8, 0, 0, 0.7, 1.35, 1.7, 1.7, 1.5]);
    wall(-2.7, -0.4, 2.5, 'z', [1.5, 1.35, 0.9, 0.55, 0.3]);
    wall(2.7, -0.75, 1.8, 'z', [1.45, 1.1, 0.5]);
    const rubble = surface('stone', { mapping: 'triplanar' });
    for (let i = 0; i < 34; i++) {
      const size = 0.05 + chance() * 0.13;
      const nearGap = chance() < 0.6;
      const x = nearGap ? -0.3 + chance() * 1.7 : -2.3 + chance() * 4.6;
      const z = nearGap ? -1.4 + chance() * 0.6 : -1.3 + chance() * 2.8;
      const turn = [chance() * 3, chance() * 3, chance() * 3] as const;
      if (SPOTS.some((spot) => Math.hypot(spot[0] - x, spot[1] - z) < 0.55)) continue;
      put(stones, unit, rubble, (mesh) => {
        mesh.scale.set(size * 1.4, size, size);
        mesh.position.set(x, 0.2 + size * 0.4, z);
        mesh.rotation.set(...turn);
      });
    }
    ruin.add(...stones.build());

    // A brazier that burns inside the ruin.
    const flames: { mesh: Mesh; light?: PointLight; seed: number; size: number }[] = [];
    const fire = new MeshStandardMaterial({ color: '#000', emissive: '#ff9d3c', emissiveIntensity: 7 });
    own.push(fire);
    const flameShape = new LatheGeometry([0, 0.055, 0.075, 0.062, 0.034, 0.012, 0].map((r, i) => new Vector2(r, i * 0.045)), 16);
    own.push(flameShape);
    const burn = (parent: Object3D, x: number, y: number, z: number, size: number, power: number, reach: number) => {
      const mesh = new Mesh(flameShape, fire);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(size);
      parent.add(mesh);
      const light = new PointLight('#ffae5e', power, reach, 1.9);
      light.position.set(x, y + 0.2 * size, z);
      parent.add(light);
      stage.addGlow(light);
      flames.push({ mesh, light, seed: flames.length * 7.3, size });
    };
    const iron = surface('iron', { mapping: 'triplanar' });
    const bowl = add(new LatheGeometry([[0.02, 0], [0.16, 0.02], [0.24, 0.12], [0.26, 0.2], [0.22, 0.2]].map(([r, y]) => new Vector2(r, y)), 24), iron, ruin);
    bowl.position.set(-1.65, 0.62, -1);
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      add(
        new TubeGeometry(new CatmullRomCurve3([[0.26, 0], [0.1, 0.25], [0.2, 0.5]].map(([r, y]) => new Vector3(Math.cos(angle) * r!, y, Math.sin(angle) * r!))), 12, 0.022, 8),
        iron,
        ruin,
      ).position.set(-1.65, 0.2, -1);
    }
    burn(ruin, -1.65, 0.78, -1, 1.9, 9, 6);

    // Candles beside the mat.
    const wax = new MeshStandardMaterial({ color: '#f2e3c4', roughness: 0.45, emissive: '#c46a20', emissiveIntensity: 0.16 });
    own.push(wax);
    for (const [x, z, height, radius] of [[4.95, -1.9, 1.5, 0.23], [5.55, -1.35, 0.95, 0.27], [-5.2, -2.2, 1.15, 0.25]] as const) {
      const candle = add(
        new LatheGeometry([[0, 0], [radius * 1.08, 0], [radius, 0.05], [radius, height - 0.04], [radius * 0.9, height], [radius * 0.72, height - 0.05], [0, height - 0.07]].map(([r, y]) => new Vector2(r, y)), 32),
        wax,
      );
      candle.position.set(x, 0, z);
      const dish = add(new CylinderGeometry(radius * 1.9, radius * 1.5, 0.05, 40), surface('bronze', { mapping: 'triplanar' }));
      dish.position.set(x, 0.025, z);
      burn(scene, x, height - 0.04, z, 1.15, 7, 7);
    }

    // Coins that count something important.
    const gold = surface('gold', { mapping: 'triplanar' });
    const coinShape = new CylinderGeometry(0.17, 0.17, 0.035, 28);
    own.push(coinShape);
    const coins = new Batch();
    for (const [x, z, count] of [[-3.55, 1.75, 5], [-3.2, 2.1, 3], [-3.72, 2.18, 1]] as const) {
      for (let i = 0; i < count; i++) {
        put(coins, coinShape, gold, (coin) => coin.position.set(x + (chance() - 0.5) * 0.03, 0.08 + i * 0.037, z + (chance() - 0.5) * 0.03));
      }
    }
    scene.add(...coins.build());

    // Light from a high window.
    const beam = new SpotLight('#ffe2b4', 340, 30, 0.3, 0.7, 1.7);
    beam.position.set(-7, 11, -4);
    beam.target.position.set(0.4, 0, 0);
    beam.castShadow = true;
    beam.shadow.mapSize.set(1024, 1024);
    beam.shadow.bias = -0.0005;
    scene.add(beam, beam.target);
    stage.addBeam(beam, { strength: 0.85 });
    const dust = createMotes({ kind: 'dust' });
    scene.add(dust);

    // The party. Without characters of your own, plain pawns in the colours of the game keep the places.
    let left = false;
    const party: Figure[] = [];
    const people = figures.length
      ? figures
      : [game.theme.secondary, '#e9e4d8', game.theme.accent, game.theme.primary].map((color) => ({ spec: { builder: 'pawn', params: { color } }, color }));
    people.slice(0, SPOTS.length).forEach(({ spec, color }, i) => {
      void buildFigure(spec, { detail: 'board', base: true, ringColor: color }).then((figure) => {
        if (left) return figure.dispose();
        const [x, z, turn] = SPOTS[i]!;
        figure.group.position.set(x, 0.19, z);
        figure.group.rotation.y = turn;
        ruin.add(figure.group);
        figure.play('idle', { loop: true });
        party.push(figure);
      });
    });

    // The picture sits right of the words. A little movement with the mouse gives it depth.
    const aim = new Vector3(-1.75, 0.75, -0.35);
    const look = new Vector2();
    const drift = new Vector2();
    const follow = (event: PointerEvent) => look.set((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    window.addEventListener('pointermove', follow, { passive: true });
    const stop = stage.onFrame((delta, time) => {
      drift.lerp(look, 1 - Math.exp(-delta * 2.2));
      const wide = Math.min(1.35, Math.max(1, 2.3 / stage.camera.aspect));
      stage.camera.position.set(-1.1 + drift.x * 0.75 + Math.sin(time * 0.13) * 0.18, 3.5 - drift.y * 0.35, 7.9).sub(aim).multiplyScalar(wide).add(aim);
      stage.camera.lookAt(aim);
      for (const { mesh, light, seed, size } of flames) {
        const flicker = 0.86 + 0.09 * Math.sin(time * 9.7 + seed) + 0.07 * Math.sin(time * 23.1 + seed * 2.1);
        mesh.scale.set(size * (0.95 + flicker * 0.06), size * (0.75 + flicker * 0.42), size * (0.95 + flicker * 0.06));
        if (light) light.intensity = (size > 1.5 ? 9 : 7) * flicker;
      }
      dust.update(time);
      for (const figure of party) figure.update(delta, time);
    });
    return () => {
      left = true;
      stop();
      window.removeEventListener('pointermove', follow);
      for (const figure of party) figure.dispose();
      for (const thing of own) thing.dispose();
    };
  };

  return <StageView mood={mood} className={className} fov={33} shadowArea={7} onStage={onStage} label={`A table set for ${game.name}`} />;
}
