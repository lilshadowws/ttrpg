import { useEffect, useRef, type ReactNode } from 'react';
import { CylinderGeometry, Group, LatheGeometry, Mesh, PlaneGeometry, SpotLight, Vector2, Vector3, type BufferGeometry, type Material } from 'three';
import { lessMotion } from '@/core/comfort';
import { buildFigure, type Figure, type FigureAnimation, type FigureSpec } from '@/figures';
import type { MoodName } from './moods';
import type { Stage } from './stage';
import { StageView } from './StageView';
import { createSurface, surface } from './surfaces';

export interface FigureViewProps {
  spec: FigureSpec;
  mood?: MoodName;
  /** Colour of the light from behind and of the ring on the pedestal. */
  color?: string;
  /** What it does over and over. Default 'idle'. */
  animation?: FigureAnimation;
  className?: string;
  label: string;
  /** Turns slowly by itself until somebody drags it. Default true. */
  spin?: boolean;
  children?: ReactNode;
}

/** Every figure is shown at the same size, however large it is on the board. */
const HEIGHT = 1.7;

/** One figure on a pedestal, to look at from all sides. Drag to turn it. */
export function FigureView({ spec, mood = 'tavern', color = '#ffb35c', animation = 'idle', className, label, spin = true, children }: FigureViewProps) {
  const stage = useRef<{ stage: Stage; holder: Group; rim: SpotLight; ring: Mesh } | null>(null);
  const figure = useRef<Figure | null>(null);
  const turn = useRef({ angle: 0.45, speed: 0, held: false, touched: false, grow: 0 });
  const wantsSpin = useRef(spin);
  useEffect(() => {
    wantsSpin.current = spin;
  }, [spin]);

  const onStage = (view: Stage) => {
    const { scene, camera, canvas } = view;
    const own: { dispose(): void }[] = [];
    const add = (geometry: BufferGeometry, material: Material, cast = true) => {
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      scene.add(mesh);
      own.push(geometry);
      return mesh;
    };
    const floor = add(new PlaneGeometry(30, 30).rotateX(-Math.PI / 2), createSurface('wood', { mapping: 'world', color: '#5a3a26' }), false);
    own.push(floor.material as Material);
    floor.position.y = -0.34;
    view.addReflection(floor);

    const profile = [[0, 0], [1.02, 0], [1.02, 0.05], [0.96, 0.09], [0.9, 0.11], [0.9, 0.25], [0.95, 0.28], [0.95, 0.33], [0.9, 0.35], [0, 0.35]];
    const pedestal = add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 72), surface('stone', { mapping: 'triplanar' }));
    pedestal.position.y = -0.35;
    const metal = createSurface('gold', { mapping: 'triplanar', color });
    own.push(metal);
    const ring = add(new CylinderGeometry(0.905, 0.905, 0.045, 72, 1, true), metal);
    ring.position.y = -0.17;

    const key = new SpotLight('#ffe7c4', 60, 14, 0.42, 0.75, 1.8);
    key.position.set(-2.4, 5.2, 3.2);
    key.target.position.set(0, 0.7, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    const rim = new SpotLight(color, 46, 12, 0.6, 0.8, 1.6);
    rim.position.set(2.2, 3.1, -3);
    rim.target.position.set(0, 0.8, 0);
    scene.add(key, key.target, rim, rim.target);
    view.addBeam(key, { strength: 0.45 });

    const holder = new Group();
    scene.add(holder);
    stage.current = { stage: view, holder, rim, ring };

    const state = turn.current;
    let last = 0;
    const down = (event: PointerEvent) => {
      state.held = state.touched = true;
      last = event.clientX;
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!state.held) return;
      const by = (event.clientX - last) * 0.011;
      last = event.clientX;
      state.angle += by;
      state.speed = by * 60;
    };
    const up = () => (state.held = false);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.style.cursor = 'grab';
    // Fingers may still scroll the page up and down.
    canvas.style.touchAction = 'pan-y';

    const aim = new Vector3(0, HEIGHT * 0.41, 0);
    const calm = lessMotion();
    const stop = view.onFrame((delta, time) => {
      if (!state.held) {
        const target = wantsSpin.current && !state.touched && !calm ? 0.28 : 0;
        state.speed += (target - state.speed) * (1 - Math.exp(-delta * 2.5));
        state.angle += state.speed * delta;
      }
      holder.rotation.y = state.angle;
      state.grow = calm ? 1 : Math.min(1, state.grow + delta * 3.2);
      const pop = 1 - (1 - state.grow) ** 3;
      holder.scale.setScalar(0.82 + 0.18 * pop);
      holder.position.y = 0.12 * (1 - pop);
      // Far enough that the figure fits a wide and a narrow window.
      const distance = 5.7 * Math.max(1, 0.95 / camera.aspect);
      camera.position.set(0, 1.5, distance);
      camera.lookAt(aim);
      figure.current?.update(delta, time);
    });
    return () => {
      stop();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      figure.current?.dispose();
      figure.current = null;
      stage.current = null;
      for (const thing of own) thing.dispose();
    };
  };

  const key = JSON.stringify(spec);
  useEffect(() => {
    let live = true;
    void buildFigure(JSON.parse(key) as FigureSpec, { detail: 'preview' }).then((built) => {
      const view = stage.current;
      if (!live || !view) return built.dispose();
      figure.current?.group.removeFromParent();
      figure.current?.dispose();
      figure.current = built;
      const fit = new Group();
      fit.scale.setScalar(Math.min(HEIGHT / Math.max(0.2, built.height), 0.86 / Math.max(0.1, built.radius)));
      fit.add(built.group);
      view.holder.clear();
      view.holder.add(fit);
      turn.current.grow = 0;
      built.play('idle', { loop: true });
      view.stage.invalidate();
    });
    return () => {
      live = false;
    };
  }, [key]);

  useEffect(() => {
    figure.current?.play(animation, { loop: true });
  }, [animation]);

  useEffect(() => {
    stage.current?.rim.color.set(color);
  }, [color]);

  return (
    <StageView mood={mood} className={className} fov={30} shadowArea={3} onStage={onStage} label={label}>
      {children}
    </StageView>
  );
}
