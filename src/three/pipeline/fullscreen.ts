import {
  BufferGeometry,
  Float32BufferAttribute,
  GLSL3,
  Mesh,
  NoBlending,
  OrthographicCamera,
  RawShaderMaterial,
  type IUniform,
  type ShaderMaterialParameters,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 uv;
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const triangle = new BufferGeometry();
triangle.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
triangle.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** One shader drawn over the whole picture. */
export class ScreenPass<U extends Record<string, IUniform> = Record<string, IUniform>> {
  readonly material: RawShaderMaterial;
  readonly uniforms: U;
  private readonly mesh: Mesh;

  constructor(fragmentShader: string, uniforms: U, settings: Partial<ShaderMaterialParameters> = {}) {
    this.uniforms = uniforms;
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      toneMapped: false,
      ...settings,
    });
    this.mesh = new Mesh(triangle, this.material);
    this.mesh.frustumCulled = false;
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null) {
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, camera);
    renderer.autoClear = autoClear;
  }

  dispose() {
    this.material.dispose();
  }
}
