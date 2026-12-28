import { LinearFilter, Matrix4, RedFormat, UnsignedByteType, Vector2, WebGLRenderTarget, type Camera, type Texture, type WebGLRenderer } from 'three';
import { ScreenPass } from './fullscreen';

/** CONTACT SHADING: darkens corners and the ground right under a figure, from the depth picture alone. */
const AO = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 color;
uniform sampler2D tDepth;
uniform mat4 uProjection;
uniform mat4 uUnproject;
uniform vec2 uTexel;
uniform float uRadius;
uniform int uCount;
vec3 viewAt(vec2 uv) {
  float d = textureLod(tDepth, uv, 0.0).r;
  vec4 p = uUnproject * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float interleaved(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float depth = textureLod(tDepth, vUv, 0.0).r;
  if (depth >= 1.0) { color = vec4(1.0); return; }
  vec3 p = viewAt(vUv);
  vec3 r = viewAt(vUv + vec2(uTexel.x, 0)), l = viewAt(vUv - vec2(uTexel.x, 0));
  vec3 u = viewAt(vUv + vec2(0, uTexel.y)), d = viewAt(vUv - vec2(0, uTexel.y));
  vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l;
  vec3 dy = abs(u.z - p.z) < abs(p.z - d.z) ? u - p : p - d;
  vec3 n = normalize(cross(dx, dy));
  float turn = interleaved(gl_FragCoord.xy) * 6.2831853;
  float reach = clamp(uRadius * uProjection[1][1] * 0.5 / max(-p.z, 0.1), 0.004, 0.16);
  float sum = 0.0;
  for (int i = 0; i < uCount; i++) {
    float f = (float(i) + 0.5) / float(uCount);
    float a = turn + float(i) * 2.3999632;
    vec2 o = vec2(cos(a), sin(a)) * reach * sqrt(f) * vec2(uTexel.x / uTexel.y, 1.0);
    vec3 v = viewAt(vUv + o) - p;
    float dist = length(v);
    sum += max(0.0, dot(n, v / max(dist, 1e-4)) - 0.12) * smoothstep(uRadius, 0.0, dist);
  }
  float ao = clamp(1.0 - sum / float(uCount) * 2.6, 0.0, 1.0);
  color = vec4(ao, 0.0, 0.0, 1.0);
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
  float sum = 0.0, total = 0.0;
  for (int i = -3; i <= 3; i++) {
    vec2 uv = vUv + float(i) * uStep;
    float w = exp(-float(i * i) * 0.14) * exp(-abs(eyeDepth(textureLod(tDepth, uv, 0.0).r) - here) / (0.02 * here + 0.02));
    sum += textureLod(tInput, uv, 0.0).r * w;
    total += w;
  }
  color = vec4(sum / max(total, 1e-4), 0.0, 0.0, 1.0);
}
`;

export class Occlusion {
  radius = 0.55;
  strength = 0.8;
  /** Looks around each point. */
  samples = 14;
  private a: WebGLRenderTarget | null = null;
  private b: WebGLRenderTarget | null = null;
  private main = new ScreenPass(AO, {
    tDepth: { value: null as Texture | null },
    uProjection: { value: new Matrix4() },
    uUnproject: { value: new Matrix4() },
    uTexel: { value: new Vector2() },
    uRadius: { value: 0.5 },
    uCount: { value: 14 },
  });
  private blur = new ScreenPass(BLUR, {
    tInput: { value: null as Texture | null },
    tDepth: { value: null as Texture | null },
    uStep: { value: new Vector2() },
    uNearFar: { value: new Vector2(0.1, 100) },
  });

  setSize(width: number, height: number, enabled: boolean) {
    this.a?.dispose();
    this.b?.dispose();
    this.a = this.b = null;
    if (!enabled) return;
    const make = () =>
      new WebGLRenderTarget(Math.max(2, width >> 1), Math.max(2, height >> 1), {
        format: RedFormat,
        type: UnsignedByteType,
        depthBuffer: false,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        generateMipmaps: false,
      });
    this.a = make();
    this.b = make();
  }

  render(renderer: WebGLRenderer, camera: Camera & { near: number; far: number }, depth: Texture): Texture | null {
    const { a, b } = this;
    if (!a || !b) return null;
    const u = this.main.uniforms;
    u.tDepth.value = depth;
    u.uProjection.value.copy(camera.projectionMatrix);
    u.uUnproject.value.copy(camera.projectionMatrixInverse);
    u.uTexel.value.set(1 / a.width, 1 / a.height);
    u.uRadius.value = this.radius;
    u.uCount.value = this.samples;
    this.main.render(renderer, a);
    const s = this.blur.uniforms;
    s.tDepth.value = depth;
    s.uNearFar.value.set(camera.near, camera.far);
    s.tInput.value = a.texture;
    s.uStep.value.set(1 / a.width, 0);
    this.blur.render(renderer, b);
    s.tInput.value = b.texture;
    s.uStep.value.set(0, 1 / a.height);
    this.blur.render(renderer, a);
    return a.texture;
  }

  dispose() {
    this.a?.dispose();
    this.b?.dispose();
    this.main.dispose();
    this.blur.dispose();
  }
}
