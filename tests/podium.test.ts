import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildCircuit } from '../src/f1/circuit';
import { CRESCENT_PARK, ROYAL_PARK } from '../src/f1/layouts';
import { carClass } from '../src/engine/driving';
import { lineCornerSpeed, lineDecel } from '../src/f1/racing';
import { LAYOUTS } from '../src/f1/layouts';
import { CEREMONY, PARC_X, ceremonySpot, createCeremony, createPodiumDeck, podiumSpot, type Ceremony } from '../src/f1/podium3d';

/** What moves in the ceremony (the drivers, their trophies and bottles, the champagne and confetti): its stage. */
const stage = (c: Ceremony) => c.group.children.find((o) => o instanceof THREE.Group) as THREE.Group;
/** The ceremony's sprites (the champagne's drops, its foam, the fireworks' sparks, their flashes), as their positions. */
const points = (c: Ceremony) => stage(c).children.filter((o): o is THREE.Points => o instanceof THREE.Points).map((p) => p.geometry.attributes.position as THREE.BufferAttribute);
const figures = (c: Ceremony) => stage(c).children.filter((o) => o.name === 'driver') as THREE.Group[];
/** How many of the confetti are in the air (a dead one is scaled to nothing, its matrix's first column empty). */
const paper = (c: Ceremony) => {
  const mesh = stage(c).children.find((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh)!;
  let n = 0;
  for (let i = 0; i < mesh.count; i++) if (mesh.instanceMatrix.array[i * 16 + 13] > 0) n++;
  return n;
};

describe('the champagne ceremony', () => {
  const three = () => [0, 1, 2].map(() => ({ body: '#fff', trim: '#000', helmet: '#fff' }));
  const play = (c: Ceremony, from: number, to: number) => {
    let popped = 0;
    for (let t = from; t < to; t += 1 / 60) if (c.update(t, 1 / 60).pop) popped++;
    return popped;
  };

  it('has the top three walk on and hop up onto their steps, the winner in the middle, second on its left, third on its right', () => {
    const c = createCeremony('CRESCENT PARK');
    c.setDrivers([
      { body: '#1e2b5c', trim: '#f2c14e', helmet: '#f2c14e' },
      { body: '#dc0000', trim: '#fff200', helmet: '#f4f4f8' },
      { body: '#ff8000', trim: '#1b1b26', helmet: '#f4f4f8' },
    ]);
    // (third walks on first: at 0.2 s only they're on the stage)
    play(c, 0, 0.2);
    expect(figures(c).filter((f) => f.visible)).toHaveLength(1);
    play(c, 0.2, 3);
    expect(figures(c)).toHaveLength(3);
    const [p1, p2, p3] = figures(c);
    expect(p2.position.x).toBeLessThan(p1.position.x);
    expect(p3.position.x).toBeGreaterThan(p1.position.x);
    expect(p1.position.x - p2.position.x).toBeCloseTo(p3.position.x - p1.position.x);
    // up on the steps, each at its own height (the winner's the highest), turned to face the camera
    for (const [k, f] of [p1, p2, p3].entries()) {
      expect(f.visible).toBe(true);
      expect(f.position.x).toBe(PARC_X[k]);
      expect(Math.abs(f.rotation.y)).toBeLessThan(0.01);
    }
    expect(p1.position.y).toBeGreaterThan(p2.position.y);
    expect(p2.position.y).toBeGreaterThan(p3.position.y);
    expect(p3.position.y).toBeGreaterThan(5);
  });

  it('with fewer than three finishers, shows only those', () => {
    const c = createCeremony();
    c.setDrivers([{ body: '#fff', trim: '#000', helmet: '#f2c14e' }]);
    play(c, 0, 4);
    expect(figures(c).filter((f) => f.visible)).toHaveLength(1);
  });

  it('pops the corks once at the champagne beat and sprays from then on, the confetti falling from the trophies', () => {
    const c = createCeremony();
    c.setDrivers(three());
    const [drops] = points(c);
    const inTheAir = (p: THREE.BufferAttribute) => Array.from({ length: p.count }, (_, i) => p.getY(i)).filter((y) => y > 0).length;
    expect(play(c, 0, CEREMONY.trophy - 0.1)).toBe(0);
    expect(paper(c)).toBe(0);
    expect(play(c, CEREMONY.trophy - 0.1, CEREMONY.spray + CEREMONY.pop - 0.05)).toBe(0);
    expect(inTheAir(drops)).toBe(0);
    expect(paper(c)).toBeGreaterThan(50);
    expect(play(c, CEREMONY.spray + CEREMONY.pop - 0.05, CEREMONY.spray + 1.5)).toBe(1);
    expect(inTheAir(drops)).toBeGreaterThan(200);
    // (and again from the top the next time)
    c.setDrivers(three());
    expect(inTheAir(drops)).toBe(0);
    expect(paper(c)).toBe(0);
    expect(play(c, 0, CEREMONY.len)).toBe(1);
  });

  it('sends up fireworks over the stage near the end, each one a bang', () => {
    const c = createCeremony();
    c.setDrivers(three());
    let bangs = 0;
    for (let t = 0; t < CEREMONY.len; t += 1 / 60) if (c.update(t, 1 / 60).firework) bangs++;
    expect(bangs).toBeGreaterThan(3);
  });

  it('starts wide, closes on the trophies, and settles on the three of them, centred, all in view', () => {
    const c = createCeremony();
    for (const aspect of [390 / 760, 16 / 9]) {
      const start = c.view(0, aspect, 26);
      const mid = c.view(CEREMONY.trophy, aspect, 26);
      expect(mid.eye.distanceTo(mid.at)).toBeLessThan(start.eye.distanceTo(start.at));
      const end = c.view(CEREMONY.len, aspect, 26);
      expect(end.at.x).toBe(0);
      expect(end.eye.x).toBeCloseTo(0);
      // every step, its driver and its plate in the picture
      const cam = new THREE.PerspectiveCamera(26, aspect, 1, 4000);
      cam.position.copy(end.eye);
      cam.lookAt(end.at);
      cam.updateMatrixWorld();
      for (let k = 0; k < 3; k++) {
        for (const p of [new THREE.Vector3(PARC_X[k] - 6, 2, 0), new THREE.Vector3(PARC_X[k] + 6, 28, 0), c.plate(k)]) {
          const s = p.project(cam);
          expect(Math.abs(s.x)).toBeLessThan(1);
          expect(Math.abs(s.y)).toBeLessThan(1);
        }
      }
    }
  });

  const f1 = carClass('f1');
  const build = (layout: typeof ROYAL_PARK) => buildCircuit(layout, { cornerSpeed: lineCornerSpeed(f1), decel: lineDecel(f1) });

  it('puts the stage in front of a grandstand on the main straight, facing out over the track, at every circuit', () => {
    for (const layout of LAYOUTS) {
      const circuit = build(layout);
      const spot = ceremonySpot(circuit);
      // (+z of the stage: out over the track, toward its nearest point)
      const facing = { x: Math.sin(spot.yaw), y: Math.cos(spot.yaw) };
      const near = circuit.track.samples.reduce((a, p) => (Math.hypot(p.x - spot.x, p.y - spot.y) < Math.hypot(a.x - spot.x, a.y - spot.y) ? p : a));
      const to = { x: near.x - spot.x, y: near.y - spot.y };
      const len = Math.hypot(to.x, to.y);
      expect(len, layout.id).toBeGreaterThan(40);
      expect((facing.x * to.x + facing.y * to.y) / len, layout.id).toBeGreaterThan(0.6);
      // (and not across the track from the pits' garages: the pit buildings would stand in front of it)
      const across = { x: Math.cos(near.dir), y: Math.sin(near.dir) };
      const lat = (spot.x - near.x) * across.x + (spot.y - near.y) * across.y;
      expect(Math.sign(lat), layout.id).toBe(-circuit.pit.side);
    }
  });

  it('stands on the run-off across the main straight, just past the line, at an ordinary circuit', () => {
    const circuit = build(CRESCENT_PARK);
    const spot = podiumSpot(circuit);
    const at = circuit.track.samples[circuit.pit.podium[1].idx];
    expect(spot.raise).toBe(0);
    expect(Math.hypot(spot.x - at.x, spot.y - at.y)).toBeGreaterThan(60);
    expect(createPodiumDeck(circuit)).toBeUndefined();
  });

  it('hangs over the middle of the main straight at Royal Park, up on its deck', () => {
    const circuit = build(ROYAL_PARK);
    const spot = podiumSpot(circuit);
    const at = circuit.track.samples[circuit.pit.podium[1].idx];
    expect(spot.raise).toBe(ROYAL_PARK.podiumDeck);
    expect(Math.hypot(spot.x - at.x, spot.y - at.y)).toBeLessThan(1);
    // the deck: its top at the podium's height, reaching from the pit side out over the track
    const deck = createPodiumDeck(circuit)!;
    deck.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(deck);
    expect(box.max.y).toBeGreaterThan(spot.h + spot.raise);
  });
});
