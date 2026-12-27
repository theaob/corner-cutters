// The city of lights round a street circuit at night (layout.neon: Neon
// Strip's): hotel and casino towers on the town's plots behind the barriers,
// dark glass with a window lit here and there, and on many of them neon in
// every colour: bands of bulbs chasing round the top, signs down the front,
// walls washed with coloured light from below. Each light's kept low, so the
// city's colourful behind the race and doesn't outshine it; it spills softly
// onto the roofs, walls and streets by it. And the landmarks: a giant sphere of lights, its colours
// swirling; a great observation wheel, lit round its rim, turning slowly; and
// a black glass pyramid with a beam of light straight up from its tip. None hides the track from the camera (the towers
// as the town's do; the landmarks tested). Engine-free (their spots and
// sizes, unit-tested); buildNeonCity draws it.

import * as THREE from 'three';
import { groundAt } from '../engine/sim';
import { glows } from '../engine/render/glow';
import { motionReduced } from './access';
import { HALF_WIDTH, type Circuit } from './circuit';
import { VEGAS } from './night';
import type { Pt } from './racing';
import { seeOver, townBlocks, type Block } from './town3d';

export const NEON = {
  /** the sphere: px across (radius); the wheel: px across (radius) and its hub's height; the pyramid: px across its base (half) and high */
  sphere: 80,
  wheel: 70,
  pyramid: 70,
  pyramidHigh: 80,
  /** px from the track the towers start (behind the barriers), and px beyond that they go on (out of sight past it) */
  keep: 70,
  reach: 200,
  /** px square the towers are drawn in pieces of (each a mesh: those out of the picture not drawn) */
  tile: 600,
};

const GLASS = [0x1a1830, 0x22183a, 0x141e30, 0x241a30, 0x16222a];

/** How bright the city is (1: a light's own colour in full). */
const SHINE = {
  /** the bands round the tops, and the signs down the fronts */
  crown: 0.9,
  sign: 1.05,
  /** what spills from them onto the roof and the wall below, and from the street up the walls */
  spill: 0.1,
  street: 0.03,
  /** a washed wall, at its foot */
  wash: 0.6,
  /** the lit windows */
  window: 0.42,
  /** the wheel's rim and the pyramid's edges; its beam, and the halo round it (how solid) */
  wheel: 0.5,
  pyramid: 0.5,
  beam: 0.3,
  halo: 0.06,
};

/** A tower's neon: its colours, and what it wears. */
export interface TowerNeon {
  /** the band round its top and the wash up its walls; and its sign's and every other bulb's */
  color: number;
  second: number;
  crown: boolean;
  sign: boolean;
  /** its walls washed with light from the street up */
  wash: boolean;
}

/** The neon on a tower: a band round the top on about two in five, a sign down the front on one in four, washed walls on one in three, in any two of the city's colours. The same each time. */
export function towerNeon(b: { x: number; y: number; h: number }): TowerNeon {
  const dice = (k: number) => {
    const v = Math.sin(Math.round(b.x) * 12.9898 + Math.round(b.y) * 78.233 + k * 37.719) * 43758.5453;
    return v - Math.floor(v);
  };
  const first = Math.floor(dice(1) * VEGAS.length);
  const second = (first + 1 + Math.floor(dice(2) * (VEGAS.length - 1))) % VEGAS.length;
  const worn = dice(3);
  return { color: VEGAS[first], second: VEGAS[second], crown: worn < 0.4, sign: b.h > 30 && worn > 0.25 && worn < 0.52, wash: worn > 0.34 && worn < 0.68 };
}

/** The landmarks' spots (on the map; none at a circuit without them). */
export function neonOf(circuit: Circuit): { sphere: Pt; wheel: Pt; pyramid: Pt } | undefined {
  const n = circuit.layout.neon;
  if (!n) return undefined;
  const { scale } = circuit.layout;
  const at = ([x, y]: [number, number]) => ({ x: x * scale - circuit.offset.x, y: y * scale - circuit.offset.y });
  return { sphere: at(n.sphere), wheel: at(n.wheel), pyramid: at(n.pyramid) };
}

