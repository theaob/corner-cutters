// The F1 car in 3D: a low-poly open-wheel racer in its team paint, which
// darkens as the car burns.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carClass, type CarClassId } from '../driving';
import { mergedByMaterial } from './merge';
import { lightsTexture } from './textures';
import { glows } from './glow';
import { addRim } from './rim';

const lambert = (extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial(extra);

/** How the second colour runs over the top of the car, so a team reads by shape as well as colour. */
export type LiveryPattern = 'plain' | 'stripe' | 'twin' | 'band' | 'chevron' | 'halves' | 'split' | 'nose';

export interface CarLook {
  body: string;
  /** wings and nose, and the pattern's colour */
  stripe?: string;
  /** sidepods (the body colour when unset) */
  accent?: string;
  /** the pattern painted along the top of the car */
  pattern?: LiveryPattern;
  /**
   * the T-camera on top of the air intake: dark on a team's first car, bright
   * green on its second, so teammates tell apart (carbon when unset)
   */
  tcam?: string;
  /** the driver's helmet: plain white unless set; 'gold' is shiny metallic gold, 'led' a ball of swirling lights (as the Neon City's sphere) */
  helmet?: string | 'gold' | 'led';
}

/**
 * Paint `pattern` into a w x h canvas: body colour, with the second colour as a
 * stripe, twin stripes, bands, chevrons, halves, a split or a coloured nose.
 * The canvas top is the front of the car.
 */
function paintPattern(w: number, h: number, pattern: LiveryPattern, body: string, second: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = body;
  x.fillRect(0, 0, w, h);
  x.fillStyle = second;
  switch (pattern) {
    case 'stripe':
      x.fillRect(w * 0.36, 0, w * 0.28, h);
      break;
    case 'twin':
      x.fillRect(w * 0.14, 0, w * 0.18, h);
      x.fillRect(w * 0.68, 0, w * 0.18, h);
      break;
    case 'band':
      for (let y = h * 0.12; y < h; y += h * 0.3) x.fillRect(0, y, w, h * 0.12);
      break;
    case 'chevron':
      x.lineWidth = Math.max(2, w * 0.18);
      x.strokeStyle = second;
      for (let y = h * 0.2; y < h + w; y += h * 0.34) {
        x.beginPath();
        x.moveTo(0, y + w * 0.5);
        x.lineTo(w / 2, y);
        x.lineTo(w, y + w * 0.5);
        x.stroke();
      }
      break;
    case 'halves':
      x.fillRect(0, 0, w, h / 2);
      break;
    case 'split':
      x.fillRect(w / 2, 0, w / 2, h);
      break;
    case 'nose':
      x.fillRect(0, 0, w, h * 0.34);
      break;
    case 'plain':
      break;
  }
  return c;
}

/** A crisp texture from a canvas. */
function canvasTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/**
 * The engine-cover texture (`w` x `h` world px): the pattern, 8 texels to a world px.
 */
function deckTexture(look: CarLook, second: string, w: number, h: number): THREE.CanvasTexture {
  const c = paintPattern(Math.round(w * 8), Math.round(h * 8), look.pattern ?? 'plain', look.body, second);
  return canvasTexture(c);
}

/** Off-road tyres: px more radius and width than the tarmac's, and their tread blocks (how many round, how proud) */
const OFF_ROAD = { radius: 0.7, width: 1, blocks: 14, proud: 0.45 };

/** A knobbly tyre's tread blocks round a tyre `wr` px in radius and `ww` wide (its axle along x): two staggered rows. */
function knobs(wr: number, ww: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < OFF_ROAD.blocks; k++) {
    const a = (k / OFF_ROAD.blocks) * Math.PI * 2;
    const r = wr + OFF_ROAD.proud / 2;
    const block = new THREE.BoxGeometry(ww * 0.42, OFF_ROAD.proud, ((Math.PI * 2 * wr) / OFF_ROAD.blocks) * 0.55);
    // (round to its place on the tread, and to one side or the other, in turn)
    block.translate((k % 2 === 0 ? -1 : 1) * ww * 0.24, r, 0);
    block.rotateX(a);
    parts.push(block);
  }
  return mergeGeometries(parts)!;
}

