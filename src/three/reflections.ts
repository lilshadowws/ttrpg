import {
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  PerspectiveCamera,
  Plane,
  UnsignedIntType,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type MeshStandardMaterial,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { patchMaterial } from './patch';

/**
 * PLANAR REFLECTIONS
 * Draws the scene again as seen from below the floor and lets the floor's own material use that
 * picture instead of the general surroundings. Rough spots blur it, wet spots stay sharp, and things
 * get blurrier the further they are above the floor, as in reality.
 *
 *   const mirror = stage.addReflection(floorMesh);         // the plane is the mesh's top, facing up
 *   mirror.apply(floorMesh.material);
 */
export interface ReflectionOptions {
  /** Height of the mirror plane in world units. Default: the object's own height. */
  height?: number;
  /** Strength from 0 to 1. Default 1. */
  strength?: number;
  /** How much the relief of the surface bends the picture. Default 0.35. */
  distortion?: number;
}

export class PlanarReflection {
  strength: number;
  distortion: number;
  height: number | undefined;
  private target: WebGLRenderTarget | null = null;
  private readonly camera = new PerspectiveCamera();
  private readonly uniforms = {
    planarMap: { value: null as Texture | null },
    planarDepth: { value: null as Texture | null },
    planarMatrix: { value: new Matrix4() },
    planarInverse: { value: new Matrix4() },
    planarHeight: { value: 0 },
    planarStrength: { value: 0 },
    planarDistortion: { value: 0.35 },
    planarLods: { value: 0 },
  };
  private readonly hidden = new Set<Object3D>();
  readonly object: Object3D;

  constructor(object: Object3D, options: ReflectionOptions = {}) {
    this.object = object;
    this.height = options.height;
    this.strength = options.strength ?? 1;
    this.distortion = options.distortion ?? 0.35;
    this.hidden.add(object);
  }

  /** Leaves something out of the mirror picture, such as a marker that hovers over the floor. */
  exclude(object: Object3D) {
    this.hidden.add(object);
    return this;
  }

  /** Makes a material show this reflection. Works together with surfaces from the library. */
  apply<M extends MeshStandardMaterial>(material: M): M {
    return patchMaterial(material, {
      id: 'planar',
      uniforms: this.uniforms,
      vertex: [
        ['#include <common>', '$&\nvarying vec3 vPlanarWorld;'],
        [
          '#include <project_vertex>',
          `$&
          {
            vec4 planarP = vec4( transformed, 1.0 );
            #ifdef USE_INSTANCING
              planarP = instanceMatrix * planarP;
            #endif
            vPlanarWorld = ( modelMatrix * planarP ).xyz;
          }`,
        ],
      ],
      fragment: [
        [
          '#include <common>',
          `$&
          varying vec3 vPlanarWorld;
          uniform sampler2D planarMap;
          uniform sampler2D planarDepth;
          uniform mat4 planarMatrix;
          uniform mat4 planarInverse;
          uniform float planarHeight;
          uniform float planarStrength;
          uniform float planarDistortion;
          uniform float planarLods;`,
        ],
        [
          '#include <lights_fragment_maps>',
          `$&
          #if defined( RE_IndirectSpecular )
          if ( planarStrength > 0.0 ) {
            vec4 planarQ = planarMatrix * vec4( vPlanarWorld, 1.0 );
            vec2 planarUv = planarQ.xy / planarQ.w;
            vec3 planarUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
            vec3 planarBend = geometryNormal - planarUp * dot( geometryNormal, planarUp );
            vec2 planarOffset = planarBend.xy * planarDistortion / max( planarQ.w * 0.12, 1.0 ) * 0.12;
            /* How high above the floor is the thing we see? Averaged over a few samples, so outlines stay soft. */
            float planarGap = 0.0;
            vec2 planarSpread = 5.0 / vec2( textureSize( planarDepth, 0 ) );
            for ( int i = 0; i < 5; i ++ ) {
              vec2 planarAt = planarUv + planarOffset + planarSpread * ( i == 0 ? vec2( 0.0 ) : i == 1 ? vec2( 1.0, 0.4 ) : i == 2 ? vec2( -0.4, 1.0 ) : i == 3 ? vec2( -1.0, -0.4 ) : vec2( 0.4, -1.0 ) );
              float planarD = textureLod( planarDepth, planarAt, 0.0 ).r;
              vec4 planarHit = planarInverse * vec4( vec3( planarAt, planarD ) * 2.0 - 1.0, 1.0 );
              planarGap += planarD >= 1.0 ? 4.0 : clamp( abs( planarHit.y / planarHit.w - planarHeight ), 0.0, 4.0 );
            }
            planarGap *= 0.2;
            float planarRough = clamp( material.roughness, 0.0, 1.0 );
            float planarLod = clamp( log2( 1.0 + planarRough * planarRough * ( 0.25 + planarGap ) * 70.0 ), 0.0, planarLods );
            vec2 planarTexel = exp2( planarLod ) / vec2( textureSize( planarMap, 0 ) );
            vec4 planarColor = 0.4 * textureLod( planarMap, planarUv + planarOffset, planarLod )
              + 0.15 * ( textureLod( planarMap, planarUv + planarOffset + planarTexel * vec2( 0.9, 0.4 ), planarLod )
              + textureLod( planarMap, planarUv + planarOffset + planarTexel * vec2( -0.4, 0.9 ), planarLod )
              + textureLod( planarMap, planarUv + planarOffset + planarTexel * vec2( -0.9, -0.4 ), planarLod )
              + textureLod( planarMap, planarUv + planarOffset + planarTexel * vec2( 0.4, -0.9 ), planarLod ) );
            float planarFlat = smoothstep( 0.6, 0.95, dot( geometryNormal, planarUp ) );
            float planarMix = planarStrength * planarFlat * clamp( planarColor.a, 0.0, 1.0 ) * ( 1.0 - smoothstep( 0.75, 1.0, planarRough ) );
            radiance = mix( radiance, planarColor.rgb, planarMix );
            #ifdef USE_CLEARCOAT
              clearcoatRadiance = mix( clearcoatRadiance, textureLod( planarMap, planarUv + planarOffset * 0.3, clamp( 0.7 + log2( 1.0 + material.clearcoatRoughness * material.clearcoatRoughness * ( 0.25 + planarGap ) * 70.0 ), 0.0, planarLods ) ).rgb, planarStrength * planarFlat * clamp( planarColor.a, 0.0, 1.0 ) );
            #endif
          }
          #endif`,
        ],
      ],
    });
  }

  setSize(width: number, height: number, scale: number) {
    this.target?.dispose();
    this.target?.depthTexture?.dispose();
    this.target = null;
    this.uniforms.planarStrength.value = 0;
    if (scale <= 0) return;
    const w = Math.max(16, Math.round(width * scale));
    const h = Math.max(16, Math.round(height * scale));
    this.target = new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      generateMipmaps: true,
      depthTexture: new DepthTexture(w, h, UnsignedIntType),
    });
    this.uniforms.planarMap.value = this.target.texture;
    this.uniforms.planarDepth.value = this.target.depthTexture;
    this.uniforms.planarLods.value = Math.max(0, Math.log2(Math.max(w, h)) - 3);
  }

  private readonly plane = new Plane();
  private readonly clip = new Vector4();
  private readonly up = new Vector3(0, 1, 0);

  /** Draws the mirror picture. The stage calls this once per frame before the main picture. */
  render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const { target } = this;
    if (!target || !this.object.visible || this.strength <= 0) {
      this.uniforms.planarStrength.value = 0;
      return;
    }
    const height = this.height ?? new Vector3().setFromMatrixPosition(this.object.matrixWorld).y;
    if (camera.matrixWorld.elements[13] <= height + 0.01) {
      this.uniforms.planarStrength.value = 0;
      return;
    }
    // Mirror the camera in the plane y = height. A mirrored view matrix also flips the winding of
    // triangles, so the picture is flipped sideways as well to keep front faces in front.
    const mirror = this.camera;
    const flip = new Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * height, 0, 0, 1, 0, 0, 0, 0, 1);
    mirror.matrixAutoUpdate = false;
    mirror.matrixWorldAutoUpdate = false;
    mirror.near = camera.near;
    mirror.far = camera.far;
    mirror.matrixWorld.multiplyMatrices(flip, camera.matrixWorld).multiply(new Matrix4().makeScale(1, -1, 1));
    mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrix.elements[9] *= -1;
    mirror.matrixWorld.decompose(mirror.position, mirror.quaternion, mirror.scale);
    mirror.layers.mask = camera.layers.mask;

    // Cut off everything below the floor by tilting the near plane onto it (Lengyel).
    this.plane.setFromNormalAndCoplanarPoint(this.up, new Vector3(0, height, 0)).applyMatrix4(mirror.matrixWorldInverse);
    const { normal, constant } = this.plane;
    this.clip.set(normal.x, normal.y, normal.z, constant);
    const p = mirror.projectionMatrix.elements;
    const q = new Vector4(
      (Math.sign(this.clip.x) + p[8]) / p[0],
      (Math.sign(this.clip.y) + p[9]) / p[5],
      -1,
      (1 + p[10]) / p[14],
    );
    this.clip.multiplyScalar(2 / this.clip.dot(q));
    p[2] = this.clip.x;
    p[6] = this.clip.y;
    p[10] = this.clip.z + 1 - 0.0015;
    p[14] = this.clip.w;
    mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();

    this.uniforms.planarMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);
    this.uniforms.planarInverse.value.multiplyMatrices(mirror.matrixWorld, mirror.projectionMatrixInverse);
    this.uniforms.planarHeight.value = height;
    this.uniforms.planarDistortion.value = this.distortion;

    const shown = [...this.hidden].filter((object) => object.visible);
    for (const object of shown) object.visible = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, mirror);
    for (const object of shown) object.visible = true;
    this.uniforms.planarStrength.value = this.strength;
  }

  dispose() {
    this.target?.dispose();
    this.target?.depthTexture?.dispose();
    this.target = null;
  }
}
