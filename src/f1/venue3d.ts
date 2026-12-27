// The buildings round the track that people are in: the grandstands and the pits (garages, pit wall and the teams'
// stands on it). Each grandstand is one mesh, and so is the whole of the pits: every part's colour is on its
// vertices, so each is one draw call and one more for its shadow, however many parts and colours it has. Only the
// faces a camera can see are made. No page needed: nothing here is drawn on a canvas.

import * as THREE from 'three';
import { groundAt } from '../engine/sim';
import { LANE_IN, PIT_WALL, type Circuit } from './circuit';
import { AISLES, CROWD } from './crowd3d';
import { GARAGE_ACROSS, PIT, between } from './pits';
import { STAND } from './stands';
import type { Team } from './teams';

/** px across the garages' roofs (the lane's way) and deep, and how high they stand (to the roof's underside), and the roof's thickness */
export const GARAGE = { deep: 28, high: 22, roof: 1.6 };

type P = [number, number, number];
/** A box's faces by the way they look: +x, −x, +y, −y, +z, −z */
type Side = 'E' | 'W' | 'U' | 'D' | 'S' | 'N';

const shade = (c: THREE.ColorRepresentation, by: number) => new THREE.Color(c).multiplyScalar(by);

/** Flat, coloured faces gathered into one geometry. */
class Faces {
  private readonly at: number[] = [];
  private readonly normals: number[] = [];
  private readonly colours: number[] = [];
  /** where what's added next stands */
  readonly frame = new THREE.Matrix4();

  /** A flat four-cornered face, its corners in order round it, seen from the side `out` points to. `far`: the colour at its last two corners, if it shades across. */
  quad(corners: [P, P, P, P], out: P, colour: THREE.Color, far = colour): void {
    const [a, b, c, d] = corners.map((p) => new THREE.Vector3(...p).applyMatrix4(this.frame));
    const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const flip = n.dot(new THREE.Vector3(...out).transformDirection(this.frame)) < 0;
    if (flip) n.negate();
    const order = flip ? [a, d, c, a, c, b] : [a, b, c, a, c, d];
    for (const v of order) {
      this.at.push(v.x, v.y, v.z);
      this.normals.push(n.x, n.y, n.z);
      const col = v === c || v === d ? far : colour;
      this.colours.push(col.r, col.g, col.b);
    }
  }

