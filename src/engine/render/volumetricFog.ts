// Volumetric fog: a real volume of air lying over the circuit, marched through ray by ray, not sheets of cloud. For
// each pixel of a small picture (a quarter of the screen's width and height) the ray from the camera is followed
// through the layer down to whatever it hits (from the scene's own depth), and at each step it takes up what the air
// there scatters: the sky's light, the sun's (more, looking toward it), and at night the floodlights' own pools of
// coloured light, so the fog glows under the lamps. The small picture is then laid over the scene, soft as fog is.
//
// What makes that cheap enough for a phone: the layer is thin and the camera looks down through it, so a dozen steps
// are plenty; a sixteenth of the pixels; and the fog's shape is read from one small texture made once.

import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

/** The air over a circuit. */
export interface Air {
  /** how thick the fog is, looking straight down through it (0: none … 1: most of what's below lost) */
  thick: number;
  /** its colour in the sky's light, and what the sun adds */
  color: THREE.Color;
  sun: THREE.Color;
  /** the way to the sun */
  toSun: THREE.Vector3;
  /** the light on the ground from above (the floodlights'), across `size` px of the map from its corner; how much of it the air catches */
  lamps?: { map: THREE.Texture; size: THREE.Vector2; strength: number };
}

/** px the layer reaches over the ground; it thins out upward, by this many px each time to about a third */
const TOP = 90;
const THINS = 30;
/** the most steps along a ray */
export const FOG_STEPS = 12;