/** The landmarks' footprints, to keep the towers off them: each its middle and half its width and depth. */
function footprints(n: NonNullable<ReturnType<typeof neonOf>>) {
  return [
    { x: n.sphere.x, y: n.sphere.y, w: NEON.sphere * 2 + 20, d: NEON.sphere * 2 + 20 },
    { x: n.wheel.x, y: n.wheel.y, w: NEON.wheel * 2 + 30, d: 40 },
    { x: n.pyramid.x, y: n.pyramid.y, w: NEON.pyramid * 2 + 20, d: NEON.pyramid * 2 + 20 },
  ];
}

/** The towers: on the town's plots behind the barriers, off the landmarks, never so tall they hide the track. */
export function towersOf(circuit: Circuit): Block[] {
  const n = neonOf(circuit);
  const samples = circuit.track.samples;
  const fromTrack = (x: number, y: number) => Math.min(...samples.map((p) => Math.hypot(p.x - x, p.y - y)));
  let seed = 17;
  const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const keep = HALF_WIDTH + (circuit.layout.street?.runoff ?? 28) + NEON.keep;
  // (only those in sight of the track: past that, the city is dark ground)
  return townBlocks(circuit, [], fromTrack, keep, r, n ? footprints(n) : []).filter((b) => fromTrack(b.x, b.y) < keep + NEON.reach);
}

/** The glow of the city's lights painted on the streets round them, in `x` (the ground's picture): soft, and never as far as the road. */
export function paintCityGlow(x: CanvasRenderingContext2D, circuit: Circuit): void {
  const pool = (cx: number, cy: number, r: number, color: number, alpha: number) => {
    const { r: red, g, b } = new THREE.Color(color).convertLinearToSRGB();
    const rgb = [red, g, b].map((v) => Math.round(v * 255)).join(',');
    const glow = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    glow.addColorStop(0, `rgba(${rgb},${alpha})`);
    glow.addColorStop(0.5, `rgba(${rgb},${alpha * 0.4})`);
    glow.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = glow;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  };
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (const b of towersOf(circuit)) {
    const n = towerNeon(b);
    if (n.crown || n.wash) pool(b.x, b.y + b.d / 4, 62, n.color, 0.3);
    else if (n.sign) pool(b.x, b.y + b.d / 2, 50, n.second, 0.3);
  }
  const n = neonOf(circuit);
  if (n) {
    pool(n.sphere.x, n.sphere.y, NEON.sphere * 1.7, 0x9a4cff, 0.4);
    pool(n.wheel.x, n.wheel.y, NEON.wheel * 1.5, 0xff3fa8, 0.25);
    pool(n.pyramid.x, n.pyramid.y, NEON.pyramid * 1.9, 0xffa23f, 0.25);
  }
  x.restore();
}

type P = [number, number, number];

/**
 * Lit shapes gathered into one geometry, for `cityMaterial`: each corner with its colour, the light it gives off
 * itself (`glow`), and where on a wall of windows it is (`pane`: bays across, storeys up, and the wall's own number,
 * 0 for a face without windows; -1 for a band of bulbs, chasing along the first of the three).
 */
class LitShapes {
  private readonly at: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  private readonly glows: number[] = [];
  private readonly panes: number[] = [];