  /** A box `w` by `h` by `d` px (x, y, z) with its floor's middle at (x, y, z), less the faces in `without`; `top`: its top's colour, if another. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: THREE.Color, without = 'D', top = colour): void {
    const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
    const sides: Record<Side, [[P, P, P, P], P]> = {
      E: [[[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]],
      W: [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]],
      U: [[[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]],
      D: [[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]],
      S: [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]],
      N: [[[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]],
    };
    for (const [side, [corners, out]] of Object.entries(sides)) if (!without.includes(side)) this.quad(corners, out, side === 'U' ? top : colour);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    return g;
  }
}

/** Where a stand's flags fly along its back, as shares of its length. */
export const STAND_FLAGS = [-0.35, 0, 0.35];

const CONCRETE = new THREE.Color(0xa9adb6);
const PALE = new THREE.Color(0xf0f0f4);
const DARK = new THREE.Color(0x23222e);

/**
 * A grandstand `len` px long in its own space (its footprint's middle on the ground, its face toward the track −x, its
 * length along z): terraces of seats in its colour with aisles up through them, a striped canopy raked up toward the
 * track, boards along its front, and a back wall with its doors and windows.
 */
export function standGeometry(len: number, roof: THREE.ColorRepresentation): THREE.BufferGeometry {
  const f = new Faces();
  const colour = new THREE.Color(roof);
  const seat = shade(roof, 0.75);
  const trim = shade(roof, 0.5);
  const front = -STAND.depth / 2;
  const wall = STAND.depth / 2 - STAND.wall;
  const half = len / 2;
  // the terraces: along each row, seats and aisles in turn
  const cuts: { from: number; to: number; aisle: boolean }[] = [];
  let z = -half;
  for (const a of AISLES.at) {
    cuts.push({ from: z, to: a * len - AISLES.wide / 2, aisle: false }, { from: a * len - AISLES.wide / 2, to: a * len + AISLES.wide / 2, aisle: true });
    z = a * len + AISLES.wide / 2;
  }
  cuts.push({ from: z, to: half, aisle: false });
  const step = shade(0xa9adb6, 0.8);
  for (let row = 0; row < CROWD.rows; row++) {
    const x0 = front + row * CROWD.step;
    const x1 = x0 + CROWD.step;
    const y = (row + 1) * CROWD.riser;
    for (const c of cuts) {
      f.quad([[x0, y - CROWD.riser, c.from], [x0, y - CROWD.riser, c.to], [x0, y, c.to], [x0, y, c.from]], [-1, 0, 0], c.aisle ? CONCRETE : seat);
      f.quad([[x0, y, c.from], [x0, y, c.to], [x1, y, c.to], [x1, y, c.from]], [0, 1, 0], c.aisle ? PALE : step);
    }
    for (const e of [-1, 1]) f.quad([[x0, 0, e * half], [x1, 0, e * half], [x1, y, e * half], [x0, y, e * half]], [0, 0, e], CONCRETE);
  }
  // the back wall: plain and shaded within, where the canopy darkens it
  const top = STAND.height;
  const deck = CROWD.rows * CROWD.riser;
  f.quad([[wall, deck, -half], [wall, deck, half], [wall, top, half], [wall, top, -half]], [-1, 0, 0], CONCRETE, trim);
  // (closed below and behind the terraces too, though unseen: a shadow is cast by the faces turned from the sun)
  f.quad([[wall, 0, -half], [wall, 0, half], [wall, deck, half], [wall, deck, -half]], [-1, 0, 0], CONCRETE);
  f.box(wall + STAND.wall / 2, 0, 0, STAND.wall, top, len, CONCRETE, 'W', colour);
  // (and in bays outside: a doorway below, a band in the stand's colour, a window above)
  const bays = Math.max(2, Math.round(len / 27));
  const bay = len / bays;
  const back = STAND.depth / 2 + 0.3;
  const face = (y0: number, y1: number, z0: number, z1: number, c: THREE.Color, out = back) => f.quad([[out, y0, z0], [out, y0, z1], [out, y1, z1], [out, y1, z0]], [1, 0, 0], c);
  face(19, 24, -half, half, colour);
  const glass = new THREE.Color(0x3c5068);
  for (let k = 0; k < bays; k++) {
    const mid = -half + (k + 0.5) * bay;
    face(0, 14, mid - bay * 0.27, mid + bay * 0.27, DARK);
    face(29, 39, mid - bay * 0.38, mid + bay * 0.38, glass);
  }
  // the canopy, in panels of its colour and white by turns, raked up toward the track, with a deep edge
  const [cx0, cy0, cx1, cy1] = [wall - 24, 43.5, wall, 40.5];
  for (let k = 0; k < bays; k++) {
    const [z0, z1] = [-half + k * bay, -half + (k + 1) * bay];
    const c = k % 2 ? PALE : colour;
    f.quad([[cx0, cy0, z0], [cx0, cy0, z1], [cx1, cy1, z1], [cx1, cy1, z0]], [0, 1, 0], c);
    f.quad([[cx0, cy0 - 3.4, z0], [cx0, cy0 - 3.4, z1], [cx0, cy0, z1], [cx0, cy0, z0]], [-1, 0, 0], k % 2 ? colour : trim);
    // boards along the front of the terraces
    f.box(front - 0.8, 0, -half + (k + 0.5) * bay, 1.2, 5.5, bay, [PALE, colour, trim][k % 3], 'DENS');
  }
  f.quad([[cx0, cy0 - 1.2, -half], [cx0, cy0 - 1.2, half], [cx1, cy1 - 1.2, half], [cx1, cy1 - 1.2, -half]], [0, -1, 0], trim);
  for (const e of [-1, 1]) f.quad([[cx0, cy0 - 3.4, e * half], [cx1, cy1 - 1.2, e * half], [cx1, cy1, e * half], [cx0, cy0, e * half]], [0, 0, e], trim);
  // its posts, standing on the terraces, every other bay
  const px = cx0 + 3;
  const foot = (Math.floor((px - front) / CROWD.step) + 1) * CROWD.riser;
  for (let k = 0; k <= bays; k += 2) f.box(px, foot, -half + 1.5 + (k / bays) * (len - 3), 1.4, cy0 - 1.5 - foot, 1.4, PALE, 'UD');
  // and its flagpoles
  for (const at of STAND_FLAGS) f.box(wall + STAND.wall / 2, top, at * len, 1.2, STAND.flags - top, 1.2, PALE);
  return f.geometry();
}

/**
 * The pits, in the map's space: at each box an open garage, its team's colour over the door and on its back wall, with
 * tool chests, tyres and screens inside; the wall between the lane and the track, with a painted parapet; and
 * on the wall, opposite each box, its team's stand under a canopy. `teams`: whose each box is, in order. `plain`: roofs left bare, for a word across them.
 */
export function pitsGeometry(circuit: Circuit, spots: { x: number; y: number; dir: number }[], teams: Team[], plain: boolean): THREE.BufferGeometry {
  const f = new Faces();
  const { pit, grid, track } = circuit;
  const place = new THREE.Object3D();
  const { deep, high, roof } = GARAGE;
  const wide = PIT.boxSpacing - 2;
  const inside = new THREE.Color(0xd8dae2);
  const steel = new THREE.Color(0x8e929c);
  const roofing = new THREE.Color(0xdfe1e8);
  const screen = new THREE.Color(0x7fd4f0);
  const chest = new THREE.Color(0xb8323a);
  const rubber = new THREE.Color(0x1b1b22);
  spots.forEach(({ x, y, dir }, k) => {
    const team = teams[k % teams.length];
    const body = new THREE.Color(team.body);
    const trim = new THREE.Color(team.trim);
    place.position.set(x, groundAt(grid, x, y).h, y);
    // (in its own space: +x the way out to the lane, z along it)
    place.rotation.y = -dir + (pit.side > 0 ? Math.PI : 0);
    place.updateMatrix();
    f.frame.copy(place.matrix);
    const out = deep / 2;
    f.quad([[-out, 0.4, -wide / 2], [out + 1, 0.4, -wide / 2], [out + 1, 0.4, wide / 2], [-out, 0.4, wide / 2]], [0, 1, 0], new THREE.Color(0xb4b8c2));
    // back and side walls
    f.box(-out + 0.6, 0, 0, 1.2, high, wide, inside, 'UE');
    f.quad([[-out + 1.2, 0, -wide / 2], [-out + 1.2, 0, wide / 2], [-out + 1.2, 9, wide / 2], [-out + 1.2, 9, -wide / 2]], [1, 0, 0], shade(team.body, 0.8));
    f.quad([[-out + 1.2, 9, -wide / 2], [-out + 1.2, 9, wide / 2], [-out + 1.2, high, wide / 2], [-out + 1.2, high, -wide / 2]], [1, 0, 0], inside);
    for (const e of [-1, 1]) f.box(0, 0, e * (wide / 2 - 0.6), deep, high, 1.2, inside, 'UW');
    // along the back wall: screens, tool chests and stacks of tyres
    for (const e of [-1, 1]) {
      f.quad([[-out + 1.5, 10.5, e * 9 - 5], [-out + 1.5, 10.5, e * 9 + 5], [-out + 1.5, 15.5, e * 9 + 5], [-out + 1.5, 15.5, e * 9 - 5]], [1, 0, 0], screen);
      f.box(-out + 4, 0, e * 23, 4.5, 6.5, 8, chest, 'DW', steel);
      for (const n of [0, 1]) f.box(-out + 11 + n * 6, 0, e * 25, 5, 6.5, 5, rubber, 'D', new THREE.Color(0x55555f));
    }
    // over the door: its shutter rolled up, the team's band with its second colour under it, and a post each side
    f.box(out - 0.8, high - 7.4, 0, 1.6, 1.8, wide - 4, steel, 'UNS');
    f.box(out, high - 5.6, 0, 1.6, 5.6, wide, body, 'UW');
    f.quad([[out + 0.9, high - 5.5, -wide / 2], [out + 0.9, high - 5.5, wide / 2], [out + 0.9, high - 3.7, wide / 2], [out + 0.9, high - 3.7, -wide / 2]], [1, 0, 0], trim);
    for (const e of [-1, 1]) f.box(out, 0, e * (wide / 2 - 1), 1.8, high - 5.6, 2, PALE, 'UD');
    // the roof, its front edge in the team's colour; skylights and an air unit on it
    f.box(0, high, 0, deep + 2.4, roof, wide + 1, roofing, '');
    if (!plain) {
      const up = high + roof + 0.15;
      const flat = (x0: number, x1: number, z0: number, z1: number, c: THREE.Color) => f.quad([[x0, up, z0], [x1, up, z0], [x1, up, z1], [x0, up, z1]], [0, 1, 0], c);
      flat(out - 3.2, out + 1.2, -wide / 2, wide / 2, body);
      flat(out - 4.4, out - 3.2, -wide / 2, wide / 2, trim);
      for (const e of [-1, 1]) flat(-3, 4, e * 17 - 6, e * 17 + 6, new THREE.Color(0x86b4cc));
      f.box(-out + 5, high + roof, 0, 6, 3.5, 9, steel);
    }
  });

  // the pit wall, one unbroken run along the lane: a low slab, and along its edge on the track's side a parapet in the
  // pits' blue and white
  f.frame.identity();
  const run = pit.points.filter((p) => between(p.idx, pit.wallFrom, pit.wallTo, track.samples.length));
  const near = -(PIT.offset - PIT_WALL);
  const slab = 8;
  const lip = { high: 12.5, thick: 3 };
  const blue = new THREE.Color(0x2f5fa8);
  const concrete = new THREE.Color(0xc9ccd4);
  // (across: px out from the lane's middle, + away from the track)
  const at = (p: (typeof run)[number], across: number, up: number): P => {
    const x = p.x + Math.cos(p.dir) * across * pit.side;
    const y = p.y + Math.sin(p.dir) * across * pit.side;
    return [x, groundAt(grid, x, y).h + up, y];
  };
  const profile: { from: [number, number]; to: [number, number]; out: number; up: number; lip: boolean }[] = [
    { from: [near, 0], to: [near, lip.high], out: -1, up: 0, lip: true },
    { from: [near, lip.high], to: [near + lip.thick, lip.high], out: 0, up: 1, lip: true },
    { from: [near + lip.thick, lip.high], to: [near + lip.thick, slab], out: 1, up: 0, lip: true },
    { from: [near + lip.thick, slab], to: [-LANE_IN, slab], out: 0, up: 1, lip: false },
    { from: [-LANE_IN, slab], to: [-LANE_IN, 0], out: 1, up: 0, lip: false },
    // (its underside: unseen, but it casts the shadow when the sun's high)
    { from: [-LANE_IN, 0], to: [near, 0], out: 0, up: -1, lip: false },
  ];
  for (let k = 0; k + 1 < run.length; k++) {
    const [a, b] = [run[k], run[k + 1]];
    for (const s of profile) {
      const out: P = [Math.cos(a.dir) * pit.side * s.out, s.up, Math.sin(a.dir) * pit.side * s.out];
      f.quad([at(a, ...s.from), at(b, ...s.from), at(b, ...s.to), at(a, ...s.to)], out, s.lip ? (Math.floor(k / 3) % 2 ? PALE : blue) : concrete);
    }
  }
  for (const [p, e] of [[run[0], -1], [run[run.length - 1], 1]] as const) {
    if (!p) continue;
    const out: P = [Math.sin(p.dir) * e, 0, -Math.cos(p.dir) * e];
    f.quad([at(p, near, 0), at(p, -LANE_IN, 0), at(p, -LANE_IN, slab), at(p, near, slab)], out, concrete);
    f.quad([at(p, near, slab), at(p, near + lip.thick, slab), at(p, near + lip.thick, lip.high), at(p, near, lip.high)], out, blue);
  }

  // the teams' stands on it: a desk of screens facing the track, stools behind it, a canopy over
  spots.forEach(({ x, y, dir }, k) => {
    const team = teams[k % teams.length];
    const body = new THREE.Color(team.body);
    const across = -(GARAGE_ACROSS + LANE_IN + (-LANE_IN - near) / 2) * pit.side;
    const gx = x + Math.cos(dir) * across;
    const gy = y + Math.sin(dir) * across;
    place.position.set(gx, groundAt(grid, gx, gy).h + slab, gy);
    place.rotation.y = -dir + (pit.side > 0 ? 0 : Math.PI);
    place.updateMatrix();
    f.frame.copy(place.matrix);
    // (+x: toward the lane)
    f.box(-3.5, 0, 0, 3, 4.5, 20, DARK, 'D', steel);
    for (const z of [-7, 0, 7]) {
      f.quad([[-2.6, 4.8, z - 2.6], [-2.6, 4.8, z + 2.6], [-3.6, 8.2, z + 2.6], [-3.6, 8.2, z - 2.6]], [1, 0.3, 0], screen);
      f.quad([[-2.7, 4.6, z - 2.8], [-2.7, 4.6, z + 2.8], [-3.7, 8.4, z + 2.8], [-3.7, 8.4, z - 2.8]], [-1, -0.3, 0], DARK);
      f.box(2, 0, z, 2, 3.2, 2, steel, 'D', body);
    }
    for (const z of [-10.5, 10.5]) f.box(-5.5, 0, z, 1, 11, 1, steel, 'UD');
    f.box(-1.5, 11, 0, 11, 1.2, 25, body, '', body);
    f.quad([[-7, 12.3, -3], [4, 12.3, -3], [4, 12.3, 3], [-7, 12.3, 3]], [0, 1, 0], new THREE.Color(team.trim));
  });
  return f.geometry();
}
