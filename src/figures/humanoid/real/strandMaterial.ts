import {
  BufferAttribute, type Color, DataTexture, DoubleSide, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, type IUniform, Matrix4, Mesh, MeshDepthMaterial, MeshDistanceMaterial,
  MeshStandardMaterial, NearestFilter, type Object3D, type PerspectiveCamera, RGBADepthPacking, RGBAFormat, SkinnedMesh, Sphere, Vector2, Vector3,
} from 'three';
import { patchMaterial } from '@/three/patch';
import type { Fur } from './fur';
import type { Strands } from './strands';

/**
 * Draws strands as thin ribbons that always face the camera. One strand is one instance; its curve comes from two guides
 * in a texture, drawn together into a clump, curled and frayed in the vertex shader.
 *
 * Light: a hair is a glass-like cylinder with scales. It mirrors light (white shine), lets it pass (bright edge against
 * the light) and mirrors it inside (second, coloured shine), after Marschner 2003 with the short forms by Karis 2016.
 */
interface StrandUniforms {
  [name: string]: IUniform;
  uGuide: IUniform<DataTexture>;
  uPoints: IUniform<number>;
  /** From the rest pose around the head to where the chest is now, seen from the head. */
  uBody: IUniform<Matrix4>;
  /** How far the tips swing now. */
  uSway: IUniform<Vector3>;
  uBlink: IUniform<number>;
  uWidth: IUniform<number>;
  uPixel: IUniform<number>;
  uHeadAt: IUniform<Vector3>;
  /** Middle of the skull, seen from the head bone. */
  uMiddle: IUniform<Vector3>;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec3 root;
attribute vec3 follow;
attribute vec4 dye;
attribute vec3 lid;
uniform sampler2D uGuide;
uniform float uPoints;
uniform mat4 uBody;
uniform vec3 uSway;
uniform float uBlink;
uniform float uWidth;
uniform float uPixel;
uniform vec3 uHeadAt;
uniform vec3 uMiddle;
varying vec4 vDye;
varying vec3 vAlong;
varying vec3 vOut;
varying vec3 vHair;

float strandRandom( float seed ) { return fract( sin( float( gl_InstanceID ) * 12.9898 + seed * 78.233 ) * 43758.5453 ); }
vec4 guideAt( float g, float t ) {
	float at = clamp( t, 0.0, 1.0 ) * ( uPoints - 1.0 );
	int i = int( min( floor( at ), uPoints - 2.0 ) );
	float f = at - float( i );
	int row = int( g + 0.5 );
	vec4 a = texelFetch( uGuide, ivec2( max( i - 1, 0 ), row ), 0 );
	vec4 b = texelFetch( uGuide, ivec2( i, row ), 0 );
	vec4 c = texelFetch( uGuide, ivec2( i + 1, row ), 0 );
	vec4 d = texelFetch( uGuide, ivec2( min( i + 2, int( uPoints ) - 1 ), row ), 0 );
	// Catmull-Rom: smooth through every point.
	return b + 0.5 * f * ( c - a + f * ( 2.0 * a - 5.0 * b + 4.0 * c - d + f * ( 3.0 * ( b - c ) + d - a ) ) );
}
vec3 gRope = vec3( 0.0 );
vec3 strandAt( float t, vec4 set, vec4 more ) {
	float r1 = strandRandom( 1.0 );
	float r2 = strandRandom( 2.0 );
	float r3 = strandRandom( 3.0 );
	vec4 a = guideAt( follow.x, t );
	vec3 rootA = texelFetch( uGuide, ivec2( 0, int( follow.x + 0.5 ) ), 0 ).xyz;
	vec3 p = a.xyz;
	vec3 off = root - rootA;
	if ( follow.z > 0.01 ) {
		vec3 b = guideAt( follow.y, t ).xyz;
		vec3 rootB = texelFetch( uGuide, ivec2( 0, int( follow.y + 0.5 ) ), 0 ).xyz;
		p = mix( p, b, follow.z );
		off = root - mix( rootA, rootB, follow.z );
	}
	// The clump: strands start where they grow and close in on their guide.
	float loose = mix( 1.0, set.x, smoothstep( 0.0, max( set.y, 0.05 ), t ) );
	p += off * loose;
	float ramp = smoothstep( 0.0, 0.22, t );
	vec3 side = normalize( vec3( root.z - uHeadAt.z, 0.13, - ( root.x - uHeadAt.x ) ) + 0.001 );
	vec3 up = normalize( cross( side, vec3( 0.21, 1.0, 0.13 ) ) );
	// Curls turn with their clump, a little out of step.
	float phase = follow.x * 2.39996 + ( r1 - 0.5 ) * mix( 1.1, 6.2832, more.w );
	float turn = phase + set.w * 6.2832 * t;
	p += ( side * cos( turn ) + up * sin( turn ) ) * set.z * mix( ramp * ( 0.75 + 0.5 * r3 ), smoothstep( 0.0, 0.06, t ) * sqrt( r3 ) * ( 1.0 - 0.5 * smoothstep( 0.9, 1.0, t ) ), more.w );
	gRope = ( side * cos( turn ) + up * sin( turn ) ) * more.w;
	// Fraying: every strand wanders by itself, and a few fly away.
	float fly = 1.0 + 3.2 * step( 0.955, r2 );
	float w1 = t * ( 5.0 + 5.0 * r1 ) + r3 * 40.0;
	p += ( side * sin( w1 ) + up * cos( w1 * 1.31 + r2 * 9.0 ) ) * more.x * fly * ramp * ( 0.35 + t );
	// The body holds what lies on it. The rest swings with the head.
	p += uSway * more.y * ( 0.8 + 0.4 * r2 ) * t * t * more.z * ( 1.0 - 0.8 * a.w );
	p = mix( p - uHeadAt, ( uBody * vec4( p, 1.0 ) ).xyz, clamp( a.w, 0.0, 1.0 ) );
	return p + lid * uBlink;
}
`;

const VERTEX_BODY = /* glsl */ `
	int strandRow = int( follow.x + 0.5 );
	vec4 strandSet = texelFetch( uGuide, ivec2( int( uPoints ), strandRow ), 0 );
	vec4 strandMore = texelFetch( uGuide, ivec2( int( uPoints ) + 1, strandRow ), 0 );
	float strandLong = 1.0 - 0.26 * pow( strandRandom( 4.0 ), 1.6 );
	float strandT = position.y * strandLong;
	vec3 transformed = strandAt( strandT, strandSet, strandMore );
	vec3 strandNext = strandAt( min( strandT + 0.03, strandLong + 0.02 ), strandSet, strandMore );
	vec3 strandBack = strandAt( max( strandT - 0.03, 0.0 ), strandSet, strandMore );
	vec3 strandWay = normalize( strandNext - strandBack + vec3( 0.0, 1e-7, 0.0 ) );
`;

/** Ribbons turn to the camera, and never get thinner than a pixel, or they would flicker. */
const VERTEX_PROJECT = /* glsl */ `
	vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );
	vec3 strandView = normalize( ( modelViewMatrix * vec4( strandWay, 0.0 ) ).xyz );
	vec3 strandEye = projectionMatrix[ 3 ][ 3 ] > 0.5 ? vec3( 0.0, 0.0, 1.0 ) : normalize( - mvPosition.xyz );
	vec3 strandSide = normalize( cross( strandView, strandEye ) + 1e-6 );
	float strandScale = length( modelViewMatrix[ 0 ].xyz );
	float strandWide = uWidth * dye.a * strandScale * mix( 1.0, 0.25, smoothstep( 0.55, 1.0, position.y ) );
	float strandPixel = projectionMatrix[ 3 ][ 3 ] > 0.5 ? 0.0 : uPixel * - mvPosition.z;
	mvPosition.xyz += strandSide * position.x * 0.5 * max( strandWide, strandPixel );
	gl_Position = projectionMatrix * mvPosition;
	transformed += ( inverse( mat3( modelViewMatrix ) ) * strandSide ) * position.x * 0.5 * strandWide;
