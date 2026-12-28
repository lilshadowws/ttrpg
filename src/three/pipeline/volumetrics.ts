import type {
  DirectionalLight,
  PointLight} from 'three';
import {
  Color,
  CustomBlending,
  Data3DTexture,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  OneFactor,
  RedFormat,
  RepeatWrapping,
  SpotLight,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { seeded } from '@/core/random';
import { ScreenPass } from './fullscreen';

/**
 * VOLUMETRIC LIGHT
 * Walks along each line of sight through the beam of a spot or directional light and asks the
 * light's own shadow map at every step whether it gets through. So a figure in a beam cuts a real
 * dark shaft into it. Torches (point lights) get a round glow that is worked out exactly, without steps.
 */
export interface BeamOptions {
  /** Brightness of the beam. Default 1. */
  strength?: number;
  /** How much light goes forward, 0 to 0.95. High values shine towards the camera. Default 0.45. */
  forward?: number;
  /** Drifting haze inside the beam, 0 to 1. Default 0.5. */
  haze?: number;
  /** How far a directional light is followed. Default 40 units. */
  distance?: number;
  /** Directional lights: the air only shines between these heights. All steps are spent there, so few are enough. */
  between?: [floor: number, top: number];
  /** Directional lights: how fast the haze thins out above the floor, for mist that lies low. Default 0. */
  settle?: number;
  /** Directional lights: the air outside the shadow map counts as lit. Default false. */
  open?: boolean;
}

type BeamLight = SpotLight | DirectionalLight;
const MAX_GLOWS = 16;

const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
in vec2 vUv;
out vec4 color;
uniform sampler2D tDepth;
uniform mat4 uUnproject;
uniform vec3 uEye;
uniform float uTime;
vec3 worldAt(vec2 uv, float depth) {
  vec4 p = uUnproject * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float interleaved(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const BEAM = /* glsl */ `
${COMMON}
#ifndef RAW_DEPTH
precision highp sampler2DShadow;
uniform sampler2DShadow tShadow;
#else
uniform sampler2D tShadow;
#endif
uniform sampler3D tNoise;
uniform bool uHasShadow;
uniform mat4 uShadowMatrix;
uniform vec3 uPosition;
uniform vec3 uDirection;
uniform vec3 uLight;
uniform float uCosOuter;
uniform float uCosInner;
uniform float uRange;
uniform float uForward;
uniform float uHaze;
uniform bool uSpot;
uniform bool uOpen;
uniform vec2 uBetween;
uniform float uSettle;
uniform int uSteps;

bool coneSpan(vec3 o, vec3 d, inout float t0, inout float t1) {
  vec3 co = o - uPosition;
  float dv = dot(d, uDirection), cv = dot(co, uDirection);
  if (abs(dv) < 1e-5) { if (cv < 0.0 || cv > uRange) return false; }
  else {
    float a = -cv / dv, b = (uRange - cv) / dv;
    t0 = max(t0, min(a, b));
    t1 = min(t1, max(a, b));
    if (t0 >= t1) return false;
  }
  float c2 = uCosOuter * uCosOuter;
  float a = dv * dv - c2;
  float b = dv * cv - c2 * dot(d, co);
  float c = cv * cv - c2 * dot(co, co);
  float disc = b * b - a * c;
  if (abs(a) < 1e-6) return true;
  if (disc <= 0.0) return a > 0.0;
  float s = sqrt(disc);
  float r0 = min((-b - s) / a, (-b + s) / a), r1 = max((-b - s) / a, (-b + s) / a);
  if (a < 0.0) { t0 = max(t0, r0); t1 = min(t1, r1); }
  else if (dv > 0.0) t0 = max(t0, r1);
  else t1 = min(t1, r0);
  return t0 < t1;
}
float lit(vec3 p) {
  if (!uHasShadow) return 1.0;
  vec4 q = uShadowMatrix * vec4(p, 1.0);
  q.xyz /= q.w;
  if (any(lessThan(q.xy, vec2(0.0))) || any(greaterThan(q.xy, vec2(1.0))) || q.z > 1.0) return uSpot || uOpen ? 1.0 : 0.0;
#ifdef RAW_DEPTH
  return step(q.z - 0.0015, textureLod(tShadow, q.xy, 0.0).r);
#else
  return texture(tShadow, vec3(q.xy, q.z - 0.0015));
#endif
}
void main() {
  float depth = textureLod(tDepth, vUv, 0.0).r;
  vec3 end = worldAt(vUv, depth);
  vec3 way = end - uEye;
  float reach = length(way);
  vec3 dir = way / reach;
  float t0 = 0.05, t1 = min(reach, uSpot ? 1e4 : uRange);
  if (uSpot && !coneSpan(uEye, dir, t0, t1)) discard;
  if (!uSpot && uBetween.y > uBetween.x) {
    float a = (uBetween.x - uEye.y) / dir.y, b = (uBetween.y - uEye.y) / dir.y;
    if (abs(dir.y) > 1e-4) { t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)); }
    else if (uEye.y > uBetween.y || uEye.y < uBetween.x) discard;
    /* Along the ground the way never ends. The light of the far part is the haze of the scene already. */
    t1 = min(t1, max(t0, 0.0) + 26.0);
  }
  if (t0 >= t1) discard;
  float stepSize = (t1 - t0) / float(uSteps);
  float t = t0 + stepSize * interleaved(gl_FragCoord.xy);
  float sum = 0.0;
  for (int i = 0; i < uSteps; i++) {
    vec3 p = uEye + dir * t;
    float amount = lit(p);
    if (amount > 0.0) {
      if (uSpot) {
        vec3 l = p - uPosition;
        float dist = length(l);
        amount *= smoothstep(uCosOuter, uCosInner, dot(l / dist, uDirection));
        float window = clamp(1.0 - pow(dist / uRange, 4.0), 0.0, 1.0);
        amount *= window * window / (1.0 + dist * dist * 0.035);
      }
      if (uSettle > 0.0) amount *= exp(-max(p.y - uBetween.x, 0.0) * uSettle);
      if (uHaze > 0.0) {
        float n = textureLod(tNoise, p * 0.09 + vec3(uTime * 0.012, -uTime * 0.018, uTime * 0.008), 0.0).r * 0.65
          + textureLod(tNoise, p * 0.27 + vec3(-uTime * 0.02, -uTime * 0.03, 0.0), 0.0).r * 0.35;
        amount *= mix(1.0, smoothstep(0.25, 0.75, n) * 1.5, uHaze);
      }
      sum += amount;
    }
    t += stepSize;
  }
  float g = uForward;
  float cosine = dot(dir, uSpot ? normalize(uPosition - (uEye + dir * mix(t0, t1, 0.5))) : -uDirection);
  float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosine, 1.5);
  color = vec4(uLight * sum * stepSize * mix(1.0, phase, 0.6) * 0.02, 0.0);
}
`;

const GLOW = /* glsl */ `
${COMMON}
uniform vec4 uSpots[${MAX_GLOWS}];
uniform vec4 uColors[${MAX_GLOWS}];
uniform int uCount;
void main() {
  float depth = textureLod(tDepth, vUv, 0.0).r;
  vec3 way = worldAt(vUv, depth) - uEye;
  float reach = length(way);
  vec3 dir = way / reach;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uCount; i++) {
    /* Exact amount of light scattered towards the eye along the ray, for a point light in even haze. */
    vec3 q = uEye - uSpots[i].xyz;
    float b = dot(dir, q);
    float c = dot(q, q);
    float s = 1.0 / sqrt(max(c - b * b, 0.0025));
    float amount = s * (atan((reach + b) * s) - atan(b * s));
    float away = sqrt(max(c - b * b, 0.0));
    float window = clamp(1.0 - away / max(uSpots[i].w, 0.01), 0.0, 1.0);
    sum += uColors[i].rgb * amount * window * window;
  }
  color = vec4(sum * 0.02, 0.0);
}
`;

const BLUR = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 color;
uniform sampler2D tInput;
uniform sampler2D tDepth;
uniform vec2 uStep;
uniform vec2 uNearFar;
float eyeDepth(float d) { return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
void main() {
  float here = eyeDepth(textureLod(tDepth, vUv, 0.0).r);
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec2 uv = vUv + float(i) * uStep;
    float there = eyeDepth(textureLod(tDepth, uv, 0.0).r);
    float w = exp(-float(i * i) * 0.16) * exp(-abs(there - here) / (0.04 * here + 0.05));
    sum += textureLod(tInput, uv, 0.0) * w;
    total += w;
  }
  color = vec4(sum.rgb / max(total, 1e-4), here);
}
`;

/** A 32×32×32 block of soft noise that repeats, for the drifting haze. */
function hazeTexture(): Data3DTexture {
  const size = 32;
  const random = seeded(7);
  const make = (cells: number) => {
    const values = Array.from({ length: cells ** 3 }, () => random());
    const at = (x: number, y: number, z: number) =>
      values[(x % cells) + (y % cells) * cells + (z % cells) * cells * cells];
    const smooth = (f: number) => f * f * (3 - 2 * f);
    return (x: number, y: number, z: number) => {
      const p = [x, y, z].map((v) => (v / size) * cells);
      const [i, j, k] = p.map(Math.floor);
      const [u, v, w] = p.map((value) => smooth(value - Math.floor(value)));
      const mix = (a: number, b: number, f: number) => a + (b - a) * f;
      const plane = (dz: number) =>
        mix(mix(at(i, j, k + dz), at(i + 1, j, k + dz), u), mix(at(i, j + 1, k + dz), at(i + 1, j + 1, k + dz), u), v);
      return mix(plane(0), plane(1), w);
    };
  };
  const coarse = make(4);
  const fine = make(8);
  const data = new Uint8Array(size ** 3);
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        data[x + y * size + z * size * size] = Math.round(255 * (coarse(x, y, z) * 0.65 + fine(x, y, z) * 0.35));
  const texture = new Data3DTexture(data, size, size, size);
  texture.format = RedFormat;
  texture.type = UnsignedByteType;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const ADD = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, transparent: true } as const;

export class Volumetrics {
  /** Multiplies every beam and glow. */
  strength = 1;
  private beams = new Map<BeamLight, Required<BeamOptions>>();
  private glows = new Map<PointLight, number>();
  private target: WebGLRenderTarget | null = null;
  private spare: WebGLRenderTarget | null = null;
  private noise: Data3DTexture | null = null;
  private unproject = new Matrix4();
  private eye = new Vector3();
  private readonly shared = {
    tDepth: { value: null as Texture | null },
    uUnproject: { value: this.unproject },
    uEye: { value: this.eye },
    uTime: { value: 0 },
  };
  private beam = new ScreenPass(
    BEAM,
    {
      ...this.shared,
      tNoise: { value: null as Data3DTexture | null },
      tShadow: { value: null as Texture | null },
      uHasShadow: { value: false },
      uShadowMatrix: { value: new Matrix4() },
      uPosition: { value: new Vector3() },
      uDirection: { value: new Vector3() },
      uLight: { value: new Color() },
      uCosOuter: { value: 0 },
      uCosInner: { value: 1 },
      uRange: { value: 10 },
      uForward: { value: 0.4 },
      uHaze: { value: 0.5 },
      uSpot: { value: true },
      uOpen: { value: false },
      uBetween: { value: new Vector2() },
      uSettle: { value: 0 },
      uSteps: { value: 32 },
    },
    ADD,
  );
  /** The same for shadow maps that are read as plain depth, as soft shadows need them. */
  private raw = new ScreenPass(BEAM, this.beam.uniforms, { ...ADD, defines: { RAW_DEPTH: 1 } });
  private glow = new ScreenPass(
    GLOW,
    {
      ...this.shared,
      uSpots: { value: new Float32Array(MAX_GLOWS * 4) },
      uColors: { value: new Float32Array(MAX_GLOWS * 4) },
      uCount: { value: 0 },
    },
    ADD,
  );
  private blur = new ScreenPass(BLUR, {
    tInput: { value: null as Texture | null },
    tDepth: { value: null as Texture | null },
    uStep: { value: new Vector2() },
    uNearFar: { value: new Vector2(0.1, 100) },
  });

  /** Gives a spot or directional light a visible beam. The light should cast shadows. */
  addBeam(light: BeamLight, options: BeamOptions = {}) {
    this.beams.set(light, { strength: 1, forward: 0.45, haze: 0.5, distance: 40, between: [0, 0], settle: 0, open: false, ...options });
  }

  /** Gives a torch, candle or spell a round glow in the air. */
  addGlow(light: PointLight, strength = 1) {
    this.glows.set(light, strength);
  }

  remove(light: BeamLight | PointLight) {
    this.beams.delete(light as BeamLight);
    this.glows.delete(light as PointLight);
  }

  get active() {
    return this.beams.size + this.glows.size > 0;
  }

  setSize(width: number, height: number, scale: number) {
    this.target?.dispose();
    this.spare?.dispose();
    this.target = this.spare = null;
    if (scale <= 0) return;
    const make = () =>
      new WebGLRenderTarget(Math.max(2, Math.round(width * scale)), Math.max(2, Math.round(height * scale)), {
        type: HalfFloatType,
        depthBuffer: false,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        generateMipmaps: false,
      });
    this.target = make();
    this.spare = make();
  }

  render(renderer: WebGLRenderer, camera: Camera & { near: number; far: number }, depth: Texture, time: number, steps: number): Texture | null {
    const { target, spare } = this;
    if (!target || !spare || steps <= 0 || !this.active) return null;
    this.noise ??= hazeTexture();
    this.shared.tDepth.value = depth;
    this.shared.uTime.value = time;
    this.unproject.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    this.eye.setFromMatrixPosition(camera.matrixWorld);

    const clearColor = renderer.getClearColor(new Color());
    const clearAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.setClearColor(clearColor, clearAlpha);

    const u = this.beam.uniforms;
    u.tNoise.value = this.noise;
    u.uSteps.value = steps;
    const aim = new Vector3();
    for (const [light, options] of this.beams) {
      if (!light.visible || !light.parent || light.intensity <= 0) continue;
      const spot = light instanceof SpotLight;
      u.uSpot.value = spot;
      u.uPosition.value.setFromMatrixPosition(light.matrixWorld);
      aim.setFromMatrixPosition(light.target.matrixWorld);
      u.uDirection.value.copy(aim).sub(u.uPosition.value).normalize();
      // Spot lights are measured in candela, which are large numbers. The beam uses a gentler scale.
      const power = (spot ? Math.sqrt(light.intensity) * 1.2 : light.intensity) * options.strength * this.strength;
      u.uLight.value.copy(light.color).multiplyScalar(power);
      u.uCosOuter.value = spot ? Math.cos(light.angle) : 0;
      u.uCosInner.value = spot ? Math.cos(light.angle * (1 - light.penumbra)) + 1e-4 : 1;
      u.uRange.value = spot ? light.distance || 40 : options.distance;
      u.uForward.value = options.forward;
      u.uHaze.value = options.haze;
      u.uOpen.value = options.open;
      u.uBetween.value.set(...options.between);
      u.uSettle.value = options.settle;
      const map = light.castShadow ? light.shadow.map?.depthTexture : null;
      u.uHasShadow.value = Boolean(map);
      u.tShadow.value = map ?? null;
      u.uShadowMatrix.value.copy(light.shadow.matrix);
      if (!map) continue; // The first frame has no shadow map yet.
      (map.compareFunction === null ? this.raw : this.beam).render(renderer, target);
    }

    const spots = this.glow.uniforms.uSpots.value;
    const colors = this.glow.uniforms.uColors.value;
    let count = 0;
    for (const [light, strength] of this.glows) {
      if (count >= MAX_GLOWS) break;
      if (!light.visible || !light.parent || light.intensity <= 0) continue;
      aim.setFromMatrixPosition(light.matrixWorld);
      spots.set([aim.x, aim.y, aim.z, light.distance || 8], count * 4);
      const power = Math.sqrt(light.intensity) * strength * this.strength * 0.9;
      colors.set([light.color.r * power, light.color.g * power, light.color.b * power, 0], count * 4);
      count++;
    }
    if (count) {
      this.glow.uniforms.uCount.value = count;
      this.glow.render(renderer, target);
    }

    const b = this.blur.uniforms;
    b.tDepth.value = depth;
    b.uNearFar.value.set(camera.near, camera.far);
    b.tInput.value = target.texture;
    b.uStep.value.set(1.2 / target.width, 0);
    this.blur.render(renderer, spare);
    b.tInput.value = spare.texture;
    b.uStep.value.set(0, 1.2 / target.height);
    this.blur.render(renderer, target);
    return target.texture;
  }

  dispose() {
    this.beams.clear();
    this.glows.clear();
    this.target?.dispose();
    this.spare?.dispose();
    this.noise?.dispose();
    this.beam.dispose();
    this.raw.dispose();
    this.glow.dispose();
    this.blur.dispose();
  }
}
