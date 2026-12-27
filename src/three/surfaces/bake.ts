import {
  Color,
  DataTexture,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  UnsignedByteType,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { NOISE } from './noise.glsl';
import { recipe, type Recipe, type SurfaceName } from './recipes';

/**
 * THE TEXTURE BAKER
 * Draws a recipe on the graphics card once, reads the pictures back and hands them out as normal
 * textures. Reading them back means that every canvas in the app can use the same ones, and that
 * nothing is lost when a browser throws a WebGL context away.
 */
export interface SurfaceMaps {
  map: DataTexture;
  normalMap: DataTexture;
  /** Red: occlusion, green: roughness, blue: metalness. */
  orm: DataTexture;
  /** Only for recipes that glow. */
  emissiveMap: DataTexture | null;
  ready: Promise<boolean>;
}

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const drawShader = (glsl: string) => /* glsl */ `
precision highp float;
precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outSurface;
layout(location = 2) out vec4 outGlow;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform uint uSeed;
struct S { vec3 c; float h; float r; float m; float ao; vec3 e; };
${NOISE}
${glsl}
void main() {
  S s = surf(vUv);
  outColor = vec4(max(s.c, 0.0), clamp(s.h, 0.0, 1.0));
  outSurface = vec4(sat(s.ao), clamp(s.r, 0.02, 1.0), sat(s.m), 1.0);
  outGlow = vec4(max(s.e, 0.0), 1.0);
}
`;

const FINISH = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 color;
uniform sampler2D tColor;
uniform sampler2D tSurface;
uniform sampler2D tGlow;
uniform vec2 uTexel;
uniform float uRelief;
uniform float uCavity;
uniform int uMode;
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
float H(vec2 o) { return textureLod(tColor, vUv + o * uTexel, 0.0).a; }
void main() {
  if (uMode == 0) { color = vec4(toSrgb(texture(tColor, vUv).rgb), 1.0); return; }
  if (uMode == 3) { color = vec4(toSrgb(texture(tGlow, vUv).rgb), 1.0); return; }
  if (uMode == 1) {
    float tl = H(vec2(-1, 1)), t = H(vec2(0, 1)), tr = H(vec2(1, 1));
    float l = H(vec2(-1, 0)), r = H(vec2(1, 0));
    float bl = H(vec2(-1, -1)), b = H(vec2(0, -1)), br = H(vec2(1, -1));
    vec2 d = vec2((tr + 2.0 * r + br) - (tl + 2.0 * l + bl), (tl + 2.0 * t + tr) - (bl + 2.0 * b + br)) / 8.0;
    vec3 n = normalize(vec3(-d * uRelief / uTexel, 1.0));
    color = vec4(n * 0.5 + 0.5, 1.0);
    return;
  }
  float h = H(vec2(0.0));
  float dark = 0.0;
  for (int ring = 0; ring < 3; ring++) {
    float radius = ring == 0 ? 2.0 : ring == 1 ? 7.0 : 18.0;
    float sum = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + float(ring) * 0.4) * 0.785398;
      sum += max(0.0, H(vec2(cos(a), sin(a)) * radius) - h);
    }
    dark += sum / 8.0;
  }
  vec4 s = texture(tSurface, vUv);
  color = vec4(clamp(s.r * (1.0 - dark * uCavity * 1.6), 0.0, 1.0), s.g, s.b, 1.0);
}
`;

function placeholder(rgb: [number, number, number], srgb: boolean): DataTexture {
  const texture = new DataTexture(new Uint8Array([...rgb, 255]), 1, 1, RGBAFormat, UnsignedByteType);
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function fill(texture: DataTexture, data: Uint8Array, size: number, anisotropy: number) {
  // The size changes, so the old texture on the graphics card has to go first.
  texture.dispose();
  texture.image = { data, width: size, height: size } as unknown as typeof texture.image;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
}

const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 255);

function flatColor(design: Recipe, colors: readonly string[]): [number, number, number] {
  const a = new Color(colors[0]).lerp(new Color(colors[1]), 0.4).convertLinearToSRGB();
  return design.tint ? [226, 226, 226] : [byte(a.r), byte(a.g), byte(a.b)];
}

class Baker {
  private renderer: WebGLRenderer | null | undefined;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new Mesh(new PlaneGeometry(2, 2));
  private finish = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FINISH,
    depthTest: false,
    uniforms: {
      tColor: { value: null },
      tSurface: { value: null },
      tGlow: { value: null },
      uTexel: { value: new Vector2() },
      uRelief: { value: 0 },
      uCavity: { value: 1 },
      uMode: { value: 0 },
    },
  });
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  private context(): WebGLRenderer | null {
    if (this.renderer !== undefined) return this.renderer;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
      renderer.outputColorSpace = LinearSRGBColorSpace;
      canvas.addEventListener('webglcontextlost', () => {
        this.renderer = undefined;
      });
      this.renderer = renderer;
    } catch {
      this.renderer = null;
    }
    return this.renderer;
  }

  bake(design: Recipe, colors: readonly string[], seed: number, size: number, anisotropy: number, maps: SurfaceMaps) {
    const job = this.queue.then(() => this.run(design, colors, seed, size, anisotropy, maps)).catch((error: unknown) => {
      console.error(`Could not bake "${design.label}"`, error);
      return false;
    });
    this.queue = job;
    return job;
  }

  private async run(
    design: Recipe,
    colors: readonly string[],
    seed: number,
    size: number,
    anisotropy: number,
    maps: SurfaceMaps,
  ): Promise<boolean> {
    const renderer = this.context();
    if (!renderer) return false;
    const draw = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: drawShader(design.glsl),
      depthTest: false,
      uniforms: {
        uA: { value: new Color(colors[0]) },
        uB: { value: new Color(colors[1]) },
        uC: { value: new Color(colors[2]) },
        uSeed: { value: seed >>> 0 },
      },
    });
    const first = new WebGLRenderTarget(size, size, {
      count: 3,
      type: HalfFloatType,
      depthBuffer: false,
      generateMipmaps: false,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
    });
    const last = new WebGLRenderTarget(size, size, { type: UnsignedByteType, depthBuffer: false, generateMipmaps: false });
    try {
      this.quad.material = draw;
      await renderer.compileAsync(this.scene, this.camera);
      this.quad.material = draw;
      renderer.setRenderTarget(first);
      renderer.render(this.scene, this.camera);

      const uniforms = this.finish.uniforms;
      uniforms.tColor.value = first.textures[0];
      uniforms.tSurface.value = first.textures[1];
      uniforms.tGlow.value = first.textures[2];
      (uniforms.uTexel.value as Vector2).set(1 / size, 1 / size);
      uniforms.uRelief.value = design.relief;
      uniforms.uCavity.value = design.cavity ?? 1;
      this.quad.material = this.finish;
      const targets: [number, DataTexture | null][] = [
        [0, maps.map],
        [1, maps.normalMap],
        [2, maps.orm],
        [3, maps.emissiveMap],
      ];
      const finished: [DataTexture, Uint8Array][] = [];
      for (const [mode, texture] of targets) {
        if (!texture) continue;
        this.quad.material = this.finish;
        uniforms.uMode.value = mode;
        renderer.setRenderTarget(last);
        renderer.render(this.scene, this.camera);
        const data = new Uint8Array(size * size * 4);
        await renderer.readRenderTargetPixelsAsync(last, 0, 0, size, size, data);
        finished.push([texture, data]);
      }
      // All at once, so that a surface never shows half finished.
      for (const [texture, data] of finished) fill(texture, data, size, anisotropy);
      return true;
    } finally {
      renderer.setRenderTarget(null);
      draw.dispose();
      first.dispose();
      last.dispose();
    }
  }
}

let baker: Baker | null = null;
const cache = new Map<string, SurfaceMaps>();
const pending = new Set<Promise<boolean>>();
const listeners = new Set<() => void>();

export interface BakeOptions {
  colors?: readonly [string, string, string];
  seed?: number;
  size?: number;
  anisotropy?: number;
}

/** The PBR textures of a surface. They come back at once as flat colours and fill in when they are baked. */
export function surfaceMaps(name: SurfaceName, options: BakeOptions = {}): SurfaceMaps {
  const design = recipe(name);
  const colors = options.colors ?? design.colors;
  const { seed = 1, size = 512, anisotropy = 8 } = options;
  const key = `${name}|${colors.join()}|${seed}|${size}`;
  const found = cache.get(key);
  if (found) return found;
  const maps: SurfaceMaps = {
    map: placeholder(flatColor(design, colors), true),
    normalMap: placeholder([128, 128, 255], false),
    orm: placeholder([255, byte(design.roughness ?? 0.7), byte(design.metalness ?? 0)], false),
    emissiveMap: design.glow ? placeholder([0, 0, 0], true) : null,
    ready: Promise.resolve(false),
  };
  cache.set(key, maps);
  if (typeof document !== 'undefined') {
    baker ??= new Baker();
    const job = baker.bake(design, colors, seed, size, anisotropy, maps);
    maps.ready = job;
    pending.add(job);
    void job.finally(() => {
      pending.delete(job);
      for (const listener of [...listeners]) listener();
    });
  }
  return maps;
}

/** Settles when nothing is left to bake. For pictures and tests. */
export async function whenSurfacesReady(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}

/** Called each time a surface is finished, so that a still picture can be drawn again. */
export function onSurfaceReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