`;

/** Fur: every hair grows from the skin, leans over along the direction map, and joins the tuft next to it. */
const FUR_HEAD = /* glsl */ `
attribute vec3 root;
attribute vec3 grow;
attribute vec3 flow;
attribute vec4 dye;
uniform float uWidth;
uniform float uPixel;
uniform float uTuft;
varying vec4 vDye;
varying vec3 vAlong;
varying vec3 vOut;
varying vec3 vHair;
float strandRandom( float seed ) { return fract( sin( float( gl_InstanceID ) * 12.9898 + seed * 78.233 ) * 43758.5453 ); }
vec3 furAt( float t, float size ) {
	vec3 stray = vec3( strandRandom( 1.0 ), strandRandom( 2.0 ), strandRandom( 3.0 ) ) - 0.5;
	vec3 cell = ( floor( root / uTuft ) + 0.5 ) * uTuft + flow * 0.8;
	vec3 pull = cell - root;
	pull -= grow * dot( pull, grow );
	return root + grow * size * ( 0.62 * t - 0.3 * t * t ) + flow * t * ( 0.35 + 0.65 * t ) + stray * size * 0.55 * t + pull * 0.42 * t * t;
}
`;
const FUR_BODY = /* glsl */ `
	float strandT = position.y;
	float furSize = length( flow );
	vec3 transformed = furAt( strandT, furSize );
	vec3 strandWay = normalize( furAt( strandT + 0.05, furSize ) - furAt( strandT - 0.05, furSize ) + vec3( 0.0, 1e-7, 0.0 ) );
	vec3 furOut = grow;
	#ifdef USE_SKINNING
		mat4 furSkin = bindMatrixInverse * ( skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW ) * bindMatrix;
		strandWay = normalize( ( furSkin * vec4( strandWay, 0.0 ) ).xyz );
		furOut = normalize( ( furSkin * vec4( grow, 0.0 ) ).xyz );
	#endif
