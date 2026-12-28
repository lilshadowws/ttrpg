/** The ground: one blended PBR material over a mesh in chunks, with grid, markings and areas drawn into it. */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  NearestFilter,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  Vector2,
  Vector4,
  type IUniform,
  type Texture,
} from 'three';
import { patchMaterial } from '@/three';
import { terrainByCode, VOID } from '../model/terrain';
import type { AreaLook, AreaShape, Board } from '../model/types';
import { crag, HeightField } from './field';
import { LayerSet, MAX_LAYERS } from './layers';
import type { BoardLook } from './look';

const CHUNK = 16;
export const MAX_AREAS = 12;

/* ------------------------------------------------------------------ shader */

const LAID = 1;
const EMPTY = 2;

const MARKS = /* glsl */ `
uniform float mkGrid;
uniform float mkGridAlpha;
uniform vec3 mkGridColor;
uniform sampler2D mkCells;
uniform sampler2D mkZones;
uniform vec2 mkSize;
uniform float mkFine;
uniform float mkAreaCount;
uniform vec4 mkAreaA[ ${MAX_AREAS} ];
uniform vec4 mkAreaB[ ${MAX_AREAS} ];
uniform vec4 mkAreaC[ ${MAX_AREAS} ];
uniform float mkUnseen;

vec2 mkHexMiddle( vec2 p, out vec2 id ) {
  const float ROW = 0.8660254;
  float r0 = 0.5773503;
  vec2 a = vec2( floor( p.x ) + 0.5, 0.0 );
  float ja = floor( ( p.y - r0 ) / ( 2.0 * ROW ) + 0.5 );
  a.y = ja * 2.0 * ROW + r0;
  vec2 b = vec2( floor( p.x - 0.5 ) + 1.0, 0.0 );
  float jb = floor( ( p.y - r0 - ROW ) / ( 2.0 * ROW ) + 0.5 );
  b.y = jb * 2.0 * ROW + r0 + ROW;
  if ( dot( p - a, p - a ) < dot( p - b, p - b ) ) { id = vec2( floor( p.x ), ja * 2.0 ); return a; }
  id = vec2( floor( p.x - 0.5 ), jb * 2.0 + 1.0 );
  return b;
}
vec4 mkAt( sampler2D map, vec2 cell ) {
  vec2 size = vec2( textureSize( map, 0 ) );
  if ( cell.x < 0.0 || cell.y < 0.0 || cell.x >= size.x || cell.y >= size.y ) return vec4( 0.0 );
  return texelFetch( map, ivec2( cell ), 0 );
}
/* Fills marked cells softly and draws a bright line where the marking ends. */
void mkFill( sampler2D map, vec2 p, float fine, float strength, inout vec3 color, inout vec3 light ) {
  vec2 id;
  float edge = 9.0;
  vec4 own;
  if ( mkGrid > 1.5 ) {
    vec2 q = p - mkHexMiddle( p, id );
    own = mkAt( map, id );
    if ( own.a <= 0.0 ) return;
    float odd = mod( id.y, 2.0 );
    for ( int i = 0; i < 6; i ++ ) {
      float a = float( i ) * 1.0471976;
      vec2 dir = vec2( cos( a ), sin( a ) );
      vec2 step2 = i == 0 ? vec2( 1.0, 0.0 ) : i == 3 ? vec2( -1.0, 0.0 ) : i == 1 ? vec2( odd, 1.0 ) : i == 2 ? vec2( odd - 1.0, 1.0 ) : i == 4 ? vec2( odd - 1.0, -1.0 ) : vec2( odd, -1.0 );
      vec4 other = mkAt( map, id + step2 );
      if ( any( greaterThan( abs( other - own ), vec4( 0.02 ) ) ) ) edge = min( edge, 0.5 - dot( q, dir ) );
    }
  } else {
    vec2 s = p * fine;
    id = floor( s );
    own = mkAt( map, id );
    if ( own.a <= 0.0 ) return;
    vec2 f = fract( s );
    vec4 e = vec4( f.x, 1.0 - f.x, f.y, 1.0 - f.y );
    if ( any( greaterThan( abs( mkAt( map, id + vec2( -1.0, 0.0 ) ) - own ), vec4( 0.02 ) ) ) ) edge = min( edge, e.x );
    if ( any( greaterThan( abs( mkAt( map, id + vec2( 1.0, 0.0 ) ) - own ), vec4( 0.02 ) ) ) ) edge = min( edge, e.y );
    if ( any( greaterThan( abs( mkAt( map, id + vec2( 0.0, -1.0 ) ) - own ), vec4( 0.02 ) ) ) ) edge = min( edge, e.z );
    if ( any( greaterThan( abs( mkAt( map, id + vec2( 0.0, 1.0 ) ) - own ), vec4( 0.02 ) ) ) ) edge = min( edge, e.w );
    edge /= fine;
  }
  float line = 1.0 - smoothstep( 0.03, 0.03 + max( fwidth( p.x ) + fwidth( p.y ), 0.012 ), edge );
  float inner = exp( - max( edge, 0.0 ) * 6.0 ) * 0.5;
  float a = own.a * strength;
  color = mix( color, own.rgb, clamp( a * 0.34 + inner * a * 0.5, 0.0, 0.8 ) );
  light += own.rgb * a * ( 0.12 + inner * 0.3 + line * 1.6 );
}
float mkSpark( vec2 p, float t ) { return bdNoise( p * 3.0 + vec2( 0.0, -t ) ) * 0.6 + bdNoise( p * 7.0 + vec2( 3.0, -t * 1.7 ) ) * 0.4; }
/* Spells and hazards that lie on the ground. */
void mkAreas( vec2 p, inout vec3 color, inout vec3 light, inout float rough ) {
  for ( int i = 0; i < ${MAX_AREAS}; i ++ ) {
    if ( float( i ) >= mkAreaCount ) break;
    vec4 a = mkAreaA[ i ];
    vec4 b = mkAreaB[ i ];
    vec4 c = mkAreaC[ i ];
    vec2 q = p - a.xy;
    float s = sin( a.z ), k = cos( a.z );
    float along = q.x * s + q.y * k;
    float across = q.x * k - q.y * s;
    float d;
    if ( b.x < 0.5 ) d = length( q ) - a.w;
    else if ( b.x < 1.5 ) d = max( length( q ) - a.w, max( ( abs( across ) - along * 0.5 ) * 0.894, - along ) );
    else if ( b.x < 2.5 ) d = max( max( - along, along - a.w ), abs( across ) - b.y * 0.5 );
    else d = max( abs( along ), abs( across ) ) - a.w * 0.5;
    if ( d > 0.06 ) continue;
    float width = max( fwidth( p.x ) + fwidth( p.y ), 0.012 );
    float inside = 1.0 - smoothstep( - width, width, d );
    float line = 1.0 - smoothstep( 0.03, 0.03 + width, abs( d + 0.03 ) );
    float rim = exp( d * 2.6 ) * inside;
    float look = b.z;
    float t = bdTime;
    float fill = 0.16 + rim * 0.3;
    vec3 tone = c.rgb;
    float shine = 0.25;
    if ( look > 0.5 && look < 1.5 ) { float f = mkSpark( p, t * 1.6 ); fill = 0.35 + 0.5 * smoothstep( 0.45, 0.8, f ); tone = mix( c.rgb * 0.6, vec3( 1.0, 0.75, 0.25 ), smoothstep( 0.5, 0.85, f ) ); shine = 0.4 + 2.6 * smoothstep( 0.52, 0.9, f ); }
    else if ( look < 2.5 && look > 1.5 ) { float f = bdNoise( p * 5.0 ) * 0.5 + bdNoise( p * 17.0 ) * 0.5; fill = 0.55 + 0.3 * f; tone = mix( c.rgb, vec3( 0.92, 0.98, 1.0 ), f ); shine = 0.18; rough = mix( rough, 0.12, inside * 0.8 ); }
    else if ( look < 3.5 && look > 2.5 ) { float f = bdNoise( p * 2.2 + t * 0.15 ) * 0.6 + bdNoise( p * 5.0 - t * 0.2 ) * 0.4; fill = 0.25 + 0.5 * f; shine = 0.15 + 0.5 * smoothstep( 0.6, 0.9, f ); }
    else if ( look < 4.5 && look > 3.5 ) { float r = atan( across, along ); fill = 0.2 + rim * 0.35; shine = 0.5 + 0.35 * sin( r * 12.0 + t * 0.6 ) * rim + rim; }
    else if ( look < 5.5 && look > 4.5 ) { float f = bdNoise( p * 1.8 + t * 0.12 ); fill = 0.72 + 0.2 * f; tone = c.rgb * 0.16; shine = 0.1 * f; }
    else if ( look < 6.5 && look > 5.5 ) { vec2 w = p * 2.4; vec2 g = abs( fract( w + 0.3 * sin( w.yx * 1.7 ) ) - 0.5 ); float f = 1.0 - smoothstep( 0.02, 0.06, min( g.x, g.y ) ); fill = 0.12 + f * 0.75; tone = vec3( 0.86 ); shine = 0.05; }
    else if ( look < 7.5 && look > 6.5 ) { float f = abs( bdNoise( p * 3.0 + t * 2.0 ) - bdNoise( p * 3.0 - t * 2.3 + 9.0 ) ); float bolt = 1.0 - smoothstep( 0.0, 0.05, f ); fill = 0.12 + rim * 0.25 + bolt * 0.5; shine = 0.3 + bolt * 4.0; }
    else if ( look < 8.5 && look > 7.5 ) { float f = bdNoise( p * 1.1 + t * 0.1 ) * 0.6 + bdNoise( p * 2.7 - t * 0.14 ) * 0.4; fill = 0.35 + 0.45 * f; tone = mix( c.rgb, vec3( 0.85 ), 0.5 ); shine = 0.1; }
    else if ( look > 8.5 ) { float r = length( q ) / max( a.w, 0.1 ); float g = atan( q.x, q.y ); float ring = 1.0 - smoothstep( 0.012, 0.03, abs( r - 0.82 ) ); float star = 1.0 - smoothstep( 0.02, 0.05, abs( fract( ( g + t * 0.15 ) * 1.9098593 ) - 0.5 ) ); fill = 0.14 + rim * 0.3; shine = 0.3 + ( ring + star * step( 0.82, r ) * step( r, 0.98 ) ) * 1.8; }
    float strength = b.w;
    color = mix( color, tone, clamp( fill * inside * strength, 0.0, 0.92 ) );
    light += ( tone * shine * inside * ( 0.3 + rim ) + c.rgb * line * 2.2 ) * strength;
  }
}
void mkLines( vec2 p, inout vec3 color, inout vec3 light ) {
  if ( mkGrid < 0.5 || mkGridAlpha <= 0.0 ) return;
  float wide = max( fwidth( p.x ), fwidth( p.y ) );
  float d;
  if ( mkGrid > 1.5 ) {
    vec2 id;
    vec2 q = abs( p - mkHexMiddle( p, id ) );
    d = 0.5 - max( dot( q, vec2( 0.5, 0.8660254 ) ), q.x );
  } else {
    vec2 g = abs( fract( p - 0.5 ) - 0.5 );
    d = min( g.x, g.y );
  }
  float line = 1.0 - smoothstep( 0.008, 0.008 + wide * 1.4, d );
  line *= 1.0 - smoothstep( 0.12, 0.4, wide );
  float bright = dot( color, vec3( 0.3, 0.6, 0.1 ) );
  color = mix( color, mix( color * 0.35, mkGridColor, 0.25 ), line * mkGridAlpha );
  light += mkGridColor * line * mkGridAlpha * mix( 0.05, 0.0, smoothstep( 0.0, 0.25, bright ) );
}
/* What the game master sees of the fog: hatching over places the players have not found. */
void mkFog( vec2 p, inout vec3 color ) {
  if ( mkUnseen <= 0.0 ) return;
  float seen = texture2D( bdView, p / bdSize ).g;
  float hide = mkUnseen * ( 1.0 - smoothstep( 0.3, 0.7, seen ) );
  float hatch = smoothstep( 0.35, 0.5, abs( fract( ( p.x + p.y ) * 1.5 ) - 0.5 ) * 2.0 );
  color = mix( color, vec3( 0.035, 0.05, 0.1 ), hide * mix( 0.5, 0.72, hatch ) );
}
void mkAll( vec2 p, inout vec3 color, inout vec3 light, inout float rough ) {
  mkLines( p, color, light );
  mkFill( mkZones, p, 1.0, 0.75, color, light );
  mkAreas( p, color, light, rough );
  mkFill( mkCells, p, mkFine, 1.0, color, light );
  mkFog( p, color );
}
`;

