import {
  BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, type IUniform, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, SkinnedMesh, Sphere, Vector3,
} from 'three';
import { patchMaterial } from '@/three/patch';
import type { Fur } from './fur';

/**
 * Scales and feathers. Each is a small curved plate that starts in the skin and lies over the next one, and it moves
 * with the skin that it grows from. Scales have a keel and a worn, paler edge. Feathers have a shaft with barbs.
 */
function plate(kind: Fur['kind']): { position: number[]; index: number[] } {
  const feather = kind === 'feathers';
  const across = feather ? 4 : 6;
  const down = feather ? 6 : 5;
  const position: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j++)
    for (let i = 0; i <= across; i++) {
      // Across from -1 to 1, along from the root to the tip.
      position.push((i / across) * 2 - 1, j / down, 0);
      if (j < down && i < across) {
        const q = j * (across + 1) + i;
        index.push(q, q + 1, q + across + 2, q, q + across + 2, q + across + 1);
      }
    }
  return { position, index };
}

const shared = new WeakMap<Fur, InstancedBufferGeometry>();
function plateGeometry(fur: Fur): InstancedBufferGeometry {
  let g = shared.get(fur);
  if (g) return g;
  g = new InstancedBufferGeometry();
  const { position, index } = plate(fur.kind);
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  g.setAttribute('root', new InstancedBufferAttribute(fur.root, 3));
  g.setAttribute('grow', new InstancedBufferAttribute(fur.normal, 3));
  g.setAttribute('flow', new InstancedBufferAttribute(fur.flow, 3));
  g.setAttribute('dye', new InstancedBufferAttribute(fur.tint, 4, true));
  g.setAttribute('skinIndex', new InstancedBufferAttribute(fur.skinIndex, 4));
  g.setAttribute('skinWeight', new InstancedBufferAttribute(fur.skinWeight, 4));
  g.instanceCount = fur.strands;
  g.boundingSphere = new Sphere(new Vector3(), 1e4);
  shared.set(fur, g);
  return g;
}
export function dropPlates(fur: Fur | undefined) {
  if (!fur) return;
  shared.get(fur)?.dispose();
  shared.delete(fur);
}

const HEAD = /* glsl */ `
attribute vec3 root;
attribute vec3 grow;
attribute vec3 flow;
attribute vec4 dye;
varying vec4 vPlate;
varying vec4 vPlateDye;
vec3 gPlateNormal;
vec3 plateAt( float u, float v ) {
	float len = length( flow );
	vec3 d = flow / max( len, 1e-6 );
	vec3 s = normalize( cross( grow, d ) );
#ifdef FEATHERS
	float w = 0.36 * pow( max( 0.0, sin( 3.1416 * pow( 0.06 + 0.94 * v, 0.8 ) ) ), 0.55 ) * ( 1.0 - 0.25 * v );
	float x = u * w;
	float up = 0.10 * sin( v * 2.2 ) - 0.55 * x * x + 0.07 * dye.a * v - 0.02;
	return root + ( s * x + d * ( v - 0.12 ) + grow * up ) * len;
#else
	float w = 0.56 * pow( max( 0.0, 1.0 - pow( abs( v * 1.75 - 0.72 ), 2.6 ) * 0.92 ), 0.6 );
	float x = u * w;
	float keel = 0.05 * exp( - u * u * 16.0 ) * smoothstep( 0.1, 0.6, v );
	float up = 0.17 * ( 1.0 - u * u ) * ( 0.35 + 0.65 * sin( 3.1416 * min( v, 0.94 ) ) ) + 0.13 * v + keel - 0.05;
	return root + ( s * x + d * ( v * 1.22 - 0.36 ) + grow * up ) * len;
#endif
}
`;
const NORMAL = /* glsl */ `
vec3 objectNormal;
{
	vec2 q = position.xy;
	float e = 0.04;
	vec3 du = plateAt( q.x + e, q.y ) - plateAt( q.x - e, q.y );
	vec3 dv = plateAt( q.x, min( q.y + e, 0.97 ) ) - plateAt( q.x, min( q.y + e, 0.97 ) - 2.0 * e );
	objectNormal = normalize( cross( du, dv ) + grow * 1e-9 );
	if ( dot( objectNormal, grow ) < 0.0 ) objectNormal = - objectNormal;
	objectNormal = normalize( mix( objectNormal, grow, 0.15 ) );
}
`;
const PLACE = `vec3 transformed = plateAt( position.x, position.y );`;