`;

const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vDye;
varying vec3 vAlong;
varying vec3 vOut;
varying vec3 vHair;
uniform vec3 uFlash;
uniform float uFlashAmount;
uniform float uGrey;
vec3 gAlong = vec3( 0.0, 1.0, 0.0 );
vec3 gOut = vec3( 0.0, 0.0, 1.0 );
float gInside = 1.0;
`;

const LIGHT = /* glsl */ `
float hairG( float b, float t ) { return exp( - 0.5 * t * t / ( b * b ) ) / ( 2.50662827 * b ); }
float hairF( float c ) { return 0.0465 + 0.9535 * pow( 1.0 - c, 5.0 ); }
void RE_Direct_Strand( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 T = gAlong;
	vec3 L = directLight.direction;
	vec3 V = geometryViewDir;
	vec3 color = clamp( material.diffuseColor, 0.003, 0.96 );
	float VoL = dot( V, L );
	float sL = clamp( dot( T, L ), -1.0, 1.0 );
	float sV = clamp( dot( T, V ), -1.0, 1.0 );
	float cosD = cos( 0.5 * abs( asin( sV ) - asin( sL ) ) );
	vec3 Lp = L - sL * T;
	vec3 Vp = V - sV * T;
	float cosPhi = dot( Lp, Vp ) * inversesqrt( dot( Lp, Lp ) * dot( Vp, Vp ) + 1e-4 );
	float cosHalf = sqrt( saturate( 0.5 + 0.5 * cosPhi ) );
	float bend = 1.19 / cosD + 0.36 * cosD;
	float r = material.roughness;
	float b = r * r;
	vec3 S = vec3( 0.0 );
	{
		// Mirrored on the outside.
		float sa = -0.0699;
		float ca = 0.99755;
		float shift = 2.0 * sa * ( ca * cosHalf * sqrt( 1.0 - sV * sV ) + sa * sV );
		S += hairG( b * 1.4142 * cosHalf + 0.02, sL + sV - shift ) * 0.25 * cosHalf * hairF( sqrt( saturate( 0.5 + 0.5 * VoL ) ) );
	}
	{
		// Straight through.
		float a = 1.0 / bend;
		float h = cosHalf * ( 1.0 + a * ( 0.6 - 0.8 * cosPhi ) );
		float f = hairF( cosD * sqrt( saturate( 1.0 - h * h ) ) );
		vec3 tint = pow( color, vec3( 0.5 * sqrt( max( 0.0, 1.0 - h * a * h * a ) ) / cosD ) );
		S += hairG( b * 0.5 + 0.02, sL + sV - 0.035 ) * ( 1.0 - f ) * ( 1.0 - f ) * exp( -3.65 * cosPhi - 3.98 ) * tint * gInside;
	}
	{
		// Mirrored on the inside.
		float f = hairF( cosD * 0.5 );
		S += hairG( b * 2.0, sL + sV - 0.14 ) * ( 1.0 - f ) * ( 1.0 - f ) * f * exp( 17.0 * cosPhi - 16.78 ) * pow( color, vec3( 0.8 / cosD ) );
	}
	// Light that wandered through many hairs.
	float outward = dot( gOut, L );
	vec3 fake = normalize( V - T * dot( V, T ) );
	float round = saturate( ( dot( normalize( fake + gOut ), L ) + 0.6 ) / 2.56 );
	float strand = 1.0 - abs( sL );
	S += pow( color, vec3( 0.9 ) ) * RECIPROCAL_PI * mix( round, strand, 0.33 ) * 2.1;
	// The head itself stands in the way of lights that cast no shadows.
	float facing = smoothstep( -0.55, 0.35, outward );
	reflectedLight.directDiffuse += S * directLight.color * facing * gInside * PI * 0.27;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Strand
`;

