// Racing at night (layout.night: Neon Strip's): the sky dark, the light
// moonlight and the city's glow; floodlights of several kinds along both sides
// of the track (tall masts of cool white lamps, amber street lamps, rows of
// lamps low on a frame round the bends), each throwing its own pool of light
// onto it, and coloured washes on the barriers between them. The sky for any
// weather made its night (nightSky, unit-tested); the lamps' spots along the
// lap (lampsOf, unit-tested); buildStreetLights draws them; paintFloodlight
// paints their light on the ground's picture: it costs nothing a frame and
// is the same wherever the camera is.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundAt, type Grid } from '../engine/sim';
import { canvas } from '../engine/render/sprites';
import { glows } from '../engine/render/glow';
import type { SkyState } from '../engine/render/daylight';
import { HALF_WIDTH, type Circuit } from './circuit';
import { PIT } from './pits';

export const NIGHT = {
  /** the glow (bloom) at night, a little stronger than by day: the neon and the lamps shine, softly */
  bloom: 0.3,
  /** the picture's exposure at night, against a day's: the city's dark behind the lit track */
  exposure: 0.72,
  /** px between lamps along each side, and px out past the track's edge they stand */
  lampEvery: 150,
  lampOut: 14,
  /** px up a street lamp's head is */
  lampHigh: 30,
  /** px across the stretch of track a lamp lights (so none is put where it would light another stretch) */
  pool: 120,
};

/** The night looks: the road's and barriers' colours, how the ground glows, the sky and the glow of the lamps. */
export interface NightLook {
  road: { base: string; light: string[]; dark: string[] };
  barrier: string;
  glow: { color: number; intensity: number };
  sky: { background: number; sky: number; ground: number };
  lamp: number;
  /** the town's ground by night: the pavement beside the track and the paving beyond the barriers */
  town: { pavement: string; joint: string; town: string; townDot: string };
}
export const NIGHT_LOOKS: Record<string, NightLook> = {
  // under floodlights: a grey road (its colours those in full light: paintFloodlight takes them down between the lamps), deep blue about it
  a: { road: { base: '#a5a2ad', light: ['#b7b4bf', '#c0bdc8', '#aca9b5'], dark: ['#8e8b98', '#94919e'] }, barrier: '#e2e1ec', glow: { color: 0xffe2bc, intensity: 0.24 }, sky: { background: 0x15133a, sky: 0x7a7ad0, ground: 0x6a4658 }, lamp: 0xffd9a0, town: { pavement: '#35354a', joint: '#2b2b3f', town: '#13112c', townDot: '#1a1838' } },
  // warm sodium: an amber road, orange on the kerbs and walls
  b: { road: { base: '#a89684', light: ['#c4b19c', '#d2bfa8', '#b3a08c'], dark: ['#857462', '#8e7d6a'] }, barrier: '#e2d6c6', glow: { color: 0xffbe70, intensity: 0.34 }, sky: { background: 0x120a1c, sky: 0x6a4a9a, ground: 0x1d1430 }, lamp: 0xffc070, town: { pavement: '#4a4056', joint: '#3e3449', town: '#17102a', townDot: '#1e1634' } },
  // cool LED: a crisp cool-white road, near-black round it
  c: { road: { base: '#aab4cc', light: ['#c4cde2', '#d4dcef', '#b4bdd4'], dark: ['#8892ab', '#939db6'] }, barrier: '#eef2fb', glow: { color: 0xd8ecff, intensity: 0.3 }, sky: { background: 0x070a1e, sky: 0x4a5ab0, ground: 0x0f1230 }, lamp: 0xd8ecff, town: { pavement: '#40465e', joint: '#343a52', town: '#0d1028', townDot: '#141734' } },
};
/** The look in use (`?look=a|b|c` picks one, for trying them out). */
export function nightLook(): NightLook {
  const id = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('look') : null;
  return NIGHT_LOOKS[id ?? 'a'] ?? NIGHT_LOOKS.a;
}

/** `sky` (a weather's, by day) at night: a dark violet sky, the light cool moonlight and the city's warm glow, as much darker as the weather is dull. */
export function nightSky(sky: SkyState): SkyState {
  // (how bright the day would be: a clear day's 2.6 down to an overcast one's)
  const day = Math.min(1, sky.keyIntensity / 2.6);
  return {
    ...sky,
    ...nightLook().sky,
    ambient: 1.7 + 0.3 * (1 - day),
    key: 0xbcc6ff,
    keyIntensity: 0.5 + 0.5 * day,
    moon: true,
    lights: 1,
  };
}

/** The kinds of floodlight: a tall mast with a bank of lamps, a street lamp on an arm, and a row of lamps on a low frame. */
export type LampKind = 'mast' | 'street' | 'frame';
export interface Lamp {
  x: number;
  y: number;
  /** the way it faces (over the track) */
  dir: number;
  /** px over the track its light's middle falls */
  reach: number;
  kind: LampKind;
}

