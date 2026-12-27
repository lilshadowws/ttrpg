import { useMemo, useState } from 'react';
import {
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  SpotLight,
  TorusKnotGeometry,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  createMotes,
  createSurface,
  crystals,
  grassField,
  MOODS,
  pebbles,
  StageView,
  surface,
  surfaceList,
  tickWind,
  type MoodName,
  type Stage,
  type SurfaceName,
} from '@/three';

/** A workbench for the shared 3D look: every surface on a ball, in every light. Not linked from the app. */
export default function LabPage() {
  const query = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [mood, setMood] = useState<MoodName>((query.get('mood') as MoodName) ?? 'tavern');
  const floor = (query.get('floor') as SurfaceName) ?? 'marble';
  const view = query.get('view') ?? 'balls';
  const quality = (query.get('quality') as 'high') ?? undefined;
  const names = useMemo(() => surfaceList(), []);

  const onStage = (stage: Stage) => {
    (window as unknown as { stage: Stage }).stage = stage;
    const controls = new OrbitControls(stage.camera, stage.canvas);
    controls.target.set(0, 0.6, 0);
    controls.enableDamping = true;
    const ground = new Mesh(
      new PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
      createSurface(floor, { mapping: 'world' }),
    );
    ground.receiveShadow = true;
    stage.scene.add(ground);
    stage.addReflection(ground);

    const spot = new SpotLight('#ffd9a0', 260, 26, 0.34, 0.5, 1.6);
    spot.position.set(-6, 11, 3);
    spot.target.position.set(0, 0, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.bias = -0.0004;
    stage.scene.add(spot, spot.target);
    stage.addBeam(spot, { strength: 1.2 });

    const torch = new PointLight('#ff9a4a', 14, 9, 2);
    torch.position.set(4.5, 1.6, -2);
    stage.scene.add(torch);
    stage.addGlow(torch);

    const motes = createMotes({ kind: 'dust' });
    stage.scene.add(motes);
    const extras: { update?: (time: number) => void }[] = [motes];

    if (view === 'balls') {
      const ball = new SphereGeometry(0.42, 64, 40);
      const colors = ['#d9776a', '#5f9e6e', '#6a8fd0', '#d9b25a', '#9a78c8', '#c9c2b6'];
      names.forEach(({ name, tint }, i) => {
        const mesh = new Mesh(ball, surface(name, { mapping: 'triplanar', color: tint ? colors[i % colors.length] : undefined }));
        mesh.position.set((i % 9) - 4, 0.44, Math.floor(i / 9) * 1.05 - 2);
        mesh.castShadow = mesh.receiveShadow = true;
        stage.scene.add(mesh);
      });
      stage.camera.position.set(0, 5.2, 8.2);
    } else {
      const knot = new Mesh(new TorusKnotGeometry(0.55, 0.2, 180, 32), surface('gold', { mapping: 'triplanar' }));
      knot.position.set(0, 1.35, 0);
      knot.castShadow = true;
      const glow = new Mesh(
        new SphereGeometry(0.22, 32, 24),
        new MeshStandardMaterial({ color: '#000', emissive: '#58d8ff', emissiveIntensity: 7 }),
      );
      glow.position.set(1.7, 0.6, 0.8);
      const pillar = new CylinderGeometry(0.32, 0.36, 3.4, 32);
      for (const x of [-3, 3]) {
        const mesh = new Mesh(pillar, surface('blocks', { mapping: 'triplanar' }));
        mesh.position.set(x, 1.7, -1.6);
        mesh.castShadow = mesh.receiveShadow = true;
        stage.scene.add(mesh);
      }
      stage.scene.add(knot, glow);
      const area = { minX: -12, maxX: 12, minZ: -12, maxZ: 12, seed: 4 };
      const away = (x: number, z: number) => (Math.hypot(x, z) > 4 ? 0.8 : 0);
      if (view === 'nature') {
        stage.scene.add(grassField({ ...area, mask: away }), pebbles({ ...area, density: 1 }), crystals({ ...area, mask: away }));
      }
      extras.push({ update: (time) => (knot.rotation.y = time * 0.4) });
      stage.camera.position.set(0, 2.6, 7.5);
    }
    controls.update();
    const stop = stage.onFrame((_delta, time) => {
      controls.update();
      tickWind(time);
      for (const extra of extras) extra.update?.(time);
    });
    return () => {
      stop();
      controls.dispose();
      motes.dispose();
    };
  };

  return (
    <div className="relative h-full">
      <StageView key={`${view}${floor}`} mood={mood} quality={quality} onStage={onStage} className="h-full" label="Surface workbench" />
      <div className="absolute top-3 left-3 flex flex-wrap gap-2">
        {(Object.keys(MOODS) as MoodName[]).map((name) => (
          <button key={name} className="rounded-control bg-panel px-2 py-1 text-sm" onClick={() => setMood(name)}>
            {MOODS[name].label}
          </button>
        ))}
      </div>
    </div>
  );
}