/** A tyre `wr` px in radius and `ww` wide, its axle along x, with its compound band round the outer edge (`side`: −1 or 1), the band's vertices marked (attribute `mark`: 1). */
function tyreGeometry(wr: number, ww: number, side: number): THREE.BufferGeometry {
  const tread = new THREE.CylinderGeometry(wr, wr, ww, 12).rotateZ(Math.PI / 2);
  const band = new THREE.CylinderGeometry(wr + 0.12, wr + 0.12, 0.8, 12, 1, true).rotateZ(Math.PI / 2).translate(side * (ww / 2 - 0.4), 0, 0);
  for (const [g, mark] of [[tread, 0], [band, 1]] as const) {
    g.setAttribute('mark', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(mark), 1));
  }
  // the rim: a grey disc on the tyre's outer face (mark 2), so a wheel reads as a wheel and its spin shows
  const rim = new THREE.CircleGeometry(wr * 0.55, 10).rotateY((side * Math.PI) / 2).translate(side * (ww / 2 + 0.05), 0, 0);
  rim.setAttribute('mark', new THREE.BufferAttribute(new Float32Array(rim.getAttribute('position').count).fill(2), 1));
  return mergeGeometries([tread, band, rim])!;
}

/** The tyre's material: dark rubber (lit), its marked vertices in `mark`'s colour instead (unlit: a lamp's glow doesn't dim it). */
function tyreMaterial(mark: THREE.Color): THREE.MeshLambertMaterial {
  const m = lambert({ color: 0x151515 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uMark = { value: mark };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float mark; varying float vMark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = mark;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uMark; varying float vMark;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vMark > 1.5 ? vec3(0.3, 0.31, 0.34) : uMark, min(vMark, 1.0));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'tyre-mark';
  return m;
}

export const CAR_LOOKS: Record<CarClassId, CarLook> = {
  f1: { body: '#d8323c', stripe: '#f4f4f8' },
};

/** A helmet's sphere: plain `colour` (white when unset); 'gold' is shiny metallic gold, 'led' a ball of swirling lights (as the Neon City's sphere). `paint` makes a plain colour's material (the car's chars as it burns). */
function helmetBall(colour: string | undefined, paint: (c: THREE.ColorRepresentation) => THREE.Material = (c) => lambert({ color: c })): THREE.Mesh {
  // (the gold one shines: a bright highlight where the sun catches it, and a warm glow of its own)
  const material =
    colour === 'gold'
      ? new THREE.MeshPhongMaterial({ color: 0xf5b82e, specular: 0xfff4c8, shininess: 90, emissive: 0x4a3000 })
      : colour === 'led'
        ? glows(new THREE.MeshBasicMaterial({ map: lightsTexture(), toneMapped: false }), 0.6)
        : paint(colour ?? '#e8e8ee');
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 10), material);
  // (the LED one's lights swirl, as the Neon City's sphere)
  if (colour === 'led') {
    const lights = (material as THREE.MeshBasicMaterial).map!;
    helmet.onBeforeRender = () => {
      const t = performance.now() / 1000;
      lights.offset.x = t * 0.15;
      lights.offset.y = Math.sin(t) * 0.1;
    };
  }
  return helmet;
}

/** A helmet on its own, facing north (−z) like the car, with a dark visor on its front: for the shop's previews. */
export function createHelmetMesh(colour?: string | 'gold' | 'led'): THREE.Group {
  const group = new THREE.Group();
  group.add(helmetBall(colour));
  // (a band of the sphere's front, a touch proud of it)
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(1.76, 12, 8, Math.PI * 1.12, Math.PI * 0.76, Math.PI * 0.35, Math.PI * 0.26),
    new THREE.MeshPhongMaterial({ color: 0x15151c, specular: 0xaab4ff, shininess: 80 }),
  );
  group.add(visor);
  return group;
}

