// The champagne ceremony in the race view: its stage on the circuit in front of
// the main grandstand (the circuit, its light and its crowd all as the race
// has them), the top three dressed in their team's colours, and the name
// plates under their steps, placed on the screen each frame.

import * as THREE from 'three';
import type { Circuit } from '../circuit';
import { createCeremony, ceremonySpot } from '../podium3d';
import { style } from './dom';

/** A driver at the ceremony: their team's colours, their number and name, and whether it's you. */
export interface Podium {
  body: string;
  trim: string;
  number?: number;
  name: string;
  you: boolean;
}

/** The ceremony for `circuit` (the wall naming `title`), in `scene`, seen by `camera`; its plates in `host`. */
export function createCeremonyView(circuit: Circuit, title: string, scene: THREE.Scene, camera: THREE.Camera) {
  const spot = ceremonySpot(circuit);
  const ceremony = createCeremony(title);
  // (the stage faces out over the track, the grandstand behind it)
  ceremony.group.position.set(spot.x, spot.h, spot.y);
  ceremony.group.rotation.y = spot.yaw;
  ceremony.group.visible = false;
  scene.add(ceremony.group);
  // the name plates under the cars' boards: the place in gold, the number and the name (YOU in gold)
  const plates = [0, 1, 2].map(() => {
    const plate = document.createElement('div');
    style(plate, {
      position: 'absolute', transform: 'translate(-50%, 0)', padding: '3px 8px', borderRadius: '6px', background: 'rgba(21,20,31,.85)',
      color: '#f4f4f8', fontSize: '11px', whiteSpace: 'nowrap', textAlign: 'center', zIndex: '2', pointerEvents: 'none', display: 'none',
    });
    return plate;
  });
  let count = 0;
  return {
    ceremony,
    plates,
    /** Show the stage (or take it away again). */
    show(on: boolean) {
      ceremony.group.visible = on;
    },
    /** Dress the top three (winner first). */
    setDrivers(top: Podium[], night = false) {
      count = top.length;
      ceremony.setDrivers(top.map((d) => ({ body: d.body, trim: d.trim, helmet: d.you ? '#f2c14e' : '#f4f4f8' })), night);
      const gold = (text: string) => `<span style="color:#f2c14e">${text}</span>`;
      top.forEach((d, k) => (plates[k].innerHTML = `${gold(`P${k + 1}`)} ${d.you ? gold(d.name) : d.name}`));
    },
    /** Put the camera on the set at `t` s (the ceremony's own shot). */
    aim(t: number, cam: THREE.PerspectiveCamera) {
      const v = ceremony.view(t, cam.aspect, cam.fov);
      ceremony.group.localToWorld(v.eye);
      ceremony.group.localToWorld(v.at);
      cam.up.set(0, 1, 0);
      cam.position.copy(v.eye);
      cam.lookAt(v.at);
      cam.updateMatrixWorld();
      return v.at;
    },
    /** The plates under the cars on a `width` × `height` screen (`shown`: else hidden; none out of the picture). */
    placePlates(shown: boolean, width: number, height: number) {
      plates.forEach((plate, k) => {
        const at = ceremony.group.localToWorld(ceremony.plate(k)).project(camera);
        // (not one out of the picture, as the camera holds on third)
        const show = shown && k < count && Math.abs(at.x) < 0.9 && Math.abs(at.y) < 0.9;
        plate.style.display = show ? 'block' : 'none';
        if (!show) return;
        plate.style.left = `${((at.x + 1) / 2) * width}px`;
        plate.style.top = `${((1 - at.y) / 2) * height}px`;
      });
    },
  };
}
