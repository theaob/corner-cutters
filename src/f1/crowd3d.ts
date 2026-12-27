// The crowd in the grandstands, on its feet (every circuit's, first the Dust Bowl's): rows of
// spectators on terraced steps in front of each stand, facing the track. Each
// stand's crowd gets excited as the cars come by (more, the nearer they are),
// quickly, and settles slowly once they've gone: excited, they hop and throw
// their arms up, waving; settled, they stand, swaying a little, arms down.
// Each spectator in step with no one else. Engine-free (the excitement and the
// poses, unit-tested); buildCrowds draws them, instanced.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundAt, type Grid } from '../engine/sim';
import { STAND, type Stand } from './stands';

export const CROWD = {
  /** rows of them, on steps in front of the stand's back wall (px deep each, and px higher each row back), and px apart along a row */
  rows: 6,
  step: 7,
  riser: 4.5,
  spacing: 5.5,
  /** px: how big a spectator is, to the cars' scale (an F1 car is 14 across and 30 long: about 6 px to the metre) */
  body: { w: 4.6, h: 6.4, d: 3.4 },
  head: 3.4,
  arm: { w: 1.4, h: 5 },
  /** px from the stand's middle within which a car excites its crowd (and fully, this near) */
  near: 360,
  full: 120,
  /** how fast excitement rises (/s) and settles (/s) */
  rise: 3,
  settle: 0.5,
  /** px they hop at their most excited; hops a second */
  hop: 4,
  hops: 1.3,
};

/** The aisles up through a stand's rows: where along it (shares of its length from its middle), and px wide. Nobody stands in them. */
export const AISLES = { at: [-0.3, 0, 0.3], wide: 6 };

/** A stand's crowd's excitement `dt` s on, from `was`, with the nearest car `nearest` px from the stand's middle. */
export function excitement(was: number, nearest: number, dt: number): number {
  const want = Math.max(0, Math.min(1, (CROWD.near - nearest) / (CROWD.near - CROWD.full)));
  return want > was ? Math.min(want, was + CROWD.rise * dt) : Math.max(want, was - CROWD.settle * dt);
}

/** How a spectator stands `time` s on in a crowd that `excited` (0…1), at its own `phase`: how high it hops (px), how far up its arms are (0 down … 1 up), and its sway (radians). */
export function spectatorPose(excited: number, time: number, phase: number): { hop: number; arms: number; sway: number } {
  const beat = time * CROWD.hops * Math.PI * 2 + phase;
  const hop = excited * CROWD.hop * Math.abs(Math.sin(beat));
  // (arms up once it's worked up, waving in time)
  const arms = excited > 0.25 ? Math.min(1, (excited - 0.25) * 2) * (0.75 + 0.25 * Math.sin(beat * 1.5)) : 0;
  return { hop, arms, sway: Math.sin(time * 1.3 + phase) * (0.06 + 0.08 * excited) };
}

/** A row's x in the stand's own space: the rows climb back from the front of its footprint, the last against its back wall. */
function rowX(row: number): number {
  return STAND.depth / 2 - STAND.wall - (CROWD.rows - row) * CROWD.step + CROWD.step / 2;
}

/** Where each spectator in front of `stand` stands, in the stand's own space (its face toward the track is −x, its length runs along z): x and z, its floor's height off the ground, and its own phase. */
export function spectatorsOf(stand: Stand, seed: number): { x: number; z: number; floor: number; phase: number }[] {
  const out: { x: number; z: number; floor: number; phase: number }[] = [];
  let s = seed >>> 0;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const half = stand.len / 2 - 4;
  for (let row = 0; row < CROWD.rows; row++) {
    // (the front row nearest the track, lowest; each row back a step higher)
    const x = rowX(row);
    for (let z = -half; z <= half; z += CROWD.spacing) {
      if (r() < 0.12) continue;
      const p = { x: x + (r() - 0.5), z: z + (r() - 0.5) * 1.5, floor: (row + 1) * CROWD.riser, phase: r() * Math.PI * 2 };
      if (AISLES.at.every((a) => Math.abs(p.z - a * stand.len) > AISLES.wide / 2 + 1)) out.push(p);
    }
  }
  return out;
}

const SHIRTS = [0xd8323c, 0xf2c14e, 0x3d7fc4, 0xf4f4f8, 0x5fe0d0, 0xff5fb8, 0x8a3cc8, 0x3d9a5a, 0xf08a2a];
const SKINS = [0xf1c8a0, 0xd9a273, 0xa86d44, 0x7a4a2c, 0xe8b88e];

/** What a spectator's faces are coloured as (attribute `cloth`), and which part of it they're on (attribute `limb`). */
const CLOTH = { shirt: 0, skin: 1, hair: 2, trousers: 3 };
const LIMB = { body: 0, left: 1, right: 2 };

