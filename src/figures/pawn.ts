import { Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import type { Figure, FigureOptions, FigureSpec } from './types';

/** The stand-in for a figure whose builder is missing or failed: a simple game pawn. */
export function buildPawn(spec: FigureSpec, options: FigureOptions = {}): Figure {
  const color = typeof spec.params.color === 'string' ? spec.params.color : (options.ringColor ?? '#b9a88f');
  const scale = spec.scale ?? 1;
  const group = new Group();
  const material = new MeshStandardMaterial({ color: new Color(color), roughness: 0.55, metalness: 0.05 });
  const body = new Mesh(new CylinderGeometry(0.1, 0.27, 0.72, 24), material);
  body.position.y = 0.4;
  const foot = new Mesh(new CylinderGeometry(0.32, 0.34, 0.08, 32), material);
  foot.position.y = 0.04;
  const head = new Mesh(new SphereGeometry(0.19, 24, 16), material);
  head.position.y = 0.88;
  for (const mesh of [body, foot, head]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.scale.setScalar(scale);
  return {
    group,
    height: 1.08 * scale,
    radius: 0.34 * scale,
    play: (_animation, playOptions) => playOptions?.onDone?.(),
    update: () => {},
    dispose: () => {
      for (const mesh of [body, foot, head]) mesh.geometry.dispose();
      material.dispose();
    },
  };
}
