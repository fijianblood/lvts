// The gate over McFarlane Road where the real Suva map joins the hand-built Raiwai (raiwaiLink.ts): two posts and
// a sign board across the road, with the way in written on both faces. Built in a local frame (x across the road,
// z along it, y up) and put on the map by raiwaiGate().
import * as THREE from 'three';
import { canvasTexture } from '../house/textures.ts';
import { JOIN } from './raiwaiLink.ts';

export interface RaiwaiGate { group: THREE.Group; dispose(): void }

function boardTexture(): THREE.CanvasTexture {
  return canvasTexture(768, 192, (g, w, h) => {
    g.fillStyle = '#0f6b2a'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 22); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.roundRect(16, 16, w - 32, h - 32, 14); g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 74px system-ui, sans-serif'; g.fillText('🏠 RAIWAI', w / 2, h / 2 - 20);
    g.font = '700 38px system-ui, sans-serif'; g.fillStyle = '#ffe36a'; g.fillText('Noqublox · keep driving in', w / 2, h / 2 + 46);
  });
}

/** Posts 4.6 m either side of the road's middle, the board 5.6 m up. */
export function buildRaiwaiGate(): RaiwaiGate {
  const group = new THREE.Group();
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => { own.push(x); return x; };
  const steel = keep(new THREE.MeshLambertMaterial({ color: '#8d949b' }));
  const post = keep(new THREE.BoxGeometry(0.3, 6, 0.3));
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(post, steel);
    m.position.set(s * 4.6, 3, 0);
    group.add(m);
  }
  const bar = new THREE.Mesh(keep(new THREE.BoxGeometry(9.6, 0.3, 0.3)), steel);
  bar.position.set(0, 5.85, 0);
  group.add(bar);
  const tex = keep(boardTexture());
  const mat = keep(new THREE.MeshBasicMaterial({ map: tex }));
  const geo = keep(new THREE.PlaneGeometry(6.4, 1.6));
  // one board for drivers heading south-east (they see the face looking north-west) and one for the other way
  for (const rot of [0, Math.PI]) {
    const b = new THREE.Mesh(geo, mat);
    b.position.set(0, 5.0, rot === 0 ? 0.2 : -0.2);
    b.rotation.y = rot;
    group.add(b);
  }
  return { group, dispose() { for (const o of own) o.dispose(); } };
}

/** Put the gate on the map at the join, turned along the road. */
export function placeRaiwaiGate(gate: RaiwaiGate, x: number, z: number): void {
  gate.group.position.set(x, 0, z);
  gate.group.rotation.y = Math.atan2(JOIN.dir[0], JOIN.dir[1]);
}
