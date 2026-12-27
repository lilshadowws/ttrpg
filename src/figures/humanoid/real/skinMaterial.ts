import type { Color, Texture, Vector2 } from 'three';
import { patchMaterial } from '@/three/patch';
import type { FigureMaterial } from '../../sculpt';

/**
 * Real skin on top of the shared figure material. Everything is laid out on the neutral body (`canon`, in decimetres),
 * so pores, blushes and wrinkles sit in the right place on every face, whatever its shape.
 *
 * - Light goes into skin and comes out next to where it went in, red the furthest. The shading wraps around curved
 *   parts per colour (after Penner's pre-integrated skin), and thin parts such as ears let light through.
 * - Two layers of shine: the skin itself and a thin film of oil, stronger on forehead and nose.
 * - Fine relief: pores, the net of tiny creases, and lines of age.
 * - Muscles: `uMuscle` lifts the surface where a muscle shortens, `uShake` lets the mass swing after a stop.
 */
export interface SkinUniforms {
  uBlink: { value: number };
  /** For 24 muscles: how far each rises now, in board units. */
  uMuscle: { value: Float32Array };
  /** For 24 muscles: how far each swings, x, y, z in board units. */
  uShake: { value: Float32Array };
  uFace: { value: Texture | null };
  uFaceFine: { value: Texture | null };
  uHasFace: { value: number };
  uAge: { value: number };
  /** Board units per decimetre of the neutral body. */
  uCanon: { value: number };
  /** Hair colour, and how much of it shows as roots on scalp and beard. */
  uRoots: { value: Color };
  uScalp: { value: number };
  uShadow: { value: number };
  /** Underwear: its colour, and whether it is worn on the chest (x) and the hips (y). */
  uUnder: { value: Color };
  uWear: { value: Vector2 };
}

