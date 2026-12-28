import {
  type Color,
  Data3DTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  type Side,
  UnsignedByteType,
} from 'three';
import { patchMaterial } from '@/three/patch';

/**
 * One physically based material for everything the toolkit makes. Colour, roughness, metalness, glow
 * and baked occlusion come from the vertices. Fine detail such as scales, fur, bark, weave and wear
 * comes from a small tiling 3D texture that is generated once, so nothing has to be downloaded and
 * no model needs UV coordinates.
 */

const SIZE = 64;
let volume: Data3DTexture | undefined;

/** Red: cloudy noise. Green: bumps, high in the middle of a cell. Blue: a random value per cell. Alpha: distance to the nearest gap between cells. */
function detailVolume(): Data3DTexture {
  if (volume) return volume;
  let seed = 7;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const lattice = (n: number) => Float32Array.from({ length: n * n * n }, rnd);
  const octaves = [8, 16, 32].map((n) => ({ n, v: lattice(n) }));
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const noise = (o: { n: number; v: Float32Array }, x: number, y: number, z: number) => {
    const { n, v } = o;
    const fx = (x / SIZE) * n;
    const fy = (y / SIZE) * n;
    const fz = (z / SIZE) * n;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const iz = Math.floor(fz);
    const tx = smooth(fx - ix);
    const ty = smooth(fy - iy);
    const tz = smooth(fz - iz);
    const g = (a: number, b: number, c: number) =>
      v[((c % n) * n + (b % n)) * n + (a % n)] as number;
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(
      l(
        l(g(ix, iy, iz), g(ix + 1, iy, iz), tx),
        l(g(ix, iy + 1, iz), g(ix + 1, iy + 1, iz), tx),
        ty,
      ),
      l(
        l(g(ix, iy, iz + 1), g(ix + 1, iy, iz + 1), tx),
        l(g(ix, iy + 1, iz + 1), g(ix + 1, iy + 1, iz + 1), tx),
        ty,
      ),
      tz,
    );
  };
  const C = 8;
  const px = lattice(C);
  const py = lattice(C);
  const pz = lattice(C);
  const id = lattice(C);
  const data = new Uint8Array(SIZE * SIZE * SIZE * 4);
  let o = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const f =
          noise(octaves[0]!, x, y, z) * 0.55 +
          noise(octaves[1]!, x, y, z) * 0.3 +
          noise(octaves[2]!, x, y, z) * 0.15;
        const cx = (x / SIZE) * C;
        const cy = (y / SIZE) * C;
        const cz = (z / SIZE) * C;
        const ix = Math.floor(cx);
        const iy = Math.floor(cy);
        const iz = Math.floor(cz);
        let d1 = 9;
        let d2 = 9;
        let who = 0;
        for (let c = -1; c <= 1; c++) {
          for (let b = -1; b <= 1; b++) {
            for (let a = -1; a <= 1; a++) {
              const q = (((iz + c + C) % C) * C + ((iy + b + C) % C)) * C + ((ix + a + C) % C);
              const dx = ix + a + 0.15 + 0.7 * (px[q] as number) - cx;
              const dy = iy + b + 0.15 + 0.7 * (py[q] as number) - cy;
              const dz = iz + c + 0.15 + 0.7 * (pz[q] as number) - cz;
              const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
              if (d < d1) {
                d2 = d1;
                d1 = d;
                who = q;
              } else if (d < d2) d2 = d;
            }
          }
        }
        data[o++] = Math.round(Math.min(1, Math.max(0, f)) * 255);
        data[o++] = Math.round(Math.max(0, 1 - d1) * 255);
        data[o++] = Math.round((id[who] as number) * 255);
        data[o++] = Math.round(Math.min(1, (d2 - d1) * 1.6) * 255);
      }
    }
  }
  const t = new Data3DTexture(data, SIZE, SIZE, SIZE);
  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  volume = t;
  return t;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec4 tint;
attribute vec4 surf;
varying vec4 vTint;
varying vec3 vSurf;
varying vec3 vRest;
varying vec3 vRestNormal;
flat varying int vTex;
`;

const VERTEX_BODY = /* glsl */ `
vTint = vec4( tint.rgb * tint.rgb, tint.a );
vSurf = surf.xyz;
vRest = position;
vRestNormal = normal;
vTex = int( surf.w * 255.0 + 0.5 );
`;

const FRAGMENT_HEAD = /* glsl */ `
precision highp sampler3D;
varying vec4 vTint;
varying vec3 vSurf;
varying vec3 vRest;
varying vec3 vRestNormal;
flat varying int vTex;
uniform sampler3D uDetail;
uniform float uDetailAmount;
uniform float uGlow;
uniform float uRim;
uniform vec3 uRimColor;
uniform vec3 uFlash;
uniform float uFlashAmount;
uniform float uGrey;