  /** A flat face, its corners in order round it, seen from the side `out` points to; `glow`: the light at its first two corners and at its last two. */
  quad(corners: [P, P, P, P], out: P, colour: THREE.Color, glow: [THREE.Color, THREE.Color] = [NONE, NONE], panes?: [P, P, P, P]): void {
    const [a, b, d] = [corners[0], corners[1], corners[3]].map((p) => new THREE.Vector3(...p));
    const turned = b.sub(a).cross(d.sub(a)).dot(new THREE.Vector3(...out)) < 0;
    for (const k of turned ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3]) {
      const g = glow[k < 2 ? 0 : 1];
      this.at.push(...corners[k]);
      this.normals.push(...out);
      this.colours.push(colour.r, colour.g, colour.b);
      this.glows.push(g.r, g.g, g.b);
      this.panes.push(...(panes ? panes[k] : [0, 0, 0]));
    }
  }

  /** Any shape, all one colour and glow (freed once it's in). */
  add(shape: THREE.BufferGeometry, colour: THREE.Color, glow = NONE, chasing = false): void {
    const g = shape.index ? shape.toNonIndexed() : shape;
    const { position, normal } = g.attributes;
    for (let k = 0; k < position.count; k++) {
      this.at.push(position.getX(k), position.getY(k), position.getZ(k));
      this.normals.push(normal.getX(k), normal.getY(k), normal.getZ(k));
      this.colours.push(colour.r, colour.g, colour.b);
      this.glows.push(glow.r, glow.g, glow.b);
      this.panes.push(...(chasing ? [position.getX(k) + position.getZ(k), 0, -1] : [0, 0, 0]));
    }
    shape.dispose();
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, colour: THREE.Color, glow = NONE, chasing = false): void {
    this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour, glow, chasing);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, v] of Object.entries({ position: this.at, normal: this.normals, color: this.colours, glow: this.glows, pane: this.panes })) g.setAttribute(name, new THREE.Float32BufferAttribute(v, 3));
    return g;
  }
}
const NONE = new THREE.Color(0, 0, 0);

/** The city's one material: moonlit, with each face's own glow, and the walls' windows (which are lit, how brightly, worked out from the bay and storey; one goes on or off now and then). */
function cityMaterial(time: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 glow; attribute vec3 pane; varying vec3 vGlow; varying vec3 vPane;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow; vPane = pane;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime; varying vec3 vGlow; varying vec3 vPane;
float dice(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vPane.z < -0.5 ? vGlow * (0.4 + 0.75 * step(0.45, fract(vPane.x / 9.0 - uTime * 0.7))) : vGlow;
if (vPane.z > 0.5) {
  vec2 cell = floor(vPane.xy), in1 = fract(vPane.xy);
  float wall = floor(vPane.z + 0.5);
  float own = dice(vec3(cell, wall));
  // (whole floors busier than others, as offices and hotels are)
  float busy = 0.12 + 0.34 * dice(vec3(cell.y, wall, 7.0));
  float lit = step(dice(vec3(cell, wall + floor(uTime * 0.04 + own * 9.0))), busy);
  float glass = step(0.2, in1.x) * step(in1.x, 0.8) * step(0.3, in1.y) * step(in1.y, 0.75);
  vec3 warm = own < 0.8 ? vec3(1.0, 0.66, 0.3) : vec3(0.42, 0.68, 1.0);
  totalEmissiveRadiance += warm * glass * lit * (0.45 + 0.55 * own) * ${SHINE.window.toFixed(3)};
}`);
  };
  m.customProgramCacheKey = () => 'neon-city';
  return glows(m);
}

/** The sphere's skin: small lamps in rows, ribbons of every colour winding slowly round it over the dark. */
function sphereMaterial(time: { value: number }): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBall = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vBall;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 ball = normalize(vBall);
float round1 = atan(ball.z, ball.x), up1 = asin(clamp(ball.y, -1.0, 1.0));
float wind = sin(round1 * 2.0 + up1 * 3.0 + uTime * 0.25) + sin(up1 * 4.0 - round1 * 3.0 - uTime * 0.17);
float ribbon = smoothstep(0.1, 0.95, 0.5 + 0.5 * sin(wind * 2.0 + uTime * 0.12));
vec3 hue = 0.5 + 0.5 * cos(6.2832 * (wind * 0.22 + uTime * 0.03 + vec3(0.0, 0.33, 0.67)));
hue *= hue;
vec2 lamp = fract(vec2(round1 * 28.0 / 3.14159265, up1 * 28.0 / 3.14159265)) - 0.5;
float bulb = 0.55 + 0.45 * smoothstep(0.5, 0.2, length(lamp));
diffuseColor.rgb = mix(vec3(0.035, 0.015, 0.1), hue * 0.6, ribbon) * bulb;`);
  };
  m.customProgramCacheKey = () => 'neon-sphere';
  return glows(m, 0.35);
}