const VERTEX_HEAD = /* glsl */ `
attribute vec3 canon;
attribute vec4 muscle;
attribute vec3 blink;
uniform float uBlink;
uniform float uMuscle[ 24 ];
uniform vec3 uShake[ 24 ];
varying vec3 vCanon;
varying float vTight;
`;
const VERTEX_BODY = /* glsl */ `
vCanon = canon;
vTight = 0.0;
{
	int first = int( muscle.x + 0.5 );
	int second = int( muscle.z + 0.5 );
	float w1 = muscle.y / 255.0;
	float w2 = muscle.w / 255.0;
	float rise = uMuscle[ first ] * w1 + uMuscle[ second ] * w2;
	vTight = rise;
	transformed += objectNormal * rise + uShake[ first ] * w1 + uShake[ second ] * w2 + blink * uBlink;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vCanon;
varying float vTight;
uniform sampler2D uFace;
uniform sampler2D uFaceFine;
uniform float uHasFace;
uniform float uAge;
uniform float uCanon;
uniform vec3 uRoots;
uniform float uScalp;
uniform float uShadow;
uniform vec3 uUnder;
uniform vec2 uWear;
float gSkin = 0.0;
float gThin = 0.0;
float gOil = 0.0;
float gCurve = 0.0;
float gUnder = 0.0;
vec3 gFlat = vec3( 0.0, 0.0, 1.0 );

float near( vec3 a, vec3 b, float r ) { vec3 d = ( a - b ) / r; return exp( - dot( d, d ) ); }
vec3 sided( vec3 c ) { return vec3( abs( c.x ), c.yz ); }
// How deep inside the underwear, in decimetres. The mesh has the same lines, see skin.ts.
float underwear( vec3 c ) {
	float ax = abs( c.x );
	float d = -1.0;
	if ( uWear.y > 0.5 ) d = max( d, min( min( 2.6 - ax, 1.15 - 0.1 * cos( c.x * 2.0 ) - c.y ), c.y + 0.95 + ax * 0.1 ) );
	if ( uWear.x > 0.5 ) {
		d = max( d, min( min( 1.75 - ax, c.y - 3.35 ), 4.75 - 0.35 * smoothstep( 0.1, -0.1, c.z ) + ax * 0.12 - c.y ) );
		d = max( d, min( min( 0.17 - abs( ax - 0.98 ), c.y - 4.5 ), 6.0 - c.y ) );
	}
	return d;
}
float scalpMask( vec3 c ) {
	vec3 s = sided( c );
	// The hairline: over the forehead, around the temples, in front of and behind the ears, down to the neck.
	float line = 7.93 - 0.26 * smoothstep( 0.34, 0.62, s.x ) - 1.0 * smoothstep( 1.02, 0.72, s.z ) * smoothstep( 0.5, 0.66, s.x );
	line = mix( line, 6.72, smoothstep( 0.42, 0.16, s.z ) );
	float n = texture( uDetail, c * 1.7 ).r - 0.5;
	float ear = smoothstep( 0.2, 0.3, length( ( s.yz - vec2( 7.12, 0.5 ) ) * vec2( 0.75, 1.0 ) ) );
	return smoothstep( -0.05, 0.07, c.y - line + n * 0.12 ) * ear * step( 6.3, c.y );
}
float beardMask( vec3 c ) {
	vec3 s = sided( c );
	float cheek = 6.86 - 0.12 * smoothstep( 0.5, 0.25, s.x ) + 0.3 * smoothstep( 0.55, 0.72, s.x );
	float lip = smoothstep( 6.68, 6.72, c.y ) * smoothstep( 6.86 - s.x * 0.2, 6.81 - s.x * 0.2, c.y ) * smoothstep( 1.2, 1.3, c.z ) * step( s.x, 0.34 );
	float up = max( lip, smoothstep( 0.04, -0.06, c.y - cheek ) );
	float down = smoothstep( 6.02, 6.2, c.y );
	float lips = smoothstep( 1.0, 1.35, length( vec2( s.x / 0.25, ( c.y - 6.6 ) / 0.11 ) ) );
	return up * down * lips * smoothstep( 0.55, 0.75, c.z + 0.2 * step( 0.55, s.x ) );
}

vec3 skinTone( vec3 base, vec3 c ) {
	vec3 s = sided( c );
	float light = smoothstep( 0.015, 0.3, dot( base, vec3( 0.3, 0.59, 0.11 ) ) );
	float a = texture( uDetail, c * 0.31 ).r;
	float b = texture( uDetail, c * 0.87 + 0.3 ).r;
	float d = texture( uDetail, c * 3.1 ).r;
	float ear = smoothstep( 0.7, 0.8, s.x ) * step( 6.75, c.y ) * smoothstep( 0.8, 0.6, c.z );
	float red = 0.62 * near( s, vec3( 0.4, 6.98, 1.2 ), 0.24 ) + 0.75 * near( s, vec3( 0.0, 6.93, 1.66 ), 0.15 ) + 0.5 * near( s, vec3( 0.0, 6.32, 1.5 ), 0.14 )
		+ 0.75 * ear + 0.4 * near( s, vec3( 0.33, 7.37, 1.4 ), 0.12 );
	// Knees, elbows, knuckles, heels.
	red += 0.45 * near( s, vec3( 1.55, -3.75, 0.95 ), 0.55 ) + 0.5 * near( s, vec3( 3.15, 3.5, -0.3 ), 0.4 ) + 0.4 * smoothstep( 4.35, 4.6, s.x );
	red = red * ( 0.6 + 0.8 * b );
	base *= mix( vec3( 1.0 ), vec3( 1.1, 0.8, 0.77 ), saturate( red ) * mix( 0.35, 1.0, light ) );
	base *= mix( vec3( 1.0 ), vec3( 0.86, 0.8, 0.86 ), 0.65 * near( s, vec3( 0.3, 7.14, 1.42 ), 0.11 ) );
	base *= 0.86 + 0.28 * a;
	base *= mix( vec3( 1.045, 0.985, 0.95 ), vec3( 0.955, 1.01, 1.03 ), smoothstep( 0.3, 0.7, b ) );
	base *= 0.95 + 0.1 * d;
	// Small moles and, with the years, spots.
	vec4 spot = texture( uDetail, c * 0.62 + 0.17 );
	float mole = smoothstep( 0.86, 0.93, spot.g ) * step( 0.9 - 0.25 * uAge, spot.b );
	base *= mix( vec3( 1.0 ), vec3( 0.55, 0.42, 0.36 ), mole * ( 0.55 + 0.3 * uAge ) );
	// Palms and soles have little colour of their own.
	return base;
}

float skinRelief( vec3 c ) {
	float face = smoothstep( 6.1, 6.4, c.y );
	vec3 s = sided( c );
	vec4 net = texture( uDetail, c * mix( 3.4, 6.2, face ) );
	vec4 tiny = texture( uDetail, c * mix( 8.0, 12.5, face ) );
	float tzone = near( s, vec3( 0.12, 6.98, 1.55 ), 0.3 ) + 0.5 * near( s, vec3( 0.0, 7.7, 1.5 ), 0.4 );
	float h = 0.0016 * smoothstep( 0.0, 0.3, net.a ) + 0.0012 * smoothstep( 0.0, 0.35, tiny.a ) - ( 0.0014 + 0.0026 * tzone ) * smoothstep( 0.62, 0.95, tiny.g ) * face;
	h += 0.004 * texture( uDetail, c * 1.9 ).r;
	if ( c.y > 6.0 && c.z > 0.5 ) {
		float n = texture( uDetail, c * 0.8 ).r - 0.5;
		float brow = smoothstep( 7.56, 7.68, c.y ) * smoothstep( 8.0, 7.85, c.y ) * smoothstep( 0.6, 0.35, s.x );
		h -= ( 0.0016 + 0.02 * uAge ) * brow * pow( abs( sin( ( c.y + n * 0.05 ) * 31.0 ) ), 14.0 );
		vec2 q = ( s.xy - vec2( 0.44, 7.27 ) );
		float feet = smoothstep( 0.02, 0.07, q.x ) * smoothstep( 0.24, 0.1, length( q ) );
		h -= ( 0.001 + 0.013 * uAge ) * feet * pow( abs( sin( atan( q.y, q.x + 0.1 ) * 9.0 + n * 3.0 ) ), 8.0 );
		float under = near( s, vec3( 0.32, 7.15, 1.42 ), 0.1 );
		h -= ( 0.0015 + 0.007 * uAge ) * under * pow( abs( sin( ( c.y - s.x * 0.2 + n * 0.05 ) * 60.0 ) ), 6.0 );
	}
	return h;
}

vec4 faceLayer( sampler2D map, vec3 c ) {
	float front = smoothstep( 0.35, 0.75, c.z ) * step( 6.15, c.y );
	return texture( map, vec2( c.x * 0.5 + 0.5, ( c.y - 7.15 ) * 0.5 + 0.5 ) ) * front * uHasFace;
}
`;

