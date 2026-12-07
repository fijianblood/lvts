// One brick-style wheel, shared by the brick cars (vehicles.ts) and the buses (the Suva buses build
// on it too). Its own file so the bus code can use it without importing the vehicles back.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './models.ts';

/** One wheel: `steer` turns it, `spin` rolls (the buses in Drive Suva use it too). */
export function wheel(r: number, w: number, rim: string) {
  const steer = new THREE.Group();
  const spin = new THREE.Group();
  const tyreGeo = new THREE.CylinderGeometry(r, r, w, 28);
  tyreGeo.rotateZ(Math.PI / 2);
  const tyre = new THREE.Mesh<THREE.BufferGeometry>(tyreGeo, paint('#1b1d21', { finish: 'cloth' }));
  tyre.castShadow = true;
  const rimGeo = new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.02, 20);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(r * 0.2, r * 0.2, w + 0.06, 12);
  hubGeo.rotateZ(Math.PI / 2);
  // tread blocks round the tyre (so you can see the wheels turn), all one mesh with it
  const parts: THREE.BufferGeometry[] = [tyreGeo.index ? tyreGeo.toNonIndexed() : tyreGeo];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const b = new THREE.BoxGeometry(w * 0.9, 0.05, 0.08).toNonIndexed();
    b.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, Math.cos(a) * r, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -a), new THREE.Vector3(1, 1, 1)));
    parts.push(b);
  }
  tyre.geometry = mergeGeometries(parts);
  // the rim and its hub cap as one piece: two draw calls a wheel
  spin.add(tyre, new THREE.Mesh(mergeGeometries([rimGeo.toNonIndexed(), hubGeo.toNonIndexed()]), paint(rim, { finish: 'metal' })));
  steer.add(spin);
  return { steer, spin };
}
