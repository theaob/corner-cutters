// The champagne ceremony: the podium on the circuit itself. A low stage stands
// on the run-off in front of the main grandstand (the crowd on its terraces
// behind it, cheering), turned to face the track, the camera out on the track
// looking back at it. The top three walk on, hop up onto their steps (the winner
// in the middle, second on its left, third on its right), wave, lift their
// trophies (the confetti starts), then the corks pop and the champagne sprays
// (second and third at the winner, the winner at both and the crowd) under
// fireworks over the stand. The camera starts wide and low, pushes in as they
// climb, holds on the trophies, jumps in at the pop and cranes up and back to
// the three of them, centred. The race's own circuit, light and shadow are the
// ceremony's: nothing is hidden. (A circuit's podium deck over its main straight
// stays as scenery.)

import * as THREE from 'three';
import { t } from '../engine/i18n';
import { groundAt } from '../engine/sim';
import { HALF_WIDTH, RUNOFF, type Circuit } from './circuit';
import { GARAGE_ACROSS, PIT } from './pits';
import { STAND, standsOf } from './stands';

export interface PodiumDriver {
  /** the team's colours: overalls and trim */
  body: string;
  trim: string;
  /** the helmet: gold for you */
  helmet: string;
}

export interface Ceremony {
  group: THREE.Group;
  /** Dress the top three (winner first): their colours, the stage's banner in the winner's; `night`: lit up a little by itself. */
  setDrivers(drivers: PodiumDriver[], night?: boolean): void;
  /** Animate: `t` seconds since the ceremony began, `dt` since the last frame. The cork pop and the fireworks' bangs, if any. */
  update(t: number, dt: number): { pop: boolean; firework: boolean };
  /** The camera at `t` s for a view `aspect` wide and `fov`° tall: where it is and where it looks, in the group's space. */
  view(t: number, aspect: number, fov: number): { eye: THREE.Vector3; at: THREE.Vector3 };
  /** Where place `k`'s name plate hangs (under its step), in the group's space. */
  plate(k: number): THREE.Vector3;
}

/** s: the ceremony's length and its beats (the trophies up, the champagne out), and the cork's pop after it's out */
export const CEREMONY = { len: 11, trophy: 3, spray: 5.2, pop: 0.35 };

/** px: each step's height (P1, P2, P3) and size, the gap between the steps' centres */
const STEP = [16, 11, 7];
const STEP_W = 16;
const STEP_D = 14;
/** x of each place's step: P1 in the middle, P2 to its left, P3 to its right */
const PLACE_X = [0, -STEP_W, STEP_W];
const TOPS = [0xf2c14e, 0xc9ccd4, 0xc98a4b];
/** px: the stage's deck (its height, and how wide and deep), and its banner behind the steps */
const DECK_H = 1.6;
const STAGE = { w: 84, d: 26, banner: 20 };
/** x of each place's car: kept for the old name (the steps, P1 in the middle) */
export const PARC_X = PLACE_X;

/** px: the deck reaches from behind the garages to this far past the centreline, away from the pits, and runs this far along the track */
const DECK = { tip: 14, back: GARAGE_ACROSS + 24, along: 84, thick: 8 };

/** The podium's steps, white topped in gold, silver and bronze, with a dark backboard behind them (facing +z). */
function podiumSteps(): THREE.Group {
  const group = new THREE.Group();
  const lambert = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color });
  STEP.forEach((h, k) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(STEP_W, h, STEP_D), [lambert(0xe8e8ee), lambert(0xe8e8ee), lambert(TOPS[k]), lambert(0xe8e8ee), lambert(0xf4f4f8), lambert(0xe8e8ee)]);
    step.position.set(PLACE_X[k], h / 2, 0);
    step.castShadow = step.receiveShadow = true;
    group.add(step);
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(STEP_W * 3 + 10, 34, 2), lambert(0x1b1b26));
  board.position.set(0, 17, -STEP_D / 2 - 3);
  board.castShadow = true;
  group.add(board);
  return group;
}

/**
 * Where the ceremony stands: on the run-off across the main straight, just
 * past the line, or, at a circuit with a podium deck, up on the deck over the
 * middle of the track (`raise` px above the ground).
 */
export function podiumSpot(circuit: Circuit): { x: number; y: number; h: number; raise: number } {
  const { track, pit, grid, layout } = circuit;
  const at = track.samples[pit.podium[1].idx];
  const lat = layout.podiumDeck ? 0 : -pit.side * (HALF_WIDTH + 34);
  const x = at.x + Math.cos(at.dir) * lat;
  const y = at.y + Math.sin(at.dir) * lat;
  return { x, y, h: groundAt(grid, x, y).h, raise: layout.podiumDeck ?? 0 };
}

/**
 * The podium deck (for a circuit with one): a slab hanging out over the main
 * straight from a tower behind the garages, a glass rail round it and a red
 * fascia toward the camera, and the steel beams under it.
 */
export function createPodiumDeck(circuit: Circuit): THREE.Group | undefined {
  const raise = circuit.layout.podiumDeck;
  if (!raise) return undefined;
  const { track, pit } = circuit;
  const spot = podiumSpot(circuit);
  const at = track.samples[pit.podium[1].idx];
  const group = new THREE.Group();
  group.position.set(spot.x, spot.h, spot.y);
  // (turned to the track's direction: +x is the right of the way of the race; the pits are on pit.side)
  group.rotation.y = -at.dir;
  const lambert = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color });
  const reach = PIT.offset + DECK.back + DECK.tip;
  const mid = (PIT.offset + DECK.back - DECK.tip) / 2;
  const white = lambert(0xf0efe9);
  const red = lambert(0xc8202c);
  const steel = lambert(0x5d6270);
  const floor = lambert(0xcfccc4);
  // (the face at its tip, toward the far side of the track: +x when the pits are on the left)
  const tipFace = pit.side < 0 ? 0 : 1;
  const faces = [red, red, floor, steel, red, red];
  faces[1 - tipFace] = white;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(reach, DECK.thick, DECK.along), faces);
  slab.position.set(mid * pit.side, raise - DECK.thick / 2, 0);
  // a white stripe round the fascia
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(reach + 0.4, 1.2, DECK.along + 0.4), white);
  stripe.position.set(mid * pit.side, raise - DECK.thick + 1.2, 0);
  // the beams under it, across the track, and the tower it hangs from, behind the garages
  const beams = [-0.4, 0, 0.4].map((k) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(reach, 4, 3), steel);
    b.position.set(mid * pit.side, raise - DECK.thick - 2, k * DECK.along);
    return b;
  });
  const towerX = (PIT.offset + DECK.back - 10) * pit.side;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(20, raise + 18, DECK.along), [white, white, red, white, white, white]);
  tower.position.set(towerX, (raise + 18) / 2, 0);
  // a glass rail round the open edges
  const glass = new THREE.MeshLambertMaterial({ color: 0xbfe4f2, transparent: true, opacity: 0.35, depthWrite: false });
  const railFront = new THREE.Mesh(new THREE.BoxGeometry(1, 6, DECK.along), glass);
  railFront.position.set(-DECK.tip * pit.side, raise + 3, 0);
  const rails = [-1, 1].map((k) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(reach - 20, 6, 1), glass);
    r.position.set((mid - 10) * pit.side, raise + 3, (k * DECK.along) / 2);
    return r;
  });
  // the podium's steps, up on the deck over the middle of the track, facing the camera (as the ceremony does)
  const steps = podiumSteps();
  steps.position.set(0, raise, 0);
  steps.rotation.y = at.dir;
  for (const m of [slab, stripe, ...beams, tower]) m.castShadow = m.receiveShadow = true;
  group.add(slab, stripe, ...beams, tower, railFront, ...rails, steps);
  return group;
}
/**
 * Where the ceremony stands: on the run-off in front of the grandstand nearest the start line, turned to face the
 * track (+z of the ceremony is the way to the camera, out over the track), `yaw` the group's turn about the vertical.
 * With no grandstand on the main straight across from the pits, on the run-off there (the scenery behind it).
 */
