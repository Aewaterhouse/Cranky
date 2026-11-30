import * as THREE from 'three'

export interface HoleUniforms {
  uHoles: { value: THREE.Vector4[] }
  uHoleCount: { value: number }
}

export function holeUniforms(max: number): HoleUniforms {
  return {
    uHoles: { value: Array.from({ length: max }, () => new THREE.Vector4()) },
    uHoleCount: { value: 0 },
  }
}

// Coarser tiles cover the same ground as finer ones. Where a finer tile is loaded, the
// coarser one discards fragments inside the finer tile's bounds (world x, z rectangles),
// so the two never overlap or z-fight, with no extra draw calls.
export function patchHoles(material: THREE.Material, uniforms: HoleUniforms, max: number): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec2 vCrXZ;\nvoid main() {')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 crWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          crWorld = instanceMatrix * crWorld;
        #endif
        vCrXZ = (modelMatrix * crWorld).xz;`,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `#define CR_MAX_HOLES ${max}
        uniform vec4 uHoles[CR_MAX_HOLES];
        uniform int uHoleCount;
        varying vec2 vCrXZ;
        void main() {
          for (int i = 0; i < CR_MAX_HOLES; i++) {
            if (i >= uHoleCount) break;
            vec4 h = uHoles[i];
            if (vCrXZ.x >= h.x && vCrXZ.x < h.z && vCrXZ.y >= h.y && vCrXZ.y < h.w) discard;
          }`,
    )
  }
  material.customProgramCacheKey = () => `cranky-holes-${max}`
}