// x: height for the bumps, y: brightness, z: change in roughness, w: how strong the bumps are.
vec4 figureDetail( vec3 p, vec3 n ) {
	if ( vTex == 1 || vTex == 13 ) { // scales
		float fine = vTex == 13 ? 3.3 : 1.0;
		vec4 v = texture( uDetail, p * vec3( 4.4, 3.4, 4.4 ) * fine );
		float dome = smoothstep( 0.02, 0.5, v.a );
		float tone = mix( fine > 1.0 ? 0.74 : 0.55, 1.12, dome ) * ( 0.88 + 0.24 * v.b );
		return vec4( dome * 0.8 + v.g * 0.5, tone, -0.16 * dome, 0.0085 / fine );
	}
	if ( vTex == 2 ) { // fur
		float a = texture( uDetail, p * vec3( 9.0, 1.7, 9.0 ) ).r;
		float b = texture( uDetail, p * vec3( 3.1, 0.9, 3.1 ) + 0.37 ).r;
		float s = a * 0.65 + b * 0.35;
		return vec4( s, 0.66 + 0.7 * s, 0.12, 0.0052 );
	}
	if ( vTex == 3 || vTex == 14 ) { // feathers
		float fine = vTex == 14 ? 4.4 : 1.0;
		vec4 v = texture( uDetail, p * vec3( 3.0, 1.5, 3.0 ) * fine );
		float barb = texture( uDetail, p * vec3( 14.0, 3.0, 14.0 ) * ( fine > 1.0 ? 1.5 : 1.0 ) ).r;
		float dome = smoothstep( 0.0, 0.45, v.a );
		float tone = mix( fine > 1.0 ? 0.88 : 0.6, 1.1, dome ) * ( 0.84 + 0.32 * barb );
		return vec4( dome + barb * 0.25, tone, 0.02, fine > 1.0 ? 0.0013 : 0.009 );
	}
	if ( vTex == 4 ) { // bark
		float a = texture( uDetail, p * vec3( 3.2, 0.55, 3.2 ) ).r;
		float b = texture( uDetail, p * vec3( 8.0, 2.0, 8.0 ) ).r;
		float r = smoothstep( 0.32, 0.62, a * 0.7 + b * 0.3 );
		return vec4( r, 0.5 + 0.68 * r, 0.12, 0.013 );
	}
	if ( vTex == 5 ) { // stone
		vec4 v = texture( uDetail, p * 1.25 );
		float b = texture( uDetail, p * 4.0 ).r;
		float crack = smoothstep( 0.0, 0.09, v.a );
		float s = v.r * 0.55 + b * 0.45;
		return vec4( s + crack * 0.6, ( 0.72 + 0.56 * s ) * mix( 0.5, 1.0, crack ), 0.1, 0.0085 );
	}
	if ( vTex == 6 ) { // cloth
		vec3 w = abs( n );
		vec2 q = w.z > max( w.x, w.y ) ? p.xy : ( w.x > w.y ? p.zy : p.xz );
		// Woven threads, over and under, thinner and thicker along their way.
		q = q * 760.0 + texture( uDetail, p * 6.0 ).rg * 0.6;
		vec2 fw = fwidth( q );
		float fade = 1.0 - smoothstep( 0.25, 0.75, max( fw.x, fw.y ) );
		float over = mod( floor( q.x ) + floor( q.y ), 2.0 );
		vec2 c = abs( fract( q ) - 0.5 ) * 2.0;
		float weave = mix( 1.0 - c.x * c.x, 1.0 - c.y * c.y, over ) * ( 0.75 + 0.25 * mix( 1.0 - c.y * c.y, 1.0 - c.x * c.x, over ) );
		float thread = texture( uDetail, p * ( over > 0.5 ? vec3( 9.0, 31.0, 9.0 ) : vec3( 31.0, 9.0, 31.0 ) ) ).r;
		float fold = texture( uDetail, p * vec3( 1.6, 0.7, 1.6 ) ).r;
		float crumple = texture( uDetail, p * vec3( 4.6, 3.1, 4.6 ) ).r;
		return vec4( weave * 0.16 * fade + fold * 1.3 + crumple * 0.5, mix( 0.86, 0.6 + 0.4 * weave, fade ) * ( 0.8 + 0.3 * fold + 0.16 * thread ), 0.08, 0.0042 );
	}
	if ( vTex == 7 ) { // slime
		float a = texture( uDetail, p * 0.9 ).r;
		return vec4( a, 0.8 + 0.4 * a, -0.05, 0.012 );
	}
	if ( vTex == 8 ) { // leather
		vec4 v = texture( uDetail, p * 27.0 );
		vec4 big = texture( uDetail, p * 9.0 + 0.4 );
		float worn = texture( uDetail, p * 1.4 + 0.2 ).r;
		float scuff = texture( uDetail, p * vec3( 6.0, 17.0, 6.0 ) ).r;
		float grain = smoothstep( 0.0, 0.45, v.a ) * 0.4 + smoothstep( 0.0, 0.25, big.a ) * 0.5 + big.r * 1.2;
		return vec4( grain, 0.68 + 0.42 * worn + 0.16 * scuff + 0.06 * v.a, 0.2 * ( worn - 0.5 ) + 0.12 * ( scuff - 0.5 ), 0.0008 );
	}
	if ( vTex == 9 ) { // chain mail
		vec3 w = abs( n );
		vec2 q = w.z > w.x ? p.xy : p.zy;
		q *= vec2( 118.0, 144.0 );
		q.x += step( 1.0, mod( q.y, 2.0 ) ) * 0.5;
		vec2 c = fract( q ) - 0.5;
		vec2 fw = fwidth( q );
		float fade = 1.0 - smoothstep( 0.35, 0.9, max( fw.x, fw.y ) );
		float ring = 1.0 - smoothstep( 0.05, 0.19, abs( length( c * vec2( 1.0, 0.86 ) ) - 0.36 ) );
		return vec4( ring * fade, mix( 0.62, mix( 0.24, 1.12, ring ), fade ), 0.0, 0.005 );
	}
	if ( vTex == 10 ) { // metal
		float a = texture( uDetail, p * vec3( 11.0, 1.2, 11.0 ) ).r;
		float b = texture( uDetail, p * 1.9 ).r;
		return vec4( a * 0.35, 0.86 + 0.24 * b, ( b - 0.42 ) * 0.42 + ( a - 0.5 ) * 0.12, 0.0012 );
	}
	if ( vTex == 11 ) { // wood
		float a = texture( uDetail, p * vec3( 1.7, 0.28, 1.7 ) ).r;
		float g = sin( a * 58.0 ) * 0.5 + 0.5;
		float b = texture( uDetail, p * vec3( 12.0, 1.4, 12.0 ) ).r;
		float s = g * 0.55 + b * 0.45;
		return vec4( s, 0.68 + 0.52 * s, 0.05, 0.0024 );
	}
	if ( vTex == 12 ) { // hair
		float a = texture( uDetail, p * vec3( 13.0, 1.1, 13.0 ) ).r;
		float b = texture( uDetail, p * vec3( 4.4, 0.6, 4.4 ) + 0.61 ).r;
		float s = a * 0.6 + b * 0.4;
		return vec4( s, 0.6 + 0.8 * s, ( s - 0.5 ) * 0.3, 0.004 );
	}
	// Bare skin and plain paint: faint mottling only.
	float a = texture( uDetail, p * 2.2 ).r;
	float b = texture( uDetail, p * 11.0 ).r;
	return vec4( b, 0.93 + 0.14 * a, ( b - 0.5 ) * 0.16, 0.0007 );
}
`;

const FRAGMENT_COLOR = /* glsl */ `
vec4 figureD = figureDetail( vRest, normalize( vRestNormal ) );
float figureAo = 0.24 + 0.76 * vTint.a;
{
	float bright = mix( 1.0, figureD.y, uDetailAmount );
	// Deep creases pick up a darker, richer tone, the way a wash settles on a painted miniature.
	vec3 base = vTint.rgb * bright;
	float crease = 1.0 - smoothstep( 0.0, 0.75, figureAo );
	base *= mix( vec3( 1.0 ), vec3( 0.52, 0.42, 0.44 ) + base * 0.25, crease );
	float grey = dot( base, vec3( 0.3, 0.59, 0.11 ) );
	base = mix( base, vec3( grey ), uGrey );
	diffuseColor.rgb *= base;
}
`;

const FRAGMENT_NORMAL = /* glsl */ `
{
	vec3 sx = dFdx( vRest );
	vec3 sy = dFdy( vRest );
	vec3 rn = normalize( vRestNormal );
	float hx = figureDetail( vRest + sx, rn ).x - figureD.x;
	float hy = figureDetail( vRest + sy, rn ).x - figureD.x;
	vec3 vx = dFdx( - vViewPosition );
	vec3 vy = dFdy( - vViewPosition );
	vec3 r1 = cross( vy, normal );
	vec3 r2 = cross( normal, vx );
	float det = dot( vx, r1 ) * faceDirection;
	vec3 grad = sign( det ) * ( hx * r1 + hy * r2 ) * figureD.w * uDetailAmount;
	normal = normalize( abs( det ) * normal - grad );
}
`;

const FRAGMENT_EMISSIVE = /* glsl */ `
totalEmissiveRadiance += vTint.rgb * vSurf.z * uGlow;
{
	float rim = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
	totalEmissiveRadiance += uRimColor * rim * uRim * figureAo * ( 0.35 + 0.65 * saturate( normal.y * 0.5 + 0.5 ) );
	totalEmissiveRadiance = mix( totalEmissiveRadiance, uFlash, uFlashAmount );
}
`;

const FRAGMENT_AO = /* glsl */ `
reflectedLight.indirectDiffuse *= figureAo;
reflectedLight.indirectSpecular *= figureAo * figureAo;
reflectedLight.directDiffuse *= mix( 0.55, 1.0, figureAo );
reflectedLight.directSpecular *= mix( 0.35, 1.0, figureAo );
`;

export interface FigureUniforms {
  /** 0 turns the fine surface detail off. */
  uDetailAmount: { value: number };
  /** How brightly glowing parts shine. Above 1 they bloom. */
  uGlow: { value: number };
  uRim: { value: number };
  uRimColor: { value: Color };
  /** Blend toward a flat colour, for a hit flash or a highlight. */
  uFlash: { value: Color };
  uFlashAmount: { value: number };
  /** 1 drains the colour, for a figure that is down or petrified. */
  uGrey: { value: number };
}

export type FigureMaterial = MeshStandardMaterial & { figure: FigureUniforms };

export interface FigureMaterialOptions {
  opacity?: number;
  side?: Side;
  detail?: number;
  glow?: number;
  rim?: number;
}

/**
 * Makes a material. Every copy shares the same compiled shader, so giving each figure its own is
 * cheap and lets it flash, fade or turn grey on its own.
 */
export function createFigureMaterial(o: FigureMaterialOptions = {}): FigureMaterial {
  const m = new MeshStandardMaterial({
    color: '#ffffff',
    roughness: 1,
    metalness: 1,
    transparent: (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
  }) as FigureMaterial;
  if (o.side !== undefined) m.side = o.side;
  const { color } = m;
  m.figure = {
    uDetailAmount: { value: o.detail ?? 1 },
    uGlow: { value: o.glow ?? 2.4 },
    uRim: { value: o.rim ?? 0.12 },
    uRimColor: { value: color.clone().set('#cfe0ff') },
    uFlash: { value: color.clone().set('#ffffff') },
    uFlashAmount: { value: 0 },
    uGrey: { value: 0 },
  };
  return patchMaterial(m, {
    id: 'figure:v1',
    uniforms: { ...m.figure, uDetail: { value: detailVolume() } },
    vertex: [
      ['#include <common>', `$&\n${VERTEX_HEAD}`],
      ['#include <begin_vertex>', `$&\n${VERTEX_BODY}`],
    ],
    fragment: [
      ['#include <common>', `$&\n${FRAGMENT_HEAD}`],
      ['#include <color_fragment>', FRAGMENT_COLOR],
      [
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp( roughness * vSurf.x + figureD.z * uDetailAmount, 0.05, 1.0 );',
      ],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vSurf.y;'],
      ['#include <normal_fragment_maps>', FRAGMENT_NORMAL],
      ['#include <emissivemap_fragment>', FRAGMENT_EMISSIVE],
      ['#include <aomap_fragment>', FRAGMENT_AO],
    ],
  });
}

let shared: FigureMaterial | undefined;

/** The material that figures share unless they are given their own. */
export function figureMaterial(): FigureMaterial {
  shared ??= createFigureMaterial();
  return shared;
}

/** Turns the fine surface detail of the shared material up or down, from 0 to 1. */
export function setFigureDetail(amount: number) {
  figureMaterial().figure.uDetailAmount.value = amount;
}
