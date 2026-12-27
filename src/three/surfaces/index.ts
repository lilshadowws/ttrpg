import { Color, MeshPhysicalMaterial, MeshStandardMaterial, type ColorRepresentation, type Side } from 'three';
import { getQualityChoice, QUALITY } from '../quality';
import { patchMaterial, type ShaderPatch } from '../patch';
import { surfaceMaps, type BakeOptions } from './bake';
import { recipe, RECIPES, type SurfaceName } from './recipes';

export { onSurfaceReady, surfaceMaps, whenSurfacesReady, type SurfaceMaps } from './bake';
export { recipe, RECIPES, type Recipe, type SurfaceName } from './recipes';

export interface SurfaceOptions extends BakeOptions {
  /** Colours a tintable surface, and shades the others. */
  color?: ColorRepresentation;
  /**
   * How the texture is laid on the shape:
   *  - 'uv'        the shape's own texture coordinates
   *  - 'triplanar' from three sides, in the shape's own space. For built shapes without good UVs. Moves with the figure.
   *  - 'world'     from three sides, in world space. For floors and walls, so tiles meet without seams.
   */
  mapping?: 'uv' | 'triplanar' | 'world';
  /** Units one tile covers. Default is the natural size of the surface. */
  tileSize?: number;
  roughness?: number;
  metalness?: number;
  /** Strength of the relief. Default 1. */
  relief?: number;
  /** Adds light of its own. Above 1 it blooms. */
  emissive?: ColorRepresentation;
  emissiveIntensity?: number;
  opacity?: number;
  side?: Side;
  flatShading?: boolean;
  vertexColors?: boolean;
  /** Settings of MeshPhysicalMaterial on top of the recipe's own, such as transmission for glass. */
  physical?: Partial<
    Pick<
      MeshPhysicalMaterial,
      | 'clearcoat'
      | 'clearcoatRoughness'
      | 'sheen'
      | 'sheenRoughness'
      | 'iridescence'
      | 'transmission'
      | 'thickness'
      | 'ior'
      | 'attenuationDistance'
      | 'anisotropy'
      | 'specularIntensity'
    >
  > & { sheenColor?: ColorRepresentation; attenuationColor?: ColorRepresentation };
  /** Leaves out clearcoat, sheen and the like. Cheaper, for small or many things. */
  simple?: boolean;
}

const cache = new Map<string, MeshStandardMaterial>();

/** Texture size for the chosen quality. Figures and dice are small on screen, so they use half. */
function textureSize(): number {
  const choice = getQualityChoice();
  return choice === 'auto' ? 512 : QUALITY[choice].textureSize;
}

/**
 * A PBR material from the surface library. The same options always give the same material, so never
 * dispose it or change it. Use `cloneWithPatches` when one object needs its own copy.
 *
 *   surface('oak planks' …) →  surface('planks', { mapping: 'world' })
 *   surface('scales', { color: '#2f7d4f', mapping: 'triplanar' })
 */
export function surface(name: SurfaceName, options: SurfaceOptions = {}): MeshStandardMaterial {
  const key = `${name}|${JSON.stringify(options, (_key, value: unknown) => (value instanceof Color ? value.getHexString() : value))}`;
  let material = cache.get(key);
  if (!material) cache.set(key, (material = createSurface(name, options)));
  return material;
}

/** Like `surface`, but always a new material that you own and may change. */
export function createSurface(name: SurfaceName, options: SurfaceOptions = {}): MeshStandardMaterial {
  const design = recipe(name);
  const mapping = options.mapping ?? 'uv';
  const maps = surfaceMaps(name, {
    colors: options.colors,
    seed: options.seed,
    size: options.size ?? textureSize(),
    anisotropy: options.anisotropy,
  });
  const physical = options.simple ? undefined : { ...design.physical, ...options.physical };
  const usePhysical = Boolean(physical && Object.keys(physical).length);
  const material = usePhysical ? new MeshPhysicalMaterial() : new MeshStandardMaterial();
  material.name = name;
  material.color = new Color(options.color ?? '#ffffff');
  material.map = maps.map;
  material.normalMap = maps.normalMap;
  material.normalScale.setScalar(options.relief ?? 1);
  material.roughnessMap = maps.orm;
  material.metalnessMap = maps.orm;
  material.aoMap = maps.orm;
  material.roughness = options.roughness ?? 1;
  material.metalness = options.metalness ?? 1;
  if (maps.emissiveMap) {
    material.emissiveMap = maps.emissiveMap;
    material.emissive = new Color(options.emissive ?? '#ffffff');
    material.emissiveIntensity = options.emissiveIntensity ?? 4;
  } else if (options.emissive !== undefined) {
    material.emissive = new Color(options.emissive);
    material.emissiveIntensity = options.emissiveIntensity ?? 1;
  }
  if (options.opacity !== undefined && options.opacity < 1) {
    material.transparent = true;
    material.opacity = options.opacity;
  }
  if (options.side !== undefined) material.side = options.side;
  material.flatShading = options.flatShading ?? false;
  material.vertexColors = options.vertexColors ?? false;
  if (usePhysical && material instanceof MeshPhysicalMaterial && physical) {
    const { sheenColor, attenuationColor, ...numbers } = physical as NonNullable<SurfaceOptions['physical']>;
    Object.assign(material, numbers);
    if (numbers.sheen) {
      material.sheenColor = sheenColor ? new Color(sheenColor) : material.color.clone().lerp(new Color('#ffffff'), 0.35);
    }
    if (attenuationColor) material.attenuationColor = new Color(attenuationColor);
  }
  const tile = options.tileSize ?? design.size;
  if (mapping !== 'uv') patchMaterial(material, triplanarPatch(mapping, 1 / tile, Boolean(maps.emissiveMap)));
  return material;
}