const GROUND_HEAD = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray gdAlbedo;
uniform sampler2DArray gdDetail;
uniform sampler2D gdCells;
uniform vec4 gdInfo[ ${MAX_LAYERS} ];
uniform vec4 gdMore[ ${MAX_LAYERS} ];
uniform sampler2D gdBackdrop;
uniform vec4 gdBackdropAt;
uniform float gdBackdropOn;
flat varying vec3 vGdOwn;
varying float vGdWet;

struct GdLayer { vec3 color; vec3 normal; float rough; float ao; float metal; float glow; float high; vec3 light; };

vec4 gdCell( ivec2 c ) { return texelFetch( gdCells, clamp( c, ivec2( 0 ), textureSize( gdCells, 0 ) - 1 ), 0 ); }
int gdLayer( vec4 cell ) { return int( cell.r * 255.0 + 0.5 ); }
float gdFlag( vec4 cell ) { return floor( cell.g * 255.0 + 0.5 ); }

void gdPattern( float kind, vec2 p, ivec2 own, int layer, inout GdLayer s ) {
  if ( kind < 0.5 ) return;
  if ( kind < 1.5 ) {
    vec2 q = p * 2.0;
    float dark = mod( floor( q.x ) + floor( q.y ), 2.0 );
    vec2 g = min( fract( q ), 1.0 - fract( q ) );
    float gap = 1.0 - smoothstep( 0.01, 0.035, min( g.x, g.y ) );
    s.color = mix( s.color, s.color * vec3( 0.13, 0.12, 0.15 ), dark );
    s.color *= 1.0 - gap * 0.5;
    s.rough = mix( s.rough, 0.7, gap );
  } else if ( kind < 2.5 ) {
    vec2 q = p * 7.0;
    vec2 id = floor( q );
    vec2 big = fract( p * 0.5 ) - 0.5;
    float r = length( big ) * 2.0;
    float a = atan( big.y, big.x );
    float ring = step( r, 0.86 ) - step( r, 0.74 ) + step( r, 0.4 + 0.12 * cos( a * 8.0 ) ) - step( r, 0.16 );
    float pick = bdHash( id + 3.0 );
    vec3 tile = mix( vec3( 0.75, 0.7, 0.58 ), vec3( 0.62, 0.56, 0.44 ), pick );
    vec3 blue = mix( vec3( 0.05, 0.22, 0.28 ), vec3( 0.09, 0.36, 0.4 ), pick );
    vec3 red = mix( vec3( 0.42, 0.13, 0.07 ), vec3( 0.52, 0.27, 0.08 ), pick );
    tile = mix( tile, blue, clamp( ring, 0.0, 1.0 ) );
    tile = mix( tile, red, step( r, 0.16 ) );
    tile = mix( tile, blue * 0.7, step( 0.93, max( abs( big.x ), abs( big.y ) ) * 2.0 ) );
    vec2 g = min( fract( q ), 1.0 - fract( q ) );
    float gap = 1.0 - smoothstep( 0.05, 0.12, min( g.x, g.y ) );
    s.color = mix( tile * ( 0.85 + 0.3 * bdHash( id ) ), vec3( 0.16, 0.14, 0.12 ), gap );
    s.rough = mix( 0.22 + 0.15 * pick, 0.9, gap );
  } else if ( kind < 3.5 ) {
    vec2 f = p - vec2( own );
    float edge = 9.0;
    if ( gdLayer( gdCell( own + ivec2( -1, 0 ) ) ) != layer ) edge = min( edge, f.x );
    if ( gdLayer( gdCell( own + ivec2( 1, 0 ) ) ) != layer ) edge = min( edge, 1.0 - f.x );
    if ( gdLayer( gdCell( own + ivec2( 0, -1 ) ) ) != layer ) edge = min( edge, f.y );
    if ( gdLayer( gdCell( own + ivec2( 0, 1 ) ) ) != layer ) edge = min( edge, 1.0 - f.y );
    vec2 q = fract( p * 2.0 + 0.5 ) - 0.5;
    float lozenge = abs( abs( q.x ) + abs( q.y ) - 0.32 );
    float gold = max( 1.0 - smoothstep( 0.015, 0.04, lozenge ), 1.0 - smoothstep( 0.05, 0.08, abs( q.x ) + abs( q.y ) ) ) * 0.4 * step( 0.24, edge );
    gold = max( gold, ( 1.0 - smoothstep( 0.02, 0.035, abs( edge - 0.12 ) ) ) * 0.9 );
    gold = max( gold, ( 1.0 - smoothstep( 0.008, 0.02, abs( edge - 0.2 ) ) ) * 0.7 );
    s.color = mix( s.color, vec3( 0.62, 0.42, 0.13 ), gold );
    s.rough = mix( s.rough, 0.45, gold );
  } else if ( kind < 4.5 ) {
    for ( int i = 0; i < 2; i ++ ) {
      vec2 q = p * ( i == 0 ? 2.3 : 6.1 );
      vec2 id = floor( q );
      vec2 star = vec2( bdHash( id + 5.0 ), bdHash( id + 11.0 ) ) * 0.7 + 0.15;
      float d = length( fract( q ) - star );
      float on = step( 0.55, bdHash( id + 23.0 ) );
      float beat = 0.6 + 0.4 * sin( bdTime * ( 0.6 + 2.0 * bdHash( id ) ) + bdHash( id + 1.0 ) * 6.28 );
      s.light += on * beat * ( 1.0 - smoothstep( 0.0, i == 0 ? 0.05 : 0.09, d ) ) * mix( vec3( 0.6, 0.75, 1.0 ), vec3( 1.0, 0.85, 0.6 ), bdHash( id + 2.0 ) ) * ( i == 0 ? 5.0 : 2.0 );
    }
    float haze = bdNoise( p * 0.6 + bdTime * 0.02 ) * bdNoise( p * 1.3 - 7.0 );
    s.light += vec3( 0.12, 0.08, 0.42 ) * smoothstep( 0.2, 0.6, haze ) * 0.6;
  } else if ( kind < 5.5 ) {
    float w = p.y * 3.0 + bdNoise( p * 1.6 ) * 0.35;
    float ridge = sin( w * 6.2831853 );
    s.color *= 0.72 + 0.28 * ridge;
    s.normal.z += cos( w * 6.2831853 ) * 0.55;
    s.ao *= 0.75 + 0.25 * ridge;
  } else if ( kind < 6.5 ) {
    vec2 f = fract( p );
    vec2 g = min( f, 1.0 - f );
    float seam = 1.0 - smoothstep( 0.012, 0.03, min( g.x, g.y ) );
    vec2 bolt = g - 0.1;
    float d = length( bolt );
    float rivet = 1.0 - smoothstep( 0.028, 0.038, d );
    s.color *= 1.0 - seam * 0.7;
    s.color = mix( s.color, s.color * 1.35, rivet );
    s.normal.xz += ( f.x < 0.5 ? 1.0 : -1.0 ) * vec2( bolt.x, 0.0 ) * rivet * 14.0 + ( f.y < 0.5 ? 1.0 : -1.0 ) * vec2( 0.0, bolt.y ) * rivet * 14.0;
    s.rough = mix( s.rough, 0.85, seam );
  } else if ( kind < 7.5 ) {
    vec2 q = p * 0.9;
    vec2 id = floor( q );
    vec2 m = fract( q ) - 0.5 + ( vec2( bdHash( id ), bdHash( id + 7.0 ) ) - 0.5 ) * 0.3;
    float r = length( m );
    float a = atan( m.y, m.x );
    float spoke = abs( fract( a * 1.5915494 + 0.1 * bdHash( id ) ) - 0.5 ) * r;
    float rings = abs( fract( r * 9.0 + 0.12 * cos( a * 10.0 ) ) - 0.5 );
    float silk = max( 1.0 - smoothstep( 0.0, 0.012, spoke ), 1.0 - smoothstep( 0.02, 0.09, rings ) ) * ( 1.0 - smoothstep( 0.5, 0.7, r ) );
    silk = max( silk, smoothstep( 0.62, 0.8, bdNoise( p * 2.1 ) ) * 0.5 );
    s.color = mix( s.color, vec3( 0.78, 0.8, 0.82 ), silk * 0.8 );
  } else if ( kind < 8.5 ) {
    for ( int i = 0; i < 3; i ++ ) {
      vec2 q = p * ( 4.0 + float( i ) * 1.7 ) + float( i ) * 3.7;
      vec2 id = floor( q );
      float a = bdHash( id + 4.0 ) * 6.28;
      vec2 m = fract( q ) - 0.5 - ( vec2( bdHash( id ), bdHash( id + 9.0 ) ) - 0.5 ) * 0.4;
      m = vec2( m.x * cos( a ) - m.y * sin( a ), m.x * sin( a ) + m.y * cos( a ) );
      float leaf = 1.0 - smoothstep( 0.2, 0.26, length( m * vec2( 1.0, 2.1 + abs( m.x ) * 3.0 ) ) );
      float tone = bdHash( id + 13.0 );
      vec3 hue = tone < 0.4 ? vec3( 0.55, 0.2, 0.04 ) : tone < 0.7 ? vec3( 0.62, 0.36, 0.06 ) : tone < 0.9 ? vec3( 0.36, 0.09, 0.03 ) : vec3( 0.3, 0.3, 0.06 );
      hue *= 0.7 + 0.5 * smoothstep( -0.2, 0.2, m.y );
      s.color = mix( s.color, hue, leaf * 0.9 );
      s.high = max( s.high, leaf * 0.8 );
    }
  } else if ( kind < 9.5 ) {
    float puff = bdNoise( p * 1.4 + bdTime * 0.03 ) * 0.6 + bdNoise( p * 3.7 ) * 0.4;
    s.color = mix( vec3( 0.62, 0.68, 0.86 ), vec3( 0.98 ), smoothstep( 0.2, 0.75, puff ) );
    s.light += vec3( 0.1, 0.12, 0.18 );
    s.rough = 1.0;
  }
}

