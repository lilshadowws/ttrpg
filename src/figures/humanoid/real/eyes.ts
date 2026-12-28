import { BufferAttribute, BufferGeometry, Color, Mesh, MeshPhysicalMaterial } from 'three';
import { patchMaterial } from '@/three/patch';
import type { HumanoidLook } from '../types';

/**
 * Eyes that work like eyes. The ball carries a clear, curved cornea. For every pixel the line of sight is bent where it
 * enters the cornea (index 1.376) and followed through the water behind it to the iris, which lies a little deeper.
 * So the iris swims under the surface, the pupil looks larger than it is, and light is focused onto the far side of
 * the iris.
 */
const LIMBUS = 0.5; // Radius of the iris compared to the ball.
const EDGE = Math.sqrt(1 - LIMBUS * LIMBUS);
const CORNEA = 0.655;

let ball: BufferGeometry | undefined;
/** Unit ball looking along +Z, with the bulge of the cornea. */
function eyeball(): BufferGeometry {
  if (ball) return ball;
  const rings = 40;
  const sides = 48;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const centre = EDGE - Math.sqrt(CORNEA * CORNEA - LIMBUS * LIMBUS);
  for (let j = 0; j <= rings; j++) {
    // Closer rings in front, where people look.
    const a = Math.PI * 0.62 * (j / rings) ** 1.35;
    let r = Math.sin(a);
    let z = Math.cos(a);
    let nr = r;
    let nz = z;
    if (z > EDGE) {
      // On the cornea: same direction from its own centre.
      const t = r / LIMBUS;
      r = LIMBUS * t;
      z = centre + Math.sqrt(CORNEA * CORNEA - r * r);
      nr = r / CORNEA;
      nz = (z - centre) / CORNEA;
    }
    for (let i = 0; i <= sides; i++) {
      const b = (i / sides) * Math.PI * 2;
      position.push(Math.cos(b) * r, Math.sin(b) * r, z);
      normal.push(Math.cos(b) * nr, Math.sin(b) * nr, nz);
      if (j < rings && i < sides) {
        const q = j * (sides + 1) + i;
        index.push(q, q + sides + 1, q + sides + 2, q, q + sides + 2, q + 1);
      }
    }
  }
  ball = new BufferGeometry();
  ball.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  ball.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  ball.setIndex(index);
  return ball;
}

const HEAD = /* glsl */ `
varying vec3 vEye;
varying vec3 vEyeNormal;
varying vec3 vEyeView;
uniform vec3 uIris;
uniform vec3 uWhite;
uniform float uPupil;
uniform int uShape;
uniform float uShine;
uniform float uSeed;
uniform vec3 uFlash;
uniform float uFlashAmount;
uniform float uGrey;
vec3 gIrisNormal = vec3( 0.0 );
float gIris = 0.0;

float eyeHash( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 + uSeed ); return fract( p.x * p.y ); }
float eyeNoise( vec2 p ) {
	vec2 i = floor( p ), f = fract( p );
	f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( eyeHash( i ), eyeHash( i + vec2( 1, 0 ) ), f.x ), mix( eyeHash( i + vec2( 0, 1 ) ), eyeHash( i + vec2( 1, 1 ) ), f.x ), f.y );
}
// Noise around the circle without a seam.
float eyeRing( float angle, float r, float n, float k ) {
	vec2 d = vec2( cos( angle ), sin( angle ) );
	return eyeNoise( d * n + r * k + 7.0 ) * 0.6 + eyeNoise( d * n * 2.1 - r * k * 1.3 + 3.0 ) * 0.4;
}
float pupilAt( vec2 q ) {
	float r = length( q );
	if ( uShape == 1 ) return length( vec2( q.x * 4.2 + sign( q.x ) * q.y * q.y * 0.6, q.y * 0.95 ) );
	if ( uShape == 2 ) return max( abs( q.x ) * 0.85, abs( q.y ) * 2.1 );
	if ( uShape == 3 ) return r * ( 1.0 + 0.55 * cos( atan( q.y, q.x ) * 5.0 + 1.57 ) );
	return r;
}
`;

