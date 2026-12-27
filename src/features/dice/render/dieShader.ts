/**
 * THE MATERIAL OF A DIE, on the graphics card.
 * The code runs inside three's physical material, so dice take light, shadows and reflections like everything else.
 *
 *  - The colour comes from a block of noise that the die is cut out of (diePattern).
 *  - Clear dice are looked through: the line of sight bends at the surface, walks through the colour inside, bounces off
 *    the far faces and leaves into the surroundings. The numbers on the far side show through (dieInside).
 *  - Numbers are carved: their edges tilt the surface, and the ink lies at the bottom.
 */
import type { PatternId } from '../design/types';

export const VERTEX_HEAD = /* glsl */ `
attribute vec2 aLocal;
attribute float aCell;
attribute vec2 aRim;
attribute float iSeed;
attribute vec4 iState;
varying vec3 vObj;
varying vec3 vObjNormal;
varying vec4 vFace;
flat varying vec4 vEye;
flat varying vec3 vAxisX;
flat varying vec3 vAxisY;
flat varying vec4 vState;
varying float vAlong;
`;

export const VERTEX_BODY = /* glsl */ `
{
  mat4 dieM = modelMatrix;
  #ifdef USE_INSTANCING
    dieM = dieM * instanceMatrix;
  #endif
  mat3 dieR = mat3( dieM );
  float dieS2 = dot( dieR[ 0 ], dieR[ 0 ] );
  vObj = position;
  vObjNormal = normal;
  vFace = vec4( aLocal, aCell, aRim.x );
  vAlong = aRim.y;
  /* Where the camera is, in the die's own frame. */
  vEye = vec4( ( transpose( dieR ) * ( cameraPosition - dieM[ 3 ].xyz ) ) / dieS2, iSeed );
  vAxisX = dieR[ 0 ] / sqrt( dieS2 );
  vAxisY = dieR[ 1 ] / sqrt( dieS2 );
  vState = iState;
}
`;

const HEAD = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjNormal;
varying vec4 vFace;
flat varying vec4 vEye;
flat varying vec3 vAxisX;
flat varying vec3 vAxisY;
flat varying vec4 vState;
varying float vAlong;

uniform highp sampler3D uNoise;
uniform sampler2D uPrint;
uniform sampler2D uPicture;
uniform vec4 uGrid;       /* columns, rows, spread, has a picture */
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uInk;
uniform vec3 uOutline;
uniform vec3 uFrame;
uniform vec3 uTrim;
uniform vec4 uLook;       /* pattern size, clarity, polish, glow */
uniform vec4 uMark;       /* depth of the ink, outline width, trim width, bend of light */
uniform vec4 uPlanes[ 32 ];
uniform vec4 uWindow[ 32 ];
uniform vec4 uWindowUp[ 32 ];
uniform int uPlaneCount;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uGround;
uniform float uDieTime;

#define DIE_SIZE uLook.x
#define DIE_CLARITY uLook.y
#define DIE_POLISH uLook.z
#define DIE_GLOW uLook.w

vec4 dieN( vec3 p ) { return textureLod( uNoise, p, 0.0 ); }
float dieSat( float x ) { return clamp( x, 0.0, 1.0 ); }
vec3 dieHash( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yxz + 33.33 );
  return fract( ( p.xxy + p.yxx ) * p.zyx );
}
vec3 dieToWorld( vec3 d ) { return vAxisX * d.x + vAxisY * d.y + cross( vAxisX, vAxisY ) * d.z; }
vec3 dieToObject( vec3 w ) { return vec3( dot( w, vAxisX ), dot( w, vAxisY ), dot( w, cross( vAxisX, vAxisY ) ) ); }
vec3 dieSeed() { return vec3( 0.37, 0.71, 0.13 ) * vEye.w; }

