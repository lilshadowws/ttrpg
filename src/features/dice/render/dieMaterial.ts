/** Makes the material and the geometry of a die from its design. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MathUtils,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import { patchMaterial, type QualityLevel } from '@/three';
import { FRAMES, type DieDesign, type FrameId } from '../design/types';
import { dieMesh } from '../geometry/dieMesh';
import type { DieShape } from '../geometry/shapes';
import { fragmentFunctions, fragmentHead, VERTEX_BODY, VERTEX_HEAD, type ShaderKind } from './dieShader';
import { dieNoise } from './noise';
import type { PrintAtlas } from './print';

/** The light around the dice, shared by every die on one stage. */
export interface DieLight {
  uSunDir: { value: Vector3 };
  uSunColor: { value: Color };
  /** What one sees when looking down through a clear die: the lit floor. */
  uGround: { value: Color };
  uDieTime: { value: number };
}

export const makeDieLight = (): DieLight => ({
  uSunDir: { value: new Vector3(0.45, 0.8, 0.4).normalize() },
  uSunColor: { value: new Color(1, 0.96, 0.9) },
  uGround: { value: new Color(0.08, 0.07, 0.06) },
  uDieTime: { value: 0 },
});

const CLEAR = new Set(['resin', 'gem', 'glass', 'pearl']);
/** How much light bends on its way in. */
const BEND: Record<string, number> = { resin: 1.42, gem: 1.78, glass: 1.5, pearl: 1.5 };
/** Roughness when dull and when polished. */
const FINISH: Record<string, [number, number]> = {
  resin: [0.6, 0.06],
  gem: [0.4, 0.02],
  glass: [0.5, 0.02],
  pearl: [0.5, 0.1],
  metal: [0.62, 0.13],
  stone: [0.95, 0.22],
  wood: [0.86, 0.42],
  bone: [0.78, 0.26],
};
/** Height of the relief in die radii, for materials that have one. */
const RELIEF: Record<string, number> = { stone: 0.006, wood: 0.006, bone: 0.009, metal: 0.008, resin: 0.01, pearl: 0.006 };
const BUMPY = new Set(['marble', 'speckle', 'cracks', 'scales', 'grain', 'ripples']);
const INKS = { paint: 0, metal: 1, glow: 2 } as const;
const PLANES = 32;

const DETAIL: Record<QualityLevel, { steps: number; bounces: number }> = {
  low: { steps: 4, bounces: 1 },
  medium: { steps: 7, bounces: 2 },
  high: { steps: 11, bounces: 3 },
  ultra: { steps: 16, bounces: 4 },
};

const glsl = (value: number) => value.toFixed(4);

/**
 * A dark colour swallows nearly all light on its way through a clear stone, and ruby or emerald would look like coal.
 * So the clearer the stone, the more a dark colour turns into the deep bright one it stands for. Black stays black.
 */
function lit(color: Color, clarity: number): Color {
  const top = Math.max(color.r, color.g, color.b);
  const wanted = MathUtils.smoothstep(top, 0.018, 0.09) * MathUtils.smoothstep(clarity, 0.35, 0.8);
  return color.multiplyScalar(1 + wanted * Math.max(0, 0.62 / Math.max(top, 1e-3) - 1));
}