/** Names of the surfaces, by group, for pickers. */
export function surfaceList(): { name: SurfaceName; label: string; group: string; tint: boolean }[] {
  return (Object.keys(RECIPES) as SurfaceName[]).map((name) => {
    const design = recipe(name);
    return { name, label: design.label, group: design.group, tint: Boolean(design.tint) };
  });
}

/**
 * Lays a texture on a shape from three sides and blends where they meet. The 'world' version also
 * mixes in the same texture much larger, so that wide floors do not look like wallpaper.
 */
function triplanarPatch(space: 'triplanar' | 'world', scale: number, glow: boolean): ShaderPatch {
  const world = space === 'world';
  return {
    id: `tri:${space}:${glow ? 1 : 0}`,
    uniforms: { triScale: { value: scale } },
    vertex: [
      ['#include <common>', '$&\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;'],
      [
        '#include <project_vertex>',
        `$&
        {
          vec4 triP = vec4( ${world ? 'transformed' : 'position'}, 1.0 );
          vec3 triN = ${world ? 'objectNormal' : 'normal'};
          ${
            world
              ? `#ifdef USE_BATCHING
                triP = batchingMatrix * triP; triN = mat3( batchingMatrix ) * triN;
              #endif
              #ifdef USE_INSTANCING
                triP = instanceMatrix * triP; triN = mat3( instanceMatrix ) * triN;
              #endif
              triP = modelMatrix * triP; triN = mat3( modelMatrix ) * triN;`
              : ''
          }
          vTriPos = triP.xyz;
          vTriNormal = triN;
        }`,
      ],
    ],
    fragment: [
      [
        '#include <common>',
        `$&
        varying vec3 vTriPos;
        varying vec3 vTriNormal;
        uniform float triScale;
        vec3 triWeights() {
          vec3 w = pow( abs( normalize( vTriNormal ) ), vec3( 6.0 ) );
          return w / max( w.x + w.y + w.z, 1e-5 );
        }
        vec4 triTexture( sampler2D t, vec3 p, vec3 w ) {
          return texture2D( t, p.zy ) * w.x + texture2D( t, p.xz ) * w.y + texture2D( t, p.xy ) * w.z;
        }`,
      ],
      [
        '#include <map_fragment>',
        `vec3 triP = vTriPos * triScale;
        vec3 triW = triWeights();
        vec4 triAlbedo = triTexture( map, triP, triW );
        ${
          world
            ? `vec3 triBig = triTexture( map, triP * 0.173 + 0.37, triW ).rgb;
              float triTone = dot( triBig, vec3( 0.333 ) ) / max( dot( textureLod( map, vec2( 0.5 ), 12.0 ).rgb, vec3( 0.333 ) ), 0.02 );
              triAlbedo.rgb *= mix( 1.0, triTone, 0.45 );`
            : ''
        }
        diffuseColor *= triAlbedo;
        vec4 triOrm = triTexture( roughnessMap, triP, triW );`,
      ],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * triOrm.g;'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * triOrm.b;'],
      [
        '#include <normal_fragment_maps>',
        `{
          vec3 triView = - vViewPosition;
          vec3 nx = texture2D( normalMap, triP.zy ).xyz * 2.0 - 1.0;
          vec3 ny = texture2D( normalMap, triP.xz ).xyz * 2.0 - 1.0;
          vec3 nz = texture2D( normalMap, triP.xy ).xyz * 2.0 - 1.0;
          nx.xy *= normalScale; ny.xy *= normalScale; nz.xy *= normalScale;
          vec3 bent = getTangentFrame( triView, normal, triP.zy ) * nx * triW.x
                    + getTangentFrame( triView, normal, triP.xz ) * ny * triW.y
                    + getTangentFrame( triView, normal, triP.xy ) * nz * triW.z;
          float bentLength = dot( bent, bent );
          if ( bentLength > 1e-6 ) normal = bent * inversesqrt( bentLength );
        }`,
      ],
      ...((glow
        ? [
            [
              '#include <emissivemap_fragment>',
              'totalEmissiveRadiance *= triTexture( emissiveMap, triP, triW ).rgb;',
            ],
          ]
        : []) as [string, string][]),
      [
        '#include <aomap_fragment>',
        `#ifdef USE_AOMAP
          float ambientOcclusion = ( triOrm.r - 1.0 ) * aoMapIntensity + 1.0;
          reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ambientOcclusion, material.diffuseContribution );
          #if defined( USE_CLEARCOAT )
            clearcoatSpecularIndirect *= computeSpecularOcclusion( saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), ambientOcclusion, material.clearcoatRoughness );
          #endif
          #if defined( USE_SHEEN )
            sheenSpecularIndirect *= ambientOcclusion;
          #endif
          reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), ambientOcclusion, material.roughness ), material.specularColorBlended );
        #endif`,
      ],
    ],
  };
}
