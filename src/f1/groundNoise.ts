// Procedural noise over the painted ground: broad mottling, mid-scale patches and a fine grain, all
// multiplying the colours already painted (grass, asphalt, gravel, kerbs, lines alike), so every
// surface reads as worn material rather than a flat fill. Seeded: the same circuit looks the same on
// every device. Painted once into the ground texture, so it costs nothing per frame.

import { seededRandom } from '../engine/rng';

/** one octave of value noise: `cell` pixels between lattice points, smoothly interpolated, in [-1, 1] */
function octave(w: number, h: number, cell: number, seed: number): Float32Array {
  const gw = Math.ceil(w / cell) + 2;
  const gh = Math.ceil(h / cell) + 2;
  const rand = seededRandom(seed);
  const lattice = new Float32Array(gw * gh);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rand() * 2 - 1;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / cell;
    const j = Math.floor(fy);
    const ty = fy - j;
    const sy = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < w; x++) {
      const fx = x / cell;
      const i = Math.floor(fx);
      const tx = fx - i;
      const sx = tx * tx * (3 - 2 * tx);
      const a = lattice[j * gw + i];
      const b = lattice[j * gw + i + 1];
      const c = lattice[(j + 1) * gw + i];
      const d = lattice[(j + 1) * gw + i + 1];
      out[y * w + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}

/** how strong each scale is, as a fraction of the colour (0.1 = up to 10% lighter or darker) */
export const GROUND_NOISE = {
  /** broad mottling, like weathering and patchy wear */
  broad: { cell: 96, amount: 0.07, seed: 301 },
  /** mid-scale patches */
  mid: { cell: 24, amount: 0.05, seed: 302 },
  /** fine grain */
  fine: { cell: 3, amount: 0.06, seed: 303 },
};

/** Multiply the ground's colours by layered noise; a no-op where there is no 2D context data to read. */
export function paintGroundNoise(x: CanvasRenderingContext2D, w: number, h: number): void {
  const layers = Object.values(GROUND_NOISE).map((l) => ({ n: octave(w, h, l.cell, l.seed), a: l.amount }));
  const img = x.getImageData(0, 0, w, h);
  const d = img.data;
  for (let p = 0, q = 0; p < w * h; p++, q += 4) {
    let k = 1;
    for (const l of layers) k += l.n[p] * l.a;
    d[q] = Math.min(255, d[q] * k);
    d[q + 1] = Math.min(255, d[q + 1] * k);
    d[q + 2] = Math.min(255, d[q + 2] * k);
  }
  x.putImageData(img, 0, 0);
}
