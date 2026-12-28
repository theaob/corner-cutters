// Volumetric-looking fog for the dust cars throw up on sand and dirt and the water wash they trail in the rain.
// (The air over the whole circuit is a true volume, ray-marched: volumetricFog.ts. A cloud behind each car as well
// would be too dear for a phone.) This fakes the look cheaply: a small fixed pool of big,
// soft, noise-shaped slabs (a cloud texture drawn once, procedurally) that billboard to the camera, drift on and
// swell as they thin out, so overlapping ones read as one lit volume hanging in the air behind the car. Nothing
// is allocated per frame, and the whole pool is a handful of draw calls.

import * as THREE from 'three';
import { canvas } from './sprites';

/** A cloud: layered value noise under a round falloff, white, so the slab's colour comes from its material. */
function cloudTexture(size = 64): THREE.Texture {
  const [c, x] = canvas(size, size);
  const img = x.createImageData(size, size);
  const lattice = (cell: number, seed: number) => {
    let a = seed;
    const n = Math.ceil(size / cell) + 2;
    const v = new Float32Array(n * n).map(() => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296));
    return (px: number, py: number) => {
      const fx = px / cell;
      const fy = py / cell;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const tx = fx - i;
      const ty = fy - j;
      const sx = tx * tx * (3 - 2 * tx);
      const sy = ty * ty * (3 - 2 * ty);
      const a0 = v[j * n + i];
      const b0 = v[j * n + i + 1];
      const c0 = v[(j + 1) * n + i];
      const d0 = v[(j + 1) * n + i + 1];
      return a0 + (b0 - a0) * sx + (c0 - a0) * sy + (a0 - b0 - c0 + d0) * sx * sy;
    };
  };
  const lo = lattice(24, 11);
  const mid = lattice(10, 23);
  const hi = lattice(4, 37);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const d = Math.hypot(px - size / 2, py - size / 2) / (size / 2);
      const fall = Math.max(0, 1 - d * d);
      const n = lo(px, py) * 0.5 + mid(px, py) * 0.32 + hi(px, py) * 0.18;
      const a = Math.max(0, Math.min(1, (n - 0.28) * 2.2)) * fall * fall;
      const k = (py * size + px) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Slab {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  grow: number;
  peak: number;
}

/** colours: sandy dust, and the pale grey-white of water wash */
const DUST = [0xd9c096, 0xc9a874];
const WASH = [0xe4ebf4, 0xc4cfdc];

export class FogVolume {
  readonly group = new THREE.Group();
  private readonly pool: Slab[] = [];
  private next = 0;

  constructor(size = 40) {
    const tex = cloudTexture();
    for (let i = 0; i < size; i++) {
      const material = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, fog: false });
      material.rotation = Math.random() * Math.PI * 2;
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      this.group.add(sprite);
      this.pool.push({ sprite, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, grow: 0, peak: 0.5 });
    }
  }

  private spawn(x: number, z: number, y: number, colours: number[], life: number, size: number, peak: number, rise: number, vx: number, vz: number): void {
    const s = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    s.sprite.material.color.setHex(colours[Math.random() < 0.5 ? 0 : 1]);
    s.sprite.material.rotation = Math.random() * Math.PI * 2;
    s.sprite.position.set(x + (Math.random() - 0.5) * 8, y, z + (Math.random() - 0.5) * 8);
    s.sprite.scale.setScalar(size);
    s.sprite.visible = true;
    s.life = s.maxLife = life;
    s.vx = vx + (Math.random() - 0.5) * 8;
    s.vz = vz + (Math.random() - 0.5) * 8;
    s.vy = rise;
    s.grow = size * 0.7;
    s.peak = peak;
  }

  /** A billow of dust kicked up behind a car at (x, z), `base` px up, drifting `back` (a unit direction) at `speed` px/s. */
  dust(x: number, z: number, base: number, back: { x: number; z: number }, speed: number): void {
    this.spawn(x, z, base + 8, DUST, 1.6, 22, 0.55, 7, back.x * speed * 0.15, back.z * speed * 0.15);
  }

  /** A sheet of water wash thrown up behind a car: paler, thinner, lifting a little higher; `wet` (0…1, how wet the track is) makes it bigger, higher and longer-lived. */
  wash(x: number, z: number, base: number, back: { x: number; z: number }, speed: number, wet = 1): void {
    this.spawn(x, z, base + 9, WASH, 1.2 + 0.9 * wet, 22 + 34 * wet, 0.55 + 0.3 * wet, 8 + 10 * wet, back.x * speed * 0.2, back.z * speed * 0.2);
  }

  update(dt: number): void {
    for (const s of this.pool) {
      if (!s.sprite.visible) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.sprite.visible = false;
        continue;
      }
      s.sprite.position.x += s.vx * dt;
      s.sprite.position.y += s.vy * dt;
      s.sprite.position.z += s.vz * dt;
      s.sprite.scale.setScalar(s.sprite.scale.x + s.grow * dt);
      // (in quickly, then thinning out as it spreads)
      const age = 1 - s.life / s.maxLife;
      s.sprite.material.opacity = s.peak * Math.min(1, age * 6) * (1 - age);
    }
  }

  clear(): void {
    for (const s of this.pool) s.sprite.visible = false;
  }
}