export function ceremonySpot(circuit: Circuit): { x: number; y: number; h: number; yaw: number } {
  const { track, pit, grid, layout } = circuit;
  const line = track.samples[0];
  // (one across the straight from the pits, nearest the line: not one over past the garages, which has the pit buildings in front of it)
  const stand = standsOf(circuit).filter((s) => s.at === 'start' && s.side === -pit.side).sort((a, b) => Math.hypot(a.x - line.x, a.y - line.y) - Math.hypot(b.x - line.x, b.y - line.y))[0];
  let x: number;
  let y: number;
  let dir: number;
  let side: -1 | 1;
  if (stand) {
    // (from the stand's middle toward the track: its half depth to its front, and the stage's own half depth)
    ({ dir, side } = stand);
    x = stand.x - side * Math.cos(dir) * (STAND.depth / 2 + STAGE.d / 2 - 1);
    y = stand.y - side * Math.sin(dir) * (STAND.depth / 2 + STAGE.d / 2 - 1);
  } else {
    const at = track.samples[pit.podium[1].idx];
    dir = at.dir;
    side = -pit.side as -1 | 1;
    const lat = side * (HALF_WIDTH + (layout.street?.runoff ?? RUNOFF) + 22);
    x = at.x + Math.cos(dir) * lat;
    y = at.y + Math.sin(dir) * lat;
  }
  return { x, y, h: groundAt(grid, x, y).h, yaw: Math.atan2(-side * Math.cos(dir), -side * Math.sin(dir)) };
}

/** A canvas `w` x `h` drawn by `draw`, as a crisp texture (none outside a browser). */
function paintedTexture(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  if (!x) return undefined;
  draw(x);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}

/** 0 to 1 as `k` goes 0 to 1, easing in and out (held at either end). */
const smooth = (k: number) => {
  const u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// ---- soft sprites: the champagne, its foam, the fireworks ------------------------------------------------------------

let dot: THREE.DataTexture | undefined;
/** A soft round dot (white, fading to nothing at its edge), made from numbers: no page needed. */
function softDot(): THREE.DataTexture {
  if (dot) return dot;
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - (n - 1) / 2, y - (n - 1) / 2) / (n / 2);
      const a = smooth(1 - r);
      data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
    }
  }
  dot = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  dot.minFilter = dot.magFilter = THREE.LinearFilter;
  dot.generateMipmaps = false;
  dot.needsUpdate = true;
  return dot;
}

/**
 * A pool of soft sprites, each with its own life, size (growing or shrinking over it), colour and fade. Moved by hand
 * (gravity, drag), parked when their life is up. `ghosts`: trailing dimmer sprites behind each (a streak where it flies fast).
 */
class Sprites {
  readonly points: THREE.Points;
  private readonly pos: THREE.BufferAttribute;
  private readonly col: THREE.BufferAttribute;
  private readonly size: THREE.BufferAttribute;
  private readonly p: Float32Array;
  private readonly v: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly s: Float32Array;
  private readonly c: Float32Array;
  private next = 0;
  private readonly per: number;

  constructor(readonly count: number, parent: THREE.Object3D, additive: boolean, ghosts = 0, private readonly lag = 0.03) {
    this.per = ghosts + 1;
    const total = count * this.per;
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(total * 3).fill(-999), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(total * 4), 4);
    this.size = new THREE.BufferAttribute(new Float32Array(total), 1);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('color', this.col);
    geo.setAttribute('aSize', this.size);
    const material = new THREE.PointsMaterial({
      size: 1, map: softDot(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, toneMapped: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    // (a size of each sprite's own, times the material's)
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float aSize;\nvoid main() {').replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;');
    };
    material.customProgramCacheKey = () => 'ceremonySprites';
    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
    parent.add(this.points);
    this.p = new Float32Array(count * 3);
    this.v = new Float32Array(count * 3);
    this.age = new Float32Array(count).fill(Infinity);
    this.life = new Float32Array(count).fill(1);
    this.s = new Float32Array(count * 2);
    this.c = new Float32Array(count * 4);
  }

  /** Send a sprite from (x, y, z) at (vx, vy, vz), living `life` s, `s0` px across growing to `s1`, in colour `rgb` and opacity `a`. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, rgb: THREE.Color, a = 1): void {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.age[i] = 0;
    this.life[i] = life;
    this.s.set([s0, s1], i * 2);
    this.c.set([rgb.r, rgb.g, rgb.b, a], i * 4);
  }

  /** Fly them `dt` s: pulled down by `gravity`, slowed by `drag` (per s), fading as the `fade` power of their life; those landing below `floor` are gone. */
  step(dt: number, gravity: number, drag: number, fade = 1, floor = -Infinity): void {
    const keep = Math.exp(-drag * dt);
    const pos = this.pos.array as Float32Array;
    const col = this.col.array as Float32Array;
    const size = this.size.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const alive = this.age[i] < this.life[i];
      if (alive) {
        this.age[i] += dt;
        this.v[i * 3] *= keep;
        this.v[i * 3 + 1] = this.v[i * 3 + 1] * keep - gravity * dt;
        this.v[i * 3 + 2] *= keep;
        for (let a = 0; a < 3; a++) this.p[i * 3 + a] += this.v[i * 3 + a] * dt;
        if (this.p[i * 3 + 1] < floor) this.age[i] = Infinity;
      }
      const live = this.age[i] < this.life[i];
      const u = live ? this.age[i] / this.life[i] : 1;
      const alpha = live ? this.c[i * 4 + 3] * Math.pow(1 - u, fade) : 0;
      const sz = live ? lerp(this.s[i * 2], this.s[i * 2 + 1], u) : 0;
      for (let g = 0; g < this.per; g++) {
        const j = i * this.per + g;
        // (a ghost: where it was `g` lags ago, dimmer and smaller)
        const back = g * this.lag;
        const k = 1 - g / this.per;
        pos[j * 3] = live ? this.p[i * 3] - this.v[i * 3] * back : -999;
        pos[j * 3 + 1] = live ? this.p[i * 3 + 1] - this.v[i * 3 + 1] * back : -999;
        pos[j * 3 + 2] = live ? this.p[i * 3 + 2] - this.v[i * 3 + 2] * back : -999;
        col[j * 4] = this.c[i * 4];
        col[j * 4 + 1] = this.c[i * 4 + 1];
        col[j * 4 + 2] = this.c[i * 4 + 2];
        col[j * 4 + 3] = alpha * k * (g ? 0.55 : 1);
        size[j] = sz * (g ? 0.5 + 0.4 * k : 1);
      }
    }
    this.pos.needsUpdate = this.col.needsUpdate = this.size.needsUpdate = true;
  }