/** Each kind's light: its colour, how bright its pool is at the middle (1: the road's own colour in full), and px it reaches along the track and across it. */
const FLOOD: Record<LampKind, { color: number; bright: number; along: number; across: number; high: number }> = {
  mast: { color: 0xdfeaff, bright: 0.62, along: 130, across: 100, high: 44 },
  street: { color: 0xffc07a, bright: 0.58, along: 88, across: 80, high: NIGHT.lampHigh },
  frame: { color: 0xfff0d6, bright: 0.6, along: 105, across: 84, high: 20 },
};
/** What's left between the pools (the city's glow and the moon's): the road's never lost in the dark. */
const BETWEEN = '#706d86';
/** The washes of coloured light on the barriers, by turns along the lap. */
export const VEGAS = [0xff2f9e, 0x20d8ff, 0xffb020, 0x9a4cff, 0x35e06a, 0xff4038, 0x3f74ff, 0xffe23a];

/** Where the floodlights stand: along both sides of the track by turns, every so often, just past its edge: which way they face, and of what kind (rows on low frames round the bends; on the straights a tall mast, then a street lamp). */
export function lampsOf(circuit: Circuit): Lamp[] {
  const { samples, spacing } = circuit.track;
  const step = Math.max(1, Math.round(NIGHT.lampEvery / spacing));
  const out: Lamp[] = [];
  const runoff = circuit.layout.street?.runoff ?? 72;
  const off = HALF_WIDTH + runoff + NIGHT.lampOut;
  // (samples this close along the lap are the lamp's own stretch of track)
  const alongside = Math.ceil(300 / spacing);
  for (let i = 0; i < samples.length; i += step) {
    const p = samples[i];
    const [a, b] = [samples[(i - 8 + samples.length) % samples.length], samples[(i + 8) % samples.length]];
    const bend = Math.abs(((b.dir - a.dir + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const kind: LampKind = bend > 0.35 ? 'frame' : out.length % 2 ? 'street' : 'mast';
    // (staggered: one side, then the other half a step on; on the far side instead where it can't stand on its own)
    const first = (i / step) % 2 === 0 ? 1 : -1;
    for (const side of [first, -first]) {
      const x = p.x + Math.cos(p.dir) * off * side;
      const y = p.y + Math.sin(p.dir) * off * side;
      // (a lamp is never on the racing surface, nor does its arm or its pool of light reach over another stretch of track: where
      // the road doubles back close by, it is left out)
      const lamp: Lamp = { x, y, dir: p.dir + (side > 0 ? Math.PI : 0), reach: off - HALF_WIDTH * 0.4, kind };
      const ax = Math.cos(lamp.dir);
      const ay = Math.sin(lamp.dir);
      const spots = [
        { x, y, r: HALF_WIDTH + 10 },
        { x: x + ax * lamp.reach * 0.55, y: y + ay * lamp.reach * 0.55, r: HALF_WIDTH + 10 },
        { x: x + ax * lamp.reach, y: y + ay * lamp.reach, r: HALF_WIDTH + NIGHT.pool * 0.35 },
      ];
      const clear = samples.every((q, j) => {
        const gap = Math.abs(j - i);
        if (Math.min(gap, samples.length - gap) < alongside) return true;
        return spots.every((c) => Math.hypot(q.x - c.x, q.y - c.y) >= c.r);
      });
      if (!clear) continue;
      out.push(lamp);
      break;
    }
  }
  return out;
}

/** px of ground a pixel of the light's picture covers (soft light needs no more) */
const COARSE = 4;

/**
 * The floodlights' light on the ground, painted into its picture `x`: every colour there taken down to the dark
 * between the lamps, and up to its own in the pools under them. Gives back the light at any point (each of red,
 * green and blue 0 … 1), for what stands on the ground, and its own picture, for the air over it.
 */
export function paintFloodlight(x: CanvasRenderingContext2D, circuit: Circuit): { at: (px: number, py: number) => [number, number, number]; picture: HTMLCanvasElement } {
  const [w, h] = [Math.ceil(x.canvas.width / COARSE), Math.ceil(x.canvas.height / COARSE)];
  const [c, l] = canvas(w, h);
  l.fillStyle = BETWEEN;
  l.fillRect(0, 0, w, h);
  l.globalCompositeOperation = 'lighter';
  const pool = (px: number, py: number, dir: number, across: number, along: number, color: number, bright: number) => {
    const rgb = [color >> 16, (color >> 8) & 255, color & 255].join(',');
    l.save();
    l.translate(px / COARSE, py / COARSE);
    l.rotate(dir);
    l.scale(across / COARSE, along / COARSE);
    const g = l.createRadialGradient(0, 0, 0, 0, 0, 1);
    // (bright and flat in the middle, soft at the edge)
    for (const [at, v] of [[0, 1], [0.35, 0.86], [0.6, 0.48], [0.8, 0.17], [1, 0]]) g.addColorStop(at, `rgba(${rgb},${v * bright})`);
    l.fillStyle = g;
    l.fillRect(-1, -1, 2, 2);
    l.restore();
  };
  const lamps = lampsOf(circuit);
  lamps.forEach((lamp, k) => {
    const f = FLOOD[lamp.kind];
    const [ax, ay] = [Math.cos(lamp.dir), Math.sin(lamp.dir)];
    pool(lamp.x + ax * lamp.reach, lamp.y + ay * lamp.reach, lamp.dir, f.across, f.along, f.color, f.bright);
    // (a coloured wash on the barriers across from every other lamp, where the road's own light is weakest)
    if (k % 2 === 0) {
      const far = lamp.reach * 2 + HALF_WIDTH * 0.8;
      pool(lamp.x + ax * far, lamp.y + ay * far, lamp.dir, 34, 80, VEGAS[(k / 2) % VEGAS.length], 0.6);
    }
  });
  // (along the pits, the garages' own light: neutral, out over the boxes and the lane)
  const { pit } = circuit;
  for (const s of pit.boxes) {
    const q = pit.points.find((p) => p.s >= s)!;
    pool(q.x + Math.cos(q.dir) * PIT.boxLane * pit.side, q.y + Math.sin(q.dir) * PIT.boxLane * pit.side, q.dir, 92, 78, 0xf4f0ff, 0.34);
  }
  x.save();
  x.globalCompositeOperation = 'multiply';
  x.imageSmoothingEnabled = true;
  x.drawImage(c, 0, 0, w * COARSE, h * COARSE);
  x.restore();
  const seen = l.getImageData(0, 0, w, h).data;
  const at = (px: number, py: number): [number, number, number] => {
    const k = (Math.min(h - 1, Math.max(0, Math.floor(py / COARSE))) * w + Math.min(w - 1, Math.max(0, Math.floor(px / COARSE)))) * 4;
    return [seen[k] / 255, seen[k + 1] / 255, seen[k + 2] / 255];
  };
  return { at, picture: c };
}

/** The floodlights in `scene` (on `grid`'s ground): their masts, arms and frames in one mesh, their glowing lamps in another, and faint shafts of light down from the masts. Their light on the road is painted (paintFloodlight): no light follows the player. */
export function buildStreetLights(scene: THREE.Scene, grid: Grid, circuit: Circuit): void {
  const lamps = lampsOf(circuit);
  if (!lamps.length) return;
  const steel: THREE.BufferGeometry[] = [];
  const heads: THREE.BufferGeometry[] = [];
  const shafts: THREE.BufferGeometry[] = [];
  const painted = (g: THREE.BufferGeometry, colour: (k: number) => THREE.Color) => {
    const out = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < out.length / 3; k++) colour(k).toArray(out, k * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  };
  for (const l of lamps) {
    const f = FLOOD[l.kind];
    // (in its own space: +x toward the track, z along it)
    const place = new THREE.Matrix4().makeRotationY(-l.dir).setPosition(l.x, groundAt(grid, l.x, l.y).h, l.y);
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, lean = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(lean).translate(x, y, z).applyMatrix4(place);
    const glow = new THREE.Color(f.color);
    const lamp = (g: THREE.BufferGeometry) => heads.push(painted(g, () => glow));
    if (l.kind === 'mast') {
      steel.push(box(2.4, f.high, 2.4, 0, f.high / 2, 0), box(1.6, 8, 19, 0.6, f.high, 0, 0.7));
      for (const row of [0, 1]) for (const z of [-7, -2.4, 2.4, 7]) lamp(box(1.2, 2.9, 3.4, 1.4 + row * 2.5, f.high + 0.7 + row * 2.9 - 2.4, z, 0.7));
      // (the shaft: from the bank down to the road, fading out on the way)
      const g = new THREE.PlaneGeometry(1, 1);
      const [near, far] = [2, l.reach + 34];
      const corners = [[near, f.high, -9], [near, f.high, 9], [far, 2, -46], [far, 2, 46]];
      corners.forEach(([x, y, z], k) => g.attributes.position.setXYZ(k, x, y, z));
      shafts.push(painted(g.applyMatrix4(place), (k) => (k < 2 ? glow : new THREE.Color(0))));
    } else if (l.kind === 'street') {
      const arm = l.reach * 0.42;
      steel.push(box(2, f.high, 2, 0, f.high / 2, 0), box(arm, 1.4, 1.4, arm / 2, f.high, 0), box(3, 1.2, 5, arm, f.high + 0.6, 0));
      // (a lantern wider than its cap: seen lit from above)
      lamp(box(5, 1.4, 8, arm, f.high - 0.5, 0));
    } else {
      steel.push(box(1.6, f.high, 1.6, 0, f.high / 2, -10), box(1.6, f.high, 1.6, 0, f.high / 2, 10), box(1.6, 1.6, 24, 0, f.high, 0));
      for (const z of [-9, -4.5, 0, 4.5, 9]) lamp(box(2, 3, 3.2, 1.4, f.high + 0.6, z, 0.5));
    }
  }
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material) => parts.length && scene.add(new THREE.Mesh(mergeGeometries(parts), material));
  add(steel, new THREE.MeshLambertMaterial({ color: 0x4a4c5a }));
  add(heads, glows(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) })));
  add(shafts, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
}
