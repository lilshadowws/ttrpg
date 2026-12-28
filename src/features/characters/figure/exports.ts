import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, type Group, Mesh, MeshStandardMaterial, Group as Folder, type Object3D, type SkinnedMesh, SRGBColorSpace, Vector3 } from 'three';
import { buildFigure, type Figure, type FigureSpec } from '@/figures';
import { type HumanoidFigure, isHumanoid } from '@/figures/humanoid';
import { posed } from '@/figures/sculpt';

export interface PrintSize {
  id: string;
  label: string;
  help: string;
  /** Millimetres for one square of the board, which is 5 feet. */
  perUnit: number;
  /** Diameter of the round base in millimetres. */
  base: number;
}

/** The usual sizes of miniatures. A person of 1.75 m is 1.15 units tall. */
export const PRINT_SIZES: PrintSize[] = [
  { id: '28', label: '28 mm', help: 'Fits a map with squares of one inch. Best with a resin printer.', perUnit: 26, base: 25 },
  { id: '32', label: '32 mm', help: 'A bit larger, with more detail. Also fits squares of one inch.', perUnit: 30, base: 25.4 },
  { id: '54', label: '54 mm', help: 'Good for printers with filament, and for painting.', perUnit: 47.6, base: 40 },
  { id: '75', label: '75 mm', help: 'For the shelf.', perUnit: 63.5, base: 50 },
];

interface Soup {
  /** Three numbers for each corner, nine for each triangle. */
  position: Float32Array;
}

/** Every triangle of the figure as it stands now, in units, with the feet at the origin. */
function trianglesOf(figure: Figure, grow = 0): Soup {
  figure.group.updateWorldMatrix(true, true);
  const inverse = figure.group.matrixWorld.clone().invert();
  const out: number[] = [];
  const v = new Vector3();
  const n = new Vector3();
  if (isHumanoid(figure)) {
    const { position, normal, index } = posed(figure.sculpture.mesh);
    for (const i of index) out.push(position[i * 3]! + normal[i * 3]! * grow, position[i * 3 + 1]! + normal[i * 3 + 1]! * grow, position[i * 3 + 2]! + normal[i * 3 + 2]! * grow);
    return { position: Float32Array.from(out) };
  }
  figure.group.traverse((object: Object3D) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const g = mesh.geometry;
    const place = inverse.clone().multiply(mesh.matrixWorld);
    const p = g.getAttribute('position');
    const nn = g.getAttribute('normal');
    const index = g.getIndex();
    const count = index ? index.count : p.count;
    for (let i = 0; i < count; i++) {
      const at = index ? index.getX(i) : i;
      v.fromBufferAttribute(p, at);
      if ((mesh as SkinnedMesh).isSkinnedMesh) (mesh as SkinnedMesh).applyBoneTransform(at, v);
      v.applyMatrix4(place);
      if (nn && grow) v.addScaledVector(n.fromBufferAttribute(nn, at).transformDirection(place), grow);
      out.push(v.x, v.y, v.z);
    }
  });
  return { position: Float32Array.from(out) };
}

/** Writes binary STL. Printers want Z up, figures stand along Y. */
export function writeStl(parts: readonly Float32Array[], title: string): ArrayBuffer {
  const triangles = parts.reduce((sum, part) => sum + part.length / 9, 0);
  const buffer = new ArrayBuffer(84 + triangles * 50);
  const view = new DataView(buffer);
  const header = `${title} - made for private play`.replace(/[^\x20-\x7e]/g, '?').slice(0, 79);
  for (let i = 0; i < header.length; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, triangles, true);
  let at = 84;
  const [a, b, c, normal] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (const part of parts) {
    for (let i = 0; i < part.length; i += 9) {
      a.set(part[i]!, -part[i + 2]!, part[i + 1]!);
      b.set(part[i + 3]!, -part[i + 5]!, part[i + 4]!);
      c.set(part[i + 6]!, -part[i + 8]!, part[i + 7]!);
      normal.copy(b).sub(a).cross(c.clone().sub(a)).normalize();
      for (const corner of [normal, a, b, c]) {
        view.setFloat32(at, corner.x || 0, true);
        view.setFloat32(at + 4, corner.y || 0, true);
        view.setFloat32(at + 8, corner.z || 0, true);
        at += 12;
      }
      view.setUint16(at, 0, true);
      at += 2;
    }
  }
  return buffer;
}

async function standing(spec: FigureSpec): Promise<Figure> {
  const figure = await buildFigure(spec, { detail: 'preview', solid: true });
  if (isHumanoid(figure)) figure.settle();
  return figure;
}

