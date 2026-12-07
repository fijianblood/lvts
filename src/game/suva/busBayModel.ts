// Monsta Autocare's bus bay in 3D: a steel canopy over a painted lane at the east side of the yard,
// with a paint gantry on rails that sweeps along a bus from nose to tail, spraying both sides.
// Built in the lot's frame (x = u, z = v, y up), like carWashModel.ts, and put on the map the same way.
import * as THREE from 'three';
import { canvasTexture } from '../house/textures.ts';
import { BUS_BAY } from './carWash.ts';
import { box, corrugatedTexture, lambert, noise, plane, repeating } from './carWashModel.ts';
import type { PaintStep } from './buses.ts';

const R = BUS_BAY.roof;
/** Where the gantry's spray arms hang, either side of the lane's middle: outside the widest bus (BAY_MAX, 2.6 m) and its mirrors, with a bus up to 0.8 m off the middle still clear. */
const ARM = 2.3;
/** Where the gantry waits when no job is running: the tail end, out of the way. */
const PARK = R.v1 - 1.1;

export interface BayJob {
  step: PaintStep;
  /** What colour is being sprayed now (#rrggbb). */
  colour: string;
  /** The bus's nose and its length, along the lane (v of the nose; the tail is nose + length). */
  nose: number;
  length: number;
  /** Half the bus's width: the spray reaches this far in from the arms. */
  halfW: number;
}

export interface BusBayModel {
  group: THREE.Group;
  /** The lane glows green while a bus is stopped properly on the mark. */
  setReady(ready: boolean, time: number): void;
  /** One frame; `job` is null when nothing is being painted. */
  update(dt: number, job: BayJob | null): void;
  /** Where the gantry is (v), for the tests. */
  readonly gantryV: number;
  reset(): void;
  dispose(): void;
}

function laneTexture(): THREE.CanvasTexture {
  const w = 256, h = Math.round((256 * (R.v1 - R.v0)) / (R.u1 - R.u0));
  const mark = ((BUS_BAY.v - R.v0) / (R.v1 - R.v0)) * h;
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#b4b2ab'; g.fillRect(0, 0, w, h);
    const r = noise(21);
    for (let i = 0; i < 1100; i++) { const v = 150 + Math.floor(r() * 60); g.fillStyle = `rgba(${v},${v},${v - 6},0.5)`; g.fillRect(r() * w, r() * h, 2, 2); }
    for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(60,64,70,${0.1 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * w, r() * h, 12 + r() * 30, 8 + r() * 18, r() * 3, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#f5d53a'; g.lineWidth = 7; g.strokeRect(9, 9, w - 18, h - 18);
    g.lineWidth = 5; g.setLineDash([26, 22]); g.beginPath(); g.moveTo(w / 2, 24); g.lineTo(w / 2, h - 24); g.stroke(); g.setLineDash([]);
    // the line the middle of the bus goes over, and arrows toward the shed (the top of the picture)
    g.lineWidth = 9; g.beginPath(); g.moveTo(18, mark); g.lineTo(w - 18, mark); g.stroke();
    g.fillStyle = '#f5d53a';
    for (const y of [mark - 110, mark - 190, mark + 110]) { g.beginPath(); g.moveTo(w / 2, y - 30); g.lineTo(w / 2 + 40, y + 14); g.lineTo(w / 2 - 40, y + 14); g.closePath(); g.fill(); }
    g.font = '800 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#3a3d42'; g.fillText('MIDDLE OF BUS', w / 2, mark + 30);
  });
}

function signTexture(): THREE.CanvasTexture {
  return canvasTexture(640, 160, (g, w, h) => {
    g.fillStyle = '#1b6e3a'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 18); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); g.roundRect(14, 14, w - 28, h - 28, 12); g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 62px system-ui, sans-serif'; g.fillText('🚌 BUS BAY', w / 2, h / 2 - 16);
    g.font = '700 34px system-ui, sans-serif'; g.fillStyle = '#ffe36a'; g.fillText('PAINT & CUSTOMISE', w / 2, h / 2 + 40);
  });
}

function dotTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

const POOL = 260;
const Kind = { Dead: 0, Paint: 1, Dust: 2, Spark: 3 } as const;
type Kind = (typeof Kind)[keyof typeof Kind];

export function buildBusBay(): BusBayModel {
  const group = new THREE.Group();
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T): T => { own.push(x); return x; };
  const cu = (R.u0 + R.u1) / 2, cv = (R.v0 + R.v1) / 2, lw = R.u1 - R.u0, ld = R.v1 - R.v0;

  // the lane
  group.add(plane(lw, ld, keep(new THREE.MeshLambertMaterial({ map: keep(laneTexture()) })), cu, 0.05, cv));
  const glow = keep(new THREE.MeshBasicMaterial({ color: '#34d36a', transparent: true, opacity: 0, depthWrite: false }));
  group.add(plane(lw, ld, glow, cu, 0.07, cv));

  // the canopy
  const steel = keep(lambert('#9aa1a8')), dark = keep(lambert('#5d636b'));
  for (const u of BUS_BAY.postU) for (const v of BUS_BAY.postV) box(group, 0.26, R.h, 0.26, steel, u, R.h / 2, v);
  for (const u of BUS_BAY.postU) box(group, 0.2, 0.28, ld, dark, u, R.h - 0.14, cv);              // the long beams
  for (const v of BUS_BAY.postV) box(group, lw, 0.22, 0.2, dark, cu, R.h - 0.11, v);              // the cross beams
  const roofTex = keep(repeating(corrugatedTexture('#bfcbd8', '#a5b4c4'), lw, ld, 2));
  const roof = box(group, lw + 0.5, 0.1, ld + 0.4, keep(new THREE.MeshLambertMaterial({ map: roofTex })), cu, R.h + 0.04, cv);
  roof.rotation.z = 0.045;
  box(group, 0.12, 0.34, ld + 0.4, keep(lambert('#1b86e0')), R.u0 - 0.25, R.h + 0.02, cv);        // a blue edge like the shed's
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), keep(new THREE.MeshBasicMaterial({ map: keep(signTexture()), side: THREE.DoubleSide })));
  sign.position.set(cu, R.h - 1.05, R.v1 + 0.2);
  group.add(sign);
  // the rails the gantry runs on
  for (const u of [cu - ARM - 0.15, cu + ARM + 0.15]) box(group, 0.1, 0.1, ld - 1.2, dark, u, R.h - 0.33, cv);

  // the gantry: a cross beam under the roof and a spray arm down each side
  const gantry = new THREE.Group();
  box(gantry, ARM * 2 + 0.6, 0.2, 0.3, steel, cu, R.h - 0.55, 0);
  for (const s of [-1, 1]) {
    box(gantry, 0.12, 3.0, 0.12, dark, cu + s * ARM, R.h - 0.55 - 1.5, 0);
    for (const y of [1.0, 1.9, 2.8]) box(gantry, 0.2, 0.16, 0.2, keep(lambert('#e8412c')), cu + s * (ARM - 0.12), y, 0);
  }
  gantry.position.z = PARK;
  group.add(gantry);

  // the spray
  const dot = keep(dotTexture());
  const pos = new Float32Array(POOL * 3), col = new Float32Array(POOL * 3), vel = new Float32Array(POOL * 3);
  const life = new Float32Array(POOL), maxLife = new Float32Array(POOL), kind = new Uint8Array(POOL), tint = new Float32Array(POOL * 3);
  for (let i = 0; i < POOL; i++) pos[i * 3 + 1] = -100;
  const geo = keep(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, keep(new THREE.PointsMaterial({ size: 0.42, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true })));
  pts.frustumCulled = false;
  group.add(pts);
  const carry = { paint: 0, dust: 0, spark: 0 };
  const colour = new THREE.Color();
  const spawn = (k: Kind, x: number, y: number, z: number, vx: number, vy: number, vz: number, l: number, r: number, g: number, b: number) => {
    for (let i = 0; i < POOL; i++) {
      if (kind[i] !== Kind.Dead) continue;
      kind[i] = k; life[i] = maxLife[i] = l;
      pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); tint.set([r, g, b], i * 3);
      return;
    }
  };
  const emit = (key: keyof typeof carry, perSec: number, dt: number) => { carry[key] += perSec * dt; const n = Math.floor(carry[key]); carry[key] -= n; return n; };

  let gv = PARK;

  return {
    group,
    get gantryV() { return gv; },
    setReady(on, time) { glow.opacity = on ? 0.2 + 0.1 * Math.sin(time * 5) : 0; },
    update(dt, job) {
      // where the gantry should be: with the gun while it works, at the tail when it has finished, parked otherwise
      let target = PARK;
      let spraying = false;
      if (job) {
        const s = job.step;
        if (s.gun !== null) target = job.nose - 0.35 + s.gun * (job.length + 0.7);
        else target = s.phaseIndex >= 4 ? job.nose + job.length + 0.35 : PARK;
        spraying = s.gun !== null;
      }
      const maxMove = 16 * dt;
      gv += Math.max(-maxMove, Math.min(maxMove, target - gv));
      gantry.position.z = gv;

      // spray and dust only while the gantry is where the gun says it is
      const aligned = !!job && job.step.gun !== null && Math.abs(gv - target) < 0.6;
      if (job && spraying && aligned) {
        const s = job.step;
        if (s.paint) {
          colour.set(job.colour);
          for (let n = emit('paint', 170, dt); n > 0; n--) {
            const side = Math.random() < 0.5 ? -1 : 1, T = 0.13 + Math.random() * 0.03;
            spawn(Kind.Paint, cu + side * (ARM - 0.12), 0.9 + Math.random() * 2.2, gv + (Math.random() - 0.5) * 0.3, -side * ((ARM - 0.12 - job.halfW) / T), (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8, T, colour.r, colour.g, colour.b);
          }
        } else {
          for (let n = emit('dust', 80, dt); n > 0; n--) {
            const side = Math.random() < 0.5 ? -1 : 1;
            spawn(Kind.Dust, cu + side * (job.halfW - 0.05), 0.8 + Math.random() * 2.3, gv + (Math.random() - 0.5) * 0.5, side * 0.5, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5, 0.6, 0.62, 0.58, 0.5);
          }
        }
      }
      if (job && job.step.phase.id === 'clear' && !job.step.done) {
        for (let n = emit('spark', 40 * (0.3 + job.step.shine), dt); n > 0; n--) {
          const side = Math.random() < 0.5 ? -1 : 1;
          spawn(Kind.Spark, cu + side * (job.halfW + 0.07), 0.7 + Math.random() * 2.3, job.nose + Math.random() * job.length, 0, 0.2, 0, 0.45, 1, 0.97, 0.75);
        }
      }
      // move and fade (additive: black is nothing)
      for (let i = 0; i < POOL; i++) {
        if (kind[i] === Kind.Dead) continue;
        life[i] -= dt;
        const j = i * 3;
        if (life[i] <= 0) { kind[i] = Kind.Dead; pos[j + 1] = -100; col[j] = col[j + 1] = col[j + 2] = 0; continue; }
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        const a = Math.min(1, (life[i] / maxLife[i]) * 1.8);
        const f = kind[i] === Kind.Spark ? a * (0.6 + 0.4 * Math.sin(life[i] * 60)) : a;
        col[j] = tint[j] * f; col[j + 1] = tint[j + 1] * f; col[j + 2] = tint[j + 2] * f;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    reset() {
      kind.fill(Kind.Dead);
      for (let i = 0; i < POOL; i++) pos[i * 3 + 1] = -100;
      col.fill(0);
      gv = PARK; gantry.position.z = PARK;
    },
    dispose() {
      for (const o of own) o.dispose();
      group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) m.geometry.dispose(); });
    },
  };
}