export function dieMaterial(options: {
  design: DieDesign;
  shape: DieShape;
  atlas: PrintAtlas;
  light: DieLight;
  quality: QualityLevel;
  blank: Texture;
}): MeshStandardMaterial {
  const { design, shape, atlas, light, quality, blank } = options;
  const clear = CLEAR.has(design.material) && design.clarity > 0.001;
  const kind: ShaderKind = { material: design.material, pattern: design.pattern, clear, ...DETAIL[quality] };
  const frame = Object.keys(FRAMES).indexOf(design.frame as FrameId);
  const ink = INKS[design.inkStyle];
  const outline = design.outline ? 1 : 0;
  const [dull, polished] = FINISH[design.material];
  const relief = quality !== 'low' && !(clear && design.clarity > 0.6) && (BUMPY.has(design.pattern) || ['stone', 'wood', 'bone', 'metal'].includes(design.material));
  const flags = {
    [`DIE_${design.material.toUpperCase()}`]: '1',
    ...(clear ? { DIE_CLEAR: '1' } : {}),
    ...(atlas.picture ? { DIE_PICTURE: '1' } : {}),
    ...(relief ? { DIE_RELIEF: glsl((RELIEF[design.material] ?? 0.012) * (BUMPY.has(design.pattern) ? 2.2 : 1)) } : {}),
    DIE_FRAME: String(frame),
    DIE_INK: String(ink),
    DIE_OUTLINE: String(outline),
    DIE_STEPS: String(kind.steps),
    DIE_BOUNCES: String(kind.bounces),
    DIE_ROUGHEST: glsl(dull),
    DIE_SMOOTHEST: glsl(polished),
  };
  const defines = Object.entries(flags)
    .map(([name, value]) => `#define ${name} ${value}\n`)
    .join('');

  const shimmer = design.material === 'pearl' || (design.pattern === 'opal' && design.material !== 'metal');
  const lacquer = design.material === 'wood' ? Math.max(0, (design.polish - 0.35) / 0.65) : 0;
  const material =
    shimmer || lacquer > 0
      ? new MeshPhysicalMaterial({
          ...(shimmer ? { iridescence: design.material === 'pearl' ? 0.9 : 0.6, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 140, iridescenceThicknessMaximum: 420 } : {}),
          ...(lacquer > 0 ? { clearcoat: lacquer, clearcoatRoughness: 0.18 } : {}),
        })
      : new MeshStandardMaterial();
  material.name = `die ${design.material}`;

  const { faces, normals, distances } = shape.solid;
  const known = faces.length <= PLANES;
  const planes = Array.from({ length: PLANES }, (_, i) => (known && i < faces.length ? new Vector4(...normals[i], distances[i]) : new Vector4()));
  const windowCentre = planes.map(() => new Vector4(0, 0, 0, 1));
  const windowUp = planes.map(() => new Vector4(0, 1, 0, -1));
  if (known) {
    shape.windows.forEach((w, cell) => {
      windowCentre[w.face].set(...w.centre, w.half);
      windowUp[w.face].set(...w.up, cell);
    });
  }

  return patchMaterial(material, {
    id: `die:${defines.replaceAll('#define ', '').replaceAll(/\s+/g, ',')}${design.pattern}`,
    uniforms: {
      ...light,
      uNoise: { value: dieNoise() },
      uPrint: { value: atlas.texture },
      uPicture: { value: atlas.picture ?? blank },
      uGrid: { value: new Vector4(atlas.columns, atlas.rows, atlas.spread, atlas.picture ? 1 : 0) },
      uC0: { value: clear ? lit(new Color(design.colors[0]), design.clarity) : new Color(design.colors[0]) },
      uC1: { value: new Color(design.colors[1]) },
      uC2: { value: new Color(design.colors[2]) },
      uInk: { value: new Color(design.ink) },
      uOutline: { value: new Color(design.outline ?? '#000000') },
      uFrame: { value: new Color(design.frameColor) },
      uTrim: { value: new Color(design.trim ?? '#000000') },
      uLook: { value: new Vector4(design.patternSize, clear ? design.clarity : 0, design.polish, design.glow) },
      uMark: { value: new Vector4(design.inkDepth, outline ? 0.045 : 0, design.trim ? 0.018 : 0, BEND[design.material] ?? 1.5) },
      uPlanes: { value: planes },
      uWindow: { value: windowCentre },
      uWindowUp: { value: windowUp },
      uPlaneCount: { value: known ? faces.length : 0 },
    },
    vertex: [
      ['#include <common>', `$&\n${VERTEX_HEAD}`],
      ['#include <project_vertex>', `$&\n${VERTEX_BODY}`],
    ],
    fragment: [
      ['#include <common>', `$&\n${defines}${fragmentHead(kind)}`],
      ['#include <clipping_planes_pars_fragment>', `$&\n${fragmentFunctions(kind)}`],
      ['#include <color_fragment>', 'DieLook die = dieShade();\ndiffuseColor.rgb = die.color;'],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = die.rough;'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = clamp( die.metal, 0.0, 1.0 );'],
      [
        '#include <normal_fragment_maps>',
        `normal = normalize( normal + ( viewMatrix * vec4( dieToWorld( dieBend ), 0.0 ) ).xyz );
        normal = dieTilt( normal, die.height );`,
      ],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += die.glow;'],
    ],
  });
}

const geometries = new Map<string, BufferGeometry>();

/** The shape of a die, shared by every die that looks like it. Do not dispose it. */
export function dieGeometry(shape: DieShape, edge: number, detail: 1 | 2): BufferGeometry {
  const key = `${shape.id}:${edge.toFixed(3)}:${detail}`;
  let geometry = geometries.get(key);
  if (!geometry) {
    const data = dieMesh(shape, edge, detail);
    geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(data.position, 3));
    geometry.setAttribute('normal', new BufferAttribute(data.normal, 3));
    geometry.setAttribute('aLocal', new BufferAttribute(data.local, 2));
    geometry.setAttribute('aCell', new BufferAttribute(data.cell, 1));
    const rim = new Float32Array(data.rim.length * 2);
    data.rim.forEach((value, i) => {
      rim[i * 2] = value;
      rim[i * 2 + 1] = data.along[i];
    });
    geometry.setAttribute('aRim', new BufferAttribute(rim, 2));
    geometry.setIndex(new BufferAttribute(data.index, 1));
    geometry.computeBoundingSphere();
    geometries.set(key, geometry);
  }
  return geometry;
}
