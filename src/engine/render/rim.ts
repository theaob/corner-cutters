// Fresnel rim light: a surface seen edge-on catches the sky behind it, so a car's outline picks up a thin line of
// light all round. One colour for everything that wears it, set with the sky (addDaylight): pale by day, the city's
// neon at night.

import * as THREE from 'three';

/** the rim's colour, as bright as it is (shared by every material that has one) */
const RIM = { value: new THREE.Color(0.3, 0.36, 0.45) };

/** The rim's light for a sky: its own colour by day, `strength` bright; at night (`moon`) a cool neon edge. */
export function setRim(sky: number, keyIntensity: number, moon: boolean): void {
  if (moon) RIM.value.setRGB(0.42, 0.34, 0.95);
  else RIM.value.setHex(sky).multiplyScalar(0.34 + 0.12 * keyIntensity);
}

/** Give `shader` (a lit material's, in its onBeforeCompile) the rim. */
export function addRim(shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }): void {
  shader.uniforms.uRim = RIM;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
    .replace('#include <opaque_fragment>', `float rimEdge = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
// (only the last of the turn away from the eye: a line, not a sheen over the paint)
rimEdge = rimEdge * rimEdge * rimEdge * rimEdge * rimEdge * 1.6;
outgoingLight += uRim * rimEdge;
#include <opaque_fragment>`);
}
