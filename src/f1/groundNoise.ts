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

/**
 * The ground's relief, drawn from the same noise as its colour: a tangent-space normal map (the noise as a bumpy
 * surface, so the sun rakes across grass, sand and asphalt) and a roughness map (the road's shiny and dull
 * patches; grass and sand always rough). Both at half the ground's size and smoothly filtered: they carry only
 * soft relief, so that costs a quarter of the memory. `colour` is the painted ground, to tell road from
 * verge: the road's no brighter than `road` (0 … 1; at night it's painted lit, so brighter).
 */
export function groundRelief(colour: HTMLCanvasElement, road = 0.3): { normal: HTMLCanvasElement; rough: HTMLCanvasElement } {
  const w = Math.max(1, colour.width >> 1);
  const h = Math.max(1, colour.height >> 1);
  const own = (c: HTMLCanvasElement) => {
    c.width = w;
    c.height = h;
    return c.getContext('2d')!;
  };
  // the painted ground at the maps' size, for its brightness
  const small = document.createElement('canvas');
  const sx = own(small);
  sx.drawImage(colour, 0, 0, w, h);
  const lum = sx.getImageData(0, 0, w, h).data;
  // height: broad swells, patches and grain (cells halved with the size)
  const height = [octave(w, h, 48, 311), octave(w, h, 12, 312), octave(w, h, 2, 313)];
  const weight = [1.0, 0.7, 0.45];
  const hAt = (x: number, y: number) => {
    const p = Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x));
    return height[0][p] * weight[0] + height[1][p] * weight[1] + height[2][p] * weight[2];
  };
  const normal = document.createElement('canvas');
  const nx = own(normal);
  const nImg = nx.createImageData(w, h);
  const rough = document.createElement('canvas');
  const rx = own(rough);
  const rImg = rx.createImageData(w, h);
  const STRENGTH = 0.55;
  /** the road's bumps as a fraction of the verge's */
  const ROAD_RELIEF = 0.2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      // road is dark and bluish-grey; everything else (grass, sand, gravel) is rough
      const r = lum[k];
      const g = lum[k + 1];
      const b = lum[k + 2];
      const roadish = (r + g + b) / 765 < road && Math.abs(r - g) < 14 ? 1 : 0;
      // (the road is smooth: its bumps a fraction of the verge's, so it isn't coarse)
      const relief = STRENGTH * (roadish ? ROAD_RELIEF : 1);
      const dx = (hAt(x + 1, y) - hAt(x - 1, y)) * relief;
      const dy = (hAt(x, y + 1) - hAt(x, y - 1)) * relief;
      const len = Math.hypot(dx, dy, 1);
      nImg.data[k] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[k + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      nImg.data[k + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[k + 3] = 255;
      // (the road's roughness varies only gently: patches of a little more or less sheen)
      const patch = 0.5 + 0.5 * (height[0][y * w + x] * 0.6 + height[1][y * w + x] * 0.4);
      const value = roadish ? 0.78 + 0.17 * patch : 1;
      const byte = Math.round(Math.min(1, value) * 255);
      rImg.data[k] = rImg.data[k + 1] = rImg.data[k + 2] = byte;
      rImg.data[k + 3] = 255;
    }
  }
  nx.putImageData(nImg, 0, 0);
  rx.putImageData(rImg, 0, 0);
  return { normal, rough };
}