  clear(): void {
    this.age.fill(Infinity);
    (this.pos.array as Float32Array).fill(-999);
    (this.size.array as Float32Array).fill(0);
    this.pos.needsUpdate = this.size.needsUpdate = true;
    this.next = 0;
  }
}

/** Streamers and paper: flat bits falling and tumbling (an instanced mesh: each is a quad turning as it goes). */
class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private readonly p: Float32Array;
  private readonly v: Float32Array;
  private readonly spin: Float32Array;
  private readonly rot: Float32Array;
  private readonly phase: Float32Array;
  private readonly live: Uint8Array;
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly pv = new THREE.Vector3();
  private readonly sc = new THREE.Vector3();
  private time = 0;

  constructor(readonly count: number, parent: THREE.Object3D, colors: number[]) {
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.55), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), count);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, c.setHex(colors[i % colors.length]).multiplyScalar(0.8 + 0.4 * ((i * 7919) % 100) / 100));
    parent.add(this.mesh);
    this.p = new Float32Array(count * 3).fill(-999);
    this.v = new Float32Array(count * 3);
    this.spin = new Float32Array(count * 3);
    this.rot = new Float32Array(count * 3);
    this.phase = new Float32Array(count);
    this.live = new Uint8Array(count);
    this.clear();
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, rnd: () => number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.spin.set([(rnd() - 0.5) * 14, (rnd() - 0.5) * 14, (rnd() - 0.5) * 14], i * 3);
    this.rot.set([rnd() * 6, rnd() * 6, rnd() * 6], i * 3);
    this.phase[i] = rnd() * 6.28;
    this.live[i] = 1;
  }

  /** Fall `dt` s: slowly (paper in the air: a terminal speed, a sway), landing at `floor`. */
  step(dt: number, floor: number): void {
    this.time += dt;
    for (let i = 0; i < this.count; i++) {
      if (this.live[i]) {
        // (the flat side catches the air: more drag the more it's turned broadside)
        this.v[i * 3 + 1] = Math.max(-5.5, this.v[i * 3 + 1] - 9 * dt);
        this.v[i * 3] += Math.sin(this.time * 2.3 + this.phase[i]) * 5 * dt;
        this.v[i * 3 + 2] += Math.cos(this.time * 1.9 + this.phase[i]) * 5 * dt;
        for (let a = 0; a < 3; a++) {
          this.p[i * 3 + a] += this.v[i * 3 + a] * dt;
          this.rot[i * 3 + a] += this.spin[i * 3 + a] * dt;
        }
        if (this.p[i * 3 + 1] < floor) this.live[i] = 0;
      }
      this.pv.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]);
      this.q.setFromEuler(this.e.set(this.rot[i * 3], this.rot[i * 3 + 1], this.rot[i * 3 + 2]));
      this.sc.setScalar(this.live[i] ? 0.9 : 0);
      this.mesh.setMatrixAt(i, this.m.compose(this.pv, this.q, this.sc));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    this.live.fill(0);
    this.p.fill(-999);
    this.step(0, -Infinity);
    this.next = 0;
  }
}

// ---- the drivers ------------------------------------------------------------------------------------------------------

/** A driver's jointed figure (px: about 14 high), standing on the stage facing +z: its joints, to be turned each frame. Left is -x (index 0), right +x (index 1). */
interface Rig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  thigh: THREE.Group[];
  knee: THREE.Group[];
  shoulder: THREE.Group[];
  elbow: THREE.Group[];
  hand: THREE.Group[];
  body: THREE.MeshLambertMaterial;
  trim: THREE.MeshLambertMaterial;
  helmet: THREE.MeshLambertMaterial;
}

const dark = new THREE.MeshLambertMaterial({ color: 0x24232e });
const visorMat = new THREE.MeshLambertMaterial({ color: 0x101018 });

/**
 * A driver in a race suit: boots, legs that bend at the knee, a hip and a waist, a chest with its team stripe and belt,
 * shoulders, arms that bend at the elbow ending in gloves, a neck and a helmet with its visor and a stripe round it.
 * Every joint is a group at its pivot, the limb hung below it, so a pose is just angles.
 */
