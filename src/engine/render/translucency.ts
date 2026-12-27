// Cheap subsurface scattering for thin, leafy things (tree crowns): light that passes through a leaf. A Lambert
// material gains, in its fragment shader, a glow where the sun is behind the surface (its shaded side) and where
// you look toward the sun through it, tinted warm and saturated as light through leaves is. No extra textures,
// passes or lights, so it costs a few instructions a pixel; it follows the sun's colour and strength, so it dims
// under cloud and at dusk.

import * as THREE from 'three';

export interface Translucency {
  /** overall strength of the glow (about 0.3 to 1) */
  strength: number;
}

/** Make `m` glow where the sun shines through it. */
export function addTranslucency(m: THREE.MeshLambertMaterial, { strength }: Translucency): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSss = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSss;')
      .replace(
        '#include <opaque_fragment>',
        `#if NUM_DIR_LIGHTS > 0
  {
    // (the first directional light is the sun; its direction is toward it, in view space)
    vec3 sunDir = directionalLights[0].direction;
    // light arriving at the far side of the surface, bleeding round to the near side
    float behind = pow(clamp(dot(-normal, sunDir), 0.0, 1.0), 0.6);
    // looking toward the sun through it
    float through = pow(clamp(-dot(normalize(vViewPosition), sunDir), 0.0, 1.0), 3.0);
    vec3 leafLight = pow(max(diffuseColor.rgb, vec3(0.001)), vec3(0.65)) * vec3(1.05, 1.15, 0.55);
    outgoingLight += leafLight * directionalLights[0].color * (behind * 0.3 + through * 0.7) * uSss;
  }
#endif
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'translucent';
}