interface Flash {
  uFlash: IUniform<Color>;
  uFlashAmount: IUniform<number>;
  uGrey: IUniform<number>;
}

/** The material that shows strands and the two that draw their shadows. */
function strandMaterials(uniforms: Record<string, IUniform>, flash: Flash, fur: boolean) {
  const [vertexHead, vertexBody] = fur ? [FUR_HEAD, FUR_BODY] : [VERTEX_HEAD, VERTEX_BODY];
  const passOn = fur
    ? `vDye = vec4( dye.rgb * dye.rgb, dye.a );
	vAlong = strandView;
	vOut = normalize( normalMatrix * furOut );
	vHair = vec3( position.y, strandRandom( 5.0 ), 1.0 );`
    : `vDye = vec4( dye.rgb * dye.rgb, dye.a );
	vAlong = strandView;
	vOut = normalize( normalMatrix * ( transformed - uMiddle ) );
	if ( strandMore.w > 0.5 ) vOut = normalize( vOut * 0.35 + normalMatrix * gRope );
	vHair = vec3( position.y, strandRandom( 5.0 ), strandMore.y );`;
  const material = new MeshStandardMaterial({ roughness: fur ? 0.55 : 0.42, metalness: 0, side: DoubleSide });
  patchMaterial(material, {
    id: fur ? 'fur:v1' : 'strands:v1',
    uniforms: { ...uniforms, uFlash: flash.uFlash, uFlashAmount: flash.uFlashAmount, uGrey: flash.uGrey },
    vertex: [
      ['#include <common>', `$&\n${vertexHead}`],
      ['#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 0.0, 1.0 );'],
      ['#include <begin_vertex>', vertexBody],
      [
        '#include <project_vertex>',
        `${VERTEX_PROJECT}\n\t${passOn}`,
      ],
    ],
    fragment: [
      ['#include <common>', `$&\n${FRAGMENT_HEAD}`],
      [
        '#include <map_fragment>',
        `$&
	gAlong = normalize( vAlong );
	gOut = normalize( vOut );
	// Little light reaches the roots, and strands that lie deep in a lock.
	gInside = mix( 0.42, 1.0, smoothstep( 0.0, 0.5, vHair.x ) ) * mix( 0.6, 1.0, vHair.y );
	diffuseColor.rgb = vDye.rgb;
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), uGrey );`,
      ],
      ['#include <normal_fragment_begin>', `vec3 normal = normalize( normalize( normalize( vViewPosition ) - gAlong * dot( normalize( vViewPosition ), gAlong ) ) + 1.4 * gOut );\nvec3 nonPerturbedNormal = normal;`],
      ['#include <lights_physical_pars_fragment>', `$&\n${LIGHT}`],
      ['#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= gInside * 0.85;\nreflectedLight.indirectSpecular *= gInside * 0.4;`],
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance = mix( totalEmissiveRadiance, uFlash, uFlashAmount );'],
    ],
  });
  // Shadows need the same curves.
  const casts = <M extends MeshDepthMaterial | MeshDistanceMaterial>(m: M) =>
    patchMaterial(m, {
      id: fur ? 'fur-shadow:v1' : 'strand-shadow:v1',
      uniforms,
      vertex: [
        ['#include <common>', `$&\n${vertexHead}`],
        ['#include <begin_vertex>', vertexBody],
        ['#include <project_vertex>', VERTEX_PROJECT.replace('uWidth *', 'uWidth * 2.2 *')],
      ],
    });
  const depth = casts(new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }));
  const distance = casts(new MeshDistanceMaterial({ side: DoubleSide }));

  return { material, depth, distance };
}

const ribbons = new Map<number, { position: BufferAttribute; index: BufferAttribute }>();
/** A strip of the given number of pieces: x is the side, y runs from root to tip. */
function ribbon(pieces: number) {
  let made = ribbons.get(pieces);
  if (made) return made;
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= pieces; i++) {
    position.push(-1, i / pieces, 0, 1, i / pieces, 0);
    if (i < pieces) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  made = { position: new BufferAttribute(Float32Array.from(position), 3), index: new BufferAttribute(Uint16Array.from(index), 1) };
  ribbons.set(pieces, made);
  return made;
}