/** One spectator, facing −z with its feet at the origin: legs, a shirt, a head of hair and two arms, each hanging from its shoulder (its origin). Less the faces no one sees. */
function spectatorGeometry(): THREE.BufferGeometry {
  const { body, head, arm } = CROWD;
  const legs = body.h * 0.36;
  const piece = (w: number, h: number, d: number, y: number, limb: number, cloth: number, crown = cloth) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(0, y + h / 2, 0);
    // (a box's faces are four corners and six indices each: +x, −x, +y, −y, +z, −z; its underside left out)
    g.setIndex(Array.from(g.index!.array).filter((_, k) => Math.floor(k / 6) !== 3));
    g.clearGroups();
    const cloths = Array.from({ length: 24 }, (_, k) => ([2, 4].includes(Math.floor(k / 4)) ? crown : cloth));
    g.setAttribute('cloth', new THREE.Float32BufferAttribute(cloths, 1));
    g.setAttribute('limb', new THREE.Float32BufferAttribute(new Array(24).fill(limb), 1));
    g.deleteAttribute('uv');
    return g;
  };
  return mergeGeometries([
    piece(body.w * 0.8, legs, body.d * 0.8, 0, LIMB.body, CLOTH.trousers),
    piece(body.w, body.h - legs, body.d, legs, LIMB.body, CLOTH.shirt),
    // (hair on top and down the back of the head)
    piece(head, head, head, body.h, LIMB.body, CLOTH.skin, CLOTH.hair),
    ...[LIMB.left, LIMB.right].map((l) => piece(arm.w, arm.h, arm.w, -arm.h, l, CLOTH.skin)),
  ])!;
}

/**
 * A crowd's material: each spectator moved in the vertex shader as `spectatorPose` has it (the same sums: keep the two
 * in step), from its own phase, the time, and how excited its stand is. So nothing is worked out or sent to the
 * graphics chip for each spectator each frame, only two numbers a stand.
 */
function crowdMaterial(time: { value: number }, excited: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const f = (v: number) => v.toFixed(4);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uExcited = excited;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float cloth; attribute float limb; attribute float phase; attribute vec3 shirt; attribute vec3 skin;
uniform float uTime; uniform float uExcited;
varying vec3 vCloth;
vec3 turnX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 turnZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
float beat = uTime * ${f(CROWD.hops * Math.PI * 2)} + phase;
float hop = uExcited * ${f(CROWD.hop)} * abs(sin(beat));
float armsUp = uExcited > 0.25 ? min(1.0, (uExcited - 0.25) * 2.0) * (0.75 + 0.25 * sin(beat * 1.5)) : 0.0;
float sway = sin(uTime * 1.3 + phase) * (0.06 + 0.08 * uExcited);
float armSide = limb < 0.5 ? 0.0 : (limb < 1.5 ? -1.0 : 1.0);
float armTurn = armSide * (0.15 + armsUp * 2.7);
objectNormal = turnX(turnZ(objectNormal, armTurn), sway);
vCloth = cloth < 0.5 ? shirt : cloth < 1.5 ? skin : cloth < 2.5 ? skin * vec3(0.3, 0.22, 0.18) : vec3(0.05, 0.06, 0.1);`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
transformed = turnZ(transformed, armTurn) + abs(armSide) * vec3(armSide * ${f(CROWD.body.w / 2 + 0.2)}, ${f(CROWD.body.h - 0.4)}, 0.0);
transformed = turnX(transformed, sway) + vec3(0.0, hop, 0.0);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCloth;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vCloth;');
  };
  m.customProgramCacheKey = () => 'crowd';
  return m;
}

/** The crowds on the terraces of `stands` in `scene` (on `grid`'s ground): a mesh a stand, drawn only while it's in view. Gives back its step (`dt` s on, with `cars` about). */
export function buildCrowds(scene: THREE.Scene, grid: Grid, stands: Stand[]): (dt: number, cars: { x: number; y: number }[]) => void {
  const one = spectatorGeometry();
  const time = { value: 0 };
  const excited = stands.map(() => ({ value: 0 }));
  const m = new THREE.Matrix4();
  // (facing the track, the stand's −x)
  const facing = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  const c = new THREE.Color();
  stands.forEach((s, k) => {
    const people = spectatorsOf(s, k * 7919 + 13);
    const g = new THREE.BufferGeometry();
    g.setIndex(one.index);
    for (const [name, a] of Object.entries(one.attributes)) g.setAttribute(name, a);
    const pick = (from: number[], by: number) => people.flatMap((p) => c.setHex(from[Math.floor(((p.phase * by) % 1) * from.length) % from.length]).toArray());
    g.setAttribute('phase', new THREE.InstancedBufferAttribute(new Float32Array(people.map((p) => p.phase)), 1));
    g.setAttribute('shirt', new THREE.InstancedBufferAttribute(new Float32Array(pick(SHIRTS, 7)), 3));
    g.setAttribute('skin', new THREE.InstancedBufferAttribute(new Float32Array(pick(SKINS, 13)), 3));
    const crowd = new THREE.InstancedMesh(g, crowdMaterial(time, excited[k]), people.length);
    people.forEach((p, j) => crowd.setMatrixAt(j, m.copy(facing).setPosition(p.x, p.floor, p.z)));
    crowd.position.set(s.x, groundAt(grid, s.x, s.y).h, s.y);
    crowd.rotation.y = -s.dir + (s.side < 0 ? Math.PI : 0);
    // (in the canopy's shade; casting none of their own, lost among the rows)
    crowd.receiveShadow = true;
    crowd.computeBoundingSphere();
    crowd.boundingSphere!.radius += CROWD.hop + CROWD.arm.h;
    scene.add(crowd);
  });
  return (dt, cars) => {
    time.value += dt;
    stands.forEach((s, k) => {
      let nearest = Infinity;
      for (const car of cars) nearest = Math.min(nearest, Math.hypot(car.x - s.x, car.y - s.y));
      excited[k].value = excitement(excited[k].value, nearest, dt);
    });
  };
}
