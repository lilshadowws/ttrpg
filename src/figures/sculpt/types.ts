import type { BufferGeometry } from 'three';

/**
 * The sculpting toolkit turns a list of rounded shapes into one skinned mesh.
 *
 * Conventions: +Y is up, a figure faces +Z, so its own left side is +X.
 * Units are up to the caller. On the board 1 unit is one 5 ft square.
 */
export type V3 = readonly [number, number, number];

/** A joint, given in model space in the rest pose. Bones may form any tree. */
export interface Bone {
  name: string;
  parent?: string;
  at: V3;
}

/** Surface patterns that the shared material draws procedurally. */
export type Texture =
  | 'none'
  | 'scales'
  | 'fur'
  | 'feathers'
  | 'bark'
  | 'stone'
  | 'cloth'
  | 'slime'
  | 'leather'
  | 'chain'
  | 'metal'
  | 'wood'
  | 'hair'
  /** Scales and feathers for people. The plain ones are sized for big beasts. */
  | 'fine-scales'
  | 'down'
  /** Real skin with pores. Light goes a little way into it. */
  | 'skin';

export interface Look {
  /** Any CSS hex colour, such as '#c08a5a'. */
  color: string;
  /** 0 is mirror-like, 1 is chalky. Default 0.62. */
  rough?: number;
  metal?: number;
  /** Light the surface gives off by itself, 0 to 1. */
  glow?: number;
  tex?: Texture;
}

export type ShapeOp = 'add' | 'cut' | 'paint';

interface ShapeCommon extends Look {
  bone: string;
  /** Shapes blend only within one layer. Layers overlap with a crisp edge. */
  layer?: string;
  /** How softly the shape melts into the ones before it. For paint, how soft its edge is. */
  blend?: number;
  op?: ShapeOp;
  /** Also adds the copy flipped across x = 0, swapping `.L` and `.R` in bone names. */
  mirror?: boolean;
  /** Euler angles in radians, XYZ order, around the shape's own centre. */
  rot?: V3;
  /** Stretch around the shape's own centre, applied before `rot`. */
  scale?: V3;
}

export interface Ball {
  kind: 'ball';
  at: V3;
  /** One radius, or one per axis. */
  r: number | V3;
}
export interface Limb {
  kind: 'limb';
  a: V3;
  b: V3;
  ra: number;
  rb: number;
}
export interface Cone {
  kind: 'cone';
  a: V3;
  b: V3;
  ra: number;
  rb: number;
  /** Rounds the rims. */
  round?: number;
}
export interface Box {
  kind: 'box';
  at: V3;
  /** Full width, height and depth. */
  size: V3;
  round: number;
}
export interface Torus {
  kind: 'torus';
  at: V3;
  R: number;
  r: number;
}
export interface Tube {
  kind: 'tube';
  /** The tube follows a smooth curve through these points. */
  pts: readonly V3[];
  /** One radius per point. */
  r: readonly number[];
  /** Optionally one bone per point, for tails, tentacles and necks. */
  bones?: readonly string[];
}
export interface Plate {
  kind: 'plate';
  /** Corners of a flat polygon, in order. */
  pts: readonly V3[];
  thick: number;
}

/** Distances to a finished body on a grid, so that clothes can be cut from it. */
export interface Volume {
  at: V3;
  cell: number;
  size: readonly [number, number, number];
  distance: Float32Array;
  /** The corner of the body closest to each grid point, whose joints it follows. */
  near: Int32Array;
  bones: readonly string[];
  /** Four joints and shares per corner of the body. */
  joint: ArrayLike<number>;
  weight: ArrayLike<number>;
}
/** A layer over a finished body, between two places along a line. */
export interface Hull {
  kind: 'hull';
  volume: Volume;
  /** Distance from the body, and how much it grows from the first place to the second. */
  puff: number;
  flare?: number;
  /** Only between `a` and `b`. */
  between?: readonly [a: V3, b: V3];
  /** Only the left (1) or the right half (-1). */
  side?: 1 | -1;
}

export type Shape = ShapeCommon & (Ball | Limb | Cone | Box | Torus | Tube | Plate | Hull);

/** Plain triangle data. A three.js BufferGeometry works too. */
export interface RawGeometry {
  position: ArrayLike<number>;
  normal: ArrayLike<number>;
  index: ArrayLike<number>;
  /** Optional colours per vertex (linear RGB, 0 to 1), multiplied with the look's colour. */
  color?: ArrayLike<number>;
}

/** A hard-edged piece that is added as it is, such as a blade or a horn. */
export interface Solid extends Look {
  bone: string;
  geo: BufferGeometry | RawGeometry;
  /** Optional weights, to bend a piece over several bones. One entry per vertex. */
  weights?: ArrayLike<readonly (readonly [bone: string, weight: number])[]>;
}

export interface SculptInput {
  bones: readonly Bone[];
  shapes: readonly Shape[];
  solids?: readonly Solid[];
  /** Grid size. Smaller is finer and slower. Default 0.015. */
  cell?: number;
  /** A finer or coarser grid for some layers. */
  cells?: Readonly<Record<string, number>>;
  /** How far a bone's influence reaches past its own shapes. Default 0.05. */
  weld?: number;
  /** Drop triangles buried inside another layer. Default true. */
  cull?: boolean;
  /** A finished mesh, such as real skin, that lies under the shapes. Needs the numbers of the bones. */
  skin?: (boneIndex: (name: string) => number) => SkinSheet;
  /** Layers that lie on the skin without hiding it, such as hair. */
  loose?: readonly string[];
  /** Layers that others lie on, such as a shirt under a vest. What sticks out by a little is tucked in. */
  beneath?: Readonly<Record<string, readonly string[]>>;
  /** How far skin may stick out of clothes before it counts as bare, and how far below it is tucked. */
  tuck?: { reach: number; below: number; /** Skin this deep under clothes is left out. */ drop?: number };
}

/** Plain lists, as the mesher makes them. */
export interface SkinSheet {
  position: number[];
  normal: number[];
  color: number[];
  surf: number[];
  skinIndex: number[];
  skinWeight: number[];
  index: number[];
  ao?: number[];
  canon?: number[];
  muscle?: number[];
  blink?: number[];
}

/** Everything a mesh needs, as typed arrays that can move between threads. */
export interface SculptData {
  bones: Bone[];
  position: Float32Array;
  normal: Float32Array;
  /** Red, green and blue (square root of the linear value) and baked occlusion, one byte each. */
  color: Uint8Array;
  /** Roughness, metalness, glow and texture id, one byte each. */
  surf: Uint8Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  index: Uint32Array;
  /** Only with real skin, see `LayerMesh`. Decimetres; number and share; share of the blink. */
  canon?: Float32Array;
  muscle?: Uint8Array;
  blink?: Float32Array;
  min: V3;
  max: V3;
}