/** The fog's shape: two sizes of soft noise (red and green), tiling. */
function noiseTexture(size = 64): THREE.DataTexture {
  let seed = 77;
  const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const layer = (cells: number) => {
    const v = Array.from({ length: cells * cells }, r);
    return (x: number, y: number) => {
      const [fx, fy] = [(x / size) * cells, (y / size) * cells];
      const [i, j] = [Math.floor(fx), Math.floor(fy)];
      const [tx, ty] = [fx - i, fy - j].map((t) => t * t * (3 - 2 * t));
      const at = (a: number, b: number) => v[((j + b) % cells) * cells + ((i + a) % cells)];
      return (at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty;
    };
  };
  const [broad, mid, fine] = [layer(4), layer(9), layer(19)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set([broad(x, y) * 160 + mid(x, y) * 95, mid(y, x) * 150 + fine(x, y) * 105, 0, 255], (y * size + x) * 4);
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const MARCH = `
precision highp sampler2D;
uniform sampler2D tDepth; uniform sampler2D tNoise; uniform sampler2D tLamps;
uniform mat4 uUnproject; uniform vec3 uEye; uniform float uBase; uniform float uThick; uniform float uTime; uniform int uSteps;
uniform vec3 uColor; uniform vec3 uSun; uniform vec3 uToSun; uniform vec2 uLampSize; uniform float uLampStrength;
varying vec2 vUv;
// how thick the air is at p: thinner upward, in drifting banks
float air(vec3 p) {
  float up = max(p.y - uBase, 0.0);
  vec2 q = p.xz / 420.0;
  float broad = texture2D(tNoise, q + vec2(uTime * 0.008, uTime * 0.003) + up * 0.0011).r;
  float fine = texture2D(tNoise, q * 2.7 - vec2(uTime * 0.013, 0.0) + up * 0.0035).g;
  float bank = smoothstep(0.36, 0.74, broad * 0.65 + fine * 0.35);
  return exp(-up / ${THINS.toFixed(1)}) * (0.12 + 1.7 * bank) * smoothstep(${TOP.toFixed(1)}, ${(TOP * 0.6).toFixed(1)}, up);
}
void main() {
  vec4 far = uUnproject * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).x * 2.0 - 1.0, 1.0);
  vec3 ray = far.xyz / far.w - uEye;
  float reach = min(length(ray), 2600.0);
  ray = normalize(ray);
  // (from where it enters the layer: from above, for a camera over it)
  float top = uBase + ${TOP.toFixed(1)};
  float from = 0.0;
  if (uEye.y > top) from = ray.y < -0.001 ? (top - uEye.y) / ray.y : reach;
  float span = min(reach - from, 700.0);
  if (span <= 0.5) { gl_FragColor = vec4(0.0); return; }
  float stride = span / float(uSteps);
  // (each pixel starts a little further on than the next, so the steps don't show as bands)
  float at = from + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  // (toward the sun the air shines more)
  float facing = 0.5 + 0.5 * dot(ray, uToSun);
  vec3 lit = uColor + uSun * (0.25 + 0.75 * facing * facing);
  float through = 1.0;
  vec3 light = vec3(0.0);
  for (int i = 0; i < ${FOG_STEPS}; i++) {
    if (i >= uSteps) break;
    vec3 p = uEye + ray * at;
    float lost = 1.0 - exp(-air(p) * uThick * stride / ${THINS.toFixed(1)});
    vec3 here = lit;
    if (uLampStrength > 0.0) {
      vec3 lamps = texture2D(tLamps, vec2(p.x, p.z) / uLampSize).rgb;
      // (only what they add over the dark between them, so the air's clear there and glows under a lamp)
      here += pow(max(lamps - 0.44, 0.0) * 1.8, vec3(1.4)) * uLampStrength;
    }
    light += here * lost * through;
    through *= 1.0 - lost;
    at += stride;
  }
  gl_FragColor = vec4(light, 1.0 - through);
}`;

// (laid over the scene, smoothed across the pixels' staggered starts)
const LAY = `
uniform sampler2D tFog; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  gl_FragColor = 0.25 * (texture2D(tFog, vUv + uTexel * vec2(-0.75, -0.75)) + texture2D(tFog, vUv + uTexel * vec2(0.75, -0.75)) + texture2D(tFog, vUv + uTexel * vec2(-0.75, 0.75)) + texture2D(tFog, vUv + uTexel * vec2(0.75, 0.75)));
}`;

/** The pass: right after the scene's own, which must keep its depth in a texture (`readBuffer.depthTexture`). */
export class VolumetricFogPass extends Pass {
  camera: THREE.Camera;
  air?: Air;
  /** the ground's height where the camera looks (the layer lies on it), and the steps along each ray */
  base = 0;
  steps = FOG_STEPS;
  private time = 0;
  private readonly small = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType });
  private readonly noise = noiseTexture();
  private readonly march: THREE.ShaderMaterial;
  private readonly lay: THREE.ShaderMaterial;
  private readonly quads: FullScreenQuad[];

  constructor(camera: THREE.Camera) {
    super();
    this.camera = camera;
    this.needsSwap = false;
    const plain = { depthTest: false, depthWrite: false, vertexShader: VERT };
    this.march = new THREE.ShaderMaterial({
      ...plain, fragmentShader: MARCH,
      uniforms: {
        tDepth: { value: null }, tNoise: { value: this.noise }, tLamps: { value: this.noise }, uUnproject: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
        uBase: { value: 0 }, uThick: { value: 0 }, uTime: { value: 0 }, uSteps: { value: FOG_STEPS }, uColor: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
        uToSun: { value: new THREE.Vector3() }, uLampSize: { value: new THREE.Vector2(1, 1) }, uLampStrength: { value: 0 },
      },
    });
    this.lay = new THREE.ShaderMaterial({
      ...plain, fragmentShader: LAY, uniforms: { tFog: { value: this.small.texture }, uTexel: { value: new THREE.Vector2() } },
      transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.quads = [this.march, this.lay].map((m) => new FullScreenQuad(m));
  }

  setSize(w: number, h: number): void {
    this.small.setSize(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 4)));
    this.lay.uniforms.uTexel.value.set(1 / this.small.width, 1 / this.small.height);
  }

  render(renderer: THREE.WebGLRenderer, _writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, dt = 0): void {
    const { air, camera } = this;
    if (!air) return;
    this.time = (this.time + dt) % 1000;
    const u = this.march.uniforms;
    u.tDepth.value = readBuffer.depthTexture;
    (u.uUnproject.value as THREE.Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    (u.uEye.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld);
    u.uBase.value = this.base;
    u.uThick.value = air.thick;
    u.uTime.value = this.time;
    u.uSteps.value = this.steps;
    u.uColor.value = air.color;
    u.uSun.value = air.sun;
    u.uToSun.value = air.toSun;
    u.tLamps.value = air.lamps?.map ?? this.noise;
    u.uLampStrength.value = air.lamps?.strength ?? 0;
    if (air.lamps) u.uLampSize.value = air.lamps.size;
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.small);
    this.quads[0].render(renderer);
    renderer.setRenderTarget(readBuffer);
    this.quads[1].render(renderer);
    renderer.autoClear = clears;
  }

  dispose(): void {
    this.small.dispose();
    this.noise.dispose();
    this.march.dispose();
    this.lay.dispose();
    for (const q of this.quads) q.dispose();
  }
}