/** The figure as a file for a 3D printer: posed, in millimetres, on a round base, thin parts a little thicker. */
export async function printFile(spec: FigureSpec, size: PrintSize, options: { base: boolean; name: string }): Promise<Blob> {
  const figure = await standing(spec);
  try {
    // Blades and straps under a third of a millimetre break off, so everything grows by a hair.
    const thicker = Math.max(0.04, 0.16 - size.perUnit * 0.0018);
    const scale = figure.group.scale.y * size.perUnit;
    const { position } = trianglesOf(figure, thicker / scale);
    for (let i = 0; i < position.length; i++) position[i]! *= scale;
    const parts = [position];
    if (options.base) {
      const height = size.perUnit * 0.12;
      const radius = Math.max(size.base / 2, figure.radius * size.perUnit * 0.9);
      const disc = new CylinderGeometry(radius * 0.92, radius, height, 72).toNonIndexed();
      // The feet stand a little inside the base, so that both print as one piece.
      disc.translate(0, -height / 2 + size.perUnit * 0.012, 0);
      parts.push(disc.getAttribute('position').array as Float32Array);
      disc.dispose();
    }
    return new Blob([writeStl(parts, options.name)], { type: 'model/stl' });
  } finally {
    figure.dispose();
  }
}

/** The figure as one still model with colours, for other programs. 1 unit is 1 metre. */
async function stillModel(figure: HumanoidFigure): Promise<Group> {
  const source = figure.sculpture.mesh.geometry;
  const { position, normal, index } = posed(figure.sculpture.mesh);
  const tint = source.getAttribute('tint');
  const surf = source.getAttribute('surf');
  const colors = new Float32Array(tint.count * 3);
  const color = new Color();
  for (let i = 0; i < tint.count; i++) {
    color.setRGB(tint.getX(i), tint.getY(i), tint.getZ(i), SRGBColorSpace);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  // Skin and cloth, metal, and things that glow are three materials, because each file format knows only one value each.
  const groups: number[][] = [[], [], []];
  for (let i = 0; i < index.length; i += 3) {
    const at = index[i]!;
    const kind = surf.getZ(at) > 0.35 ? 2 : surf.getY(at) > 0.5 ? 1 : 0;
    groups[kind]!.push(index[i]!, index[i + 1]!, index[i + 2]!);
  }
  const model = new Folder();
  const positions = new BufferAttribute(position, 3);
  const normals = new BufferAttribute(normal, 3);
  const shades = new BufferAttribute(colors, 3);
  const materials = [
    new MeshStandardMaterial({ name: 'Body and cloth', vertexColors: true, roughness: 0.75, metalness: 0 }),
    new MeshStandardMaterial({ name: 'Metal', vertexColors: true, roughness: 0.32, metalness: 1 }),
    new MeshStandardMaterial({ name: 'Glow', vertexColors: true, roughness: 0.4, metalness: 0, emissive: '#ffffff', emissiveIntensity: 0.6 }),
  ];
  groups.forEach((list, i) => {
    if (!list.length) return;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', positions);
    geometry.setAttribute('normal', normals);
    geometry.setAttribute('color', shades);
    geometry.setIndex(new BufferAttribute(Uint32Array.from(list), 1));
    model.add(new Mesh(geometry, materials[i]));
  });
  if (figure.face) {
    const { face } = figure;
    figure.group.updateWorldMatrix(true, true);
    const place = figure.sculpture.mesh.matrixWorld.clone().invert().multiply(face.matrixWorld);
    const geometry = face.geometry.clone().applyMatrix4(place);
    const from = face.material as MeshStandardMaterial;
    const { map } = from;
    if (map) {
      // The painted picture holds the open and the closed eyes side by side, and only the first half is shown.
      const uv = geometry.getAttribute('uv');
      const moved = new Float32Array(uv.count * 2);
      for (let i = 0; i < uv.count; i++) moved.set([uv.getX(i) * map.repeat.x + map.offset.x, uv.getY(i) * map.repeat.y + map.offset.y], i * 2);
      geometry.setAttribute('uv', new BufferAttribute(moved, 2));
      const plain = map.clone();
      plain.repeat.set(1, 1);
      plain.offset.set(0, 0);
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ name: 'Face', map: plain, transparent: true, roughness: 0.5 }));
      model.add(mesh);
    }
  }
  model.scale.setScalar(figure.group.scale.y * 1.524);
  return model;
}

/** A GLB file with colours, for Blender, virtual tabletops and other programs. */
export async function modelFile(spec: FigureSpec): Promise<Blob> {
  const figure = await standing(spec);
  try {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
    const model = isHumanoid(figure) ? await stillModel(figure) : figure.group;
    const data = await new GLTFExporter().parseAsync(model, { binary: true });
    return new Blob([data as ArrayBuffer], { type: 'model/gltf-binary' });
  } finally {
    figure.dispose();
  }
}