/** A tower on the ground at `foot` in `city`: its glass walls, its roof with what stands on it, and its neon. */
function addTower(city: LitShapes, b: Block, foot: number, k: number): void {
  const n = towerNeon(b);
  const neon = new THREE.Color(n.color);
  const second = new THREE.Color(n.second);
  const glass = new THREE.Color(GLASS[k % GLASS.length]);
  const top = foot + b.h;
  const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.y - b.d / 2, b.y + b.d / 2];
  const spill = n.crown ? neon.clone().multiplyScalar(SHINE.spill) : NONE;
  const street = n.wash ? neon.clone().multiplyScalar(SHINE.wash) : second.clone().multiplyScalar(SHINE.street);
  // the walls, in three bands: lit a little by the street at the foot, and by the neon (if any) at the top
  const low = n.wash ? b.h * 0.6 : Math.min(12, b.h * 0.4);
  const high = Math.min(10, b.h * 0.4);
  const bands: [number, number, THREE.Color, THREE.Color][] = [[0, low, street, NONE], [low, b.h - high, NONE, NONE], [b.h - high, b.h, NONE, spill]];
  const sides: [P, P, P][] = [
    [[x0, 0, z1], [x1, 0, z1], [0, 0, 1]],
    [[x1, 0, z0], [x0, 0, z0], [0, 0, -1]],
    [[x1, 0, z1], [x1, 0, z0], [1, 0, 0]],
    [[x0, 0, z0], [x0, 0, z1], [-1, 0, 0]],
  ];
  sides.forEach(([a, c, out], side) => {
    // (whole bays and storeys, about 8 px each, so no window is cut off at a corner)
    const bays = Math.round((side < 2 ? b.w : b.d) / 6);
    const storey = b.h / Math.max(1, Math.round(b.h / 7));
    const wall = k * 4 + side + 1;
    for (const [y0, y1, g0, g1] of bands) {
      city.quad([[a[0], foot + y0, a[2]], [c[0], foot + y0, c[2]], [c[0], foot + y1, c[2]], [a[0], foot + y1, a[2]]], out, glass, [g0, g1],
        [[0, y0 / storey, wall], [bays, y0 / storey, wall], [bays, y1 / storey, wall], [0, y1 / storey, wall]]);
    }
  });
  // the roof: a paler deck, its rim lit by the neon round it, fading inward
  const deck = new THREE.Color(0x3d3b56);
  const rim = Math.min(b.w, b.d) * 0.28;
  const [i0, i1, j0, j1] = [x0 + rim, x1 - rim, z0 + rim, z1 - rim];
  const up: P = [0, 1, 0];
  city.quad([[i0, top, j0], [i1, top, j0], [i1, top, j1], [i0, top, j1]], up, deck);
  const edge: [THREE.Color, THREE.Color] = [spill, NONE];
  city.quad([[x0, top, z0], [x1, top, z0], [i1, top, j0], [i0, top, j0]], up, deck, edge);
  city.quad([[x1, top, z0], [x1, top, z1], [i1, top, j1], [i1, top, j0]], up, deck, edge);
  city.quad([[x1, top, z1], [x0, top, z1], [i0, top, j1], [i1, top, j1]], up, deck, edge);
  city.quad([[x0, top, z1], [x0, top, z0], [i0, top, j0], [i0, top, j1]], up, deck, edge);
  // (on it: a lift house and an air unit; or a pool, lit from under its water; or a landing pad)
  const plant = new THREE.Color(0x4a4864);
  const flat = (cx: number, cz: number, w: number, d: number, c: THREE.Color, glow = NONE) => city.quad([[cx - w / 2, top + 0.3, cz - d / 2], [cx + w / 2, top + 0.3, cz - d / 2], [cx + w / 2, top + 0.3, cz + d / 2], [cx - w / 2, top + 0.3, cz + d / 2]], up, c, [glow, glow]);
  if (k % 11 === 4 && b.w > 30) {
    flat(b.x, b.y, b.w * 0.5, b.d * 0.34, new THREE.Color(0x3f3d55));
    city.quad([[b.x - b.w * 0.2, top + 0.6, b.y - b.d * 0.12], [b.x + b.w * 0.2, top + 0.6, b.y - b.d * 0.12], [b.x + b.w * 0.2, top + 0.6, b.y + b.d * 0.12], [b.x - b.w * 0.2, top + 0.6, b.y + b.d * 0.12]], up, new THREE.Color(0x1f7f92), [new THREE.Color(0.01, 0.07, 0.1), new THREE.Color(0.01, 0.12, 0.15)]);
  } else if (k % 13 === 6) {
    city.add(new THREE.RingGeometry(7, 8.6, 14).rotateX(-Math.PI / 2).translate(b.x, top + 0.3, b.y), new THREE.Color(0x8a88a0));
    for (const e of [-1, 1]) flat(b.x + e * 2.6, b.y, 1.4, 7, new THREE.Color(0x8a88a0));
    flat(b.x, b.y, 4, 1.4, new THREE.Color(0x8a88a0));
  } else {
    const e = k % 2 ? 1 : -1;
    city.box(b.w * 0.26, 3, b.d * 0.22, b.x + e * b.w * 0.12, top + 1.5, b.y - b.d * 0.1, plant);
    if (k % 3) city.box(4, 2, 4, b.x - e * b.w * 0.18, top + 1, b.y + b.d * 0.12, plant);
  }
  // its neon
  if (n.crown) {
    const lit = neon.clone().multiplyScalar(SHINE.crown);
    const chasing = k % 2 === 0;
    for (const e of [-1, 1]) {
      city.box(b.w + 1.2, 1.2, 1.2, b.x, top - 0.6, b.y + (e * b.d) / 2, NONE, lit, chasing);
      city.box(1.2, 1.2, b.d + 1.2, b.x + (e * b.w) / 2, top - 0.6, b.y, NONE, lit, chasing);
    }
  }
  if (n.sign) {
    const lit = second.clone().multiplyScalar(SHINE.sign);
    const other = new THREE.Color(k % 4 === 1 ? 0xfff2d8 : n.second).multiplyScalar(SHINE.sign);
    const x = b.x + (k % 2 ? 1 : -1) * b.w * 0.36;
    // (a sign of a few letters' blocks one over another, in a dark frame)
    const [y0, y1] = [foot + b.h * 0.3, foot + b.h * 0.86];
    city.box(5, y1 - y0 + 2, 1.6, x, (y0 + y1) / 2, z1 + 0.8, new THREE.Color(0x14121f));
    const letters = Math.max(2, Math.floor((y1 - y0) / 5));
    for (let j = 0; j < letters; j++) city.box(3.2, 3.2, 0.8, x, y0 + ((j + 0.5) / letters) * (y1 - y0), z1 + 1.8, NONE, j % 2 ? other : lit);
  }
}