const FRAGMENT_TONE = /* glsl */ `
if ( vTex == 15 ) {
	gSkin = 1.0;
	vec3 s = sided( vCanon );
	diffuseColor.rgb = 0.8 * skinTone( diffuseColor.rgb, vCanon );
	float fine = texture( uDetail, vCanon * 14.0 ).r;
	float roots = scalpMask( vCanon ) * uScalp;
	diffuseColor.rgb = mix( diffuseColor.rgb, uRoots * ( 0.5 + 0.6 * fine ), roots * ( 0.86 + 0.14 * fine ) );
	diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb, uRoots, 0.55 ) * vec3( 0.86, 0.9, 0.95 ), beardMask( vCanon ) * uShadow * ( 0.35 + 0.65 * smoothstep( 0.35, 0.7, fine ) ) );
	vec4 paint = faceLayer( uFace, vCanon );
	diffuseColor.rgb = mix( diffuseColor.rgb, paint.rgb / max( paint.a, 0.001 ), paint.a );
	vec4 extra = faceLayer( uFaceFine, vCanon );
	float inside = underwear( vCanon );
	float edge = max( fwidth( inside ), 0.004 );
	gUnder = smoothstep( - edge, edge, inside );
	if ( gUnder > 0.0 ) {
		vec2 q = vec2( abs( normalize( vRestNormal ).x ) > 0.7 ? vCanon.z : vCanon.x, vCanon.y ) * 34.0;
		float rib = 1.0 - smoothstep( 0.3, 0.9, fwidth( q.x ) );
		float hem = smoothstep( 0.1, 0.085, inside );
		vec3 worn = uUnder * ( 0.82 + 0.3 * texture( uDetail, vCanon * 0.7 ).r ) * mix( 1.0, 0.8 + 0.3 * abs( sin( q.x * 3.14 ) ), rib * ( 1.0 - hem ) );
		worn *= 1.0 - 0.35 * smoothstep( 0.02, 0.0, abs( inside - 0.092 ) );
		diffuseColor.rgb = mix( diffuseColor.rgb, worn, gUnder );
		if ( gUnder > 0.5 ) gSkin = 0.0;
	}
	// Skin just outside a hem lies in its shadow.
	diffuseColor.rgb *= 1.0 - 0.3 * ( 1.0 - gUnder ) * smoothstep( -0.12, 0.0, inside );
	gOil = saturate( 0.55 * near( s, vec3( 0.0, 7.75, 1.5 ), 0.34 ) + 0.8 * near( s, vec3( 0.0, 7.0, 1.6 ), 0.22 ) + 0.4 * near( s, vec3( 0.38, 7.05, 1.3 ), 0.2 ) + 1.3 * extra.r );
	gThin = saturate( smoothstep( 0.72, 0.8, s.x ) * step( 6.75, vCanon.y ) * smoothstep( 0.8, 0.6, vCanon.z ) + 0.35 * near( s, vec3( 0.12, 6.9, 1.6 ), 0.1 ) + 0.4 * smoothstep( 4.55, 4.8, s.x ) );
}
`;