interface Shared {
  geometry: InstancedBufferGeometry;
  guide: DataTexture;
}
// Figures that look the same share one set of strands on the graphics card.
const shared = new WeakMap<Strands, Shared>();

function share(s: Strands): Shared {
  let made = shared.get(s);
  if (made) return made;
  const geometry = new InstancedBufferGeometry();
  const strip = ribbon(s.points > 10 ? 14 : 6);
  geometry.setAttribute('position', strip.position);
  geometry.setIndex(strip.index);
  geometry.setAttribute('root', new InstancedBufferAttribute(s.root, 3));
  geometry.setAttribute('follow', new InstancedBufferAttribute(s.follow, 3));
  geometry.setAttribute('dye', new InstancedBufferAttribute(s.tint, 4, true));
  geometry.setAttribute('lid', new InstancedBufferAttribute(s.blink, 3));
  geometry.instanceCount = s.strands;
  const guide = new DataTexture(s.guide, s.points + 2, s.guides, RGBAFormat, FloatType);
  guide.minFilter = guide.magFilter = NearestFilter;
  guide.needsUpdate = true;
  made = { geometry, guide };
  shared.set(s, made);
  return made;
}
/** Frees the graphics memory of strands that nobody shows any more. */
export function dropStrands(s: Strands | undefined) {
  const made = s && shared.get(s);
  if (!made) return;
  made.geometry.dispose();
  made.guide.dispose();
  shared.delete(s);
}

/** From far away a part of the strands is enough, each a little wider. `full` is how many pixels tall it is with all of them. */
function fewer(mesh: Mesh<InstancedBufferGeometry>, uniforms: { uWidth: IUniform<number>; uPixel: IUniform<number> }, width: number, strands: number, tall: number, full: number): Mesh['onBeforeRender'] {
  const size = new Vector2();
  const at = new Vector3();
  return (renderer, _scene, camera) => {
    const target = renderer.getRenderTarget();
    const height = target ? target.height : renderer.getDrawingBufferSize(size).y;
    const lens = (camera as PerspectiveCamera).projectionMatrix.elements[5]!;
    uniforms.uPixel.value = (0.75 * 2) / (lens * height);
    at.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const pixels = (tall * mesh.matrixWorld.getMaxScaleOnAxis() * lens * height) / (2 * Math.max(0.01, -at.z));
    const share = Math.min(1, Math.max(0.12, pixels / full));
    mesh.geometry.instanceCount = Math.ceil(strands * share);
    uniforms.uWidth.value = width / Math.sqrt(share);
  };
}

export interface Hair {
  mesh: Mesh<InstancedBufferGeometry, MeshStandardMaterial>;
  blink: IUniform<number>;
  /** Lets the hair follow the chest and swing. Call it after the bones have moved. */
  follow(head: Object3D, chest: Object3D, delta: number): void;
  dispose(): void;
}