function makeRig(): Rig {
  const body = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const trim = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const helmet = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, on: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    on.add(m);
    return m;
  };
  /** a limb of length `len` and radius `r` hanging from its pivot */
  const limb = (r: number, len: number, mat: THREE.Material, on: THREE.Object3D) => part(new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 10), mat, on, 0, -len / 2, 0);
  const root = new THREE.Group();
  root.name = 'driver';
  const hips = new THREE.Group();
  hips.position.y = 6.4;
  root.add(hips);
  part(new THREE.CylinderGeometry(1.95, 1.75, 1.5, 14), body, hips, 0, 0.1, 0).scale.z = 0.78;
  const thigh: THREE.Group[] = [];
  const knee: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const t = new THREE.Group();
    t.position.set(sx * 0.95, -0.2, 0);
    limb(0.98, 3.4, body, t);
    const k = new THREE.Group();
    k.position.y = -3.2;
    limb(0.82, 3.2, body, k);
    // (the boot: a toe cap forward of the ankle, dark)
    part(new THREE.BoxGeometry(1.7, 0.8, 2.9), dark, k, 0, -3.05, 0.55);
    t.add(k);
    hips.add(t);
    thigh.push(t);
    knee.push(k);
  }
  const spine = new THREE.Group();
  spine.position.y = 0.5;
  hips.add(spine);
  // (the waist, the belt, the chest tapering up to broad shoulders)
  part(new THREE.CylinderGeometry(1.95, 2.05, 2.2, 14), body, spine, 0, 1.2, 0).scale.z = 0.74;
  part(new THREE.CylinderGeometry(2.1, 2.1, 0.55, 14), trim, spine, 0, 0.45, 0).scale.z = 0.78;
  part(new THREE.CylinderGeometry(2.55, 1.95, 3.0, 14), body, spine, 0, 3.2, 0).scale.z = 0.7;
  part(new THREE.BoxGeometry(4.6, 0.5, 0.25), trim, spine, 0, 3.55, 1.7);
  part(new THREE.BoxGeometry(1.2, 1.0, 0.25), trim, spine, -1.15, 2.5, 1.74);
  part(new THREE.CylinderGeometry(0.85, 1.05, 1.0, 10), dark, spine, 0, 4.9, 0);
  const head = new THREE.Group();
  head.position.set(0, 5.75, 0.1);
  head.scale.set(1, 1.04, 1.08);
  spine.add(head);
  part(new THREE.SphereGeometry(1.95, 18, 14), helmet, head);
  part(new THREE.SphereGeometry(2.0, 14, 8, Math.PI / 2 - 1.05, 2.1, 1.1, 0.65), visorMat, head);
  part(new THREE.TorusGeometry(1.96, 0.15, 6, 18), trim, head, 0, 1.0, 0).rotation.x = Math.PI / 2;
  const shoulder: THREE.Group[] = [];
  const elbow: THREE.Group[] = [];
  const hand: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const s = new THREE.Group();
    s.position.set(sx * 2.45, 3.7, 0);
    part(new THREE.SphereGeometry(1.12, 12, 10), body, s);
    limb(0.78, 2.7, body, s);
    part(new THREE.CylinderGeometry(0.82, 0.82, 0.45, 10), trim, s, 0, -1.5, 0);
    const e = new THREE.Group();
    e.position.y = -2.6;
    limb(0.68, 2.6, body, e);
    const h = new THREE.Group();
    h.position.y = -2.65;
    part(new THREE.SphereGeometry(0.88, 10, 8), dark, h);
    e.add(h);
    s.add(e);
    spine.add(s);
    shoulder.push(s);
    elbow.push(e);
    hand.push(h);
  }
  return { root, hips, spine, head, thigh, knee, shoulder, elbow, hand, body, trim, helmet };
}

/** Put an arm: out from the side (0 hanging, π/2 level, π straight up), forward (+) or back, the elbow bent forward by `bend`. `wag`: the forearm turned sideways. */
function setArm(r: Rig, i: number, out: number, fwd: number, bend: number, wag = 0): void {
  const sgn = i === 1 ? 1 : -1;
  r.shoulder[i].rotation.set(-fwd, 0, sgn * out);
  r.elbow[i].rotation.set(-bend, 0, sgn * wag);
}

/** The figure at rest: every joint straight, standing. */
function rest(r: Rig): void {
  for (let i = 0; i < 2; i++) {
    r.thigh[i].rotation.set(0, 0, 0);
    r.knee[i].rotation.set(0, 0, 0);
    setArm(r, i, 0.12, 0, 0.1);
  }
  r.hips.position.y = 6.4;
  r.hips.rotation.set(0, 0, 0);
  r.spine.rotation.set(0, 0, 0);
  r.head.rotation.set(0, 0, 0);
  r.root.scale.set(1, 1, 1);
}

/** The trophy: a gold cup on a stem and base, with handles. */
function makeTrophy(): THREE.Group {
  const g = new THREE.Group();
  const gold = new THREE.MeshLambertMaterial({ color: 0xf2c14e, emissive: 0x5a3c00 });
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z = 0) => {
    const m = new THREE.Mesh(geo, gold);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 12), 0, 0.15);
  add(new THREE.CylinderGeometry(0.2, 0.3, 0.9, 8), 0, 0.75);
  add(new THREE.CylinderGeometry(1.05, 0.55, 1.5, 14), 0, 1.95);
  for (const sx of [-1, 1]) add(new THREE.TorusGeometry(0.5, 0.11, 6, 12), sx * 1.15, 2.0).scale.set(0.7, 1, 1);
  return g;
}

/** The champagne bottle: dark glass, a gold foil neck, its base at the origin and its neck up. */
function makeBottle(): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.MeshLambertMaterial({ color: 0x1f5a2e });
  const foil = new THREE.MeshLambertMaterial({ color: 0xf2c14e });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    m.castShadow = true;
    g.add(m);
  };
  add(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 10), glass, 1.2);
  add(new THREE.CylinderGeometry(0.27, 0.55, 0.9, 10), glass, 2.85);
  add(new THREE.CylinderGeometry(0.3, 0.3, 1.0, 10), glass, 3.8);
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.7, 10), foil, 4.1);
  return g;
}

/** px: where each place walks on from (x, z), and where they stop at the foot of their step before hopping up (z) */
const ENTER = [{ x: 62, z: 17 }, { x: -62, z: 15 }, { x: 62, z: 13 }];
const FOOT_Z = 11.5;
/** s: when each place walks on (first third, then second, then the winner), how long the walk and the hop up take */
const WALK = { at: [0.5, 0.25, 0], dur: 1.25, hop: 0.4 };
/** where on its step a driver stands (the step's middle) */
const STEP_Z = -1;

/** The camera's shots over the ceremony: at `t`, what it frames (the point, half the width and height to show) and from where (turned `az`° round it, risen `rise`°) */
const SHOTS = [
  { t: 0, x: 0, y: 14, w: 64, h: 32, az: -18, rise: 20 },
  { t: 2, x: 0, y: 16, w: 44, h: 26, az: -6, rise: 18 },
  { t: CEREMONY.trophy, x: 0, y: 21, w: 36, h: 22, az: 3, rise: 15 },
  { t: CEREMONY.spray, x: 0, y: 22, w: 38, h: 23, az: 8, rise: 14 },
  { t: 7.4, x: 0, y: 25, w: 46, h: 28, az: -6, rise: 16 },
  { t: CEREMONY.len, x: 0, y: 38, w: 60, h: 42, az: 0, rise: 18 },
];
/** s: the cork's slow motion after the pop (and how slow: the share of real time) */
const SLOMO = { len: 0.7, rate: 0.3 };
/** the camera pushes in at the pop by this share of its distance */
const PUSH = 0.16;

