// What gives off light, told apart from what's only lit: the bloom takes its glow from the first and never from the
// second (a white kerb in the sun is bright, but it isn't a lamp). The picture's alpha carries it: the scene is drawn
// into a half-float target, where a solid thing leaves 1, and one that glows 1 and as much more as it glows. Smoke or
// spray in front of a lamp dims its glow with it (it's blended over), and additive sparks and flames add their own.

import type * as THREE from 'three';

/** Mark `material` (opaque) as giving off light: `amount` 1 blooms in full. A lit material's glow is only its emissive light, over its whole brightness. Gives it back. */
export function glows<M extends THREE.Material>(material: M, amount = 1): M {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const lit = !(material as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    const share = lit ? ' * clamp(dot(totalEmissiveRadiance, vec3(0.34)) / max(dot(outgoingLight, vec3(0.34)), 0.001), 0.0, 1.0)' : '';
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.a += ${amount.toFixed(3)}${share};`);
  };
  material.customProgramCacheKey = () => `${key}|glows${amount}`;
  return material;
}