const FRAGMENT_NORMAL = /* glsl */ `
gFlat = normal;
if ( vTex == 15 ) {
	vec3 cx = dFdx( vCanon );
	vec3 cy = dFdy( vCanon );
	vec3 px = dFdx( - vViewPosition );
	vec3 py = dFdy( - vViewPosition );
	float h0 = skinRelief( vCanon ) + 0.02 * faceLayer( uFaceFine, vCanon ).g;
	float hx = skinRelief( vCanon + cx ) + 0.02 * faceLayer( uFaceFine, vCanon + cx ).g - h0;
	float hy = skinRelief( vCanon + cy ) + 0.02 * faceLayer( uFaceFine, vCanon + cy ).g - h0;
	vec3 r1 = cross( py, normal );
	vec3 r2 = cross( normal, px );
	float det = dot( px, r1 ) * faceDirection;
	vec3 grad = sign( det ) * ( hx * r1 + hy * r2 ) * uCanon * uDetailAmount;
	normal = normalize( abs( det ) * normal - grad );
	// How strongly the surface bends here: noses and fingers let more light through than a back.
	gCurve = clamp( length( fwidth( gFlat ) ) / max( length( fwidth( vViewPosition ) ), 1e-6 ) * 0.045, 0.12, 1.0 );
}
`;

const FRAGMENT_LIGHT = /* glsl */ `
void RE_Direct_Figure( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	if ( gSkin < 0.5 ) {
		RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		return;
	}
	float sharp = dot( geometryNormal, directLight.direction );
	float soft = dot( gFlat, directLight.direction );
	// Red light spreads the most, so it hardly sees the pores and reaches furthest around the edge of the light.
	vec3 nl = mix( vec3( sharp ), vec3( soft ), vec3( 0.85, 0.5, 0.3 ) );
	vec3 wrap = vec3( 0.42, 0.15, 0.08 ) * gCurve;
	vec3 lit = saturate( ( nl + wrap ) / ( 1.0 + wrap ) );
	lit = mix( lit, lit * lit * ( 3.0 - 2.0 * lit ), 0.35 );
	reflectedLight.directDiffuse += lit * directLight.color * BRDF_Lambert( material.diffuseContribution );
	float through = saturate( - soft * 0.7 + 0.3 ) * gThin;
	reflectedLight.directDiffuse += through * directLight.color * vec3( 0.9, 0.2, 0.1 ) * ( 0.25 + material.diffuseContribution ) * RECIPROCAL_PI;

	PhysicalMaterial film = material;
	film.roughness = max( material.roughness * 0.55, 0.16 );
	vec3 shine = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ) * 0.8 + BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, film ) * ( 0.12 + 0.55 * gOil );
	reflectedLight.directSpecular += saturate( sharp ) * directLight.color * shine;
	// Tiny hairs catch the light at the outline.
	float edge = pow( 1.0 - saturate( dot( gFlat, geometryViewDir ) ), 4.0 );
	reflectedLight.directDiffuse += edge * saturate( soft + 0.3 ) * directLight.color * material.diffuseContribution * 0.14;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Figure
`;

export function addSkin(material: FigureMaterial, uniforms: SkinUniforms): FigureMaterial {
  return patchMaterial(material, {
    id: 'skin:v1',
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertex: [
      ['#include <common>', `$&\n${VERTEX_HEAD}`],
      ['#include <begin_vertex>', `$&\n${VERTEX_BODY}`],
    ],
    fragment: [
      ['// x: height for the bumps', `${FRAGMENT_HEAD}\n$&`],
      ['vec4 figureDetail( vec3 p, vec3 n ) {', '$&\n\tif ( vTex == 15 ) return vec4( 0.0, 1.0, 0.0, 0.0 );'],
      ['float roughnessFactor =', `${FRAGMENT_TONE}\nfloat roughnessFactor =`],
      ['totalEmissiveRadiance += vTint.rgb', `${FRAGMENT_NORMAL}\n$&`],
      ['#include <lights_physical_pars_fragment>', `$&\n${FRAGMENT_LIGHT}`],
    ],
  });
}
