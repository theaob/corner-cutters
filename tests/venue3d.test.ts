import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { circuitOf } from '../src/designer/layoutEdit';
import { garageSpots } from '../src/f1/circuitScene';
import { AISLES, spectatorsOf } from '../src/f1/crowd3d';
import { LAYOUTS } from '../src/f1/layouts';
import { STAND, standsOf } from '../src/f1/stands';
import { TEAMS } from '../src/f1/teams';
import { pitsGeometry, standGeometry } from '../src/f1/venue3d';

describe('the grandstands and the pits', () => {
  it('a stand keeps to its footprint and its height, its flagpoles above it', () => {
    const g = standGeometry(STAND.len, 0x3d7fc4);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    // (its front boards a little proud of its face)
    expect(min.x).toBeGreaterThan(-STAND.depth / 2 - 2);
    expect(max.x).toBeLessThan(STAND.depth / 2 + 1);
    expect(max.z - min.z).toBeCloseTo(STAND.len, 1);
    expect(max.y).toBeCloseTo(STAND.flags, 3);
    expect(min.y).toBe(0);
  });

  it('nobody stands in the aisles', () => {
    const stand = standsOf(circuitOf(LAYOUTS[0]))[0];
    for (const p of spectatorsOf(stand, 1)) for (const a of AISLES.at) expect(Math.abs(p.z - a * stand.len)).toBeGreaterThan(AISLES.wide / 2);
  });

  it("the pits wear the colours of the teams at the boxes, on every circuit", () => {
    for (const l of LAYOUTS) {
      const circuit = circuitOf(l);
      const spots = garageSpots(circuit);
      const teams = TEAMS.slice(3, 3 + spots.length);
      const g = pitsGeometry(circuit, spots, teams, false);
      const at = g.getAttribute('position');
      const col = g.getAttribute('color');
      for (let i = 0; i < at.count; i++) expect(Number.isFinite(at.getX(i) + at.getY(i) + at.getZ(i))).toBe(true);
      spots.forEach((s, k) => {
        const c = new THREE.Color(teams[k].body);
        let near = Infinity;
        for (let i = 0; i < at.count; i++) if (Math.abs(col.getX(i) - c.r) + Math.abs(col.getY(i) - c.g) + Math.abs(col.getZ(i) - c.b) < 1e-4) near = Math.min(near, Math.hypot(at.getX(i) - s.x, at.getZ(i) - s.y));
        expect(near).toBeLessThan(35);
      });
    }
  }, 60_000);
});