const COLOR = /* glsl */ `
{
	vec3 v = normalize( vEyeView );
	vec3 n = normalize( vEyeNormal );
	float rim = length( vEye.xy ) / ${LIMBUS.toFixed(3)};
	float inside = 1.0 - smoothstep( 0.93, 1.03, rim + ( eyeNoise( vEye.xy * 30.0 ) - 0.5 ) * 0.05 );
	inside *= step( 0.0, vEye.z );
	// White of the eye: never quite white, pink towards the corners, with fine veins.
	float side = saturate( abs( vEye.x ) * 1.25 - 0.3 );
	vec2 q0 = vEye.xy * vec2( 5.0, 9.0 );
	float vein = pow( 1.0 - abs( eyeNoise( q0 + eyeNoise( q0 * 2.0 ) * 1.6 ) * 2.0 - 1.0 ), 9.0 ) + 0.6 * pow( 1.0 - abs( eyeNoise( q0 * 2.3 + 9.0 ) * 2.0 - 1.0 ), 12.0 );
	vec3 white = uWhite * mix( vec3( 1.0 ), vec3( 0.93, 0.74, 0.7 ), 0.5 * side );
	white = mix( white, white * vec3( 0.9, 0.42, 0.36 ), vein * ( 0.12 + 0.5 * side ) );
	// Bend the line of sight at the cornea and follow it down to the iris.
	vec3 t = refract( - v, n, 1.0 / 1.376 );
	float floorZ = ${(EDGE - 0.05).toFixed(3)};
	float s = ( floorZ - vEye.z ) / min( t.z, -0.05 );
	vec2 q = ( vEye + t * s ).xy / ${LIMBUS.toFixed(3)};
	float r = length( q );
	float a = atan( q.y, q.x );
	float p = pupilAt( q );
	float open = smoothstep( uPupil - 0.045, uPupil + 0.03, p );
	float fibre = eyeRing( a, r, 11.0, 1.1 );
	float thin = eyeRing( a, r, 26.0, 0.7 );
	float collar = smoothstep( 0.1, 0.0, abs( r - uPupil - 0.16 - 0.06 * ( fibre - 0.5 ) ) );
	vec3 own = mix( uIris, vec3( dot( uIris, vec3( 0.3, 0.59, 0.11 ) ) ), 0.22 ) * 0.62;
	vec3 iris = own * ( 0.5 + 0.75 * fibre ) * ( 0.7 + 0.6 * thin );
	iris = mix( iris, iris * vec3( 1.35, 1.05, 0.7 ) + own * 0.12, collar * 0.75 );
	iris *= mix( 1.25, 0.8, smoothstep( 0.35, 0.8, r ) );
	// Pits between the fibres.
	iris *= 1.0 - 0.5 * smoothstep( 0.62, 0.8, eyeRing( a + 1.0, r * 2.0, 6.0, 3.0 ) ) * smoothstep( 0.95, 0.6, r );
	// The dark ring where the cornea begins.
	float limbal = smoothstep( 0.74, 1.0, r );
	iris *= 1.0 - 0.86 * limbal;
	iris *= open;
	diffuseColor.rgb = mix( white, iris, inside );
	// The upper lid and the lashes throw a shadow on the eye.
	diffuseColor.rgb *= 1.0 - 0.55 * smoothstep( 0.02, 0.42, vEye.y );
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), uGrey );
	gIris = inside;
	// The iris is a shallow bowl, so light from one side lands on the other.
	gIrisNormal = normalize( normalMatrixEye * normalize( vec3( - q * 0.55 + ( thin - 0.5 ) * 0.5, 1.0 ) ) );
	totalGlow = uIris * uShine * inside * open * ( 0.5 + fibre );
}
`;

const LIGHT = /* glsl */ `
void RE_Direct_Eye( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float nl = dot( geometryNormal, directLight.direction );
	vec3 wrap = vec3( 0.5, 0.3, 0.26 );
	vec3 white = saturate( ( nl + wrap ) / ( 1.0 + wrap ) );
	float bowl = saturate( dot( gIrisNormal, directLight.direction ) );
	float iris = bowl * 0.9 + pow( bowl, 9.0 ) * 1.5;
	reflectedLight.directDiffuse += mix( white, vec3( iris * smoothstep( -0.25, 0.2, nl ) ), gIris ) * directLight.color * BRDF_Lambert( material.diffuseContribution );
	reflectedLight.directSpecular += saturate( nl ) * directLight.color * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Eye
`;

const SHAPES = { round: 0, slit: 1, square: 2, star: 3, none: 0 } as const;

export interface EyeFlash {
  uFlash: { value: Color };
  uFlashAmount: { value: number };
  uGrey: { value: number };
}

/** One eye, looking forward, with a radius of 1. */
export function makeEye(look: HumanoidLook, side: 0 | 1, flash: EyeFlash, beast = false): Mesh<BufferGeometry, MeshPhysicalMaterial> {
  const { face } = look;
  const material = new MeshPhysicalMaterial({ roughness: 0.045, metalness: 0, ior: 1.376 });
  const blank = face.pupils === 'none';
  patchMaterial(material, {
    id: 'eye:v1',
    uniforms: {
      uIris: { value: new Color(side === 1 && face.eyeColor2 ? face.eyeColor2 : face.eyeColor) },
      uWhite: { value: beast ? new Color(face.eyeWhite).lerp(new Color('#24160e'), 0.86) : new Color(face.eyeWhite).multiplyScalar(0.86) },
      uPupil: { value: blank ? 0 : face.pupils === 'round' ? 0.34 : 0.42 },
      uShape: { value: SHAPES[face.pupils] },
      uShine: { value: face.eyeGlow * 2.6 },
      uSeed: { value: (look.seed % 97) / 9 },
      ...flash,
    },
    vertex: [
      ['#include <common>', '$&\nvarying vec3 vEye;\nvarying vec3 vEyeNormal;\nvarying vec3 vEyeView;\nvarying mat3 vEyeTurn;'],
      [
        '#include <begin_vertex>',
        '$&\nvEye = position;\nvEyeNormal = normal;\nvEyeView = ( inverse( modelViewMatrix ) * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz - position;\nvEyeTurn = normalMatrix;',
      ],
    ],
    fragment: [
      ['#include <common>', `$&\nvarying mat3 vEyeTurn;\n#define normalMatrixEye vEyeTurn\nvec3 totalGlow = vec3( 0.0 );\n${HEAD}`],
      ['#include <color_fragment>', `$&\n${COLOR}`],
      ['#include <emissivemap_fragment>', '$&\ntotalEmissiveRadiance = mix( totalEmissiveRadiance + totalGlow, uFlash, uFlashAmount );'],
      ['#include <lights_physical_pars_fragment>', `$&\n${LIGHT}`],
      // The lids shade the ball from above and at the corners.
      ['#include <aomap_fragment>', 'float lid = smoothstep( 0.62, 0.05, vEye.y ) * 0.62 + 0.38;\nlid *= 1.0 - 0.45 * smoothstep( 0.45, 0.95, abs( vEye.x ) );\nreflectedLight.directDiffuse *= lid;\nreflectedLight.indirectDiffuse *= lid;\nreflectedLight.indirectSpecular *= lid;'],
    ],
  });
  const mesh = new Mesh(eyeball(), material);
  mesh.receiveShadow = true;
  return mesh;
}
