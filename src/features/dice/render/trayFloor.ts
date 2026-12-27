/** What a tray adds to its floor: emblem, line along the rim, rings where dice land, and a night sky. */
import { Color, Vector3, Vector4, type MeshStandardMaterial, type Texture } from 'three';
import { patchMaterial } from '@/three';
import type { TrayDesign } from '../design/types';
import { SPREAD } from './print';

const RINGS = 8;
const STYLES = { print: 0, gold: 1, glow: 2, stitch: 3 } as const;

export interface FloorExtras {
  /** A die has landed. Strength from 0 to 1. */
  ring(x: number, z: number, strength: number, color?: string): void;
  update(delta: number, time: number): void;
}

export function dressFloor(
  material: MeshStandardMaterial,
  design: TrayDesign,
  emblem: { mark: Texture | null; picture: Texture | null },
  radius: number,
  blank: Texture,
): FloorExtras {
  const rings = Array.from({ length: RINGS }, () => new Vector4(0, 0, 99, 0));
  const colors = Array.from({ length: RINGS }, () => new Vector3());
  const time = { value: 0 };
  const liquid = design.floor === 'water';
  const stars = design.floor === 'stars';
  let next = 0;
  const flags = `
    #define FLOOR_STYLE ${STYLES[design.emblemStyle]}
    #define FLOOR_RINGS ${RINGS}
    ${emblem.mark ? '#define FLOOR_EMBLEM' : ''}
    ${emblem.picture ? '#define FLOOR_PICTURE' : ''}
    ${liquid ? '#define FLOOR_LIQUID' : ''}
    ${stars ? '#define FLOOR_STARS' : ''}
    ${design.trim ? '#define FLOOR_LINE' : ''}`;

  patchMaterial(material, {
    id: `tray:${design.emblemStyle}${emblem.mark ? 'm' : ''}${emblem.picture ? 'p' : ''}${liquid ? 'l' : ''}${stars ? 's' : ''}${design.trim ? 't' : ''}`,
    uniforms: {
      floorMark: { value: emblem.mark ?? blank },
      floorPicture: { value: emblem.picture ?? blank },
      floorRadius: { value: radius },
      floorInk: { value: new Color(design.emblemColor) },
      floorLine: { value: new Color(design.trim ?? '#000000') },
      floorAccent: { value: new Color(design.floorAccent) },
      floorRings: { value: rings },
      floorRingColors: { value: colors },
      floorTime: time,
    },
    vertex: [
      ['#include <common>', '$&\nattribute float aEdge;\nvarying vec4 vFloor;'],
      ['#include <project_vertex>', '$&\nvFloor = vec4( ( modelMatrix * vec4( transformed, 1.0 ) ).xyz, aEdge );'],
    ],
    fragment: [
      [
        '#include <common>',
        `$&
        ${flags}
        varying vec4 vFloor;
        uniform sampler2D floorMark;
        uniform sampler2D floorPicture;
        uniform float floorRadius;
        uniform vec3 floorInk;
        uniform vec3 floorLine;
        uniform vec3 floorAccent;
        uniform vec4 floorRings[ FLOOR_RINGS ];
        uniform vec3 floorRingColors[ FLOOR_RINGS ];
        uniform float floorTime;
        float floorMarkAmount = 0.0;
        float floorLineAmount = 0.0;
        vec3 floorGlow = vec3( 0.0 );
        #ifdef FLOOR_STARS
          vec3 floorHash( vec2 p ) {
            vec3 q = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
            q += dot( q, q.yxz + 33.33 );
            return fract( ( q.xxy + q.yxx ) * q.zyx );
          }
          float floorNoise( vec2 p ) {
            vec2 i = floor( p ), f = fract( p );
            f = f * f * ( 3.0 - 2.0 * f );
            return mix( mix( floorHash( i ).x, floorHash( i + vec2( 1.0, 0.0 ) ).x, f.x ), mix( floorHash( i + vec2( 0.0, 1.0 ) ).x, floorHash( i + 1.0 ).x, f.x ), f.y );
          }
          float floorClouds( vec2 p ) {
            float s = 0.0, a = 0.5;
            for ( int i = 0; i < 5; i ++ ) { s += a * floorNoise( p ); p = mat2( 1.6, 1.2, - 1.2, 1.6 ) * p; a *= 0.5; }
            return s;
          }
          /* The sky lies far below the glass, so it shifts as the eye moves. */
          vec3 floorSky( vec3 at, vec3 eye ) {
            vec3 v = normalize( eye - at );
            vec2 slide = - v.xz / max( v.y, 0.2 );
            vec3 sky = vec3( 0.0 );
            vec2 deep = at.xz + slide * 7.0;
            float c = floorClouds( deep * 0.22 + floorTime * 0.006 );
            float d = floorClouds( deep * 0.31 - c * 1.8 + 7.0 );
            sky += diffuse * 0.35 * smoothstep( 0.25, 0.9, c );
            sky += floorAccent * pow( smoothstep( 0.35, 0.95, d ), 2.0 ) * 1.3;
            sky += ( diffuse + floorAccent ) * pow( smoothstep( 0.55, 1.0, c * d * 2.6 ), 2.0 ) * 0.9;
            for ( int k = 0; k < 3; k ++ ) {
              float s = 1.1 + float( k ) * 1.3;
              vec2 p = ( at.xz + slide * ( 2.0 + float( k ) * 2.4 ) ) * s + float( k ) * 17.0;
              vec2 id = floor( p );
              vec3 h = floorHash( id );
              float r = length( fract( p ) - 0.2 - h.yz * 0.6 );
              float w = max( fwidth( p.x ), 0.02 );
              float twinkle = 0.65 + 0.35 * sin( floorTime * ( 1.0 + h.x * 2.0 ) + h.y * 40.0 );
              float size_ = 0.012 + 0.05 * pow( h.x, 6.0 );
              sky += smoothstep( size_ + w, size_ * 0.3, r ) * step( 0.45, h.z ) * mix( vec3( 1.0 ), floorAccent + 0.4, h.y * 0.5 ) * twinkle * ( 0.6 + 3.0 * pow( h.x, 4.0 ) );
            }
            return sky;
          }
        #endif`,
      ],
      ...((liquid
        ? [['vec3 triP = vTriPos * triScale;', 'vec3 triP = ( vTriPos + vec3( floorTime * 0.12, 0.0, floorTime * 0.07 ) + 0.06 * sin( vTriPos.zyx * 1.7 + floorTime * 0.8 ) ) * triScale;']]
        : []) as [string, string][]),
      [
        '#include <color_fragment>',
        `$&
        {
          float edge_ = vFloor.w;
          float fine = max( fwidth( edge_ ), 1e-4 );
          /* The second colour gathers under the rim, and so does the shade. */
          #ifndef FLOOR_STARS
            diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * floorAccent * 1.6, 0.55 * ( 1.0 - smoothstep( 0.0, floorRadius * 0.75, edge_ ) ) );
          #endif
          diffuseColor.rgb *= mix( 0.42, 1.0, smoothstep( - 0.1, 1.5, edge_ ) );
          #ifdef FLOOR_LINE
            floorLineAmount = max( smoothstep( 0.05 + fine, 0.05 - fine * 0.5, abs( edge_ - 0.62 ) ), smoothstep( 0.018 + fine, 0.018 - fine * 0.5, abs( edge_ - 0.82 ) ) );
          #endif
          vec2 e = vFloor.xz / floorRadius;
          float halo = 0.0;
          #if defined( FLOOR_EMBLEM ) || defined( FLOOR_PICTURE )
            vec2 markUv = clamp( e * 0.5 + 0.5, 0.001, 0.999 );
            float inside_ = step( max( abs( e.x ), abs( e.y ) ), 0.998 );
          #endif
          #ifdef FLOOR_EMBLEM
            float d = ( texture2D( floorMark, markUv ).r - 0.5 ) * ${(SPREAD * 2).toFixed(3)};
            float soft = max( fwidth( e.x ) + fwidth( e.y ), 0.0015 ) * 0.5;
            floorMarkAmount = smoothstep( - soft, soft, d ) * inside_;
            halo = exp( min( d, 0.0 ) * 26.0 ) * inside_ * step( - 0.185, d );
          #endif
          #ifdef FLOOR_PICTURE
            vec4 pic = texture2D( floorPicture, markUv );
            diffuseColor.rgb = mix( diffuseColor.rgb, pic.rgb / max( pic.a, 1e-3 ) * ( 0.75 + 0.25 * diffuseColor.rgb ), pic.a * inside_ * 0.94 );
          #endif
          #ifdef FLOOR_EMBLEM
            #if FLOOR_STYLE == 0
              diffuseColor.rgb = mix( diffuseColor.rgb, floorInk * ( 0.6 + 0.4 * diffuseColor.g / max( diffuse.g, 0.02 ) ), floorMarkAmount * 0.88 );
            #elif FLOOR_STYLE == 1
              diffuseColor.rgb = mix( diffuseColor.rgb, floorInk, floorMarkAmount );
              floorGlow += floorInk * floorMarkAmount * 0.12;
            #elif FLOOR_STYLE == 2
              diffuseColor.rgb = mix( diffuseColor.rgb, floorInk * 0.2, floorMarkAmount );
              float breath = 0.8 + 0.2 * sin( floorTime * 0.9 );
              floorGlow += floorInk * ( floorMarkAmount * 0.95 + halo * ( 1.0 - floorMarkAmount ) * 0.12 ) * breath;
            #else
              float thread = 0.62 + 0.38 * sin( ( e.x + e.y * 0.6 ) * floorRadius * 46.0 );
              diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.35 * halo * ( 1.0 - floorMarkAmount ) ), floorInk * thread, floorMarkAmount );
            #endif
          #endif
          diffuseColor.rgb = mix( diffuseColor.rgb, floorLine, floorLineAmount );
          floorGlow += floorLine * floorLineAmount * 0.08;
          #ifdef FLOOR_STARS
            floorGlow += floorSky( vFloor.xyz, cameraPosition ) * ( 1.0 - floorLineAmount ) * ( 1.0 - floorMarkAmount );
            diffuseColor.rgb = mix( vec3( 0.004, 0.005, 0.012 ), diffuseColor.rgb, max( floorMarkAmount, floorLineAmount ) );
          #endif
        }`,
      ],
      [
        '#include <normal_fragment_begin>',
        `$&
        roughnessFactor = mix( roughnessFactor, 0.26, floorLineAmount );
        metalnessFactor = mix( metalnessFactor, 1.0, floorLineAmount );
        #if FLOOR_STYLE == 1
          roughnessFactor = mix( roughnessFactor, 0.25, floorMarkAmount );
          metalnessFactor = mix( metalnessFactor, 1.0, floorMarkAmount );
        #elif FLOOR_STYLE == 3
          roughnessFactor = mix( roughnessFactor, 0.55, floorMarkAmount );
        #endif`,
      ],
      [
        '#include <clearcoat_normal_fragment_begin>',
        `{
          vec2 tilt = vec2( 0.0 );
          for ( int i = 0; i < FLOOR_RINGS; i ++ ) {
            vec4 r = floorRings[ i ];
            if ( r.w <= 0.0 || r.z > 3.0 ) continue;
            vec2 o = vFloor.xz - r.xy;
            float d = length( o );
            #ifdef FLOOR_LIQUID
              float front = r.z * 5.0;
              float wave = sin( ( d - front ) * 5.5 ) * exp( - pow( ( d - front ) * 0.9, 2.0 ) ) * exp( - r.z * 1.3 );
              tilt += normalize( o + 1e-4 ) * wave * r.w * 0.55;
            #endif
            float glow_ = exp( - pow( ( d - r.z * 7.0 ) / ( 0.16 + r.z * 0.5 ), 2.0 ) ) * exp( - r.z * 3.2 );
            floorGlow += floorRingColors[ i ] * glow_ * r.w * 2.6;
          }
          normal = normalize( normal + ( viewMatrix * vec4( tilt.x, 0.0, tilt.y, 0.0 ) ).xyz );
        }
        $&`,
      ],
      ['#include <lights_physical_fragment>', 'totalEmissiveRadiance += floorGlow;\n$&'],
    ],
  });

  const tint = new Color();
  return {
    ring(x, z, strength, color) {
      rings[next].set(x, z, 0, strength);
      if (color) tint.set(color);
      else tint.setRGB(0, 0, 0);
      colors[next].set(tint.r, tint.g, tint.b);
      next = (next + 1) % RINGS;
    },
    update(delta, now) {
      time.value = now;
      for (const r of rings) if (r.w > 0) r.z += delta;
    },
  };
}