export function makeHair(
  s: Strands,
  headAt: readonly [number, number, number],
  chestAt: readonly [number, number, number],
  flash: Flash,
): Hair {
  const { geometry, guide } = share(s);
  const fine = s.points > 10;
  const uniforms: StrandUniforms = {
    uGuide: { value: guide },
    uPoints: { value: s.points },
    uBody: { value: new Matrix4().makeTranslation(-headAt[0], -headAt[1], -headAt[2]) },
    uSway: { value: new Vector3() },
    uBlink: { value: 0 },
    uWidth: { value: s.unit * (fine ? 0.0088 : 0.036) },
    uPixel: { value: 0 },
    uHeadAt: { value: new Vector3(...headAt) },
    uMiddle: { value: new Vector3(0, 0.55 * s.unit, 0) },
  };
  const { material, depth, distance } = strandMaterials(uniforms, flash, false);

  const mesh = new Mesh(geometry, material);
  mesh.customDepthMaterial = depth;
  mesh.customDistanceMaterial = distance;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  const wide = uniforms.uWidth.value;
  mesh.onBeforeRender = fewer(mesh, uniforms, wide, s.strands, 2.4 * s.unit, fine ? 420 : 90);
  const at = new Vector3();

  const inverse = new Matrix4();
  const back = new Matrix4().makeTranslation(-chestAt[0], -chestAt[1], -chestAt[2]);
  const before = new Vector3();
  const now = new Vector3();
  const speed = new Vector3();
  const pull = new Vector3();
  const rest = new Vector3();
  let started = false;
  const { uBody, uSway } = uniforms;
  return {
    mesh,
    blink: uniforms.uBlink,
    follow(head, chest, delta) {
      head.updateWorldMatrix(true, false);
      chest.updateWorldMatrix(true, false);
      inverse.copy(head.matrixWorld).invert();
      uBody.value.multiplyMatrices(inverse, chest.matrixWorld).multiply(back);
      // A spring: the tips stay behind, overshoot and come to rest. Gravity keeps pulling down when the head tilts.
      now.set(0, -2 * s.unit, 0).applyMatrix4(head.matrixWorld);
      const scale = head.matrixWorld.getMaxScaleOnAxis() || 1;
      if (!started || delta <= 0 || delta > 0.25) {
        before.copy(now);
        speed.set(0, 0, 0);
        started = true;
      }
      rest.set(0, -1, 0).transformDirection(inverse).add(at.set(0, 1, 0)).multiplyScalar(0.55);
      if (delta <= 0 || delta > 0.25) uSway.value.copy(rest);
      else {
        pull.copy(before).sub(now).transformDirection(inverse).multiplyScalar(before.distanceTo(now) / (scale * s.unit) / delta);
        const steps = Math.ceil(delta / 0.012);
        const h = delta / steps;
        for (let i = 0; i < steps; i++) {
          speed.addScaledVector(rest, 70 * h).addScaledVector(uSway.value, -70 * h).addScaledVector(pull, 1.6 * h).multiplyScalar(Math.exp(-5.5 * h));
          uSway.value.addScaledVector(speed, h);
        }
        uSway.value.clampLength(0, 0.8);
      }
      before.copy(now);
    },
    dispose() {
      material.dispose();
      depth.dispose();
      distance.dispose();
    },
  };
}

const pelts = new WeakMap<Fur, InstancedBufferGeometry>();
function furGeometry(fur: Fur): InstancedBufferGeometry {
  let geometry = pelts.get(fur);
  if (geometry) return geometry;
  geometry = new InstancedBufferGeometry();
  const strip = ribbon(fur.fine ? 4 : 2);
  geometry.setAttribute('position', strip.position);
  geometry.setIndex(strip.index);
  geometry.setAttribute('root', new InstancedBufferAttribute(fur.root, 3));
  geometry.setAttribute('grow', new InstancedBufferAttribute(fur.normal, 3));
  geometry.setAttribute('flow', new InstancedBufferAttribute(fur.flow, 3));
  geometry.setAttribute('dye', new InstancedBufferAttribute(fur.tint, 4, true));
  geometry.setAttribute('skinIndex', new InstancedBufferAttribute(fur.skinIndex, 4));
  geometry.setAttribute('skinWeight', new InstancedBufferAttribute(fur.skinWeight, 4));
  geometry.instanceCount = fur.strands;
  geometry.boundingSphere = new Sphere(new Vector3(), 1e4);
  pelts.set(fur, geometry);
  return geometry;
}
export function dropFur(fur: Fur | undefined) {
  if (!fur) return;
  pelts.get(fur)?.dispose();
  pelts.delete(fur);
}

/** Fur on a figure. It shares the bones of the body. */
export function makeFur(fur: Fur, body: SkinnedMesh, flash: Flash): { mesh: SkinnedMesh; dispose(): void } {
  const geometry = furGeometry(fur);
  const width = fur.unit * (fur.fine ? 0.0011 : 0.0055);
  const uniforms = { uWidth: { value: width }, uPixel: { value: 0 }, uTuft: { value: fur.unit * (fur.fine ? 0.011 : 0.03) } };
  const { material, depth, distance } = strandMaterials(uniforms, flash, true);
  const mesh = new SkinnedMesh(geometry, material);
  mesh.bind(body.skeleton, body.bindMatrix);
  mesh.customDepthMaterial = depth;
  mesh.customDistanceMaterial = distance;
  mesh.frustumCulled = false;
  mesh.castShadow = fur.fine;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  mesh.onBeforeRender = fewer(mesh, uniforms, width, fur.strands, 2.6 * fur.unit, fur.fine ? 900 : 260);
  return {
    mesh,
    dispose() {
      material.dispose();
      depth.dispose();
      distance.dispose();
    },
  };
}