const FIREWORK_COLORS = [0xff4fd8, 0xffc94a, 0x5fe0d0, 0xff4a4a, 0x7fa8ff, 0xffffff].map((c) => new THREE.Color(c));
const CONFETTI_COLORS = [0xd8323c, 0x3d7fc4, 0xf2c14e, 0x5fe0d0, 0xff5fb8, 0xf4f4f8];
const CREAM = new THREE.Color(1, 0.96, 0.82);
const WHITE = new THREE.Color(1, 1, 1);
const WARM = new THREE.Color(1, 0.72, 0.36);
const GRAVITY = 36;

/** The ceremony on its stage, facing +z (the camera's side), its banner reading `title` (the circuit's name). */
export function createCeremony(title = ''): Ceremony {
  const group = new THREE.Group();
  // (everything that moves, and the sprites, stand on the stage: the group's space)
  const stage = new THREE.Group();
  group.add(stage);
  // (every material of the stage's own, to be lit a little by itself at night, when the circuit's light doesn't reach it)
  const mine: THREE.MeshLambertMaterial[] = [];
  const lambert = (color: THREE.ColorRepresentation) => {
    const m = new THREE.MeshLambertMaterial({ color });
    mine.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  // (seeded, so the ceremony plays the same every time)
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // the stage: a deck with its skirt in the winner's colour (a footing under it down into the ground), the steps, the banner behind
  const skirt = lambert(0x444455);
  const deckTop = lambert(0x2c2b36);
  box(STAGE.w, 10, STAGE.d, deckTop, 0, -5 + DECK_H / 2, 0).castShadow = false;
  box(STAGE.w, DECK_H, STAGE.d, [skirt, skirt, deckTop, skirt, skirt, skirt], 0, DECK_H / 2, 0);
  const lip = lambert(0xf4f4f8);
  box(STAGE.w + 0.4, 0.5, 0.7, lip, 0, DECK_H + 0.25, STAGE.d / 2 - 0.4);
  const white = lambert(0xe9e9ef);
  TOPS.forEach((color, k) => {
    const front = paintedTexture(48, 48, (x) => {
      x.fillStyle = '#ececf2';
      x.fillRect(0, 0, 48, 48);
      x.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
      x.fillRect(0, 40, 48, 8);
      x.fillStyle = '#1b1b26';
      x.font = 'bold 34px monospace';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(`${k + 1}`, 24, 21);
    });
    const face = front ? new THREE.MeshLambertMaterial({ map: front }) : white;
    box(STEP_W, STEP[k], STEP_D, [white, white, lambert(color), white, face, white], PLACE_X[k], DECK_H + STEP[k] / 2, STEP_Z - 1);
  });
  const bannerFace = lambert(0x2a2a38);
  const bannerSide = lambert(0x26253a);
  const bannerZ = -STAGE.d / 2 + 2.4;
  box(STAGE.w - 6, STAGE.banner, 0.8, [bannerSide, bannerSide, bannerSide, bannerSide, bannerFace, bannerSide], 0, DECK_H + STAGE.banner / 2, bannerZ);
  const bannerTrim = lambert(0xf4f4f8);
  box(STAGE.w - 5, 0.8, 1.2, bannerTrim, 0, DECK_H + STAGE.banner + 0.4, bannerZ);
  // a gantry over it: two posts and a sign between them across the top, with the circuit's name
  const signFace = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const signSide = lambert(0x26253a);
  box(70, 9, 1, [signSide, signSide, signSide, signSide, signFace, signSide], 0, DECK_H + 36, bannerZ);
  for (const sx of [-1, 1]) box(1.2, 42, 1.2, lambert(0x5d6270), sx * 36.5, DECK_H + 21, bannerZ);
  // flags at the stage's ends: a pole each and a cloth in the winner's colour, rippling
  const clothMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const cloths = [-1, 1].map((sx) => {
    const x = sx * (STAGE.w / 2 - 0.8);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 30, 8), lambert(0xd8d8e0));
    pole.position.set(x, DECK_H + 15, bannerZ);
    pole.castShadow = true;
    group.add(pole);
    const geo = new THREE.PlaneGeometry(10, 6, 10, 1);
    geo.translate(sx * 5, 0, 0);
    const cloth = new THREE.Mesh(geo, clothMat);
    cloth.position.set(x, DECK_H + 26, bannerZ);
    cloth.castShadow = true;
    group.add(cloth);
    return { cloth, base: Float32Array.from(geo.attributes.position.array), sx };
  });

  // the drivers, their trophies and bottles, the corks
  const drivers = [0, 1, 2].map((k) => {
    const rig = makeRig();
    stage.add(rig.root);
    const trophy = makeTrophy();
    trophy.scale.setScalar(k === 0 ? 1.45 : 1.1);
    trophy.visible = false;
    stage.add(trophy);
    const bottle = makeBottle();
    bottle.visible = false;
    stage.add(bottle);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.7, 8), lambert(0xd9b07a));
    cork.position.y = -999;
    stage.add(cork);
    // (the trophy in the outer hand: second's left, third's right, the winner's right; the bottle in the other)
    const lifts = k === 1 ? 0 : 1;
    return { rig, trophy, bottle, cork, corkVel: new THREE.Vector3(), lifts, sprays: 1 - lifts, neck: new THREE.Vector3(), aim: new THREE.Vector3(0, 1, 0), range: 12 };
  });

  // the sprites and paper
  const drops = new Sprites(2600, stage, false);
  const foam = new Sprites(520, stage, false);
  const sparks = new Sprites(1100, stage, true, 3, 0.035);
  const flashes = new Sprites(64, stage, true);
  const confetti = new Confetti(420, stage, CONFETTI_COLORS);
  interface Rocket { x: number; z: number; top: number; age: number; color: THREE.Color; kind: number }
  let rockets: Rocket[] = [];
  let rocketCount = 0;

  const hand = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  /** Where driver `k`'s hand `i` is, in the stage's space. */
  const handOf = (k: number, i: number) => {
    drivers[k].rig.hand[i].getWorldPosition(hand);
    return group.worldToLocal(hand);
  };
  /** The head of place `k` (the winner's is the target of the others' spray). */
  const headOf = (k: number, into: THREE.Vector3) => into.set(PLACE_X[k], DECK_H + STEP[k] + 12, STEP_Z);

  const dressed = [false, false, false];
  let lastT = -1;
  let confettiDue = 0;
  let rocketDue = 0;
  let cannons = 0;
  let sprayingTo = 0;

  /** Send a rocket from behind the stand: it climbs, trailing sparks, and bursts. */
  const launchRocket = () => {
    const kind = rocketCount++ % 3;
    rockets.push({ x: (rnd() - 0.5) * 84, z: -10 + rnd() * 34, top: 56 + rnd() * 18, age: 0, color: FIREWORK_COLORS[Math.floor(rnd() * FIREWORK_COLORS.length)], kind });
  };
  const burst = (r: Rocket) => {
    const c = new THREE.Color();
    const n = r.kind === 2 ? 56 : 72;
    // a ring's plane (tilted every way) and a willow's gold, falling long
    const nx = rnd() - 0.5;
    const nz = rnd() - 0.5;
    const normal = tmpA.set(nx, 0.6 + rnd() * 0.4, nz).normalize();
    const side = tmpB.set(1, 0, 0).cross(normal).normalize();
    const other = new THREE.Vector3().crossVectors(normal, side);
    for (let i = 0; i < n; i++) {
      c.copy(r.kind === 2 ? FIREWORK_COLORS[1] : r.color).offsetHSL((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.12);
      let vx: number;
      let vy: number;
      let vz: number;
      if (r.kind === 1) {
        const a = (i / n) * Math.PI * 2;
        const s = 36 + rnd() * 2;
        vx = (side.x * Math.cos(a) + other.x * Math.sin(a)) * s;
        vy = (side.y * Math.cos(a) + other.y * Math.sin(a)) * s;
        vz = (side.z * Math.cos(a) + other.z * Math.sin(a)) * s;
      } else {
        const a = rnd() * Math.PI * 2;
        const e = Math.asin(rnd() * 2 - 1);
        const s = r.kind === 2 ? 16 + rnd() * 10 : 28 + rnd() * 18;
        vx = Math.cos(a) * Math.cos(e) * s;
        vy = Math.sin(e) * s;
        vz = Math.sin(a) * Math.cos(e) * s;
      }
      sparks.emit(r.x, r.top, r.z, vx, vy, vz, r.kind === 2 ? 2.3 + rnd() * 0.7 : 1.3 + rnd() * 0.9, 4.2, 0.8, c, 1);
    }
    // (the bang's flash, and its glow in the sky)
    flashes.emit(r.x, r.top, r.z, 0, 0, 0, 0.25, 16, 56, WHITE, 0.95);
    flashes.emit(r.x, r.top, r.z, 0, 0, 0, 0.8, 36, 100, r.color, 0.4);
  };

  const ceremony: Ceremony = {
    group,
    setDrivers(list, night = false) {
      drivers.forEach((d, k) => {
        const who = list[k];
        d.rig.root.visible = false;
        dressed[k] = !!who;
        if (!who) return;
        d.rig.body.color.set(who.body);
        d.rig.trim.color.set(who.trim);
        d.rig.helmet.color.set(who.helmet);
      });
      const winner = list[0];
      if (winner) {
        skirt.color.set(winner.body);
        bannerTrim.color.set(winner.trim);
        lip.color.set(winner.trim);
        clothMat.color.set(winner.body);
        // (the low banner behind the drivers stays dark: the winner's own colour would swallow them; the sign above carries the name)
        const tex = paintedTexture(512, 64, (x) => {
          x.fillStyle = winner.body;
          x.fillRect(0, 0, 512, 64);
          x.fillStyle = winner.trim;
          x.fillRect(0, 0, 512, 6);
          x.fillRect(0, 58, 512, 6);
          const hsl = { h: 0, s: 0, l: 0 };
          new THREE.Color(winner.body).getHSL(hsl);
          x.fillStyle = hsl.l > 0.55 ? '#1b1b26' : '#f4f4f8';
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          const text = [title, t('GRAND PRIX')].filter(Boolean).join(' ');
          let size = 40;
          x.font = `bold ${size}px monospace`;
          while (size > 16 && x.measureText(text).width > 490) x.font = `bold ${(size -= 2)}px monospace`;
          x.fillText(text, 256, 33);
        });
        signFace.map?.dispose();
        signFace.map = tex ?? null;
        signFace.color.set(tex ? 0xffffff : winner.body);
        signFace.needsUpdate = true;
      }
      // (at night the stage glows a little of its own: the floodlights don't reach it)
      const rigs = drivers.flatMap((d) => [d.rig.body, d.rig.trim, d.rig.helmet]);
      for (const m of [...mine, ...rigs, signFace, bannerFace, clothMat]) m.emissive.copy(m.color).multiplyScalar(night ? 0.3 : 0);
      // (from the top)
      for (const p of [drops, foam, sparks, flashes]) p.clear();
      confetti.clear();
      rockets = [];
      rocketCount = 0;
      for (const d of drivers) {
        d.cork.position.y = -999;
        d.trophy.visible = d.bottle.visible = false;
      }
      lastT = -1;
      confettiDue = rocketDue = cannons = 0;
      sprayingTo = 0;
      seed = 11;
    },
    update(t, dt) {
      const b = CEREMONY;
      const popAt = b.spray + b.pop;
      // (the cork's moment in slow motion: the foam and the cork hang in the air)
      const sim = t >= popAt && t < popAt + SLOMO.len ? dt * SLOMO.rate : dt;
      const pop = lastT < popAt && t >= popAt;
      let firework = false;
      group.updateMatrixWorld(true);
      drivers.forEach((d, k) => {
        const r = d.rig;
        const shown = dressed[k] && t >= WALK.at[k];
        r.root.visible = shown;
        d.trophy.visible = shown && t > b.trophy;
        d.bottle.visible = shown && t > b.spray;
        if (!shown) return;
        rest(r);
        const at = WALK.at[k];
        const walkEnd = at + WALK.dur;
        const landAt = walkEnd + WALK.hop;
        const top = DECK_H + STEP[k];
        const foot = { x: PLACE_X[k], z: FOOT_Z };
        let x = PLACE_X[k];
        let y = top;
        let z = STEP_Z;
        let yaw = 0;
        if (t < walkEnd) {
          // walking on from the stage's end to the foot of the step, turning to face the crowd as it arrives
          const u = (t - at) / WALK.dur;
          const from = ENTER[k];
          x = lerp(from.x, foot.x, u);
          z = lerp(from.z, foot.z, u);
          y = DECK_H;
          const heading = Math.atan2(foot.x - from.x, foot.z - from.z);
          yaw = lerp(heading, 0, smooth((u - 0.7) / 0.3));
          const ph = t * 11 + k;
          const swing = Math.sin(ph);
          r.thigh[0].rotation.x = swing * 0.7;
          r.thigh[1].rotation.x = -swing * 0.7;
          r.knee[0].rotation.x = 0.1 + Math.max(0, swing) * 0.9;
          r.knee[1].rotation.x = 0.1 + Math.max(0, -swing) * 0.9;
          setArm(r, 0, 0.14, -swing * 0.5, 0.3 + Math.max(0, swing) * 0.4);
          setArm(r, 1, 0.14, swing * 0.5, 0.3 + Math.max(0, -swing) * 0.4);
          r.hips.position.y += Math.abs(Math.sin(ph)) * 0.35;
          r.spine.rotation.x = 0.06;
          r.head.rotation.y = Math.sin(t * 2 + k) * 0.25;
        } else if (t < landAt) {
          // the hop up onto the step: crouch, spring, tuck, fists up
          const u = (t - walkEnd) / WALK.hop;
          x = lerp(foot.x, PLACE_X[k], smooth(u));
          z = lerp(foot.z, STEP_Z, smooth(u));
          y = lerp(DECK_H, top, smooth(u)) + Math.sin(u * Math.PI) * (4 + STEP[k] * 0.12);
          const air = Math.sin(u * Math.PI);
          r.thigh[0].rotation.x = r.thigh[1].rotation.x = -1.1 * air;
          r.knee[0].rotation.x = r.knee[1].rotation.x = 1.4 * air;
          setArm(r, 0, 0.5 + 1.9 * air, 0.2, 0.6 * air);
          setArm(r, 1, 0.5 + 1.9 * air, 0.2, 0.6 * air);
          r.spine.rotation.x = -0.1 * air;
        } else {
          const since = t - landAt;
          // (landing: a squash and a bend of the knees, then standing, breathing)
          const land = Math.max(0, 1 - since * 5);
          r.root.scale.set(1 + land * 0.06, 1 - land * 0.1, 1 + land * 0.06);
          r.thigh[0].rotation.x = r.thigh[1].rotation.x = -0.35 * land;
          r.knee[0].rotation.x = r.knee[1].rotation.x = 0.7 * land;
          y += Math.sin(t * 2.6 + k * 2) * 0.05;
          r.spine.rotation.z = Math.sin(t * 2.1 + k * 1.7) * 0.04;
          r.head.rotation.y = Math.sin(t * 1.1 + k * 1.7) * 0.35;
          const lift = d.lifts;
          const other = d.sprays;
          if (t < b.trophy) {
            // waving to the crowd: one arm waving, the other pumping a fist
            const w = since < 0.2 ? since / 0.2 : 1;
            const wave = k === 0 ? 1 : k === 1 ? 0 : 1;
            setArm(r, wave, lerp(0.3, 2.7, w), 0.1, 0.25 + 0.2 * w, Math.sin(t * 9 + k) * 0.55 * w);
            const pump = Math.abs(Math.sin(t * 4.5 + k)) * 0.5;
            setArm(r, 1 - wave, lerp(0.3, 2.35, w) + pump * 0.3, 0.1, 1.3 + pump);
            r.spine.rotation.x = -0.05;
          } else {
            // the trophy brought up overhead, then pumped; the other fist up
            const u = smooth((t - b.trophy) / 0.7);
            const pumpT = t - b.trophy - 0.7;
            const pump = pumpT > 0 ? Math.sin(pumpT * (t < b.spray ? 5.5 : 3.2) + k) : 0;
            setArm(r, lift, lerp(0.5, 2.8, u) + pump * 0.12, lerp(1.0, 0.1, u), lerp(1.9, 0.3, u) + Math.max(0, pump) * 0.3);
            if (t < b.spray) {
              setArm(r, other, lerp(0.3, 2.45, u) + Math.sin(t * 6 + k * 2) * 0.1, 0.1, lerp(0.3, 0.7, u));
              if (k === 0) y += Math.abs(Math.sin((t - b.trophy) * 6)) * 1.3;
              r.spine.rotation.x = -0.1 * u;
            } else {
              // the champagne: the bottle's arm out toward its target, shaking before the cork goes, the body rocking back at the pop
              const p = smooth((t - b.spray) / 0.45);
              const shake = t < popAt ? Math.sin(t * 52 + k) : 0;
              const done = smooth((t - (b.len - 1.2)) / 0.6);
              setArm(r, other, lerp(lerp(2.45, 1.45, p) + shake * 0.07, 2.7, done), lerp(0.1, -0.55, p) * (1 - done), lerp(0.7, 1.15, p) + shake * 0.22);
              const recoil = t >= popAt ? Math.max(0, 1 - (t - popAt) * 2.2) : 0;
              r.spine.rotation.x = lerp(-0.1, -0.16, p) - recoil * 0.2;
              r.head.rotation.x = -0.12 + recoil * 0.1;
              // (second and third turn toward the winner, who turns to each in turn)
              yaw = k === 1 ? 0.4 * p : k === 2 ? -0.4 * p : Math.sin(t * 1.4) * 0.35 * p;
              r.spine.rotation.y = shake * 0.04;
            }
          }
        }
        r.root.position.set(x, y, z);
        r.root.rotation.y = yaw;
        r.root.updateMatrixWorld(true);
        // the trophy in its hand, upright, turning a little; the bottle in the other, aimed
        if (t > b.trophy) {
          d.trophy.position.copy(handOf(k, d.lifts)).y += 0.9;
          d.trophy.rotation.y = t * 1.4 + k;
        }
        if (t > b.spray) {
          const h = handOf(k, d.sprays);
          // (who it's sprayed at: second and third at the winner; the winner at second, the crowd, third, over and over)
          let target: THREE.Vector3;
          if (k === 0) {
            const turn = Math.floor((t - b.spray) / 1.1) % 4;
            sprayingTo = turn;
            target = turn === 0 ? headOf(1, tmpA) : turn === 2 ? headOf(2, tmpA) : tmpA.set(0, DECK_H + 30, 70);
          } else target = headOf(0, tmpA);
          const jitter = t >= b.spray && t < popAt ? 0.3 : 0.08;
          d.aim.copy(target).sub(h).normalize();
          // (up in the air, the bottle's neck pointing a little above where it's aimed)
          d.aim.y += k === 0 && sprayingTo % 2 === 1 ? 0.25 : 0.3;
          d.aim.x += (rnd() - 0.5) * jitter;
          d.aim.normalize();
          d.bottle.position.copy(h);
          d.bottle.quaternion.setFromUnitVectors(up, d.aim);
          d.neck.copy(h).addScaledVector(d.aim, 4.3);
          d.range = Math.hypot(target.x - h.x, target.z - h.z);
        }
        // the pop: the cork flies, the foam bursts out
        if (pop) {
          d.cork.position.copy(d.neck);
          d.corkVel.copy(d.aim).multiplyScalar(26).add(tmpB.set((rnd() - 0.5) * 6, 8 + rnd() * 6, (rnd() - 0.5) * 6));
          for (let j = 0; j < 26; j++) {
            const a = rnd() * Math.PI * 2;
            const s = 3 + rnd() * 9;
            foam.emit(d.neck.x, d.neck.y, d.neck.z, d.aim.x * 8 + Math.cos(a) * s, d.aim.y * 8 + 4 + rnd() * 6, d.aim.z * 8 + Math.sin(a) * s, 0.9 + rnd() * 0.9, 3, 8 + rnd() * 5, WHITE, 0.75);
          }
        }
        if (d.cork.position.y > -500) {
          d.corkVel.y -= 50 * sim;
          d.cork.position.addScaledVector(d.corkVel, sim);
          d.cork.rotation.x += sim * 14;
          d.cork.rotation.z += sim * 9;
          if (d.cork.position.y < 0) d.cork.position.y = -999;
        }
        // before the pop: a little foam seeping from the shaken bottle; after it, the jet to the end
        if (t > b.spray && t < popAt && rnd() < 0.35) foam.emit(d.neck.x, d.neck.y, d.neck.z, (rnd() - 0.5) * 3, 2 + rnd() * 3, (rnd() - 0.5) * 3, 0.5, 2, 4.5, WHITE, 0.6);
        if (t >= popAt && t < b.len - 0.9) {
          const n = Math.max(3, Math.round(280 * dt));
          // (a jet reaching as far as the one it's sprayed at: speed from the range under gravity, at about 35° up)
          const speed = Math.sqrt((GRAVITY * Math.max(12, d.range)) / Math.sin(1.2));
          for (let j = 0; j < n; j++) {
            const s = speed * (0.92 + rnd() * 0.16);
            const cone = 0.09;
            tmpB.copy(d.aim).add(tmpA.set((rnd() - 0.5) * cone, (rnd() - 0.5) * cone, (rnd() - 0.5) * cone)).normalize().multiplyScalar(s);
            drops.emit(d.neck.x, d.neck.y, d.neck.z, tmpB.x, tmpB.y, tmpB.z, 0.9 + rnd() * 0.7, 1.7 + rnd() * 0.8, 1.0, CREAM, 0.9);
          }
          if (rnd() < 0.5) foam.emit(d.neck.x, d.neck.y, d.neck.z, d.aim.x * 6, d.aim.y * 6, d.aim.z * 6, 0.6 + rnd() * 0.5, 3, 7, WHITE, 0.5);
        }
      });
      drops.step(sim, GRAVITY, 0.12, 0.7, DECK_H);
      foam.step(sim, -2, 2.2, 1.2, DECK_H);

      // confetti: cannons at the stage's ends at the trophies and the pop, and paper falling from above from the trophies on
      const cannon = (n: number) => {
        for (const sx of [-1, 1]) {
          for (let j = 0; j < n; j++) confetti.emit(sx * (STAGE.w / 2 - 2), DECK_H + 2, -2 + rnd() * 6, -sx * (8 + rnd() * 16), 36 + rnd() * 26, 6 + (rnd() - 0.3) * 12, rnd);
        }
      };
      if (cannons === 0 && t >= b.trophy) {
        cannons = 1;
        cannon(80);
      }
      if (cannons === 1 && t >= popAt) {
        cannons = 2;
        cannon(90);
      }
      if (t > b.trophy && t < b.len - 0.5) {
        confettiDue += dt * 50;
        for (; confettiDue >= 1; confettiDue--) confetti.emit((rnd() - 0.5) * 90, 44 + rnd() * 18, -10 + rnd() * 40, (rnd() - 0.5) * 5, -3 - rnd() * 3, (rnd() - 0.5) * 5, rnd);
      }
      confetti.step(dt, 0);

      // fireworks: from the champagne on, rockets climb behind the stand, trailing sparks, and burst
      if (t > 7 && t < b.len - 0.3) {
        rocketDue -= dt;
        if (rocketDue <= 0) {
          rocketDue = 0.35 + rnd() * 0.4;
          launchRocket();
        }
      }
      for (const r of rockets) {
        const was = r.age;
        r.age += dt;
        const rise = 0.9;
        const u = Math.min(1, r.age / rise);
        const y = r.top * (1 - (1 - u) * (1 - u));
        if (was < rise) {
          // (the rocket's head and its trail)
          flashes.emit(r.x, y, r.z, 0, 0, 0, 0.06, 3, 2, WARM, 0.9);
          for (let j = 0; j < 2; j++) sparks.emit(r.x + (rnd() - 0.5) * 0.6, y, r.z, (rnd() - 0.5) * 3, -4 - rnd() * 4, (rnd() - 0.5) * 3, 0.4 + rnd() * 0.25, 1.7, 0.3, WARM, 0.8);
          if (r.age >= rise) {
            burst(r);
            firework = true;
          }
        }
      }
      rockets = rockets.filter((r) => r.age < 1.0);
      sparks.step(dt, 11, 1.5, 0.8);
      flashes.step(dt, 0, 0, 1);

      // the flags' cloth: a ripple running out along it
      for (const c of cloths) {
        const p = c.cloth.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const along = Math.abs(c.base[i * 3]) / 10;
          p.setZ(i, Math.sin(t * 5 - along * 6 + c.sx) * along * 1.3);
          p.setY(i, c.base[i * 3 + 1] + Math.sin(t * 4 - along * 5) * along * 0.4);
        }
        p.needsUpdate = true;
        c.cloth.geometry.computeVertexNormals();
      }
      lastT = t;
      return { pop, firework };
    },
    view(t, aspect, fov) {
      // the shots one into the next, the camera easing through them
      let i = 0;
      while (i < SHOTS.length - 2 && t >= SHOTS[i + 1].t) i++;
      const a = SHOTS[i];
      const c = SHOTS[i + 1];
      const k = smooth((t - a.t) / (c.t - a.t));
      const mix = (f: (s: (typeof SHOTS)[number]) => number) => lerp(f(a), f(c), k);
      const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const halfW = mix((s) => s.w);
      const halfH = mix((s) => s.h);
      const d = Math.max(halfH / tanV, halfW / (tanV * aspect));
      const az = THREE.MathUtils.degToRad(mix((s) => s.az));
      const rise = THREE.MathUtils.degToRad(mix((s) => s.rise));
      const at = new THREE.Vector3(mix((s) => s.x), mix((s) => s.y), 0);
      // a push in at the cork's pop
      const popK = t - (CEREMONY.spray + CEREMONY.pop);
      const push = popK < 0 ? 0 : smooth(popK / 0.4) * (1 - smooth((popK - 0.8) / 1.4));
      const dist = d * (1 - PUSH * push);
      return { eye: at.clone().add(new THREE.Vector3(Math.sin(az) * Math.cos(rise) * dist, Math.sin(rise) * dist, Math.cos(az) * Math.cos(rise) * dist)), at };
    },
    plate: (k) => new THREE.Vector3(PLACE_X[k], DECK_H + 1.4, STEP_Z - 1 + STEP_D / 2 + 0.5),
  };
  ceremony.setDrivers([]);
  return ceremony;
}