struct DiePaint {
  vec3 color;
  float accent;   /* how much of the third colour, which can glow */
  float density;  /* how cloudy it is, for clear dice */
  float height;   /* relief of the surface */
  float rough;    /* added to the roughness */
};
`;

/**
 * Colour at a place in the die. `p` is the place, `v` the direction of sight in the die's frame.
 * Every pattern reads the noise at most four times.
 */
const PATTERNS: Record<PatternId, string> = {
  solid: /* glsl */ `
    vec4 n = dieN( q * 0.5 );
    r.color = uC0 * ( 0.93 + 0.14 * n.r );
    r.density = 0.2 + 0.25 * n.r;
  `,
  swirl: /* glsl */ `
    vec3 w = dieN( q * mix( 0.42, 0.16, DIE_SIZE ) ).rgb - 0.5;
    vec3 w2 = dieN( q * mix( 0.9, 0.4, DIE_SIZE ) + w * 0.6 ).rgb - 0.5;
    float t = sin( ( p.y * 0.9 + p.x * 0.5 + w.x * 3.4 + w2.y * 1.1 ) * mix( 8.0, 3.0, DIE_SIZE ) );
    float k = smoothstep( -0.25, 0.25, t );
    r.color = mix( uC0, uC1, k );
    r.accent = smoothstep( 0.24, 0.0, abs( t - 0.05 ) ) * smoothstep( 0.35, 0.75, w2.x + 0.5 );
    r.color = mix( r.color, uC2, r.accent * 0.85 );
    r.density = mix( 0.12, 1.0, k ) + r.accent;
    r.rough = r.accent * -0.1;
  `,
  marble: /* glsl */ `
    float s = mix( 0.75, 0.24, DIE_SIZE );
    vec4 a = dieN( q * s * 0.7 );
    vec4 b = dieN( q * s + ( a.rgb - 0.5 ) * 0.55 );
    vec4 c = dieN( q * s * 2.6 + a.gbr * 0.4 );
    float vein = smoothstep( 0.68, 0.99, b.g );
    float fine = smoothstep( 0.78, 1.0, c.g ) * 0.55;
    r.color = mix( uC0, uC1, smoothstep( 0.25, 0.95, b.r ) * 0.6 + fine * 0.4 );
    r.accent = max( vein * vein, fine * vein );
    r.color = mix( r.color, uC2, dieSat( vein * 0.95 ) );
    r.density = 0.35 + 0.8 * vein + 0.4 * b.r;
    r.height = - vein * 0.15;
  `,
  nebula: /* glsl */ `
    float s = mix( 0.6, 0.2, DIE_SIZE );
    vec4 a = dieN( q * s );
    vec4 b = dieN( q * s * 1.7 + ( a.rgb - 0.5 ) * 0.7 );
    float cloud = smoothstep( 0.38, 0.85, b.r );
    float other = smoothstep( 0.45, 0.95, a.g * 0.6 + b.b * 0.5 );
    r.color = mix( uC0, uC1, cloud );
    r.color = mix( r.color, uC2, other * cloud * 0.75 );
    vec3 g = q * 9.0;
    vec3 h = dieHash( floor( g ) );
    float star = smoothstep( 0.16 * h.x + 0.03, 0.0, length( fract( g ) - 0.25 - h.yzx * 0.5 ) ) * step( 0.62, h.z );
    r.color += star * ( 0.6 + uC2 ) * 1.4;
    r.accent = star + other * cloud * 0.35;
    r.density = 0.06 + cloud * 0.95 + star * 2.0;
  `,
  glitter: /* glsl */ `
    vec4 n = dieN( q * 0.45 );
    r.color = mix( uC0, uC1, smoothstep( 0.3, 0.9, n.r ) * 0.75 );
    float flakes = 0.0;
    for ( int i = 0; i < 2; i ++ ) {
      vec3 g = q * mix( 22.0, 9.0, DIE_SIZE ) * ( i == 0 ? 1.0 : 1.7 ) + float( i ) * 7.7;
      vec3 id = floor( g );
      vec3 h = dieHash( id );
      vec3 o = fract( g ) - 0.5 - ( h - 0.5 ) * 0.45;
      vec3 fn = normalize( h.yzx - 0.5 + 1e-3 );
      float flat_ = abs( dot( o, fn ) );
      float disc = length( o - fn * dot( o, fn ) );
      float inside = step( disc, 0.16 + 0.2 * h.x ) * step( flat_, 0.2 ) * step( 0.55, fract( h.x * 7.3 + h.z ) );
      float flash = pow( abs( dot( fn, dieHalf ) ), 18.0 );
      flakes += inside * ( 0.35 + flash * 6.0 );
    }
    r.accent = min( flakes, 5.0 );
    r.color = mix( r.color, uC2, dieSat( flakes ) ) * ( 1.0 + max( 0.0, flakes - 1.0 ) );
    r.density = 0.22 + min( flakes, 1.0 ) * 5.0;
    r.rough = -0.1 * dieSat( flakes );
  `,
  smoke: /* glsl */ `
    float s = mix( 0.5, 0.16, DIE_SIZE );
    vec4 a = dieN( q * s * vec3( 1.0, 0.7, 1.0 ) );
    vec4 b = dieN( q * s * 1.9 + ( a.gbr - 0.5 ) * 0.8 );
    float wisp = smoothstep( 0.42, 0.95, b.r * 0.55 + a.g * 0.5 );
    r.color = mix( uC0, uC1, wisp );
    r.accent = smoothstep( 0.82, 1.0, b.g ) * wisp;
    r.color = mix( r.color, uC2, r.accent * 0.7 );
    r.density = 0.03 + wisp * wisp * 1.6;
  `,
  layers: /* glsl */ `
    vec4 a = dieN( q * 0.3 );
    float y = ( p.y + ( a.r - 0.5 ) * 0.22 ) * mix( 2.6, 0.95, DIE_SIZE ) + vEye.w * 0.37;
    float t = fract( y );
    float e = 0.03;
    float one = smoothstep( 0.0, e, t ) - smoothstep( 0.42, 0.42 + e, t );
    float line_ = smoothstep( 0.42, 0.42 + e, t ) - smoothstep( 0.52, 0.52 + e, t );
    r.color = mix( uC1, uC0, one );
    r.color = mix( r.color, uC2, line_ );
    r.accent = line_;
    r.density = 0.35 + 0.8 * line_ + 0.35 * one;
  `,
  gradient: /* glsl */ `
    vec4 a = dieN( q * 0.35 );
    float t = smoothstep( -0.75, 0.75, p.y + ( a.r - 0.5 ) * mix( 0.1, 0.8, DIE_SIZE ) );
    r.color = mix( uC0, uC1, t );
    float middle = exp( - pow( ( t - 0.5 ) * 4.6, 2.0 ) );
    r.accent = middle * 0.4;
    r.color = mix( r.color, uC2, middle * 0.55 );
    r.density = 0.18 + 0.22 * a.r + middle * 0.3;
  `,
  speckle: /* glsl */ `
    float s = mix( 1.5, 0.55, DIE_SIZE );
    vec4 a = dieN( q * s );
    vec4 b = dieN( q * s * 1.83 + 0.31 );
    vec4 c = dieN( q * 0.4 );
    float big = 1.0 - smoothstep( 0.24, 0.3, a.b + ( b.r - 0.5 ) * 0.18 );
    float small = 1.0 - smoothstep( 0.2, 0.26, b.b );
    r.color = mix( uC0 * ( 0.9 + 0.2 * c.r ), uC1, big );
    r.color = mix( r.color, uC2, small );
    r.accent = small;
    r.density = 0.5 + big + small;
    r.height = - ( big + small ) * 0.12;
  `,
  cracks: /* glsl */ `
    float s = mix( 0.62, 0.22, DIE_SIZE );
    vec4 a = dieN( q * s * 1.6 );
    vec4 b = dieN( q * s + ( a.rgb - 0.5 ) * 0.12 );
    float crack = 1.0 - smoothstep( 0.015, 0.1, b.a );
    float halo = 1.0 - smoothstep( 0.0, 0.34, b.a );
    r.color = mix( uC0, uC1, smoothstep( 0.2, 0.9, a.r ) * 0.8 );
    r.color = mix( r.color, uC2, crack );
    r.color += uC2 * halo * halo * 0.25 * DIE_GLOW;
    r.accent = crack + halo * halo * 0.3;
    r.density = 0.75 + crack;
    r.height = - crack * 0.7;
    r.rough = crack * 0.2;
  `,
  scales: /* glsl */ `
    float s = mix( 0.95, 0.4, DIE_SIZE );
    vec4 a = dieN( q * s );
    vec4 b = dieN( q * 0.35 );
    float edge_ = 1.0 - smoothstep( 0.03, 0.2, a.a );
    float dome = 1.0 - a.b;
    r.color = mix( uC1, uC0, smoothstep( 0.15, 0.75, a.b ) ) * ( 0.75 + 0.5 * b.r );
    r.color = mix( r.color, uC0 * 0.25, edge_ );
    r.accent = edge_ * 0.5 + smoothstep( 0.78, 0.98, dome ) * 0.4;
    r.color = mix( r.color, uC2, smoothstep( 0.72, 0.98, dome ) * 0.7 );
    r.density = 0.7 + dome * 0.5;
    r.height = dome * 0.7 - edge_ * 0.4;
    r.rough = edge_ * 0.25;
  `,
  flames: /* glsl */ `
    float s = mix( 0.62, 0.26, DIE_SIZE );
    vec3 u = vec3( q.x, q.y * 0.42 - uDieTime * 0.035, q.z ) * s;
    vec4 a = dieN( u );
    vec4 b = dieN( u * 2.1 + ( a.rgb - 0.5 ) * 0.5 );
    float heat = dieSat( 0.2 + a.r * 0.75 + b.g * 0.45 - ( p.y * 0.5 + 0.5 ) * 0.85 );
    r.color = mix( uC0, uC1, smoothstep( 0.18, 0.5, heat ) );
    r.color = mix( r.color, uC2, smoothstep( 0.5, 0.85, heat ) );
    r.accent = smoothstep( 0.42, 0.95, heat );
    r.density = 0.1 + smoothstep( 0.15, 0.7, heat ) * 1.2;
  `,
  grain: /* glsl */ `
    vec4 a = dieN( q * vec3( 0.22, 0.06, 0.22 ) );
    vec4 f = dieN( q * vec3( 2.3, 0.14, 2.3 ) );
    vec2 c = p.xz + vec2( 0.9, 0.35 ) + ( a.rg - 0.5 ) * 0.55;
    float t = fract( length( c ) * mix( 8.0, 3.2, DIE_SIZE ) + a.r * 0.6 );
    float late = smoothstep( 0.05, 0.8, t ) * ( 1.0 - smoothstep( 0.86, 1.0, t ) );
    float pores = smoothstep( 0.72, 0.95, f.g );
    r.color = mix( uC0, uC1, late * 0.85 ) * ( 0.86 + 0.28 * f.r );
    r.color = mix( r.color, uC2, pores * 0.55 );
    r.accent = pores * 0.5;
    r.density = 0.9;
    r.height = late * 0.16 - pores * 0.35;
    r.rough = 0.1 - late * 0.12;
  `,
  ripples: /* glsl */ `
    float s = mix( 0.42, 0.16, DIE_SIZE );
    vec4 a = dieN( q * s );
    vec4 b = dieN( q * s * 2.3 + a.rgb * 0.35 );
    float t = abs( fract( ( a.r * 1.1 + b.r * 0.22 + p.y * 0.3 ) * 4.2 ) - 0.5 ) * 2.0;
    float k = smoothstep( 0.2, 0.8, t );
    r.color = mix( uC0, uC1, k );
    r.accent = ( 1.0 - smoothstep( 0.0, 0.14, abs( t - 0.48 ) ) ) * 0.6;
    r.color = mix( r.color, uC2, r.accent * 0.6 );
    r.density = 0.5 + k * 0.5;
    r.height = k * 0.22;
    r.rough = ( 0.5 - k ) * 0.22;
  `,
  opal: /* glsl */ `
    float s = mix( 0.8, 0.3, DIE_SIZE );
    vec4 a = dieN( q * s );
    vec4 b = dieN( q * s * 0.55 + 0.4 );
    float hue = b.r * 2.2 + a.r * 0.6 + dot( v, vec3( 0.6, 0.7, - 0.4 ) ) * 1.1;
    vec3 play = 0.5 + 0.5 * cos( 6.2832 * ( hue + vec3( 0.0, 0.33, 0.67 ) ) );
    float patch_ = smoothstep( 0.4, 0.85, 1.0 - a.b ) * smoothstep( 0.03, 0.2, a.a );
    r.color = mix( uC0, uC1, smoothstep( 0.3, 0.9, b.g ) * 0.7 );
    r.color = mix( r.color, play * mix( vec3( 1.0 ), uC2, 0.35 ) * 1.25, patch_ * 0.8 );
    r.accent = patch_ * 0.35;
    r.density = 0.3 + patch_ * 0.9;
  `,
  runes: /* glsl */ `
    vec4 a = dieN( q * 0.4 );
    r.color = mix( uC0, uC1, smoothstep( 0.35, 0.95, a.r ) * 0.55 );
    if ( surface_ && vFace.z > - 0.5 ) {
      vec2 g = vFace.xy * mix( 6.0, 2.2, DIE_SIZE ) + vFace.z * 13.0 + 50.0;
      vec2 id = floor( g );
      vec2 f = fract( g ) - 0.5;
      float d = 9.0;
      float links = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        vec2 o = i == 0 ? vec2( 1.0, 0.0 ) : i == 1 ? vec2( - 1.0, 0.0 ) : i == 2 ? vec2( 0.0, 1.0 ) : vec2( 0.0, - 1.0 );
        vec2 edge_ = id * 2.0 + o;
        if ( dieHash( vec3( edge_, 3.0 + floor( vEye.w * 100.0 ) ) ).x > 0.4 ) continue;
        links += 1.0;
        float along_ = clamp( dot( f, o ), 0.0, 0.5 );
        d = min( d, length( f - o * along_ ) );
      }
      float w = ( length( dieLx ) + length( dieLy ) ) * mix( 6.0, 2.2, DIE_SIZE );
      float wire = 1.0 - smoothstep( 0.035, 0.035 + w, d );
      if ( links == 1.0 ) wire = max( wire, ( 1.0 - smoothstep( 0.17, 0.17 + w, length( f ) ) ) * smoothstep( 0.08, 0.08 + w, length( f ) ) );
      float pulse = 0.65 + 0.35 * sin( uDieTime * 1.6 - ( id.x + id.y ) * 0.7 );
      r.accent = wire * pulse + ( links > 0.0 ? exp( - d * 9.0 ) * 0.12 : 0.0 );
      r.color = mix( r.color, uC2, wire );
      r.height = - wire * 0.5;
    }
    r.density = 0.45;
  `,
};

/** Things that belong to the material itself and lie under every pattern. */
const BODY: Record<string, string> = {
  wood: /* glsl */ `
    vec4 wf = dieN( q * vec3( 3.1, 0.16, 3.1 ) + 0.2 );
    vec4 wl = dieN( q * vec3( 0.5, 0.05, 0.5 ) );
    r.color *= 0.72 + 0.34 * wf.r + 0.22 * wl.r;
    r.height += ( wf.g - 0.5 ) * 0.4;
    r.rough += 0.12 * wf.g;
  `,
  stone: /* glsl */ `
    vec4 sg = dieN( q * 2.6 );
    vec4 sl = dieN( q * 0.7 + 0.5 );
    r.color *= 0.78 + 0.3 * sg.r + 0.14 * sl.g;
    r.height += ( sg.g - 0.5 ) * 0.5 + ( sl.r - 0.5 ) * 0.35;
    r.rough += ( sg.r - 0.5 ) * 0.2;
  `,
  bone: /* glsl */ `
    vec4 bf = dieN( q * vec3( 2.2, 0.35, 2.2 ) );
    vec4 bl = dieN( q * 0.45 );
    float pit = smoothstep( 0.78, 0.96, bf.g );
    r.color *= mix( vec3( 1.0 ), vec3( 0.86, 0.74, 0.55 ), smoothstep( 0.35, 0.95, bl.r ) * 0.55 + pit * 0.4 );
    r.height += - pit * 0.5 + ( bf.r - 0.5 ) * 0.2;
    r.rough += pit * 0.2;
  `,
  metal: /* glsl */ `
    vec4 ms = dieN( q * vec3( 0.7, 6.0, 0.7 ) );
    vec4 ml = dieN( q * 1.3 );
    r.rough += ( ml.r - 0.5 ) * 0.14 + ( ms.g - 0.5 ) * 0.16 * ( 1.0 - DIE_POLISH );
    r.height += ( ms.r - 0.5 ) * 0.12 * ( 1.0 - DIE_POLISH );
  `,
};

export interface ShaderKind {
  material: string;
  pattern: PatternId;
  /** Looks into the die. */
  clear: boolean;
  steps: number;
  bounces: number;
}

const patternCode = ({ pattern, material }: ShaderKind) => /* glsl */ `
vec3 dieHalf;
vec2 dieLx;
vec2 dieLy;
DiePaint diePattern( vec3 p, vec3 v, bool surface_ ) {
  DiePaint r = DiePaint( uC0, 0.0, 0.5, 0.0, 0.0 );
  vec3 q = p + dieSeed() * 3.0;
  {${PATTERNS[pattern]}}
  {${BODY[material] ?? ''}}
  return r;
}
`;

const INSIDE = /* glsl */ `
vec3 dieEnv( vec3 d, float rough ) {
  vec3 w = dieToWorld( d );
  vec3 sky = vec3( 0.0 );
  #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
    sky = textureLod( envMap, envMapRotation * w, roughnessToMip( rough ) ).rgb * envMapIntensity;
  #endif
  /* Looking down through a die, one sees the tray. */
  return mix( sky, uGround, smoothstep( 0.05, - 0.4, w.y ) );
}

