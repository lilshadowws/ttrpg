import { Color, Vector2, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from './fullscreen';
import type { Grade } from './grade';

const FINAL = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 color;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tVolume;
uniform sampler2D tOcclusion;
uniform sampler2D tDepth;
uniform vec2 uNearFar;
uniform vec2 uResolution;
uniform float uBloom;
uniform float uVolume;
uniform float uOcclusion;
uniform float uTime;
uniform float uExposure;
uniform vec3 uBalance;
uniform float uContrast;
uniform float uSaturation;
uniform vec4 uShadows;
uniform vec4 uHighlights;
uniform float uLift;
uniform float uVignette;
uniform float uGrain;
uniform float uFilmic;
uniform bool uSmooth;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
/* Khronos PBR Neutral: colours stay what they are, only the brightest part is folded in. */
vec3 neutralCurve(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float folded = 1.0 - 0.0576 / (peak + 0.24 - 0.76);
  c *= folded / peak;
  return mix(c, vec3(folded), 1.0 - 1.0 / (0.15 * (peak - folded) + 1.0));
}
/* ACES as fitted by Stephen Hill. */
vec3 filmCurve(vec3 c) {
  const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = A * (c * 1.35);
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(B * c, 0.0, 1.0);
}
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
/* Volumetric light is drawn small, with its distance in alpha. Samples at another distance count little, so that the
   air behind a branch does not spill over its edge. */
vec4 softVolume(vec2 uv) {
  vec2 size = vec2(textureSize(tVolume, 0));
  float d = textureLod(tDepth, uv, 0.0).r;
  float here = uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x));
  vec2 p = uv * size - 0.5;
  vec2 b = floor(p), f = p - b;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1);
    vec4 v = texelFetch(tVolume, ivec2(clamp(b + o, vec2(0.0), size - 1.0)), 0);
    vec2 near = mix(1.0 - f, f, o);
    float w = near.x * near.y / (0.02 + abs(v.a - here) / here) + 1e-5;
    sum += v * w;
    total += w;
  }
  return sum / total;
}
vec4 sceneAt(vec2 uv) {
  vec4 c = texture(tScene, uv);
  return vec4(c.rgb == c.rgb ? min(c.rgb, vec3(200.0)) : vec3(0.0), c.a);
}
/* A light edge filter for when multisampling is off. */
vec4 smoothScene(vec2 uv) {
  vec2 t = 1.0 / uResolution;
  vec4 m = sceneAt(uv);
  vec4 n = sceneAt(uv + vec2(0, t.y)), s = sceneAt(uv - vec2(0, t.y)), e = sceneAt(uv + vec2(t.x, 0)), w = sceneAt(uv - vec2(t.x, 0));
  float lm = dot(m.rgb, LUMA), ln = dot(n.rgb, LUMA), ls = dot(s.rgb, LUMA), le = dot(e.rgb, LUMA), lw = dot(w.rgb, LUMA);
  float hi = max(lm, max(max(ln, ls), max(le, lw))), lo = min(lm, min(min(ln, ls), min(le, lw)));
  float edge = smoothstep(0.08, 0.3, (hi - lo) / (hi + 0.08));
  vec2 dir = vec2(-(ln - ls), le - lw);
  dir = dir / max(length(dir), 1e-4) * t;
  vec4 along = 0.5 * (sceneAt(uv + dir * 0.75) + sceneAt(uv - dir * 0.75));
  return mix(m, along, edge * 0.75);
}
void main() {
  vec4 scene = uSmooth ? smoothScene(vUv) : sceneAt(vUv);
  vec3 c = scene.rgb;
  if (uOcclusion > 0.0) c *= mix(1.0, texture(tOcclusion, vUv).r, uOcclusion);
  vec3 glow = texture(tBloom, vUv).rgb * uBloom;
  vec4 beams = uVolume > 0.0 ? softVolume(vUv) * uVolume : vec4(0.0);
  c += glow + beams.rgb;
  float alpha = clamp(scene.a + max(max(glow.r, max(glow.g, glow.b)), max(beams.r, max(beams.g, beams.b))) * 0.8, 0.0, 1.0);

  c *= uExposure * uBalance;
  c = mix(neutralCurve(c), filmCurve(c), uFilmic);

  /* From here on in display brightness, where the eye judges tones. */
  c = toSrgb(c);
  float l = dot(c, LUMA);
  c = mix(vec3(l), c, uSaturation);
  c = (c - 0.45) * uContrast + 0.45;
  float shade = (1.0 - smoothstep(0.0, 0.62, l));
  float bright = smoothstep(0.42, 1.0, l);
  c = mix(c, c * (1.0 - uShadows.a) + uShadows.rgb * uShadows.a * (0.35 + 0.9 * l), shade * step(0.001, uShadows.a));
  c = mix(c, 1.0 - (1.0 - c) * (1.0 - uHighlights.rgb * 0.45), bright * uHighlights.a);
  c = c * (1.0 - uLift) + uLift;

  vec2 q = vUv - 0.5;
  float edge = smoothstep(0.32, 0.98, length(q * vec2(1.05, 0.95)) * 1.25);
  c *= 1.0 - edge * uVignette * scene.a;
  float n = hash(vUv * uResolution + fract(uTime) * 61.0) - 0.5;
  c += n * (uGrain * (0.4 + 0.6 * (1.0 - l)) + 1.0 / 255.0);
  c = clamp(c, 0.0, 1.0);
  /* With a see-through background the browser expects colour already multiplied by alpha. */
  color = vec4(c * alpha, alpha);
}
`;

export class FinalPass {
  private pass = new ScreenPass(FINAL, {
    tScene: { value: null as Texture | null },
    tBloom: { value: null as Texture | null },
    tVolume: { value: null as Texture | null },
    tOcclusion: { value: null as Texture | null },
    tDepth: { value: null as Texture | null },
    uNearFar: { value: new Vector2(0.1, 100) },
    uResolution: { value: new Vector2(1, 1) },
    uBloom: { value: 0 },
    uVolume: { value: 0 },
    uOcclusion: { value: 0 },
    uTime: { value: 0 },
    uExposure: { value: 1 },
    uBalance: { value: new Color(1, 1, 1) },
    uContrast: { value: 1 },
    uSaturation: { value: 1 },
    uShadows: { value: [0, 0, 0, 0] },
    uHighlights: { value: [1, 1, 1, 0] },
    uLift: { value: 0 },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uFilmic: { value: 0.5 },
    uSmooth: { value: false },
  });

  setGrade(grade: Grade) {
    const u = this.pass.uniforms;
    const hex = (value: string) => {
      const c = new Color(value).convertLinearToSRGB();
      return [c.r, c.g, c.b];
    };
    u.uExposure.value = grade.exposure;
    // A gentle von Kries style shift: warm lifts red and drops blue, tint moves green against both.
    u.uBalance.value.setRGB(
      1 + grade.temperature * 0.28 + grade.tint * 0.08,
      1 - grade.tint * 0.14,
      1 - grade.temperature * 0.32 + grade.tint * 0.08,
    );
    u.uContrast.value = grade.contrast;
    u.uSaturation.value = grade.saturation;
    u.uShadows.value = [...hex(grade.shadows), grade.shadowAmount];
    u.uHighlights.value = [...hex(grade.highlights), grade.highlightAmount];
    u.uLift.value = grade.lift;
    u.uVignette.value = grade.vignette;
    u.uGrain.value = grade.grain;
    u.uFilmic.value = grade.filmic;
  }

  render(
    renderer: WebGLRenderer,
    input: {
      scene: Texture;
      bloom: Texture | null;
      bloomStrength: number;
      volume: Texture | null;
      depth: Texture;
      near: number;
      far: number;
      occlusion: Texture | null;
      occlusionStrength: number;
      time: number;
      width: number;
      height: number;
      smooth: boolean;
      target: Parameters<WebGLRenderer['setRenderTarget']>[0];
    },
  ) {
    const u = this.pass.uniforms;
    u.tScene.value = input.scene;
    u.tBloom.value = input.bloom;
    u.uBloom.value = input.bloom ? input.bloomStrength : 0;
    u.tVolume.value = input.volume;
    u.uVolume.value = input.volume ? 1 : 0;
    u.tDepth.value = input.depth;
    u.uNearFar.value.set(input.near, input.far);
    u.tOcclusion.value = input.occlusion;
    u.uOcclusion.value = input.occlusion ? input.occlusionStrength : 0;
    u.uTime.value = input.time;
    u.uResolution.value.set(input.width, input.height);
    u.uSmooth.value = input.smooth;
    this.pass.render(renderer, input.target as never);
  }

  dispose() {
    this.pass.dispose();
  }
}