export interface CarMesh extends THREE.Group {
  userData: {
    /** materials whose colour darkens as the car burns */
    paint: THREE.MeshStandardMaterial[];
    /** how dirty the paint is (0 clean .. 1 filthy): the car's grime, built up by racing */
    dirt: { value: number };
    /** the soft dark patch on the road under it: hidden while it's in the air */
    contact: THREE.Mesh;
    /** the coloured band round each tyre's outer edge, marking its compound: set its colour */
    tyreMark: { color: THREE.Color };
    /** the red rain light at the back, for wet races: off (hidden) until shown */
    rainLight: THREE.Mesh;
    /** the parts a big crash can tear off: the nose (with the front wing) and each wheel (front left, front right, rear left, rear right) */
    parts: { nose: THREE.Group; wheels: THREE.Group[] };
  };
}

/** The soft dark patch under a car where it shuts the light from the road (contact ambient occlusion): drawn once, shared by every car. */
let contactTexture: THREE.Texture | undefined;
function contactShadow(width: number, length: number): THREE.Mesh {
  if (!contactTexture) {
    // (dark in the middle, fading out to nothing at the edge)
    const N = 32;
    const data = new Uint8ClampedArray(N * N * 4);
    for (let k = 0; k < N * N; k++) {
      const d = Math.hypot((k % N) + 0.5 - N / 2, Math.floor(k / N) + 0.5 - N / 2) / (N / 2);
      data[k * 4 + 3] = 255 * (d < 0.6 ? 0.7 - 0.35 * (d / 0.6) : Math.max(0, 0.35 * (1 - (d - 0.6) / 0.4)));
    }
    contactTexture = new THREE.DataTexture(data, N, N);
    contactTexture.magFilter = contactTexture.minFilter = THREE.LinearFilter;
    contactTexture.needsUpdate = true;
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 6, length + 6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: contactTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }),
  );
  m.position.y = 0.2;
  m.renderOrder = 1;
  // (not part of the car's shape: no outline round it)
  m.userData.contact = true;
  return m;
}