float dieFarEdge;

/* The far side of the die along a ray that starts inside. */
float dieExit( vec3 o, vec3 d, out vec3 n, out int face ) {
  dieFarEdge = 0.0;
  if ( uPlaneCount == 0 ) {
    float b = dot( o, d );
    float t = - b + sqrt( max( 0.0, b * b - dot( o, o ) + 0.94 ) );
    n = normalize( o + d * t );
    face = - 1;
    return max( t, 0.02 );
  }
  float best = 1e9;
  float next = 1e9;
  face = 0;
  for ( int i = 0; i < uPlaneCount; i ++ ) {
    float k = dot( uPlanes[ i ].xyz, d );
    if ( k <= 1e-4 ) continue;
    float t = ( uPlanes[ i ].w - dot( uPlanes[ i ].xyz, o ) ) / k;
    if ( t < best ) { next = best; best = t; face = i; }
    else if ( t < next ) next = t;
  }
  n = uPlanes[ face ].xyz;
  /* The edges on the far side are rounded and catch the light. */
  dieFarEdge = smoothstep( 0.075, 0.0, next - best );
  return clamp( best, 0.0, 4.0 );
}

/* Ink on the far side, seen from within. */
float dieFarInk( vec3 p, int face ) {
  if ( face < 0 ) return 0.0;
  if ( uWindowUp[ face ].w < - 0.5 ) return 0.0;
  vec3 up = uWindowUp[ face ].xyz;
  vec3 right = cross( up, uPlanes[ face ].xyz );
  vec3 o = p - uWindow[ face ].xyz;
  vec2 l = vec2( dot( o, right ), dot( o, up ) ) / uWindow[ face ].w;
  if ( max( abs( l.x ), abs( l.y ) ) > 0.97 ) return 0.0;
  float cell = uWindowUp[ face ].w;
  vec2 at = vec2( mod( cell, uGrid.x ), floor( cell / uGrid.x ) );
  float d = textureLod( uPrint, ( at + vec2( l.x * 0.5 + 0.5, 0.5 - l.y * 0.5 ) ) / uGrid.xy, 1.0 ).r;
  return smoothstep( 0.46, 0.54, d );
}

