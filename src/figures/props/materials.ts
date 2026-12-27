/** The materials props and walls are made of. Colours come from the shapes, so a few materials do for everything. */

import { DoubleSide, type MeshStandardMaterial } from 'three';
import { cloneWithPatches, patchMaterial, surface, swaying, type SurfaceName, type SurfaceOptions } from '@/three';

interface MaterialDef extends SurfaceOptions {
  surface: SurfaceName;
  /** Sways in the wind, this much. */
  sway?: number;
  /** Leaves: seen from both sides, lit softly. */
  leaf?: boolean;
  /** Gives off light in the colour of the shape, this bright. */
  glow?: number;
}

const base = { mapping: 'triplanar', vertexColors: true, simple: true } as const;

export const MATERIALS = {
  // wood
  wood: { surface: 'wood', tileSize: 1.1, colors: ['#a8713f', '#6d4323', '#3a210f'], roughness: 1.5 },
  plank: { surface: 'planks', tileSize: 1.2 },
  bark: { surface: 'bark', tileSize: 0.8 },
  pale: { surface: 'wood', tileSize: 0.9, colors: ['#e2cba2', '#bb9a6a', '#8d6d44'], roughness: 1.6 },
  thatch: { surface: 'fur', tileSize: 0.5 },
  // stone
  stone: { surface: 'stone', tileSize: 1.4 },
  blocks: { surface: 'blocks', tileSize: 1.4 },
  bricks: { surface: 'brick', tileSize: 1 },
  marble: { surface: 'marble', tileSize: 1.6 },
  sandstone: { surface: 'sandstone', tileSize: 1.4 },
  plaster: { surface: 'dirt', tileSize: 2.5, relief: 0.35, colors: ['#ffffff', '#ded8cb', '#f3efe6'] },
  obsidian: { surface: 'obsidian', tileSize: 1 },
  ice: { surface: 'ice', tileSize: 1 },
  snow: { surface: 'snow', tileSize: 1.4 },
  dirt: { surface: 'dirt', tileSize: 1 },
  moss: { surface: 'moss', tileSize: 0.8 },
  // metal
  iron: { surface: 'iron', tileSize: 0.7 },
  steel: { surface: 'steel', tileSize: 0.6 },
  gold: { surface: 'gold', tileSize: 0.6 },
  bronze: { surface: 'bronze', tileSize: 0.7 },
  // cloth and the like
  cloth: { surface: 'linen', tileSize: 0.3, side: DoubleSide },
  sailcloth: { surface: 'linen', tileSize: 0.4, side: DoubleSide, sway: 0.004 },
  velvet: { surface: 'velvet', tileSize: 0.9 },
  leather: { surface: 'leather', tileSize: 0.5 },
  paper: { surface: 'parchment', tileSize: 0.8, side: DoubleSide },
  bone: { surface: 'bone', tileSize: 0.5 },
  scales: { surface: 'scales', tileSize: 0.55, roughness: 1.4 },
  slime: { surface: 'slime', tileSize: 0.6 },
  // painted, for everything small
  paint: { surface: 'plain', tileSize: 0.8 },
  skin: { surface: 'skin', tileSize: 0.6 },
  // plants
  leaf: { surface: 'plain', tileSize: 0.8, roughness: 1.3, leaf: true, sway: 0.0045 },
  blade: { surface: 'plain', tileSize: 0.8, roughness: 1.3, leaf: true, sway: 0.12 },
  // light
  crystal: { surface: 'crystal', tileSize: 0.7, glow: 0.7 },
  glow: { surface: 'plain', tileSize: 0.8, glow: 3.4 },
  shine: { surface: 'plain', tileSize: 0.8, glow: 1.1 },
  glass: { surface: 'plain', tileSize: 0.8, opacity: 0.42, roughness: 0.15, side: DoubleSide },
  runes: { surface: 'runes', tileSize: 1.1, emissiveIntensity: 5 },
  water: { surface: 'water', tileSize: 1.2, roughness: 0.4, relief: 0.6 },
} as const satisfies Record<string, MaterialDef>;

export type PropMaterial = keyof typeof MATERIALS;

const cache = new Map<string, MeshStandardMaterial>();

/** The shared material for a part. Never change it; the board makes its own copies. */
export function propMaterial(name: PropMaterial, mapping: 'triplanar' | 'world' = 'triplanar'): MeshStandardMaterial {
  const key = `${name}|${mapping}`;
  let material = cache.get(key);
  if (material) return material;
  const { surface: kind, sway, leaf, glow, ...options }: MaterialDef = MATERIALS[name];
  material = cloneWithPatches(surface(kind, { ...base, ...options, mapping, ...(leaf ? { side: DoubleSide } : {}) }));
  if (leaf) {
    // A crown of leaves is shaded like the round shape it makes, not leaf by leaf.
    patchMaterial(material, {
      id: 'leaf',
      fragment: [
        ['#include <normal_fragment_begin>', '$&\nnormal = normalize( vNormal );'],
        ['#include <lights_fragment_end>', '$&\nreflectedLight.directDiffuse += reflectedLight.directDiffuse * 0.25;'],
      ],
    });
  }
  if (glow) {
    patchMaterial(material, {
      id: 'shapeglow',
      uniforms: { shapeGlow: { value: glow } },
      fragment: [
        ['#include <common>', '$&\nuniform float shapeGlow;'],
        ['#include <emissivemap_fragment>', '$&\ntotalEmissiveRadiance += diffuseColor.rgb * shapeGlow;'],
      ],
    });
  }
  if (sway) swaying(material, sway);
  cache.set(key, material);
  return material;
}