/** Soft tiling noise, drawn once: the paint's roughness (a waxed shine, patchy) and its normal map (a faint orange peel). */
let paintMaps: { normal: THREE.Texture; rough: THREE.Texture } | undefined;
function paintTextures(): { normal: THREE.Texture; rough: THREE.Texture } {
  if (paintMaps) return paintMaps;
  const N = 32;
  const hash = (x: number, y: number) => {
    let h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // (tiling value noise: the lattice wraps at the edges)
  const sample = (x: number, y: number, cell: number) => {
    const fx = x / cell;
    const fy = y / cell;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const m = N / cell;
    const tx = fx - i;
    const ty = fy - j;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = hash(i % m, j % m);
    const b = hash((i + 1) % m, j % m);
    const c = hash(i % m, (j + 1) % m);
    const d = hash((i + 1) % m, (j + 1) % m);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const height = (x: number, y: number) => sample(((x % N) + N) % N, ((y % N) + N) % N, 8) * 0.6 + sample(((x % N) + N) % N, ((y % N) + N) % N, 2) * 0.4;
  const make = (fill: (x: number, y: number, out: Uint8ClampedArray, k: number) => void): THREE.Texture => {
    // (made of bytes, not drawn: no canvas needed)
    const data = new Uint8ClampedArray(N * N * 4);
    for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) fill(px, py, data, (py * N + px) * 4);
    const t = new THREE.DataTexture(data, N, N);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    return t;
  };
  paintMaps = {
    normal: make((px, py, o, k) => {
      const dx = (height(px + 1, py) - height(px - 1, py)) * 1.2;
      const dy = (height(px, py + 1) - height(px, py - 1)) * 1.2;
      const l = Math.hypot(dx, dy, 1);
      o[k] = ((-dx / l) * 0.5 + 0.5) * 255;
      o[k + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      o[k + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      o[k + 3] = 255;
    }),
    rough: make((px, py, o, k) => {
      o[k] = o[k + 1] = o[k + 2] = (0.6 + 0.4 * sample(px, py, 8)) * 255;
      o[k + 3] = 255;
    }),
  };
  return paintMaps;
}

/** A car's paint: smooth, a little glossy (a patchy roughness map), with a faint orange-peel normal map. Lit as the Lambert materials were, plus the sun's glint. */
function paintMaterial(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const t = paintTextures();
  return new THREE.MeshStandardMaterial({ ...params, roughness: 0.55, metalness: 0, normalMap: t.normal, normalScale: new THREE.Vector2(0.35, 0.35), roughnessMap: t.rough });
}

/**
 * Procedural grime on a paint material: noise over the car's own surface (so it stays put as the car moves) browns
 * and darkens the paint, thickest low down and at the back where the road throws it, in patches that grow as `dirt`
 * (shared by the car's materials) rises. Every car shares one shader program, so no extra shaders compile.
 */
function addGrime(m: THREE.MeshStandardMaterial, dirt: { value: number }): void {
  m.onBeforeCompile = (shader) => {
    addRim(shader);
    shader.uniforms.uDirt = dirt;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrimePos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrimePos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGrimePos;
uniform float uDirt;
float grimeHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float grimeNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(grimeHash(i), grimeHash(i + vec3(1, 0, 0)), f.x), mix(grimeHash(i + vec3(0, 1, 0)), grimeHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(grimeHash(i + vec3(0, 0, 1)), grimeHash(i + vec3(1, 0, 1)), f.x), mix(grimeHash(i + vec3(0, 1, 1)), grimeHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float grimeN = grimeNoise(vGrimePos * 0.35) * 0.55 + grimeNoise(vGrimePos * 1.1) * 0.3 + grimeNoise(vGrimePos * 3.3) * 0.15;
// (more of it low down and toward the back, where the road throws it)
float grimeLow = clamp(1.0 - vGrimePos.y * 0.12, 0.0, 1.0);
float grimeBack = clamp(vGrimePos.z * 0.04 + 0.5, 0.0, 1.0);
float grimeAmount = clamp(uDirt * (0.35 + 0.9 * grimeLow + 0.5 * grimeBack) + (grimeN - 0.55) * uDirt * 1.6, 0.0, 1.0) * 0.9 * smoothstep(0.25, 0.7, grimeN + uDirt * 0.3);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.48, 0.38, 0.27), grimeAmount);`,
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  // (dirt dulls the shine)
  roughnessFactor = mix(roughnessFactor, 1.0, grimeAmount);`);
  };
  m.customProgramCacheKey = () => 'grime';
}

/** A face of a part of the car: a plain colour, or a material of its own (a pattern, the T-camera's glow). */
type Face = THREE.Color | THREE.Material;

/** How a box narrows: its front (−z) and back ends' width and height, as shares of the whole. Its floor stays level; `pin` is the x its width narrows towards (its middle, unless given). */
interface Taper {
  front?: [number, number];
  back?: [number, number];
  pin?: number;
}

/** Narrow a box `h` high (still round its own middle) at its ends. */
function taper(g: THREE.BufferGeometry, h: number, { front = [1, 1], back = [1, 1], pin = 0 }: Taper): void {
  const at = g.getAttribute('position');
  for (let k = 0; k < at.count; k++) {
    const [sx, sy] = at.getZ(k) < 0 ? front : back;
    at.setX(k, pin + (at.getX(k) - pin) * sx);
    at.setY(k, -h / 2 + (at.getY(k) + h / 2) * sy);
  }
  g.computeVertexNormals();
}

/**
 * The car facing north (−z): a narrow tub with a long nose, sidepods, cockpit
 * and helmet, front and rear wings, and fat exposed tyres (bigger at the back).
 * On `offRoad` tyres (a dirt circuit), bigger and wider, knobbly all round: a
 * staggered ring of tread blocks standing proud of each tyre.
 */
export function createCarMesh(id: CarClassId, livery?: string | Partial<CarLook>, offRoad = false): CarMesh {
  // a colour paints the body; a livery can set the trim and sidepods too
  const look: CarLook = { ...CAR_LOOKS[id], ...(typeof livery === 'string' ? { body: livery } : livery) };
  const { width: W, length: L } = carClass(id);
  const car = new THREE.Group() as CarMesh;
  const paint: THREE.MeshStandardMaterial[] = [];
  /** how dirty the paint is, 0 (clean) to 1 (filthy): shared by every paint material of this car */
  const dirt = { value: 0 };
  const mat = (color: THREE.ColorRepresentation) => {
    const m = paintMaterial({ color });
    paint.push(m);
    addGrime(m, dirt);
    return m;
  };
  // every plain colour on the car is one material, its colours on the vertices, so all of it is one draw call a part
  // (where it was one a colour); it still chars as the car burns, its own colour multiplying them
  const coat = paintMaterial({ color: 0xffffff, vertexColors: true });
  paint.push(coat);
  addGrime(coat, dirt);
  const dark = new THREE.Color(0x111111);
  // BoxGeometry faces: +x, −x, +y, −y, +z (back), −z (front). The boxes are gathered by the part they're on, and
  // each part's made one mesh at the end, its faces grouped by material: a draw call a material, not one a face
  // (a box of six materials is six draw calls, and six again for its shadow; a car of them, too many for a phone)
  const boxes = new Map<THREE.Object3D, { geometry: THREE.BufferGeometry; faces: THREE.Material[] }[]>();
  const box = (w: number, h: number, l: number, y: number, z: number, faces: Face[], on: THREE.Object3D = car, x = 0, shape?: Taper) => {
    const list = boxes.get(on) ?? [];
    const geometry = new THREE.BoxGeometry(w, h, l);
    if (shape) taper(geometry, h, shape);
    // (each face has four corners of its own: its colour on them, white under a texture)
    const colours = new Float32Array(24 * 3).fill(1);
    faces.forEach((f, k) => {
      if (f instanceof THREE.Color) for (let v = k * 4; v < k * 4 + 4; v++) f.toArray(colours, v * 3);
    });
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    list.push({ geometry: geometry.translate(x, y, z), faces: faces.map((f) => (f instanceof THREE.Color ? coat : f)) });
    boxes.set(on, list);
  };
  /** a part of its own (one a crash can tear off), its origin at `z` along the car */
  const part = (z: number, x = 0, y = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    car.add(g);
    return g;
  };
  const noseZ = -(L / 2 - 6);
  const nose = part(noseZ);

  const body = new THREE.Color(look.body);
  const second = look.stripe ?? '#f4f4f8';
  const trim = new THREE.Color(second);
  const pods = look.accent ? new THREE.Color(look.accent) : body;
  const carbon = new THREE.Color(0x1b1b26);
  // textured paint (white, so the texture shows as drawn; it still chars when the car burns)
  const painted = (tex: THREE.Texture) => {
    const m = paintMaterial({ map: tex, color: 0xffffff });
    paint.push(m);
    addGrime(m, dirt);
    return m;
  };
  // the pattern along the top of the tub, from the nose back
  const tubTop = look.pattern && look.pattern !== 'plain' ? painted(canvasTexture(paintPattern(8, 48, look.pattern, look.body, second))) : body;
  // (the shapes taper as the real ones do, at no more triangles than the plain boxes: a needle of a nose, a tub
  // widening to the cockpit, and pods and engine cover drawn in at the back between the rear wheels)
  box(5, 3.5, L - 6, 3.5, 1, [body, body, tubTop, dark, body, body], car, 0, { front: [0.6, 0.78], back: [0.7, 0.8] }); // tub
  box(3, 2.5, 8, 3, 0, [body, body, trim, body, body, body], nose, 0, { front: [0.66, 0.74] }); // nose
  box(2, 1.8, 3.2, 2.6, -5.5, [body, body, trim, body, body, body], nose, 0, { front: [0.6, 0.72] });
  box(1.2, 1.2, 1.8, 2.3, -7.9, [trim, trim, trim, trim, trim, trim], nose, 0, { front: [0.55, 0.6] });
  for (const x of [-4, 4]) {
    // (drawn in towards the car's middle: its inner side stays put)
    const inner = -Math.sign(x) * 1.5;
    box(3, 3, 9, 3, 3, [pods, pods, pods, dark, pods, pods], car, x, { back: [0.5, 0.62], pin: inner });
    // (a dark cooling inlet at the front of each pod, and a vent slot behind it)
    box(2.4, 1.8, 0.5, 3.6, -1.6, [dark, dark, dark, dark, dark, dark], car, x);
    box(0.4, 0.5, 3, 4.5, 2.6, [carbon, carbon, carbon, carbon, carbon, carbon], car, x * 1.12);
  }
  // the floor: a dark plank under the whole car, wider than the tub, so the car sits on the road instead of floating
  box(W - 4, 0.5, L - 10, 0.9, 2, [dark, dark, dark, dark, dark, dark], car, 0, { front: [0.7, 1] });
  box(3.5, 1.5, 5, 5.8, 0, [carbon, carbon, carbon, dark, carbon, carbon], car, 0, { front: [0.75, 0.6] }); // cockpit
  // the engine cover, spanning the sidepods behind the cockpit: the biggest surface seen from above,
  // carrying the team's pattern
  if (look.pattern) box(11, 0.6, 8, 5.4, 7, [pods, pods, painted(deckTexture(look, second, 11, 8)), dark, pods, pods], car, 0, { back: [0.52, 1] });
  // the fin along its spine, rising to the back
  box(0.5, 2.6, 6.5, 6.9, 7, [body, body, trim, dark, body, body], car, 0, { front: [1, 0.35] });
  // the air intake above the driver's head, and the T-camera on it: dark, or bright green to mark the
  // team's second car (unlit, so it stays bright in shade and from afar)
  box(2.6, 2.4, 4.4, 7.6, 3.3, [body, body, body, dark, body, carbon], car, 0, { back: [0.35, 0.55] });
  const tcam = look.tcam ? new THREE.MeshBasicMaterial({ color: look.tcam, toneMapped: false }) : carbon;
  box(4.2, 1, 1.6, 9.3, 2.4, [tcam, tcam, tcam, dark, tcam, tcam]);
  // the halo over the cockpit: two struts and a bar across the front, carbon
  for (const x of [-1.9, 1.9]) box(0.5, 2.2, 0.5, 6.9, -1.6, [carbon, carbon, carbon, carbon, carbon, carbon], car, x);
  box(4.3, 0.5, 0.6, 8.1, -1.6, [carbon, carbon, carbon, carbon, carbon, carbon]);
  box(0.5, 0.5, 3.2, 8.1, 0, [carbon, carbon, carbon, carbon, carbon, carbon], car, -1.9);
  box(0.5, 0.5, 3.2, 8.1, 0, [carbon, carbon, carbon, carbon, carbon, carbon], car, 1.9);
  const helmet = helmetBall(look.helmet, mat);
  helmet.position.set(0, 7.2, 0.5);
  helmet.castShadow = false;
  car.add(helmet);
  box(W, 0.8, 3, 1.4, -(L / 2 - 1.5) - noseZ, [trim, trim, trim, dark, trim, trim], nose); // front wing
  // (its endplates, upright at each end, in the body colour)
  for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) box(0.6, 2.4, 3.4, 2.2, -(L / 2 - 1.5) - noseZ, [body, body, body, dark, body, body], nose, x);
  box(W - 3, 0.8, 2.5, 8.5, L / 2 - 1.5, [trim, trim, body, dark, trim, trim]); // rear wing
  box(W - 3, 0.5, 1.6, 7.3, L / 2 - 1.2, [carbon, carbon, carbon, carbon, carbon, carbon]); // (the lower flap under it)
  box(1.6, 1.4, 2.2, 3.6, L / 2 - 0.6, [carbon, carbon, carbon, carbon, carbon, carbon]); // (the exhaust and diffuser)
  for (const x of [-(W - 3) / 2, (W - 3) / 2]) box(0.6, 5, 3, 6.5, L / 2 - 1.5, [carbon, carbon, carbon, carbon, carbon, carbon], car, x);

  // wheels: [z, radius, tyre width, half-track] per axle
  const axles: [number, number, number, number][] = [
    [-(L / 2 - 8), 3.2, 3, W / 2 - 1.5],
    [L / 2 - 6, 3.8, 3.6, W / 2 - 1.2],
  ].map(([z, wr, ww, half]) => (offRoad ? [z, wr + OFF_ROAD.radius, ww + OFF_ROAD.width, half + OFF_ROAD.width / 2] : [z, wr, ww, half]));
  // (the tread blocks caked in earth, so the knobbly tread shows against the tyre)
  const tread = offRoad ? lambert({ color: 0x6a5038 }) : undefined;
  // a tyre and its compound band are one mesh in one draw call (where they were two): the band's vertices are marked, and
  // the marked ones are drawn in the band's colour, unlit, so it still reads from afar and in shade
  const tyreMark = { color: new THREE.Color(0xffd21f) };
  const wheelMat = tyreMaterial(tyreMark.color);
  const wheels: THREE.Group[] = [];
  for (const [z, wr, ww, half] of axles) {
    for (const x of [-half, half]) {
      // (each wheel a part of its own, centred on its hub)
      const hub = part(z, x, wr);
      hub.add(new THREE.Mesh(tyreGeometry(wr, ww, Math.sign(x)), wheelMat));
      // (off-road: the knobbly tread, its blocks staggered side to side round the tyre)
      if (tread) hub.add(new THREE.Mesh(knobs(wr, ww), tread));
      wheels.push(hub);
    }
  }

  // suspension arms: a thin carbon strut from the tub out to each wheel's hub
  const armBoxes = (z: number, half: number, wr: number) => {
    for (const side of [-1, 1]) box(Math.max(0.5, half - 2.5), 0.4, 0.5, wr * 0.9, z, [carbon, carbon, carbon, carbon, carbon, carbon], car, side * (2.5 + (half - 2.5) / 2));
  };
  for (const [z, wr, , half] of axles) armBoxes(z, half, wr);
  for (const [on, list] of boxes) {
    const m = mergedByMaterial(list);
    // (the car's shadow is cast by one simple stand-in, below, not by each of these parts)
    m.castShadow = false;
    m.receiveShadow = true;
    on.add(m);
  }
  // the shadow: the car's rough shape in one mesh of a few boxes (tub, pods, nose, wings, the four wheels), so the sun's pass
  // draws a car in one call instead of one for each material of each part. Drawn in the main pass too, but writing
  // nothing: no colour, no depth.
  {
    const hull: THREE.BufferGeometry[] = [new THREE.BoxGeometry(5, 3.5, L - 6).translate(0, 3.5, 1)];
    for (const x of [-4, 4]) hull.push(new THREE.BoxGeometry(3, 3, 9).translate(x, 3, 3));
    hull.push(new THREE.BoxGeometry(2.6, 3, 5).translate(0, 7.2, 1.8));
    // (its nose and wings)
    hull.push(new THREE.BoxGeometry(2.4, 2, 10).translate(0, 2.8, noseZ - 2), new THREE.BoxGeometry(W, 0.8, 3).translate(0, 1.4, -(L / 2 - 1.5)), new THREE.BoxGeometry(W - 3, 1.4, 2.5).translate(0, 8.2, L / 2 - 1.5));
    for (const [z, wr, ww, half] of axles) for (const x of [-half, half]) hull.push(new THREE.BoxGeometry(ww, wr * 2, wr * 2).translate(x, wr, z));
    const proxy = new THREE.Mesh(mergeGeometries(hull)!, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    proxy.castShadow = true;
    proxy.userData.contact = true;
    car.add(proxy);
  }

  // the rain light: a red lamp at the back, under the rear wing (unlit, so it glows; the bloom picks it up)
  const rainLight = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2, 1), glows(new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false })));
  rainLight.position.set(0, 4.2, L / 2 - 0.2);
  rainLight.visible = false;
  car.add(rainLight);

  const contact = contactShadow(W, L);
  car.add(contact);
  car.userData = { paint, dirt, contact, tyreMark, rainLight, parts: { nose, wheels } };
  return car;
}