const COLOR = /* glsl */ `
{
	vec3 own = vPlateDye.rgb;
	float u = vPlate.x;
	float v = vPlate.y;
#ifdef FEATHERS
	float barb = sin( ( v * 1.0 + abs( u ) * 0.55 ) * 95.0 ) * 0.5 + 0.5;
	float fade = 1.0 - smoothstep( 0.3, 1.2, fwidth( ( v + abs( u ) * 0.55 ) * 95.0 ) / 3.14 );
	own *= mix( 1.0, 0.72 + 0.4 * barb, fade );
	own = mix( own, own * 1.5 + 0.02, smoothstep( 0.1, 0.02, abs( u ) ) * ( 1.0 - v ) * 0.7 );
	own *= mix( 0.42, 1.0, smoothstep( 0.1, 0.62, v ) );
	own *= 1.0 + 0.25 * smoothstep( 0.82, 1.0, v ) + 0.16 * ( vPlateDye.a - 0.8 );
#else
	own *= mix( 0.4, 1.0, smoothstep( 0.12, 0.55, v ) ) * mix( 1.0, 0.62, smoothstep( 0.72, 1.0, abs( u ) ) );
	own = mix( own, own * 1.35 + 0.012, smoothstep( 0.8, 0.98, v ) * 0.7 + 0.3 * smoothstep( 0.2, 0.0, abs( u ) ) * v );
	own *= 0.8 + 0.3 * ( vPlateDye.a - 0.6 ) / 0.4;
#endif
	diffuseColor.rgb = mix( own, vec3( dot( own, vec3( 0.3, 0.59, 0.11 ) ) ), uGrey );
}
`;

interface Flash {
  uFlash: IUniform;
  uFlashAmount: IUniform;
  uGrey: IUniform;
}

export function makePlates(fur: Fur, body: SkinnedMesh, flash: Flash, gloss: number): { mesh: SkinnedMesh; dispose(): void } {
  const feathers = fur.kind === 'feathers';
  const define = feathers ? '#define FEATHERS\n' : '';
  const material = new MeshStandardMaterial({ roughness: feathers ? 0.62 : gloss, side: DoubleSide });
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  patchMaterial(material, {
    id: `plates:${fur.kind}:v1`,
    uniforms: { uFlash: flash.uFlash, uFlashAmount: flash.uFlashAmount, uGrey: flash.uGrey },
    vertex: [
      ['#include <common>', `$&\n${define}${HEAD}`],
      ['#include <beginnormal_vertex>', NORMAL],
      ['#include <begin_vertex>', `${PLACE}\nvPlate = vec4( position.xy, 0.0, 0.0 );\nvPlateDye = vec4( dye.rgb * dye.rgb, dye.a );`],
    ],
    fragment: [
      ['#include <common>', `$&\n${define}varying vec4 vPlate;\nvarying vec4 vPlateDye;\nuniform vec3 uFlash;\nuniform float uFlashAmount;\nuniform float uGrey;`],
      ['#include <color_fragment>', `$&\n${COLOR}`],
      ['#include <emissivemap_fragment>', '$&\ntotalEmissiveRadiance = mix( totalEmissiveRadiance, uFlash, uFlashAmount );'],
      // Light hardly reaches the roots, where the plates lie on each other.
      ['#include <aomap_fragment>', 'float deep = mix( 0.4, 1.0, smoothstep( 0.05, 0.6, vPlate.y ) );\nreflectedLight.indirectDiffuse *= deep;\nreflectedLight.indirectSpecular *= deep * 0.8;\nreflectedLight.directSpecular *= deep;'],
    ],
  });
  patchMaterial(depth, {
    id: `plates-depth:${fur.kind}:v1`,
    vertex: [
      ['#include <common>', `$&\n${define}${HEAD}`],
      ['#include <begin_vertex>', PLACE],
    ],
  });
  const mesh = new SkinnedMesh(plateGeometry(fur), material);
  mesh.bind(body.skeleton, body.bindMatrix);
  mesh.customDepthMaterial = depth;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return {
    mesh,
    dispose() {
      material.dispose();
      depth.dispose();
    },
  };
}
