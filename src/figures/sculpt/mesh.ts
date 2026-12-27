import {
  Bone as ThreeBone,
  BufferAttribute,
  BufferGeometry,
  type Material,
  Matrix4,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
} from 'three';
import { figureMaterial } from './material';
import type { SculptData } from './types';

export interface SculptMesh {
  mesh: SkinnedMesh;
  bones: Record<string, ThreeBone>;
}

// Figures that look the same share one geometry on the GPU.
const geometries = new WeakMap<SculptData, BufferGeometry>();

export function geometryOf(data: SculptData): BufferGeometry {
  let g = geometries.get(data);
  if (g) return g;
  g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(data.position, 3));
  g.setAttribute('normal', new BufferAttribute(data.normal, 3));
  g.setAttribute('tint', new BufferAttribute(data.color, 4, true));
  g.setAttribute('surf', new BufferAttribute(data.surf, 4, true));
  g.setAttribute('skinIndex', new BufferAttribute(data.skinIndex, 4));
  g.setAttribute('skinWeight', new BufferAttribute(data.skinWeight, 4));
  if (data.canon) g.setAttribute('canon', new BufferAttribute(data.canon, 3));
  if (data.muscle) g.setAttribute('muscle', new BufferAttribute(data.muscle, 4));
  if (data.blink) g.setAttribute('blink', new BufferAttribute(data.blink, 3));
  g.setIndex(new BufferAttribute(data.index, 1));
  const min = new Vector3(...data.min);
  const max = new Vector3(...data.max);
  // Roomy enough for raised arms, spread wings and falling over.
  g.boundingSphere = new Sphere(
    min.clone().add(max).multiplyScalar(0.5),
    min.distanceTo(max) * 0.75,
  );
  geometries.set(data, g);
  return g;
}

/** Builds the three.js mesh and its bones. Rotate the bones to pose or animate it. */
export function makeMesh(data: SculptData, material: Material = figureMaterial()): SculptMesh {
  const bones: Record<string, ThreeBone> = {};
  const list: ThreeBone[] = [];
  const where = new Map(data.bones.map((b) => [b.name, b.at]));
  for (const b of data.bones) {
    const bone = new ThreeBone();
    bone.name = b.name;
    bones[b.name] = bone;
    list.push(bone);
  }
  const mesh = new SkinnedMesh(geometryOf(data), material);
  for (const b of data.bones) {
    const bone = bones[b.name] as ThreeBone;
    const parent = b.parent ? bones[b.parent] : undefined;
    const from = (b.parent && where.get(b.parent)) || [0, 0, 0];
    bone.position.set(b.at[0] - from[0], b.at[1] - from[1], b.at[2] - from[2]);
    if (parent) parent.add(bone);
    else mesh.add(bone);
  }
  const inverses = data.bones.map((b) =>
    new Matrix4().makeTranslation(-b.at[0], -b.at[1], -b.at[2]),
  );
  mesh.bind(new Skeleton(list, inverses), new Matrix4());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, bones };
}

/** The mesh as it stands now, with every vertex moved by the bones. For export and 3D printing. */
export function posed(mesh: SkinnedMesh): {
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
} {
  mesh.updateWorldMatrix(true, true);
  mesh.skeleton.update();
  const g = mesh.geometry;
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const position = new Float32Array(p.count * 3);
  const normal = new Float32Array(p.count * 3);
  const v = new Vector3();
  const w = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    w.fromBufferAttribute(n, i).multiplyScalar(0.001).add(v);
    mesh.applyBoneTransform(i, v);
    mesh.applyBoneTransform(i, w);
    w.sub(v).normalize();
    position.set([v.x, v.y, v.z], i * 3);
    normal.set([w.x, w.y, w.z], i * 3);
  }
  return { position, normal, index: Uint32Array.from((g.getIndex() as BufferAttribute).array) };
}
