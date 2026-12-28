import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { anyInView, awayFrom, Later, seenPast, TinyThings, tooSmall } from '../../src/game/house/farOff.ts';

test('too small to see: by size and distance, and it does not flicker at the edge', () => {
  const lens = Math.tan((70 * Math.PI) / 360);
  assert.equal(tooSmall(0.1, 3, lens), false);
  assert.equal(tooSmall(0.1, 60, lens), true);
  assert.equal(tooSmall(20, 300, lens), false, 'a building down the road');
  const edge = 0.1 / (lens * 2 * 0.0028);
  assert.equal(tooSmall(0.1, edge * 0.95, lens), false);
  assert.equal(tooSmall(0.1, edge * 0.95, lens, true), true, 'stays hidden until a bit nearer');
});

test('tiny things: hidden far off, back when you come near, and `visible` is left to the game', () => {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(70, 2, 0.1, 500);
  const cup = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1)), house = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 10));
  cup.position.set(0, 0, -100); house.position.set(5, 0, -100); cup.visible = false;
  scene.add(cup, house); scene.updateMatrixWorld();
  const t = new TinyThings();
  t.step(scene, cam);
  assert.equal(cup.layers.mask, 0); assert.equal(house.layers.mask, 1); assert.equal(cup.visible, false);
  cam.position.z = -97; t.step(scene, cam);
  assert.equal(cup.layers.mask, 1);
});

test('windows in view, and the distance from the house', () => {
  const cam = new THREE.PerspectiveCamera(70, 2, 0.1, 500); cam.updateMatrixWorld();
  const ahead = new THREE.Box3(new THREE.Vector3(-1, -1, -6), new THREE.Vector3(1, 1, -5)), behind = ahead.clone().translate(new THREE.Vector3(0, 0, 11));
  assert.equal(anyInView([behind], cam), false); assert.equal(anyInView([behind, ahead], cam), true);
  assert.equal(awayFrom({ x0: 0, x1: 10, z0: 0, z1: 10 }, 5, 5), 0); assert.equal(awayFrom({ x0: 0, x1: 10, z0: 0, z1: 10 }, 13, 14), 5);
});

test('a window is seen past the walls between, or through a doorway in them', () => {
  const window = { ax: 10, az: -1, bx: 10, bz: 1 };
  assert.equal(seenPast([], window, 0, 0), true);
  assert.equal(seenPast([{ ax: 5, az: -5, bx: 5, bz: 5 }], window, 0, 0), false);
  assert.equal(seenPast([{ ax: 5, az: -5, bx: 5, bz: -0.2 }, { ax: 5, az: 0.2, bx: 5, bz: 5 }], window, 0, 0), true, 'through the doorway');
  assert.equal(seenPast([{ ax: 12, az: -5, bx: 12, bz: 5 }], window, 0, 0), true, 'a wall behind it');
});

test('work for later: the nearest block first, a little each frame, and what is beside you at once', () => {
  const l = new Later(), did: string[] = []; let t = 0;
  for (const x of [300, 20, 100]) l.add([[x, 0], [x + 10, 0]], [1, 2].map((k) => () => { did.push(`${x}.${k}`); t += 5; }));
  assert.equal(l.left, 6);
  l.step(0, 0, 4, 50, () => t);
  assert.deepEqual(did, ['20.1', '20.2', ]);
  l.step(0, 0, 4, 50, () => t);
  assert.deepEqual(did.slice(2), ['100.1']);
  l.step(290, 0, 4, 50, () => t);
  assert.deepEqual(did.slice(3), ['300.1', '300.2']);
  while (l.left) l.step(0, 0, 4, 50, () => t);
  assert.equal(did.at(-1), '100.2');
});
