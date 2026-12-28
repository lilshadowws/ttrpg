import { ShaderChunk } from 'three';

/**
 * SOFT SHADOWS
 * Crisp where a thing touches the ground and softer the farther the shadow falls, like real sunlight. First a few
 * looks into the shadow map tell how far away the thing is that throws the shadow, then the blur gets that size.
 * Places without anything in the way stop after the first looks, so most of the picture stays cheap.
 *
 * It takes the place of three's hard `BasicShadowMap`, which nothing here uses. Views that did not ask for it keep
 * the usual filter.
 */
const SOFT = /* glsl */ `
  float softTurn() { return fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853; }
  vec2 softSpot( int i, float count, float turn ) {
    float a = float( i ) * 2.3999632 + turn;
    return vec2( cos( a ), sin( a ) ) * sqrt( ( float( i ) + 0.5 ) / count );
  }
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    shadowCoord.xyz /= shadowCoord.w;
    /* How the lit surface itself leans, so that a wide blur does not find the surface in its own way. */
    vec3 px = dFdx( shadowCoord.xyz ), py = dFdy( shadowCoord.xyz );
    float det = px.x * py.y - px.y * py.x;
    vec2 lean = abs( det ) > 1e-13 ? vec2( py.y * px.z - px.y * py.z, px.x * py.z - py.x * px.z ) / det : vec2( 0.0 );
    lean = clamp( lean, vec2( -0.45 ), vec2( 0.45 ) );
    shadowCoord.z += shadowBias;
    if ( any( lessThan( shadowCoord.xyz, vec3( 0.0 ) ) ) || any( greaterThan( shadowCoord.xyz, vec3( 1.0 ) ) ) ) return 1.0;
    float texel = 1.0 / shadowMapSize.x;
    float turn = softTurn();
    float size = shadowRadius * texel;
    if ( shadowRadius < 1.0 ) {
      float widest = max( shadowRadius * 0.045, texel * 2.0 );
      float sum = 0.0, found = 0.0;
      for ( int i = 0; i < 8; i ++ ) {
        vec2 off = softSpot( i, 8.0, turn ) * widest;
        float d = textureLod( shadowMap, shadowCoord.xy + off, 0.0 ).r;
        if ( d < shadowCoord.z + dot( lean, off ) - 0.0002 ) { sum += d; found += 1.0; }
      }
      if ( found < 0.5 ) return 1.0;
      size = clamp( ( shadowCoord.z - sum / found ) * shadowRadius, texel * 1.3, widest );
    }
    float open = 0.0;
    for ( int i = 0; i < 12; i ++ ) {
      vec2 off = softSpot( i, 12.0, turn + 1.7 ) * size;
      open += step( shadowCoord.z + dot( lean, off ), textureLod( shadowMap, shadowCoord.xy + off, 0.0 ).r );
    }
    return mix( 1.0, open / 12.0, shadowIntensity );
  }
`;

let installed = false;

export function installSoftShadows() {
  if (installed) return;
  installed = true;
  const chunk = ShaderChunk.shadowmap_pars_fragment;
  // Of the functions for the kinds of shadow, the plain one stands last.
  const from = chunk.lastIndexOf('float getShadow(');
  let to = chunk.indexOf('{', from);
  for (let depth = 0; to > 0 && to < chunk.length; to++) {
    if (chunk[to] === '{') depth++;
    else if (chunk[to] === '}' && --depth === 0) break;
  }
  if (from < 0 || !chunk.slice(from, to).includes('sampler2D shadowMap') || chunk.slice(from, to).includes('variance')) {
    console.warn('Soft shadows do not fit this version of three. Shadows stay hard.');
    return;
  }
  (ShaderChunk as Record<string, string>).shadowmap_pars_fragment = `${chunk.slice(0, from)}${SOFT}${chunk.slice(to + 1)}`;
}