/** The city in `scene`. Gives back its step (`dt` s on): the sphere's lights winding, the wheel turning, windows going on and off. */
export function buildNeonCity(scene: THREE.Scene, circuit: Circuit): (dt: number) => void {
  const grid = circuit.grid;
  const ground = (x: number, y: number) => groundAt(grid, x, y).h;
  const time = { value: 0 };
  const lights = cityMaterial(time);
  // the towers, in tiles of the map: each a mesh of its own (one draw call), so those out of the picture aren't drawn. They
  // cast no shadow: the moon's faint, and the streets they'd fall on are dark
  const tiles = new Map<string, LitShapes>();
  towersOf(circuit).forEach((b, k) => {
    const key = `${Math.floor(b.x / NEON.tile)},${Math.floor(b.y / NEON.tile)}`;
    if (!tiles.has(key)) tiles.set(key, new LitShapes());
    addTower(tiles.get(key)!, b, ground(b.x, b.y), k);
  });
  for (const tile of tiles.values()) scene.add(new THREE.Mesh(tile.geometry(), lights));
  const n = neonOf(circuit);
  if (!n) return (dt) => void (time.value += dt);
  // the sphere: a giant ball of lights, on a low plinth
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(NEON.sphere, 32, 20), sphereMaterial(time));
  sphere.position.set(n.sphere.x, ground(n.sphere.x, n.sphere.y) + NEON.sphere * 0.92, n.sphere.y);
  scene.add(sphere);
  // the wheel: a ring on two legs, its rim lit, cabins round it, turning slowly (across the camera's view: seen whole)
  const wheel = new THREE.Group();
  const foot = ground(n.wheel.x, n.wheel.y);
  const hub = foot + NEON.wheel + 10;
  wheel.position.set(n.wheel.x, hub, n.wheel.y);
  const steel = new THREE.Color(0x8a8ea0);
  const legs = new LitShapes();
  for (const side of [-1, 1]) legs.add(new THREE.BoxGeometry(3, hub - foot + 4, 3).translate(0, -(hub - foot) / 2, 0).rotateZ(side * 0.18).translate(side * 14, 0, 0), steel);
  const spin = new LitShapes();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const color = new THREE.Color(VEGAS[k % VEGAS.length]);
    // (its stretch of the rim, and the spoke to it, in a colour of their own)
    spin.add(new THREE.TorusGeometry(NEON.wheel, 1.4, 6, 4, Math.PI / 8).rotateZ(a), NONE, color.clone().multiplyScalar(SHINE.wheel));
    spin.add(new THREE.BoxGeometry(0.8, NEON.wheel, 0.8).translate(0, NEON.wheel / 2, 0).rotateZ(a - Math.PI / 2), steel, color.clone().multiplyScalar(0.06));
    spin.add(new THREE.SphereGeometry(4.5, 8, 6).translate(Math.cos(a) * NEON.wheel, Math.sin(a) * NEON.wheel, 0), steel, new THREE.Color(k % 2 ? 0x9af0ff : 0xffd890).multiplyScalar(SHINE.wheel * 0.7));
  }
  const spinning = new THREE.Mesh(spin.geometry(), lights);
  wheel.add(new THREE.Mesh(legs.geometry(), lights), spinning);
  scene.add(wheel);
  // the pyramid: black glass, its four edges lit gold from its corners up to its tip
  const at = ground(n.pyramid.x, n.pyramid.y);
  const pyramid = new LitShapes();
  const cone = new THREE.ConeGeometry(NEON.pyramid * Math.SQRT2, NEON.pyramidHigh, 4).rotateY(Math.PI / 4).toNonIndexed();
  cone.computeVertexNormals();
  pyramid.add(cone.translate(n.pyramid.x, at + NEON.pyramidHigh / 2, n.pyramid.y), new THREE.Color(0x26263c));
  const gold = new THREE.Color(0xffb84a).multiplyScalar(SHINE.pyramid);
  const tip = new THREE.Vector3(n.pyramid.x, at + NEON.pyramidHigh, n.pyramid.y);
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const corner = new THREE.Vector3(n.pyramid.x + u * NEON.pyramid, at, n.pyramid.y + v * NEON.pyramid);
    pyramid.add(new THREE.TubeGeometry(new THREE.LineCurve3(corner, tip), 1, 1, 4), NONE, gold);
  }
  scene.add(new THREE.Mesh(pyramid.geometry(), lights));
  // the beam: a slim core straight up from the tip, in a soft halo
  const beamMat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const [r0, r1, color, opacity] of [[1.2, 2, 0xdfe8ff, SHINE.beam], [5, 10, 0x9ac8ff, SHINE.halo]] as const) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 900, 10, 1, true), beamMat(color, opacity));
    beam.position.set(n.pyramid.x, at + NEON.pyramidHigh + 450, n.pyramid.y);
    scene.add(beam);
  }
  return (dt: number) => {
    // (at a quarter of the pace for a device asking for less motion)
    time.value += motionReduced() ? dt / 4 : dt;
    spinning.rotation.z = -time.value * 0.08;
  };
}

/** Whether `kind`'s landmark hides any of the track from the camera (it mustn't): its height at its spot against what the camera sees over there. */
export function landmarkHides(circuit: Circuit, kind: 'sphere' | 'wheel' | 'pyramid'): boolean {
  const n = neonOf(circuit);
  if (!n) return false;
  const at = n[kind];
  const [w, d, h] =
    kind === 'sphere' ? [NEON.sphere * 2, NEON.sphere * 2, NEON.sphere * 1.92]
    : kind === 'wheel' ? [NEON.wheel * 2 + 10, 10, NEON.wheel * 2 + 10]
    : [NEON.pyramid * 2, NEON.pyramid * 2, NEON.pyramidHigh];
  return seeOver(circuit, at.x, at.y, w, d) < h;
}