vec3 dieInside( vec3 o, vec3 d, vec3 ambient ) {
  float ior_ = uMark.w;
  vec3 sum = vec3( 0.0 );
  vec3 through = vec3( 1.0 );
  float cloudy = mix( 5.5, 0.55, DIE_CLARITY );
  /* Light takes on the main colour on its way (Beer and Lambert). */
  vec3 tint = - log( clamp( uC0, 0.015, 0.985 ) ) * mix( 1.5, 0.62, DIE_CLARITY );
  vec3 sunObj = dieToObject( uSunDir );
  float grain_ = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  float wobble = 0.5 + ( grain_ - 0.5 ) * 0.12;
  for ( int b = 0; b < DIE_BOUNCES; b ++ ) {
    vec3 n;
    int face;
    float t = dieExit( o, d, n, face );
    if ( b == 0 ) {
      float dt = t / float( DIE_STEPS );
      for ( int i = 0; i < DIE_STEPS; i ++ ) {
        vec3 p = o + d * ( float( i ) + wobble ) * dt;
        DiePaint c = diePattern( p, d, false );
        float a = 1.0 - exp( - c.density * cloudy * dt );
        /* The deeper below the lit side, the darker. */
        float deep = max( 0.0, 0.85 - dot( p, sunObj ) );
        vec3 light = ambient * ( 0.55 + 0.45 * dot( p, p ) ) + uSunColor * exp( - deep * ( 0.35 + tint * 0.4 ) ) * 0.8;
        sum += through * a * c.color * light;
        sum += through * c.accent * uC2 * DIE_GLOW * dt * 5.0;
        through *= 1.0 - a;
      }
      float ink = dieFarInk( o + d * t, face );
      sum += through * exp( - tint * t ) * ink * uInk * ambient * 0.5;
      through *= 1.0 - ink * 0.88;
    }
    through *= exp( - tint * t );
    float edge_ = dieFarEdge * DIE_CLARITY;
    sum += through * edge_ * ( ambient * 0.9 + uSunColor * 0.35 );
    through *= 1.0 - edge_ * 0.6;
    o += d * t;
    vec3 leaving = refract( d, - n, ior_ );
    if ( dot( leaving, leaving ) < 0.5 ) {
      d = reflect( d, n );
      o -= n * 1e-3;
      continue;
    }
    float f0 = pow( ( ior_ - 1.0 ) / ( ior_ + 1.0 ), 2.0 );
    float f = f0 + ( 1.0 - f0 ) * pow( 1.0 - dieSat( dot( leaving, n ) ), 5.0 );
    sum += through * ( 1.0 - f ) * dieEnv( leaving, mix( 0.28, 0.02, DIE_POLISH ) );
    /* The sun shines in through the far side: bright sparks in cut stones. */
    float towards = dieSat( dot( leaving, sunObj ) );
    sum += through * ( 1.0 - f ) * uSunColor * ( pow( towards, mix( 24.0, 160.0, DIE_POLISH ) ) * 3.0 + pow( towards, 5.0 ) * 0.7 );
    through *= f;
    d = reflect( d, n );
    o -= n * 1e-3;
  }
  /* What is still under way after the last bounce glows softly in the colour of the die. */
  return sum + through * ( ambient * 0.4 + uSunColor * 0.12 ) * uC0;
}
`;

const SHADE = /* glsl */ `
struct DieLook {
  vec3 color;
  vec3 glow;
  float rough;
  float metal;
  float clear;
  float accent;
  float height;
};

