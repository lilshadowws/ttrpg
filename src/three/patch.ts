import type { IUniform, Material, WebGLProgramParametersWithUniforms } from 'three';

/**
 * Small additions to three's own materials. Several patches can sit on one material, for example a
 * triplanar surface that also mirrors the room.
 */
export interface ShaderPatch {
  /** Names the patch and its variant. Two patches with the same id must make the same shader. */
  id: string;
  uniforms?: Record<string, IUniform>;
  defines?: Record<string, string | number>;
  /** Replaces text in the shader, usually an `#include <…>` line. '$&' keeps the original. */
  vertex?: [find: string, replace: string][];
  fragment?: [find: string, replace: string][];
}

const patches = new WeakMap<Material, ShaderPatch[]>();

function edit(source: string, edits: [string, string][] | undefined, id: string): string {
  let result = source;
  for (const [find, replace] of edits ?? []) {
    if (!result.includes(find)) {
      console.warn(`Shader patch "${id}" did not find "${find}"`);
      continue;
    }
    result = result.replace(find, () => replace.replaceAll('$&', find));
  }
  return result;
}

export function patchMaterial<M extends Material>(material: M, patch: ShaderPatch): M {
  const list = [...(patches.get(material) ?? []).filter((old) => old.id.split(':')[0] !== patch.id.split(':')[0]), patch];
  patches.set(material, list);
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    for (const { id, uniforms, defines, vertex, fragment } of list) {
      Object.assign(shader.uniforms, uniforms);
      if (defines) shader.defines = { ...shader.defines, ...defines };
      shader.vertexShader = edit(shader.vertexShader, vertex, id);
      shader.fragmentShader = edit(shader.fragmentShader, fragment, id);
    }
  };
  material.customProgramCacheKey = () => list.map(({ id }) => id).join('|');
  material.needsUpdate = true;
  return material;
}

/** Clones a material together with its patches. Plain `clone()` would lose them. */
export function cloneWithPatches<M extends Material>(material: M): M {
  const copy = material.clone() as M;
  for (const patch of patches.get(material) ?? []) patchMaterial(copy, patch);
  return copy;
}
