import {
  CustomBlending,
  HalfFloatType,
  LinearFilter,
  OneFactor,
  Vector2,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { ScreenPass } from './fullscreen';

/**
 * EMISSIVE BLOOM
 * Only light brighter than white glows, which in practice means materials with emissiveIntensity
 * above 1 and very hot highlights. The picture is shrunk step by step and grown back, which gives a
 * wide, soft glow without a visible grid.
 */
const DOWN = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 color;
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;
uniform bool uFirst;
vec3 pick(vec2 o) {
  vec3 c = min(textureLod(tInput, vUv + o * uTexel, 0.0).rgb, vec3(64.0));
  return c == c ? c : vec3(0.0);
}
vec3 bright(vec3 c) {
  float peak = max(c.r, max(c.g, c.b));
  float soft = clamp(peak - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  return c * max(soft, peak - uThreshold) / max(peak, 1e-4);
}
float calm(vec3 c) { return 1.0 / (1.0 + max(c.r, max(c.g, c.b))); }
void main() {
  vec3 a = pick(vec2(-2, 2)), b = pick(vec2(0, 2)), c = pick(vec2(2, 2));
  vec3 d = pick(vec2(-2, 0)), e = pick(vec2(0)), f = pick(vec2(2, 0));
  vec3 g = pick(vec2(-2, -2)), h = pick(vec2(0, -2)), i = pick(vec2(2, -2));
  vec3 j = pick(vec2(-1, 1)), k = pick(vec2(1, 1)), l = pick(vec2(-1, -1)), m = pick(vec2(1, -1));
  vec3 mid = (j + k + l + m) * 0.25;
  vec3 q1 = (a + b + d + e) * 0.25, q2 = (b + c + e + f) * 0.25;
  vec3 q3 = (d + e + g + h) * 0.25, q4 = (e + f + h + i) * 0.25;
  if (uFirst) {
    /* Weighting by brightness keeps single hot pixels from flickering. */
    mid = bright(mid); q1 = bright(q1); q2 = bright(q2); q3 = bright(q3); q4 = bright(q4);
    vec4 sum = vec4(mid, 1.0) * 0.5 * calm(mid)
      + 0.125 * (vec4(q1, 1.0) * calm(q1) + vec4(q2, 1.0) * calm(q2) + vec4(q3, 1.0) * calm(q3) + vec4(q4, 1.0) * calm(q4));
    color = vec4(sum.rgb / sum.a, 1.0);
    return;
  }
  color = vec4(mid * 0.5 + (q1 + q2 + q3 + q4) * 0.125, 1.0);
}
`;

const UP = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 color;
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform float uWeight;
vec3 pick(vec2 o) { return textureLod(tInput, vUv + o * uTexel, 0.0).rgb; }
void main() {
  vec3 sum = pick(vec2(0)) * 4.0;
  sum += (pick(vec2(-1, 0)) + pick(vec2(1, 0)) + pick(vec2(0, -1)) + pick(vec2(0, 1))) * 2.0;
  sum += pick(vec2(-1, -1)) + pick(vec2(1, -1)) + pick(vec2(-1, 1)) + pick(vec2(1, 1));
  color = vec4(sum / 16.0 * uWeight, 1.0);
}
`;

export class Bloom {
  threshold = 1;
  knee = 0.35;
  /** How far the glow spreads, 0 to 1. */
  spread = 0.72;
  private targets: WebGLRenderTarget[] = [];
  private down = new ScreenPass(DOWN, {
    tInput: { value: null as Texture | null },
    uTexel: { value: new Vector2() },
    uThreshold: { value: 1 },
    uKnee: { value: 0.35 },
    uFirst: { value: false },
  });
  private up = new ScreenPass(
    UP,
    { tInput: { value: null as Texture | null }, uTexel: { value: new Vector2() }, uWeight: { value: 1 } },
    { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, transparent: true },
  );

  setSize(width: number, height: number, levels: number) {
    this.disposeTargets();
    let w = Math.max(2, Math.floor(width / 2));
    let h = Math.max(2, Math.floor(height / 2));
    for (let i = 0; i < levels && Math.min(w, h) >= 4; i++) {
      this.targets.push(
        new WebGLRenderTarget(w, h, {
          type: HalfFloatType,
          depthBuffer: false,
          minFilter: LinearFilter,
          magFilter: LinearFilter,
          generateMipmaps: false,
        }),
      );
      w = Math.max(2, Math.floor(w / 2));
      h = Math.max(2, Math.floor(h / 2));
    }
  }

  render(renderer: WebGLRenderer, input: Texture, width: number, height: number): Texture | null {
    if (!this.targets.length) return null;
    const { down, up, targets } = this;
    down.uniforms.uThreshold.value = this.threshold;
    down.uniforms.uKnee.value = this.knee;
    let source = input;
    let w = width;
    let h = height;
    targets.forEach((target, index) => {
      down.uniforms.tInput.value = source;
      down.uniforms.uTexel.value.set(1 / w, 1 / h);
      down.uniforms.uFirst.value = index === 0;
      down.render(renderer, target);
      source = target.texture;
      w = target.width;
      h = target.height;
    });
    for (let i = targets.length - 1; i > 0; i--) {
      up.uniforms.tInput.value = targets[i].texture;
      up.uniforms.uTexel.value.set(1 / targets[i].width, 1 / targets[i].height);
      up.uniforms.uWeight.value = this.spread;
      up.render(renderer, targets[i - 1]);
    }
    return targets[0].texture;
  }

  /** Sum of the level weights, to keep the overall strength the same for every spread and level count. */
  get gain(): number {
    let sum = 1;
    let weight = 1;
    for (let i = 1; i < this.targets.length; i++) sum += weight *= this.spread;
    return 1 / sum;
  }

  private disposeTargets() {
    for (const target of this.targets) target.dispose();
    this.targets = [];
  }

  dispose() {
    this.disposeTargets();
    this.down.dispose();
    this.up.dispose();
  }
}