vec2 dieCellUv( vec2 l ) {
  float cell = floor( vFace.z + 0.5 );
  vec2 at = vec2( mod( cell, uGrid.x ), floor( cell / uGrid.x ) );
  l = clamp( l, - 0.995, 0.995 );
  return ( at + vec2( l.x * 0.5 + 0.5, 0.5 - l.y * 0.5 ) ) / uGrid.xy;
}
float dieInkAt( vec2 l ) {
  return textureGrad( uPrint, dieCellUv( l ), dieLx * 0.5 / uGrid.xy, dieLy * 0.5 / uGrid.xy ).r;
}

vec3 dieBend;   /* tilt of the surface from carving, in the die's frame */

DieLook dieShade() {
  DieLook s;
  dieLx = dFdx( vFace.xy );
  dieLy = dFdy( vFace.xy );
  vec3 qx = dFdx( vObj );
  vec3 qy = dFdy( vObj );
  float rim = vFace.w;
  float fine = max( fwidth( rim ), 1e-4 ) * 0.7;
  vec3 n = normalize( vObjNormal );
  vec3 v = normalize( vObj - vEye.xyz );
  dieHalf = normalize( dieToObject( uSunDir ) - v );
  DiePaint paint = diePattern( vObj, v, true );
  s.color = paint.color;
  s.accent = paint.accent;
  s.height = 0.0;
  s.glow = uC2 * paint.accent * DIE_GLOW * 2.6;
  s.clear = 0.0;
  dieBend = vec3( 0.0 );
  #ifdef DIE_RELIEF
  {
    /* The slope of the relief, measured over at least one pixel, so that it stays calm from afar. */
    float e = max( ( length( qx ) + length( qy ) ) * 0.9, 0.014 );
    vec3 tx = normalize( cross( n, abs( n.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) );
    vec3 ty = cross( n, tx );
    float hx = diePattern( vObj + tx * e, v, true ).height - paint.height;
    float hy = diePattern( vObj + ty * e, v, true ).height - paint.height;
    dieBend -= ( tx * hx + ty * hy ) * DIE_RELIEF / e;
  }
  #endif
  float cosine = dieSat( - dot( n, v ) );
  #ifdef DIE_METAL
    s.metal = 1.0;
    s.rough = mix( 0.62, 0.13, DIE_POLISH ) + paint.rough;
  #else
    s.metal = 0.0;
    s.rough = mix( DIE_ROUGHEST, DIE_SMOOTHEST, DIE_POLISH ) + paint.rough;
  #endif
  #ifdef DIE_CLEAR
    s.clear = DIE_CLARITY > 0.001 ? smoothstep( 0.0, 0.25, DIE_CLARITY ) : 0.0;
  #endif
  #ifdef DIE_PEARL
    /* Tiny mica plates that catch the light in waves. */
    vec3 mica = normalize( n + ( dieN( ( vObj + dieSeed() ) * mix( 0.8, 0.3, DIE_SIZE ) ).rgb - 0.5 ) * 1.1 );
    float silk = pow( dieSat( dot( mica, dieHalf ) ), 7.0 ) + 0.35 * pow( dieSat( - dot( mica, v ) ), 3.0 );
    s.color = mix( s.color * 0.78, s.color * 0.5 + 0.62, dieSat( silk ) * 0.75 );
  #endif

  /* Frame and trim */
  float frame = 0.0;
  if ( rim > - 0.5 ) {
    #if DIE_FRAME == 1
      frame = smoothstep( 0.011 + fine, 0.011 - fine * 0.4, abs( rim - 0.066 ) );
    #elif DIE_FRAME == 2
      frame = max( smoothstep( 0.012 + fine, 0.012 - fine * 0.4, abs( rim - 0.05 ) ), smoothstep( 0.0055 + fine, 0.0055 - fine * 0.4, abs( rim - 0.092 ) ) );
    #elif DIE_FRAME == 3
      frame = smoothstep( 0.012 + fine, 0.012 - fine * 0.4, abs( rim - 0.062 ) ) * smoothstep( 0.44, 0.5, abs( vAlong ) );
    #elif DIE_FRAME == 4
      frame = smoothstep( 0.082 + fine, 0.082 - fine, rim );
    #endif
  }
  float trim = uMark.z > 0.0 ? 1.0 - smoothstep( uMark.z - fine, uMark.z + fine, rim ) : 0.0;
  s.height -= frame * 0.006 * step( 0.02, uMark.x );

  /* Numbers */
  float ink = 0.0;
  float line_ = 0.0;
  float halo = 0.0;
  vec3 carved = vec3( 0.0 );
  if ( vFace.z > - 0.5 && max( abs( vFace.x ), abs( vFace.y ) ) < 0.995 ) {
    vec2 l = vFace.xy;
    float scale_ = uGrid.z * 2.0;
    vec2 lx = dieLx;
    vec2 ly = dieLy;
    float px = max( length( lx ), length( ly ) );
    float d = ( dieInkAt( l ) - 0.5 ) * scale_;
    float soft = max( px * 0.75, 0.004 );
    ink = smoothstep( - soft, soft, d );
    line_ = uMark.y > 0.0 ? smoothstep( - uMark.y - soft, - uMark.y + soft, d ) : 0.0;
    halo = exp( min( d, 0.0 ) * 22.0 ) * step( - scale_ * 0.47, d );
    /* Carving: the walls slope down over a width that grows with the depth. */
    if ( uMark.x > 0.01 ) {
      float w = mix( 0.02, 0.055, uMark.x );
      float o = max( px, 0.006 );
      float gx = dieInkAt( l + vec2( o, 0.0 ) ) - dieInkAt( l - vec2( o, 0.0 ) );
      float gy = dieInkAt( l + vec2( 0.0, o ) ) - dieInkAt( l - vec2( 0.0, o ) );
      vec2 slope = vec2( gx, gy ) * scale_ / ( 2.0 * o );
      float wall = smoothstep( - w * 0.35, 0.0, d ) * ( 1.0 - smoothstep( w * 0.55, w, d ) );
      wall *= smoothstep( w * 2.2, w * 0.4, px );
      float det = lx.x * ly.y - lx.y * ly.x;
      if ( abs( det ) > 1e-12 ) {
        vec3 right = normalize( ( qx * ly.y - qy * lx.y ) / det );
        vec3 up = normalize( ( qy * lx.x - qx * ly.x ) / det );
        carved = ( right * slope.x + up * slope.y ) * wall * mix( 0.35, 1.25, uMark.x );
      }
      /* Less light reaches the foot of the wall. */
      s.color *= 1.0 - 0.35 * wall * uMark.x;
    }
  }

  /* Patterns keep a respectful distance from the numbers. */
  float calm = halo * ( 1.0 - ink ) * 0.8;
  s.color = mix( s.color, uC0 * 0.9, calm * dieSat( s.accent ) );
  s.glow *= 1.0 - calm;

  float state = vState.x;
  vec3 markColor = uFrame;
  float mark = frame;
  #ifdef DIE_PICTURE
    if ( uGrid.w > 0.5 && vFace.z > - 0.5 && max( abs( vFace.x ), abs( vFace.y ) ) < 0.99 ) {
      vec4 pic = textureGrad( uPicture, dieCellUv( vFace.xy ), dieLx * 0.5 / uGrid.xy, dieLy * 0.5 / uGrid.xy );
      s.color = mix( s.color, pic.rgb / max( pic.a, 1e-3 ), pic.a );
      s.clear *= 1.0 - pic.a;
      s.glow *= 1.0 - pic.a;
      s.metal *= 1.0 - pic.a;
      s.rough = mix( s.rough, 0.45, pic.a );
    }
  #endif
  #if DIE_OUTLINE == 1
    s.color = mix( s.color, uOutline, line_ );
    s.metal = mix( s.metal, 0.0, line_ );
    s.rough = mix( s.rough, 0.5, line_ );
    s.clear *= 1.0 - line_;
    s.glow *= 1.0 - line_;
  #endif
  markColor = mix( uFrame, uInk, step( frame, ink ) );
  mark = max( frame, ink );
  #if DIE_INK == 0
    s.color = mix( s.color, markColor, mark );
    s.metal *= 1.0 - mark;
    s.rough = mix( s.rough, 0.52, mark );
  #elif DIE_INK == 1
    s.color = mix( s.color, markColor, mark );
    s.metal = mix( s.metal, 1.0, mark );
    s.rough = mix( s.rough, 0.24, mark );
  #else
    s.color = mix( s.color, markColor * 0.25, mark );
    s.metal *= 1.0 - mark;
    s.rough = mix( s.rough, 0.4, mark );
  #endif
  s.glow *= 1.0 - mark;
  s.clear *= 1.0 - mark;
  dieBend = dieBend * ( 1.0 - max( max( mark, trim ), line_ ) * 0.9 ) + carved;
  #if DIE_INK == 2
    s.glow += markColor * ( mark * ( 2.4 + 3.0 * state ) + halo * ( 1.0 - ink ) * ( 0.22 + 0.5 * state ) );
  #else
    s.glow += uInk * state * ( ink * 1.1 + halo * ( 1.0 - ink ) * 0.22 );
  #endif

  if ( trim > 0.0 ) {
    s.color = mix( s.color, uTrim, trim );
    s.metal = mix( s.metal, 1.0, trim );
    s.rough = mix( s.rough, 0.2, trim );
    s.clear *= 1.0 - trim;
    s.glow *= 1.0 - trim;
    s.height *= 1.0 - trim;
  }

  #ifdef DIE_CLEAR
    if ( s.clear > 0.003 ) {
      vec3 inN = normalize( n + dieBend * 0.5 );
      vec3 inside = refract( v, inN, 1.0 / uMark.w );
      vec3 ambient = vec3( 0.25 );
      #ifdef USE_ENVMAP
        ambient = getIBLIrradiance( normalize( vNormal ) ) * RECIPROCAL_PI;
      #endif
      float f0 = pow( ( uMark.w - 1.0 ) / ( uMark.w + 1.0 ), 2.0 );
      float f = f0 + ( 1.0 - f0 ) * pow( 1.0 - cosine, 5.0 );
      s.glow = mix( s.glow, vec3( 0.0 ), s.clear ) + s.clear * ( 1.0 - f ) * dieInside( vObj * 0.999, inside, ambient );
      s.color *= 1.0 - s.clear;
    }
  #endif

  /* Light on the edges for dice that count, grey for dice that do not. */
  float edgeLight = pow( 1.0 - cosine, 4.5 );
  s.glow += mix( uC1, uC2, 0.6 ) * edgeLight * state * 0.5 + ( vec3( 0.6 ) + uInk * 0.4 ) * vState.w * ( 0.25 + edgeLight );
  float dim = vState.y;
  if ( dim > 0.0 ) {
    s.color = mix( s.color, vec3( dot( s.color, vec3( 0.3, 0.6, 0.1 ) ) ) * 0.55, dim * 0.8 );
    s.glow = mix( s.glow, vec3( dot( s.glow, vec3( 0.3, 0.6, 0.1 ) ) ) * 0.4, dim * 0.85 );
  }
  /* Appears and vanishes in sparks. */
  if ( vState.z < 0.999 ) {
    float e = dieN( vObj * 0.55 + dieSeed() ).r * 0.9 + 0.05 - ( 1.0 - vState.z );
    if ( e < 0.0 ) discard;
    s.glow += ( uC2 * 0.7 + uInk * 0.3 + 0.05 ) * smoothstep( 0.075, 0.0, e ) * 2.6;
  }
  s.rough = clamp( s.rough, 0.04, 1.0 );
  return s;
}

/* Tilts the normal by the slope of a height that changes from pixel to pixel. */
vec3 dieTilt( vec3 normal_, float h ) {
  vec3 px = dFdx( - vViewPosition );
  vec3 py = dFdy( - vViewPosition );
  vec3 r1 = cross( py, normal_ );
  vec3 r2 = cross( normal_, px );
  float det = dot( px, r1 );
  vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
  return normalize( max( abs( det ), 1e-9 ) * normal_ - g );
}
`;

export function fragmentHead(kind: ShaderKind): string {
  return HEAD + patternCode(kind);
}

export function fragmentFunctions(kind: ShaderKind): string {
  return (kind.clear ? INSIDE : '') + SHADE;
}