GdLayer gdRead( int layer, vec2 uv, vec2 dx, vec2 dy ) {
  vec4 info = gdInfo[ layer ];
  vec4 a = textureGrad( gdAlbedo, vec3( uv * info.x, float( layer ) ), dx * info.x, dy * info.x );
  vec4 d = textureGrad( gdDetail, vec3( uv * info.x, float( layer ) ), dx * info.x, dy * info.x );
  GdLayer s;
  s.color = a.rgb;
  s.high = a.a;
  vec2 n = ( d.xy * 2.0 - 1.0 ) * info.z;
  s.normal = vec3( n.x, 1.0, n.y );
  s.rough = d.z * info.y;
  s.ao = d.w;
  s.metal = gdMore[ layer ].x;
  s.glow = info.w;
  s.light = vec3( 0.0 );
  return s;
}
GdLayer gdTop( vec2 p, ivec2 own ) {
  vec2 dx = dFdx( p ), dy = dFdy( p );
  vec4 me = gdCell( own );
  int l[ 4 ];
  float w[ 4 ];
  l[ 0 ] = l[ 1 ] = l[ 2 ] = l[ 3 ] = gdLayer( me );
  w[ 0 ] = 1.0; w[ 1 ] = w[ 2 ] = w[ 3 ] = 0.0;
  if ( gdFlag( me ) > 0.5 ) {
    /* Built floor: a clean edge, with a little earth and grass creeping over it. */
    vec2 f = p - vec2( own );
    float n = bdNoise( p * 4.3 ) * 0.6 + bdNoise( p * 11.0 ) * 0.4;
    ivec2 to = ivec2( f.x < 0.5 ? -1 : 1, f.y < 0.5 ? -1 : 1 );
    vec4 a = gdCell( own + ivec2( to.x, 0 ) );
    vec4 b = gdCell( own + ivec2( 0, to.y ) );
    float reach = 0.02 + 0.26 * n * n;
    if ( gdFlag( a ) < 0.5 ) { l[ 1 ] = gdLayer( a ); w[ 1 ] = 1.0 - smoothstep( reach * 0.4, reach, min( f.x, 1.0 - f.x ) ); }
    if ( gdFlag( b ) < 0.5 ) { l[ 2 ] = gdLayer( b ); w[ 2 ] = 1.0 - smoothstep( reach * 0.4, reach, min( f.y, 1.0 - f.y ) ); }
  } else {
    vec2 q = p - 0.5
      + ( vec2( bdNoise( p * 1.7 + 3.1 ), bdNoise( p.yx * 1.7 + 17.7 ) ) - 0.5 ) * 0.8
      + ( vec2( bdNoise( p * 6.3 + 1.0 ), bdNoise( p.yx * 6.3 + 9.0 ) ) - 0.5 ) * 0.26;
    ivec2 b = ivec2( floor( q ) );
    vec2 f = smoothstep( 0.16, 0.84, fract( q ) );
    float sum = 0.0;
    for ( int i = 0; i < 4; i ++ ) {
      ivec2 c = b + ivec2( i & 1, i >> 1 );
      vec4 cell = gdCell( c );
      bool outside = c.x < 0 || c.y < 0 || c.x >= int( bdSize.x ) || c.y >= int( bdSize.y );
      w[ i ] = outside || gdFlag( cell ) > 0.5 ? 0.0 : ( ( i & 1 ) == 1 ? f.x : 1.0 - f.x ) * ( ( i >> 1 ) == 1 ? f.y : 1.0 - f.y );
      l[ i ] = gdLayer( cell );
      sum += w[ i ];
    }
    if ( sum < 0.02 ) { l[ 0 ] = gdLayer( me ); w[ 0 ] = 1.0; }
  }
  for ( int i = 1; i < 4; i ++ )
    for ( int j = 0; j < i; j ++ )
      if ( l[ i ] == l[ j ] ) { w[ j ] += w[ i ]; w[ i ] = 0.0; }
  GdLayer s[ 4 ];
  float top = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    if ( w[ i ] < 0.004 ) { w[ i ] = 0.0; continue; }
    s[ i ] = gdRead( l[ i ], p, dx, dy );
    gdPattern( gdMore[ l[ i ] ].y, p, own, l[ i ], s[ i ] );
    /* The higher parts of a material win, so grass grows out of the gaps between stones. */
    w[ i ] = w[ i ] * 1.6 + s[ i ].high * smoothstep( 0.0, 0.2, w[ i ] );
    top = max( top, w[ i ] );
  }
  GdLayer r;
  r.color = vec3( 0.0 ); r.normal = vec3( 0.0 ); r.light = vec3( 0.0 );
  r.rough = r.ao = r.metal = r.glow = r.high = 0.0;
  float all = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    if ( w[ i ] <= 0.0 ) continue;
    float k = max( 0.0, w[ i ] - top + 0.28 );
    if ( k <= 0.0 ) continue;
    r.color += s[ i ].color * k; r.normal += s[ i ].normal * k; r.light += s[ i ].light * k;
    r.rough += s[ i ].rough * k; r.ao += s[ i ].ao * k; r.metal += s[ i ].metal * k; r.glow += s[ i ].glow * k;
    all += k;
  }
  all = max( all, 1e-4 );
  r.color /= all; r.normal = normalize( r.normal ); r.light /= all;
  r.rough /= all; r.ao /= all; r.metal /= all; r.glow /= all;
  return r;
}
GdLayer gdSide( vec3 p, vec3 n, ivec2 own ) {
  int layer = int( gdCell( own ).b * 255.0 + 0.5 );
  vec2 uv = abs( n.x ) > abs( n.z ) ? p.zy : p.xy;
  GdLayer s = gdRead( layer, uv, dFdx( uv ), dFdy( uv ) );
  vec3 across = abs( n.x ) > abs( n.z ) ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
  vec2 bend = s.normal.xz;
  if ( gdMore[ layer ].y > 9.5 ) {
    float y = p.y * 2.6 + bdNoise( vec2( uv.x * 0.8, p.y ) ) * 0.9;
    float band = bdNoise( vec2( y * 2.0, 4.0 ) );
    s.color *= 0.62 + 0.75 * band;
    s.color = mix( s.color, s.color * vec3( 1.2, 0.92, 0.7 ), smoothstep( 0.55, 0.8, bdNoise( vec2( y, 9.0 ) ) ) );
  }
  s.normal = normalize( n + across * bend.x + vec3( 0.0, 1.0, 0.0 ) * bend.y );
  return s;
}
`;

const GROUND_MAP = /* glsl */ `
vec3 gdN = normalize( vBdNormal );
ivec2 gdOwn = ivec2( vGdOwn.xy );
GdLayer gd;
bool gdIsTop = vGdOwn.z < 0.5;
vec2 gdMacroAt = gdIsTop ? vBdPos.xz : vBdPos.xy + vBdPos.zy;
float gdMacro = bdNoise( gdMacroAt * 0.21 + 5.0 ) * 0.6 + bdNoise( gdMacroAt * 0.63 ) * 0.4;
if ( gdIsTop ) {
  gd = gdTop( vBdPos.xz, gdOwn );
  vec2 gdBend = gd.normal.xz / max( gd.normal.y, 0.2 );
  gd.normal = normalize( gdN + vec3( gdBend.x, 0.0, gdBend.y ) );
} else gd = gdSide( vBdPos, gdN, gdOwn );
gd.color *= 0.78 + 0.44 * gdMacro;
vec3 gdLight = gd.light + gd.color * gd.glow * 3.0;
if ( gdBackdropOn > 0.0 && gdIsTop ) {
  vec2 q = ( vBdPos.xz - gdBackdropAt.xy ) / gdBackdropAt.zw;
  if ( q.x >= 0.0 && q.y >= 0.0 && q.x <= 1.0 && q.y <= 1.0 ) {
    vec4 pic = texture2D( gdBackdrop, vec2( q.x, 1.0 - q.y ) );
    gd.color = mix( gd.color, pic.rgb, gdBackdropOn * pic.a );
    gd.normal = normalize( mix( gd.normal, gdN, gdBackdropOn * pic.a ) );
    gd.rough = mix( gd.rough, 0.85, gdBackdropOn * pic.a );
    gd.metal *= 1.0 - gdBackdropOn * pic.a;
    gdLight *= 1.0 - gdBackdropOn * pic.a;
  }
}
/* Wet under and just above the water, with light dancing on the bottom. */
float gdWet = smoothstep( -0.09, 0.02, vGdWet );
gd.color *= mix( 1.0, 0.55, gdWet );
gd.rough = mix( gd.rough, gd.rough * 0.45, gdWet );
if ( vGdWet > 0.0 && gdIsTop ) {
  float a = bdNoise( vBdPos.xz * 2.6 + bdTime * 0.35 ), b = bdNoise( vBdPos.zx * 2.9 - bdTime * 0.31 );
  float web = pow( 1.0 - abs( a - b ) * 1.7, 16.0 );
  gd.color += gd.color * web * 0.85 * smoothstep( 0.0, 0.12, vGdWet ) * ( 1.0 - smoothstep( 0.25, 0.9, vGdWet ) );
}
gd.color *= mix( vec3( 1.0 ), vec3( 0.5, 0.78, 0.86 ), smoothstep( 0.05, 0.8, vGdWet ) );
if ( bdWet > 0.0 ) {
  /* Rain: everything gets smoother, and water stands in the hollows with rings in it. */
  gd.rough = mix( gd.rough, gd.rough * 0.62, bdWet );
  if ( gdIsTop && vGdWet <= 0.0 && gdN.y > 0.93 ) {
    float hollow = bdNoise( vBdPos.xz * 0.62 + 31.0 ) * 0.62 + bdNoise( vBdPos.xz * 2.3 ) * 0.26 + ( 1.0 - gd.ao ) * 0.3 + 0.05;
    float pool = bdWet * smoothstep( 0.55, 0.64, hollow );
    if ( pool > 0.0 ) {
      vec2 bend = vec2( 0.0 );
      for ( int i = 0; i < 2; i ++ ) {
        vec2 q = vBdPos.xz * ( 3.1 + float( i ) * 1.6 ) + float( i ) * 5.7;
        vec2 id = floor( q );
        float beat = bdTime * 1.1 + bdHash( id + float( i ) ) * 7.0;
        vec2 m = fract( q ) - 0.5 - ( vec2( bdHash( id + floor( beat ) ), bdHash( id + 9.0 + floor( beat ) ) ) - 0.5 ) * 0.4;
        beat = fract( beat );
        float r = length( m );
        bend += m / max( r, 0.01 ) * sin( ( r - beat * 0.45 ) * 42.0 ) * smoothstep( 0.09, 0.0, abs( r - beat * 0.45 ) ) * ( 1.0 - beat ) * 0.35;
      }
      gd.color *= 1.0 - pool * 0.5;
      gd.rough = mix( gd.rough, 0.05, pool );
      gd.normal = normalize( mix( gd.normal, vec3( bend.x, 1.0, bend.y ), pool ) );
    }
  }
}
if ( gdIsTop ) mkAll( vBdPos.xz, gd.color, gdLight, gd.rough );
diffuseColor = vec4( gd.color, 1.0 );
`;

const SHAPES: AreaShape[] = ['circle', 'cone', 'line', 'square'];
const LOOKS: AreaLook[] = ['plain', 'fire', 'ice', 'poison', 'holy', 'dark', 'web', 'lightning', 'mist', 'magic'];

function cellTexture(width: number, height: number, smooth = false): DataTexture {
  const texture = new DataTexture(new Uint8Array(width * height * 4), width, height, RGBAFormat, UnsignedByteType);
  texture.magFilter = texture.minFilter = smooth ? LinearFilter : NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

function setCells(texture: DataTexture, data: Uint8Array, width: number, height: number) {
  const image = texture.image as unknown as { data: Uint8Array; width: number; height: number };
  if (image.width !== width || image.height !== height) {
    texture.dispose();
    texture.image = { data, width, height } as unknown as typeof texture.image;
  } else image.data.set(data);
  texture.needsUpdate = true;
}

export interface Mark {
  color: string;
  alpha: number;
  cells: Iterable<number>;
}

export interface AreaMark {
  shape: AreaShape;
  x: number;
  z: number;
  facing: number;
  size: number;
  width?: number;
  color: string;
  look: AreaLook;
  strength?: number;
}

/** Everything drawn flat on the ground and on water: grid, marked cells, zones, spells. */
export class Markings {
  readonly uniforms = {
    mkGrid: { value: 1 },
    mkGridAlpha: { value: 0.5 },
    mkGridColor: { value: new Color('#ffffff') },
    mkCells: { value: cellTexture(1, 1) },
    mkZones: { value: cellTexture(1, 1) },
    mkSize: { value: new Vector2(1, 1) },
    mkFine: { value: 1 },
    mkAreaCount: { value: 0 },
    mkAreaA: { value: Array.from({ length: MAX_AREAS }, () => new Vector4()) },
    mkAreaB: { value: Array.from({ length: MAX_AREAS }, () => new Vector4()) },
    mkAreaC: { value: Array.from({ length: MAX_AREAS }, () => new Vector4()) },
    mkUnseen: { value: 0 },
  } satisfies Record<string, IUniform>;

  /** Colours groups of cells. Cell numbers are `row * columns + column`. */
  setMarks(marks: readonly Mark[], columns: number, rows: number, fine = 1) {
    this.paint(this.uniforms.mkCells.value, marks, columns, rows);
    this.uniforms.mkFine.value = fine;
  }

  setZones(marks: readonly Mark[], width: number, depth: number) {
    this.paint(this.uniforms.mkZones.value, marks, width, depth);
  }

  private paint(texture: DataTexture, marks: readonly Mark[], columns: number, rows: number) {
    const data = new Uint8Array(columns * rows * 4);
    const color = new Color();
    for (const mark of marks) {
      color.set(mark.color);
      const rgba = [color.r * 255, color.g * 255, color.b * 255, mark.alpha * 255];
      for (const cell of mark.cells) if (cell >= 0 && cell < columns * rows) data.set(rgba, cell * 4);
    }
    setCells(texture, data, columns, rows);
  }

  setAreas(areas: readonly AreaMark[]) {
    const { mkAreaA, mkAreaB, mkAreaC, mkAreaCount } = this.uniforms;
    const color = new Color();
    areas.slice(-MAX_AREAS).forEach((area, i) => {
      mkAreaA.value[i].set(area.x, area.z, area.facing, area.size);
      mkAreaB.value[i].set(SHAPES.indexOf(area.shape), area.width ?? 1, LOOKS.indexOf(area.look), area.strength ?? 1);
      color.set(area.color);
      mkAreaC.value[i].set(color.r, color.g, color.b, 1);
    });
    mkAreaCount.value = Math.min(areas.length, MAX_AREAS);
  }

  dispose() {
    this.uniforms.mkCells.value.dispose();
    this.uniforms.mkZones.value.dispose();
  }
}

export const MARKS_GLSL = MARKS;

/* -------------------------------------------------------------------- mesh */

export class Ground {
  readonly group = new Group();
  readonly material: MeshStandardMaterial;
  readonly layers: LayerSet;
  field: HeightField;
  private readonly cells = cellTexture(1, 1);
  private readonly backdrop = { value: cellTexture(1, 1) as Texture };
  private readonly backdropAt = { value: new Vector4(0, 0, 1, 1) };
  private readonly backdropOn = { value: 0 };
  private readonly chunks = new Map<string, Mesh>();
  private board: Board;
  private readonly fine: number;

  constructor(board: Board, look: BoardLook, marks: Markings, options: { textureSize: number; fine: number }) {
    this.board = board;
    this.fine = options.fine;
    this.field = new HeightField(board);
    this.layers = new LayerSet(options.textureSize);
    this.group.name = 'ground';
    this.material = look.adopt(new MeshStandardMaterial({ roughness: 1, metalness: 1 }));
    patchMaterial(this.material, {
      id: 'ground',
      uniforms: {
        ...marks.uniforms,
        gdAlbedo: this.layers.albedo,
        gdDetail: this.layers.detail,
        gdInfo: this.layers.info,
        gdMore: this.layers.more,
        gdCells: { value: this.cells },
        gdBackdrop: this.backdrop,
        gdBackdropAt: this.backdropAt,
        gdBackdropOn: this.backdropOn,
      },
      vertex: [
        ['#include <common>', '$&\nattribute vec4 own;\nflat varying vec3 vGdOwn;\nvarying float vGdWet;'],
        ['#include <begin_vertex>', '$&\nvGdOwn = own.xyz;\nvGdWet = own.w;'],
      ],
      fragment: [
        ['void main() {', `${MARKS}\n${GROUND_HEAD}\n$&`],
        ['#include <map_fragment>', GROUND_MAP],
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( gd.rough, 0.04, 1.0 );'],
        ['#include <metalnessmap_fragment>', 'float metalnessFactor = gd.metal;'],
        [
          '#include <normal_fragment_maps>',
          'normal = normalize( ( viewMatrix * vec4( gd.normal, 0.0 ) ).xyz );',
        ],
        ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += gdLight;'],
        [
          '#include <aomap_fragment>',
          'reflectedLight.indirectDiffuse *= gd.ao;\nreflectedLight.indirectSpecular *= gd.ao;\nreflectedLight.directDiffuse *= mix( 0.75, 1.0, gd.ao );',
        ],
      ],
    });
    this.build();
  }

  /** Follows a changed board and rebuilds only the parts that differ. Returns true when the shape changed. */
  setBoard(board: Board): boolean {
    const old = this.board;
    if (board === old) return false;
    this.board = board;
    const same = old.width === board.width && old.depth === board.depth;
    // Bridges are part of the walkable surface, so the field follows the props too.
    if (same && old.ground === board.ground && old.height === board.height) {
      if (old.props !== board.props) this.field = new HeightField(board);
      return false;
    }
    const before = this.field;
    this.field = new HeightField(board);
    this.fillCells();
    if (!same || before.floor !== this.field.floor) {
      this.clear();
      this.buildAll();
      return true;
    }
    const dirty = new Set<string>();
    for (let i = 0; i < board.ground.length; i++) {
      if (board.ground[i] === old.ground[i] && board.height[i] === old.height[i]) continue;
      const x = i % board.width;
      const z = Math.floor(i / board.width);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) dirty.add(`${Math.floor((x + dx) / CHUNK)},${Math.floor((z + dz) / CHUNK)}`);
    }
    for (const key of dirty) {
      const [cx, cz] = key.split(',').map(Number);
      if (cx >= 0 && cz >= 0 && cx * CHUNK < board.width && cz * CHUNK < board.depth) this.buildChunk(cx, cz);
    }
    return true;
  }

  setBackdrop(texture: Texture | null, at?: { x: number; z: number; width: number; depth: number; opacity: number }) {
    if (texture && at) {
      texture.colorSpace = SRGBColorSpace;
      this.backdrop.value = texture;
      this.backdropAt.value.set(at.x, at.z, at.width, at.depth);
      this.backdropOn.value = at.opacity;
    } else this.backdropOn.value = 0;
  }

  private build() {
    this.fillCells();
    this.buildAll();
  }

  private buildAll() {
    for (let cz = 0; cz * CHUNK < this.board.depth; cz++)
      for (let cx = 0; cx * CHUNK < this.board.width; cx++) this.buildChunk(cx, cz);
  }

  private fillCells() {
    const { width, depth, ground } = this.board;
    const used = new Set(ground.filter((code) => code !== VOID));
    this.layers.prepare([...used].map(terrainByCode));
    const data = new Uint8Array(width * depth * 4);
    for (let i = 0; i < ground.length; i++) {
      if (ground[i] === VOID) {
        data[i * 4 + 1] = EMPTY;
        continue;
      }
      const terrain = terrainByCode(ground[i]);
      data[i * 4] = this.layers.ground(terrain);
      data[i * 4 + 1] = terrain.laid ? LAID : 0;
      data[i * 4 + 2] = this.layers.cliff(terrain);
      data[i * 4 + 3] = 255;
    }
    setCells(this.cells, data, width, depth);
  }

  private buildChunk(cx: number, cz: number) {
    const key = `${cx},${cz}`;
    const old = this.chunks.get(key);
    // Very large boards are looked at from farther away, so their ground can do with fewer triangles.
    const fine = this.board.ground.length > 2500 ? Math.min(4, this.fine) : this.fine;
    const geometry = chunkGeometry(this.board, this.field, cx, cz, fine);
    if (!geometry) {
      if (old) {
        old.geometry.dispose();
        this.group.remove(old);
        this.chunks.delete(key);
      }
      return;
    }
    if (old) {
      old.geometry.dispose();
      old.geometry = geometry;
      return;
    }
    const mesh = new Mesh(geometry, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.chunks.set(key, mesh);
    this.group.add(mesh);
  }

  private clear() {
    for (const mesh of this.chunks.values()) mesh.geometry.dispose();
    this.chunks.clear();
    this.group.clear();
  }

  dispose() {
    this.clear();
    this.material.dispose();
    this.cells.dispose();
    this.layers.dispose();
  }
}

const SIDES = [
  { dx: 0, dz: -1 },
  { dx: 1, dz: 0 },
  { dx: 0, dz: 1 },
  { dx: -1, dz: 0 },
] as const;

function chunkGeometry(board: Board, field: HeightField, cx: number, cz: number, fine: number): BufferGeometry | null {
  const { width, depth } = board;
  const position: number[] = [];
  const normal: number[] = [];
  const own: number[] = [];
  const index: number[] = [];
  const wetAt = (x: number, z: number, y: number) => {
    // The nearest liquid around the point decides how wet the ground is.
    let wet = -9;
    const px = Math.floor(x);
    const pz = Math.floor(z);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = px + dx;
        const nz = pz + dz;
        if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue;
        const level = field.liquid[nz * width + nx];
        if (level === -Infinity) continue;
        const gap = Math.max(0, Math.max(nx - x, x - nx - 1), Math.max(nz - z, z - nz - 1));
        if (gap < 0.75) wet = Math.max(wet, level - y - gap * 0.12);
      }
    return wet;
  };
  const hasLiquid = field.liquid.some((level) => level > -Infinity);

  for (let z = cz * CHUNK; z < Math.min(depth, (cz + 1) * CHUNK); z++)
    for (let x = cx * CHUNK; x < Math.min(width, (cx + 1) * CHUNK); x++) {
      const cell = z * width + x;
      if (board.ground[cell] === VOID) continue;
      const n = field.plain[cell] ? 1 : fine;
      const start = position.length / 3;
      const e = 0.5 / fine;
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const v = j / n;
          const y = field.inCell(cell, u, v);
          position.push(x + u, y, z + v);
          if (n === 1) normal.push(0, 1, 0);
          else {
            const u0 = Math.max(0, u - e);
            const u1 = Math.min(1, u + e);
            const v0 = Math.max(0, v - e);
            const v1 = Math.min(1, v + e);
            const sx = (field.inCell(cell, u1, v) - field.inCell(cell, u0, v)) / (u1 - u0);
            const sz = (field.inCell(cell, u, v1) - field.inCell(cell, u, v0)) / (v1 - v0);
            const length = Math.hypot(sx, 1, sz);
            normal.push(-sx / length, 1 / length, -sz / length);
          }
          own.push(x, z, 0, hasLiquid ? wetAt(x + u, z + v, y) : -9);
        }
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = start + j * (n + 1) + i;
          const b = a + 1;
          const c = a + n + 1;
          const d = c + 1;
          // Turn the diagonal so that slopes stay smooth.
          if ((i + j) % 2) index.push(a, c, b, b, c, d);
          else index.push(a, c, d, a, d, b);
        }
      for (const side of SIDES) {
        const nx = x + side.dx;
        const nz = z + side.dz;
        const open = field.isVoid(nx, nz);
        const other = nz * width + nx;
        cliff(board, field, cell, x, z, side, open ? -1 : other, fine, position, normal, own, index);
      }
    }
  if (!index.length) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('own', new BufferAttribute(new Float32Array(own), 4));
  geometry.setIndex(new BufferAttribute(new Uint32Array(index), 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

/** The upright face between a cell and a lower neighbour, or down to the slab at the rim of the board. */
function cliff(
  board: Board,
  field: HeightField,
  cell: number,
  x: number,
  z: number,
  side: { dx: number; dz: number },
  other: number,
  fine: number,
  position: number[],
  normal: number[],
  own: number[],
  index: number[],
) {
  const n = fine;
  const tops: number[] = [];
  const feet: number[] = [];
  let gap = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Seen from outside, the face runs from left to right.
    const u = side.dx === 0 ? (side.dz > 0 ? t : 1 - t) : side.dx > 0 ? 1 : 0;
    const v = side.dz === 0 ? (side.dx > 0 ? 1 - t : t) : side.dz > 0 ? 1 : 0;
    const top = field.inCell(cell, u, v);
    const foot =
      other < 0
        ? field.floor
        : field.inCell(other, side.dx > 0 ? 0 : side.dx < 0 ? 1 : u, side.dz > 0 ? 0 : side.dz < 0 ? 1 : v);
    tops.push(top);
    feet.push(Math.min(top, foot));
    gap = Math.max(gap, top - foot);
  }
  if (gap < 0.004) return;
  const terrain = terrainByCode(board.ground[cell]);
  const wild = !terrain.laid && gap > 0.2 && (terrain.cliff === 'rock' || terrain.cliff === 'earth' || terrain.cliff === 'sand' || terrain.cliff === 'snow');
  const rows = wild ? Math.min(18, Math.max(2, Math.round(gap / 0.3))) : 1;
  const start = position.length / 3;
  const push = terrain.cliff === 'rock' ? 1 : terrain.cliff === 'snow' ? 0.7 : 0.5;
  const at = (i: number, j: number): [number, number, number] => {
    const t = i / n;
    const px = x + (side.dx === 0 ? (side.dz > 0 ? t : 1 - t) : side.dx > 0 ? 1 : 0);
    const pz = z + (side.dz === 0 ? (side.dx > 0 ? 1 - t : t) : side.dz > 0 ? 1 : 0);
    const y = tops[i] + (feet[i] - tops[i]) * (j / rows);
    if (!wild) return [px, y, pz];
    const [ox, oz] = crag(px, y, pz);
    const hold = Math.min(1, (tops[i] - y) / 0.28) * Math.min(1, 0.35 + (y - feet[i]) / 0.3) * push;
    return [px + ox * hold, y, pz + oz * hold];
  };
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= n; i++) {
      const p = at(i, j);
      position.push(...p);
      if (wild) {
        const l = at(Math.max(0, i - 1), j);
        const r = at(Math.min(n, i + 1), j);
        const u = at(i, Math.max(0, j - 1));
        const d = at(i, Math.min(rows, j + 1));
        const ax = r[0] - l[0];
        const ay = r[1] - l[1];
        const az = r[2] - l[2];
        const bx = u[0] - d[0];
        const by = u[1] - d[1];
        const bz = u[2] - d[2];
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const length = Math.hypot(nx, ny, nz);
        if (length < 1e-6) [nx, ny, nz] = [side.dx, 0, side.dz];
        else [nx, ny, nz] = [nx / length, ny / length, nz / length];
        normal.push(nx, ny, nz);
      } else normal.push(side.dx, 0, side.dz);
      own.push(x, z, 1, -9);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const a = start + j * (n + 1) + i;
      const b = a + 1;
      const c = a + n + 1;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
}
