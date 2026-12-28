import { BackSide, Color, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, type ColorRepresentation, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';

/**
 * SKY
 * A sky that is worked out instead of photographed, in high dynamic range: the sun is many times brighter than the
 * clouds. The same sky is what you see behind the scene, what metal and water mirror, and where the soft light from
 * all around comes from. That light is baked once when the sky changes, so it costs nothing per frame.
 */
export interface SkyLook {
  top: ColorRepresentation;
  horizon: ColorRepresentation;
  /** Below the horizon. It lights the undersides of things. */
  below: ColorRepresentation;
  sun: { color: ColorRepresentation; from: readonly [number, number, number]; power: number; size?: number } | null;
  /** Colour of the light around the horizon on the side of the sun. */
  glow?: ColorRepresentation;
  glowPower?: number;
  /** 0 clear to 1 overcast. */
  clouds: number;
  cloudLight?: ColorRepresentation;
  cloudDark?: ColorRepresentation;
  /** 0 none to 1 a sky full of stars. */
  stars?: number;
}

const FRAGMENT = /* glsl */ `
varying vec3 vWay;
uniform vec3 top, horizon, below, sunColor, sunWay, glowColor, cloudLight, cloudDark;
uniform float sunPower, sunSize, clouds, stars, time, disc;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + 1.0 ), f.x ), f.y ); }
const mat2 TURN = mat2( 0.8, 0.6, -0.6, 0.8 );
float fbm( vec2 p ) { float v = 0.0, a = 0.5; for ( int i = 0; i < 4; i ++ ) { v += a * noise( p ); p = TURN * p * 2.07 + 3.1; a *= 0.5; } return v / 0.9375; }
void main() {
  vec3 way = normalize( vWay );
  float h = way.y;
  float near = max( dot( way, sunWay ), 0.0 );
  vec3 color = h > 0.0 ? mix( horizon, top, pow( h, 0.55 ) ) : mix( horizon, below, smoothstep( 0.0, 0.35, - h ) );
  /* Warm light low in the sky, on the side of the sun. */
  float side = 0.5 + 0.5 * dot( normalize( way.xz + 1e-4 ), normalize( sunWay.xz + 1e-4 ) );
  color += glowColor * exp( - abs( h ) * 5.0 ) * side * side * side;
  float veil = 0.0;
  if ( h > 0.0 && clouds > 0.0 ) {
    vec2 at = way.xz / ( h + 0.12 ) * 1.1 + vec2( time * 0.004, time * 0.0016 );
    float n = fbm( at );
    float edge = mix( 0.72, 0.26, clouds );
    veil = smoothstep( edge, edge + 0.26, n ) * smoothstep( 0.0, 0.16, h );
    float lit = clamp( 0.55 + ( n - noise( at * 2.07 + sunWay.xz * 0.35 ) ) * 0.9 + near * near * 0.3, 0.0, 1.0 );
    color = mix( color, mix( cloudDark, cloudLight, lit ) + sunColor * pow( near, 10.0 ) * 0.35 * ( 1.0 - clouds * 0.7 ), veil * 0.92 );
  }
  if ( stars > 0.0 && disc > 0.5 && h > -0.1 ) {
    vec3 a = abs( way );
    vec2 q = ( a.x > a.y && a.x > a.z ? way.yz / a.x : a.y > a.z ? way.xz / a.y : way.xy / a.z ) * 70.0;
    vec2 id = floor( q );
    float pick = hash( id + 17.0 );
    vec2 m = fract( q ) - 0.5 - ( vec2( hash( id ), hash( id + 5.0 ) ) - 0.5 ) * 0.7;
    float star = step( 0.86, pick ) * smoothstep( 0.1, 0.0, length( m ) ) * ( 0.75 + 0.25 * sin( time * 1.7 + pick * 90.0 ) );
    color += star * stars * ( 1.0 - veil ) * mix( vec3( 0.7, 0.85, 1.2 ), vec3( 1.2, 0.95, 0.75 ), hash( id + 2.0 ) ) * ( 0.4 + 3.0 * pow( hash( id + 9.0 ), 5.0 ) ) * smoothstep( -0.02, 0.25, h );
  }
  float open = 1.0 - veil * 0.85;
  color += sunColor * sunPower * ( pow( near, 260.0 ) * 0.16 + pow( near, 24.0 ) * 0.012 ) * open;
  color += sunColor * sunPower * disc * smoothstep( cos( sunSize ), cos( sunSize * 0.75 ), dot( way, sunWay ) ) * open * smoothstep( -0.03, 0.03, h );
  gl_FragColor = vec4( color, 1.0 );
}`;

export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;
  private target: WebGLRenderTarget | null = null;

  constructor() {
    const color = () => ({ value: new Color(0, 0, 0) });
    this.mesh = new Mesh(
      new SphereGeometry(1, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: color(), horizon: color(), below: color(), sunColor: color(), glowColor: color(), cloudLight: color(), cloudDark: color(),
          sunWay: { value: new Vector3(0, 1, 0) }, sunPower: { value: 0 }, sunSize: { value: 0.03 }, clouds: { value: 0 }, stars: { value: 0 }, time: { value: 0 }, disc: { value: 1 },
        },
        // Always around the camera and behind everything else.
        vertexShader: `varying vec3 vWay; void main() { vWay = position;
          gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position.z = gl_Position.w * 0.999999; }`,
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.name = 'sky';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
    this.mesh.raycast = () => {};
  }

  /** Paints the sky and gives the light it throws on everything. */
  set(renderer: WebGLRenderer, look: SkyLook): Texture {
    const u = this.mesh.material.uniforms;
    (u.top.value as Color).set(look.top);
    (u.horizon.value as Color).set(look.horizon);
    (u.below.value as Color).set(look.below);
    (u.sunColor.value as Color).set(look.sun?.color ?? '#000000');
    (u.sunWay.value as Vector3).set(...(look.sun?.from ?? [0, 1, 0])).normalize();
    u.sunPower.value = look.sun?.power ?? 0;
    u.sunSize.value = look.sun?.size ?? 0.03;
    (u.glowColor.value as Color).set(look.glow ?? '#000000').multiplyScalar(look.glowPower ?? 1);
    u.clouds.value = look.clouds;
    (u.cloudLight.value as Color).set(look.cloudLight ?? '#ffffff');
    (u.cloudDark.value as Color).set(look.cloudDark ?? '#8b9aab');
    u.stars.value = look.stars ?? 0;
    // The disc of the sun is left out: the key light already stands for it, and it would shine twice.
    u.disc.value = 0;
    const scene = new Scene();
    const parent = this.mesh.parent;
    scene.add(this.mesh);
    const generator = new PMREMGenerator(renderer);
    const target = generator.fromScene(scene, 0.02, 0.1, 10);
    generator.dispose();
    scene.remove(this.mesh);
    parent?.add(this.mesh);
    u.disc.value = 1;
    this.target?.dispose();
    this.target = target;
    return target.texture;
  }

  update(time: number) {
    this.mesh.material.uniforms.time.value = time;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target?.dispose();
  }
}
