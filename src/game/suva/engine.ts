// Drive around Suva: the three.js scene, the brick car and the buses, the camera, the keys,
// and Monsta Autocare's car wash and bus bay. The map itself is world.ts; the numbers about
// how a car moves are the same ones the Raiwai game uses (vehicles.ts).
import * as THREE from 'three';
import { carModel, DIMS, nextSpeed, steerFor, drive, bumpers, type VehicleDims, type VehicleModel } from '../house/vehicles.ts';
import type { SuvaData } from './data.ts';
import { SuvaWorld, type Beacon } from './world.ts';
import { buildCarWash, tintable, type CarWashModel } from './carWashModel.ts';
import { buildBusBay, type BayJob, type BusBayModel } from './busBayModel.ts';
import { busModel, type BusModel } from './busModel.ts';
import { BUS_DIMS, PaintRun, RIDES, busBayFor, busBumpers, cleanPaint, paintFor, rideById, saveDecoratedBus, type BodyKind, type BusPaint, type Ride } from './buses.ts';
import {
  BAYS, BAY_V, BUS_BAY, LOT, WashRun, approachCorners, bayFor, dirtier, inLot, lotCorners, lotPush, lotToWorld, serviceById, worldToLot, yawFromLot, yawInLot,
  type Lot, type ServiceId,
} from './carWash.ts';
import { toXZ, toLatLon } from './geo.ts';
import { SPOTS, spotById, type Spot } from './spots.ts';
import { POI_EMOJI, POI_LABEL, ROAD_CLASSES, SERVICE, TRACK, type PoiKind } from './format.ts';
import { disposeLabels, LABEL_STYLE } from './look.ts';
import { joinXZ, portalHit, suvaArrival, type Side } from './raiwaiLink.ts';
import { buildRaiwaiGate, placeRaiwaiGate, type RaiwaiGate } from './raiwaiGateModel.ts';

export interface Hud {
  /** The road you're on, by the name OpenStreetMap has for it (null where it has none). */
  street: string | null;
  roadClass: string | null;
  suburb: string | null;
  kmh: number;
  lat: number;
  lon: number;
  x: number;
  z: number;
  yaw: number;
  nearby: { name: string; emoji: string; label: string; d: number; kind: PoiKind }[];
  /** The nearest place to stay. */
  stay: { name: string; d: number; type?: string; stars?: number } | null;
  dirt: number;
  washes: number;
  loading: boolean;
}

export type WashUi =
  | { mode: 'ready' }
  | { mode: 'menu' }
  | { mode: 'run'; service: string; emoji: string; label: string; progress: number }
  | { mode: 'done'; service: string };

/** What the bus bay is saying: a hint while you line up, the paint menu, the job's progress, and "done". */
export type PaintUi =
  | { mode: 'near'; hint: string }
  | { mode: 'ready' }
  | { mode: 'menu' }
  | { mode: 'run'; label: string; progress: number }
  | { mode: 'done' };

export interface SuvaCallbacks {
  onHud?(h: Hud): void;
  onWash?(w: WashUi | null): void;
  onPaint?(p: PaintUi | null): void;
  /** The vehicle you are driving changed: a ride's id from buses.ts, and the body shape if it is a bus. */
  onRide?(id: string, kind: BodyKind | null): void;
  onToast?(text: string): void;
  onView?(v: 'chase' | 'high'): void;
  /** You drove into the gate where Raiwai joins this road: the page swaps to the hand-built Raiwai (raiwaiLink.ts), keeping your speed, in the gate you went in by. */
  onRaiwai?(info: { side: Side; ride: string; speed: number }): void;
}

export interface SuvaOptions {
  touch: boolean;
  /** Start at this spot (spots.ts id) instead of McFarlane Road. */
  spot?: string;
  /** Start in this vehicle (a ride's id from buses.ts) instead of the brick car. */
  ride?: string;
  /** Start just outside Raiwai's gate (you drove out of the hand-built Raiwai by it), still going at this speed (m/s). */
  arrive?: { side: Side; speed: number };
}

const CAR = DIMS.car;
const FAST = { ...CAR, maxSpeed: 22, accel: 7.5 };
const BOOST = 1.75;
const keyOf = (e: KeyboardEvent) => e.code;
const typing = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('input, textarea, select');
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class SuvaEngine {
  readonly data: SuvaData;
  readonly world: SuvaWorld;
  readonly lot: Lot;
  readonly spots: { spot: Spot; x: number; z: number }[] = [];
  private spotBeacons: Beacon[] = [];
  private cb: SuvaCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.5, 2600);
  private car: VehicleModel;
  private tint: ReturnType<typeof tintable>;
  private wash: CarWashModel;
  private busBay: BusBayModel;
  private touchMode: boolean;
  /** What you are driving, and (for a bus) its model. One model per body shape, repainted when you change bus. */
  private ride: Ride = RIDES[0];
  private bus: BusModel | null = null;
  private buses = new Map<BodyKind, BusModel>();
  /** The paint each bus has now (a visitor's changes are kept while the page is open). */
  private paints = new Map<string, BusPaint>();
  private braking = false;
  private container: HTMLElement;
  private ro: ResizeObserver;
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;
  private running = true;

  // the car
  x = 0;
  z = 0;
  yaw = 0;
  speed = 0;
  private steerIn = 0;
  private steer = 0;
  private roll = 0;
  dirt = 0.5;
  private shine = 0;
  washes = 0;
  private metres = 0;

  // input
  private keys = new Set<string>();
  private touch = { throttle: 0, steer: 0, boost: false };
  private view: 'chase' | 'high' = 'chase';

  // the wash
  private run: WashRun | null = null;
  private menu = false;
  private snap: { t: number; x: number; z: number; yaw: number; tx: number; tz: number; tyaw: number } | null = null;
  private doneUntil = 0;
  private lastWashUi = '';

  // the bus bay
  private paintRun: PaintRun | null = null;
  private paintJob: { next: BusPaint; prev: BusPaint; dirt0: number } | null = null;
  private paintMenu = false;
  private paintDoneUntil = 0;
  private lastPaintUi = '';
  private bayJob: BayJob | null = null;
  /** Paint jobs done this visit. */
  paintJobs = 0;

  private hudAt = 0;
  private streamAt = -1;
  private loading = true;
  private lastLoading = true;

  // the gate where the hand-built Raiwai joins McFarlane Road (raiwaiLink.ts)
  private raiwaiGate: RaiwaiGate;
  private gateBeacon: Beacon;
  /** Set once you have been sent through, so a frame or two more can't send you twice. */
  private handedOff = false;

  constructor(container: HTMLElement, data: SuvaData, cb: SuvaCallbacks, opts: SuvaOptions) {
    this.container = container;
    this.data = data;
    this.cb = cb;
    this.touchMode = opts.touch;

    this.renderer = new THREE.WebGLRenderer({ antialias: !opts.touch, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.touch ? 1.25 : 1.5));
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;outline:none';

    this.scene.background = new THREE.Color('#9fd6f6');
    this.scene.fog = new THREE.Fog('#c4e4f6', 260, 1250);
    this.scene.add(new THREE.HemisphereLight('#e8f4ff', '#c9d6a6', 1.25));
    const sun = new THREE.DirectionalLight('#fff3dc', 1.55);
    sun.position.set(-120, 220, 90);
    this.scene.add(sun);

    this.world = new SuvaWorld(data);
    this.scene.add(this.world.root);

    // Monsta Autocare: its spot says where; the lot faces its yard at Sardar Complex
    const monsta = spotById('monsta-autocare')!;
    const [lx, lz] = toXZ(data.index.origin, monsta.lat, monsta.lon);
    this.lot = { x: lx, z: lz, heading: monsta.facing ?? Math.PI / 2 };
    this.world.exclude.push(lotCorners(this.lot, 2).flat(), approachCorners(this.lot).flat());
    this.wash = buildCarWash();
    this.wash.group.position.set(this.lot.x, 0, this.lot.z);
    this.wash.group.rotation.y = -this.lot.heading;
    this.scene.add(this.wash.group);
    this.busBay = buildBusBay();
    this.busBay.group.position.copy(this.wash.group.position);
    this.busBay.group.rotation.y = this.wash.group.rotation.y;
    this.scene.add(this.busBay.group);

    // the brick car
    this.car = carModel('#2f5fd0');
    this.tint = tintable(this.car);
    this.tint.apply(this.dirt, 0);
    this.scene.add(this.car.group);
    if (opts.ride && opts.ride !== this.ride.id) this.setRide(opts.ride);

    // the hand-picked spots, with a pink beam you can see from far off
    for (const spot of SPOTS) {
      const [x, z] = toXZ(data.index.origin, spot.lat, spot.lon);
      this.spots.push({ spot, x, z });
      this.spotBeacons.push(this.world.beacon(this.scene, x, z, spot.name, spot.emoji, 'spot', spot.approx ? 'about here' : 'photos and videos', LABEL_STYLE.spot.bg));
    }

    // the way into Raiwai: a gate over McFarlane Road with a green beam
    const [jx, jz] = joinXZ(data.index.origin);
    this.raiwaiGate = buildRaiwaiGate();
    placeRaiwaiGate(this.raiwaiGate, jx, jz);
    this.scene.add(this.raiwaiGate.group);
    this.gateBeacon = this.world.beacon(this.scene, jx, jz, 'Raiwai', '🏠', 'home', 'Noqublox · drive in', LABEL_STYLE.home.bg);

    this.bindInput();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();

    const start = data.index.start;
    if (opts.arrive) {
      // you drove out of Raiwai: out of its gate, still going the way you were (and still going at the speed you were)
      const a = suvaArrival(data.index.origin, opts.arrive.side);
      this.place(a.x, a.z, a.yaw);
      this.speed = clamp(opts.arrive.speed, 0, 14);
    } else if (opts.spot && spotById(opts.spot)) this.goToSpot(opts.spot);
    else this.place(start.x, start.z, start.yaw);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ── placing the car ─────────────────────────────────────────────────────
  place(x: number, z: number, yaw: number) {
    this.x = x; this.z = z; this.yaw = yaw; this.speed = 0; this.steer = 0; this.steerIn = 0;
    this.cancelWash(true);
    this.cancelPaint(true);
    this.world.stream(x, z);
    this.loading = true;
    this.streamAt = -1;
    this.syncCar(0);
    this.snapCamera();
  }

  /** Go to one of the spots: the car washes' own entrance for Monsta Autocare, the road beside the pin for the rest. */
  goToSpot(id: string) {
    const s = this.spots.find((p) => p.spot.id === id);
    if (!s) return;
    if (s.spot.action === 'carwash') {
      // a bus waits just outside the yard in line with the bus bay; a car is in the yard in line with the free bay, nose to the shed
      const [x, z] = this.bus ? lotToWorld(this.lot, BUS_BAY.u, LOT.v1 + 3.5) : lotToWorld(this.lot, BAYS[1].u, 14);
      this.place(x, z, yawFromLot(this.lot, 0));
      return;
    }
    const hit = this.data.roadAt(s.x, s.z, 80);
    this.place(s.x, s.z + 12, hit ? this.yaw : 0);
  }

  /** Go to a point of the map (the map's "drive here"): onto the nearest road if there is one in the tiles that are loaded, facing along it. */
  goTo(x: number, z: number) {
    this.place(x, z, this.yaw);
    // when the tiles arrive, nudge onto the road (see frame)
    this.pendingSnap = true;
  }
  private pendingSnap = false;

  private snapToRoad() {
    const hit = this.data.roadAt(this.x, this.z, 60);
    if (!hit) return;
    const p = hit.road.p;
    let best = Infinity, bx = this.x, bz = this.z, ax = 0, az = -1;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l2 = dx * dx + dz * dz || 1;
      const t = clamp(((this.x - p[k]) * dx + (this.z - p[k + 1]) * dz) / l2, 0, 1);
      const cx = p[k] + dx * t, cz = p[k + 1] + dz * t, d = Math.hypot(this.x - cx, this.z - cz);
      if (d < best) { best = d; bx = cx; bz = cz; const l = Math.sqrt(l2); ax = dx / l; az = dz / l; }
    }
    this.x = bx; this.z = bz;
    this.yaw = Math.atan2(-ax, -az);
    this.syncCar(0);
    this.snapCamera();
  }

  reset() {
    const s = this.data.index.start;
    this.place(s.x, s.z, s.yaw);
  }

  // ── input ───────────────────────────────────────────────────────────────
  private onKeyDown = (e: KeyboardEvent) => {
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = keyOf(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
    if (e.repeat) { return; }
    this.keys.add(k);
    if (k === 'KeyE' || k === 'Enter') this.interact();
    else if (k === 'KeyV') this.setView(this.view === 'chase' ? 'high' : 'chase');
    else if (k === 'KeyR') this.reset();
    else if (k === 'KeyB') this.cycleRide();
    else if (k === 'Escape') { if (this.menu) this.closeMenu(); else if (this.paintMenu) this.closePaint(); else if (this.run) this.cancelWash(); else if (this.paintRun) this.cancelPaint(); }
    else if (this.menu && /^Digit[1-4]$/.test(k)) this.startWash(['wash', 'polish', 'interior', 'engine'][Number(k.slice(5)) - 1] as ServiceId);
  };
  private onKeyUp = (e: KeyboardEvent) => { this.keys.delete(keyOf(e)); };
  private onBlur = () => { this.keys.clear(); };
  private bindInput() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  /** Touch sticks and buttons: throttle and steer -1 to 1. */
  setTouch(throttle: number, steer: number, boost = false) { this.touch = { throttle, steer, boost }; }
  setView(v: 'chase' | 'high') { this.view = v; this.cb.onView?.(v); }
  get viewMode() { return this.view; }
  /** The page is hidden or the map is covering the view: stop drawing. */
  setRunning(on: boolean) { this.running = on; if (on) this.last = performance.now(); }

  // ── the car wash ────────────────────────────────────────────────────────
  private bay() {
    if (this.bus || !inLot(this.lot, this.x, this.z, 4)) return null;
    return bayFor(this.lot, this.x, this.z, this.yaw, this.speed);
  }

  /** E / the wash button: choose a job when you're stopped in the free bay (car) or on the mark in the bus bay (bus); stop a job that's running. */
  interact() {
    if (this.run) { this.cancelWash(); return; }
    if (this.paintRun) { this.cancelPaint(); return; }
    if (this.menu) { this.closeMenu(); return; }
    if (this.paintMenu) { this.closePaint(); return; }
    if (this.bus) {
      const pb = this.busBayState();
      if (pb?.ready) { this.paintMenu = true; this.emitPaint(); }
      else if (pb?.hint) this.cb.onToast?.(pb.hint);
      else if (inLot(this.lot, this.x, this.z, 3)) this.cb.onToast?.('Drive the bus in under the steel canopy with the BUS BAY sign, nose toward the shed.');
      return;
    }
    const b = this.bay();
    if (b?.ready) { this.menu = true; this.emitWash(); }
    else if (b) this.cb.onToast?.('Roll in a little more: nose to the back wall, in the middle of the bay, then stop.');
    else if (inLot(this.lot, this.x, this.z, 3)) this.cb.onToast?.('Drive into the free bay in the middle (the one with the yellow lines). Buses use the bus bay: press B to change vehicle.');
  }
  closeMenu() { this.menu = false; this.emitWash(); }

  startWash(id: ServiceId) {
    const b = this.bay();
    if (!b?.ready || this.run) return;
    this.menu = false;
    const [tx, tz] = lotToWorld(this.lot, b.bay.u, BAY_V);
    this.snap = { t: 0, x: this.x, z: this.z, yaw: this.yaw, tx, tz, tyaw: yawFromLot(this.lot, 0) };
    this.speed = 0;
    this.run = new WashRun(serviceById(id), this.dirt, this.shine);
    this.wash.fx.reset();
    this.emitWash();
  }

  cancelWash(silent = false) {
    this.menu = false;
    if (this.run && !silent) this.cb.onToast?.('Wash stopped.');
    this.run = null;
    this.snap = null;
    this.wash.fx.update(0, { dirt: 0, foam: 0, spray: 0, shine: 0, steam: 0, vac: 0 }, null, 0);
    this.wash.fx.reset();
    this.applyDirt(this.dirt, this.shine);
    this.emitWash();
  }

  private washUi(): WashUi | null {
    if (this.run) {
      const s = this.run.state;
      return { mode: 'run', service: this.run.service.name, emoji: this.run.service.emoji, label: s.phase.label, progress: s.progress };
    }
    if (this.menu) return { mode: 'menu' };
    if (this.time < this.doneUntil) return { mode: 'done', service: this.lastService };
    const b = this.bay();
    return b?.ready ? { mode: 'ready' } : null;
  }
  private lastService = '';
  private emitWash() {
    const w = this.washUi();
    const key = w ? `${w.mode}|${w.mode === 'run' ? `${w.label}|${Math.round(w.progress * 50)}` : ''}` : '';
    if (key === this.lastWashUi) return;
    this.lastWashUi = key;
    this.cb.onWash?.(w);
  }

  /** Roll the vehicle into the exact middle of its bay before a job starts. */
  private stepSnap(dt: number) {
    if (!this.snap) return;
    const s = this.snap;
    s.t = Math.min(1, s.t + dt / 0.9);
    const k = s.t * s.t * (3 - 2 * s.t);
    this.x = s.x + (s.tx - s.x) * k;
    this.z = s.z + (s.tz - s.z) * k;
    let dy = s.tyaw - s.yaw;
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    this.yaw = s.yaw + dy * k;
    if (s.t >= 1) this.snap = null;
  }

  private stepWash(dt: number) {
    const run = this.run;
    if (!run) return;
    this.stepSnap(dt);
    const st = run.step(dt);
    this.applyDirt(st.fx.dirt, st.fx.shine);
    const pose = { u: 0, v: 0, yaw: 0 };
    [pose.u, pose.v] = worldToLot(this.lot, this.x, this.z);
    pose.yaw = yawInLot(this.lot, this.yaw);
    const finishing = st.phase.id === 'polish' || st.phase.id === 'buff' || st.phase.id === 'fresh' || st.phase.id === 'dry';
    this.wash.fx.update(dt, st.fx, pose, finishing ? st.fx.shine * 0.8 : 0);
    if (st.done) {
      this.dirt = st.fx.dirt;
      this.shine = st.fx.shine;
      this.washes++;
      this.lastService = run.service.name;
      this.doneUntil = this.time + 3.2;
      this.run = null;
      this.snap = null;
      this.wash.fx.reset();
      this.cb.onToast?.(`${run.service.emoji} ${run.service.name}: done! Drive out when you’re ready.`);
    }
    this.emitWash();
  }

  // ── the vehicles ────────────────────────────────────────────────────────
  get rideId() { return this.ride.id; }
  /** The body shape of the bus you are driving, or null in the car. */
  get busKind(): BodyKind | null { return this.bus?.kind ?? null; }
  /** The paint on the bus you are driving now (a copy), or null in the car. */
  currentPaint(): BusPaint | null { return this.bus ? { ...this.bus.paint } : null; }

  private paintOf(r: Ride): BusPaint {
    let p = this.paints.get(r.id);
    if (!p) { p = paintFor(r.livery ?? 'nasese'); this.paints.set(r.id, p); }
    return p;
  }

  /** The vehicle on the road: the brick car or the bus. */
  private active(): VehicleModel { return this.bus ?? this.car; }

  /** The handling numbers of what you are driving; Shift speeds it up. */
  private dims(boost = false): VehicleDims {
    const b: VehicleDims = this.bus ? BUS_DIMS[this.bus.kind] : FAST;
    return boost ? { ...b, maxSpeed: b.maxSpeed * (this.bus ? 1.4 : BOOST), accel: b.accel * 1.4 } : b;
  }

  /** Dirt and shine on whatever you are driving. */
  private applyDirt(dirt: number, shine: number) {
    if (this.bus) this.bus.setDirt(dirt, shine);
    else this.tint.apply(dirt, shine);
  }

  /** Switch vehicle, where you are: the brick car or one of the buses (rides in buses.ts). */
  setRide(id: string) {
    const r = rideById(id);
    if (!r || r.id === this.ride.id) return;
    this.cancelWash(true);
    this.cancelPaint(true);
    this.car.group.visible = r.kind === 'car';
    if (this.bus) this.bus.group.visible = false;
    this.ride = r;
    if (r.kind === 'car') this.bus = null;
    else {
      const want = this.paintOf(r);
      let m = this.buses.get(r.kind);
      if (!m) {
        m = busModel(r.kind, want, { wide: this.touchMode ? 1280 : 2048 });
        this.scene.add(m.group);
        this.buses.set(r.kind, m);
      } else if (JSON.stringify(m.paint) !== JSON.stringify(want)) m.setPaint(want);
      m.group.visible = true;
      this.bus = m;
    }
    this.speed = 0; this.steer = 0; this.steerIn = 0;
    // a bus is too long for the car bays and the shed: from inside the lot it starts again at the bus bay's entrance
    if (this.bus && inLot(this.lot, this.x, this.z, 2)) {
      [this.x, this.z] = lotToWorld(this.lot, BUS_BAY.u, LOT.v1 + 3.5);
      this.yaw = yawFromLot(this.lot, 0);
      this.cb.onToast?.('The bus is waiting at the entrance to the bus bay.');
    }
    this.applyDirt(this.dirt, this.shine);
    this.syncCar(0);
    this.snapCamera();
    this.cb.onRide?.(r.id, this.bus?.kind ?? null);
    this.emitWash();
    this.emitPaint();
  }

  /** B: the next vehicle in the list. */
  cycleRide() {
    const i = RIDES.findIndex((r) => r.id === this.ride.id);
    this.setRide(RIDES[(i + 1) % RIDES.length].id);
  }

  // ── the bus bay ─────────────────────────────────────────────────────────
  private busBayState() {
    if (!this.bus || !inLot(this.lot, this.x, this.z, 6)) return null;
    return busBayFor(this.lot, this.x, this.z, this.yaw, this.speed, this.dims());
  }

  closePaint() { this.paintMenu = false; this.emitPaint(); }

  /** Start a paint job on the bus in the bay: a scheme's paint, or the visitor's own (anything odd is cleaned up first). */
  startPaint(next: Partial<BusPaint>) {
    const bus = this.bus, b = this.busBayState();
    if (!bus || !b?.ready || this.paintRun || this.run) return;
    const paint = cleanPaint(next, bus.paint);
    this.paintMenu = false;
    const [tx, tz] = lotToWorld(this.lot, BUS_BAY.u, BUS_BAY.v);
    this.snap = { t: 0, x: this.x, z: this.z, yaw: this.yaw, tx, tz, tyaw: yawFromLot(this.lot, 0) };
    this.speed = 0;
    this.paintJob = { next: paint, prev: { ...bus.paint }, dirt0: this.dirt };
    this.paintRun = new PaintRun();
    bus.startRepaint(paint);
    this.busBay.reset();
    this.emitPaint();
  }

  /** Stop a paint job: the bus goes back to the paint it had. */
  cancelPaint(silent = false) {
    const had = this.paintRun && this.paintJob && this.bus;
    if (had) {
      this.bus!.setPaint(this.paintJob!.prev);
      this.bus!.setDirt(this.dirt, this.shine);
      if (!silent) this.cb.onToast?.('Paint job stopped: the bus keeps its old paint.');
    }
    if (this.paintRun) this.snap = null;   // the roll into the bay belongs to the job
    this.paintMenu = false;
    this.paintRun = null;
    this.paintJob = null;
    this.bayJob = null;
    this.busBay.reset();
    this.emitPaint();
  }

  private paintUi(): PaintUi | null {
    if (this.paintRun) {
      const s = this.paintRun.state;
      return { mode: 'run', label: s.phase.label, progress: s.progress };
    }
    if (this.paintMenu) return { mode: 'menu' };
    if (this.time < this.paintDoneUntil) return { mode: 'done' };
    const b = this.busBayState();
    if (!b) return null;
    return b.ready ? { mode: 'ready' } : { mode: 'near', hint: b.hint ?? '' };
  }
  private emitPaint() {
    const p = this.paintUi();
    const key = p ? `${p.mode}|${p.mode === 'run' ? `${p.label}|${Math.round(p.progress * 50)}` : p.mode === 'near' ? p.hint : ''}` : '';
    if (key === this.lastPaintUi) return;
    this.lastPaintUi = key;
    this.cb.onPaint?.(p);
  }

  private stepPaint(dt: number) {
    const run = this.paintRun, job = this.paintJob, bus = this.bus;
    if (!run || !job || !bus) return;
    this.stepSnap(dt);
    const st = run.step(dt);
    bus.repaintTo(st.flat, st.art);
    const dirt = job.dirt0 * (1 - st.flat);
    bus.setDirt(dirt, st.shine);
    const d = BUS_DIMS[bus.kind];
    this.bayJob = { step: st, colour: st.phase.id === 'art' ? job.next.accent : job.next.body, nose: BUS_BAY.v - d.halfL, length: d.length, halfW: d.halfW };
    if (st.done) {
      bus.finishRepaint();
      this.paints.set(this.ride.id, job.next);
      saveDecoratedBus(job.next);
      this.dirt = 0.02;
      this.shine = 1;
      bus.setDirt(this.dirt, this.shine);
      this.paintJobs++;
      this.paintDoneUntil = this.time + 3.4;
      this.paintRun = null;
      this.paintJob = null;
      this.bayJob = null;
      this.snap = null;
      this.cb.onToast?.('🎨 New paint job: done! Drive out when you’re ready.');
    }
    this.emitPaint();
  }

  // ── the frame ───────────────────────────────────────────────────────────
  private frame = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.running || document.hidden) { this.last = now; return; }
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /** Move everything on by `dt` seconds (the tests call it too, without a renderer frame). */
  update(dt: number) {
    this.time += dt;
    // load the map round the car; the car waits until the ground under it has arrived
    if (this.time - this.streamAt > 0.3 || this.streamAt < 0) {
      this.streamAt = this.time;
      this.world.stream(this.x, this.z);
      this.loading = !this.world.isReady(this.x, this.z, 220);
    }
    if (this.pendingSnap && !this.loading) { this.pendingSnap = false; this.snapToRoad(); }
    if (!this.loading && !this.run && !this.paintRun) { this.drive(dt); this.checkRaiwai(); }
    else if (this.run) this.stepWash(dt);
    else if (this.paintRun) this.stepPaint(dt);
    this.syncCar(dt);
    this.moveCamera(dt);
    this.world.tick(this.x, this.z, this.time);
    for (const b of this.spotBeacons) b.beam.visible = Math.hypot(b.x - this.x, b.z - this.z) > 60;
    this.gateBeacon.beam.visible = Math.hypot(this.gateBeacon.x - this.x, this.gateBeacon.z - this.z) > 60;
    const b = !this.run && !this.menu ? this.bay() : null;
    this.wash.setBayReady(!!b?.ready, this.time);
    if (!this.run) this.emitWash();
    const pb = this.bus && !this.paintRun && !this.paintMenu ? this.busBayState() : null;
    this.busBay.setReady(!!pb?.ready, this.time);
    this.busBay.update(dt, this.paintRun ? this.bayJob : null);
    if (!this.paintRun) this.emitPaint();
    if (this.time - this.hudAt > 0.12) { this.hudAt = this.time; this.sendHud(); }
  }

  /** Driving into the gate where Raiwai joins the road hands you to the hand-built Raiwai (once). */
  private checkRaiwai() {
    if (this.handedOff) return;
    const side = portalHit(this.data.index.origin, this.x, this.z, this.yaw, this.speed);
    if (!side) return;
    this.handedOff = true;
    this.cb.onRaiwai?.({ side, ride: this.ride.id, speed: this.speed });
  }

  private drive(dt: number) {
    const k = this.keys;
    const throttle = clamp((k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + this.touch.throttle, -1, 1);
    const steerTarget = clamp((k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + this.touch.steer, -1, 1);
    const boost = k.has('ShiftLeft') || k.has('ShiftRight') || this.touch.boost;
    const dims = this.dims(boost);
    const held = this.menu || this.paintMenu;
    this.speed = nextSpeed(this.speed, held ? 0 : throttle, dims, dt);
    this.braking = held || k.has('Space') || (throttle !== 0 && Math.sign(throttle) !== Math.sign(this.speed) && Math.abs(this.speed) > 0.5);
    if (held || k.has('Space')) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 16 * dt);
    this.steerIn += (steerTarget - this.steerIn) * Math.min(1, dt * 7);
    this.steer = steerFor(this.steerIn, this.speed, dims);
    const px = this.x, pz = this.z;
    [this.x, this.z, this.yaw] = drive(this.x, this.z, this.yaw, this.speed, this.steer, dims, dt);
    // buildings, the lot's walls and cars, and the sea are solid
    for (let pass = 0; pass < 2; pass++) {
      let ax = 0, az = 0, n = 0;
      for (const [bx, bz] of (this.bus ? busBumpers : bumpers)(this.x, this.z, this.yaw, dims)) {
        const r = dims.halfW * 0.95;
        const p = this.world.collider.push(bx, bz, r);
        const q = lotPush(this.lot, bx, bz, r);
        if (p) { ax += p[0]; az += p[1]; n++; }
        if (q) { ax += q[0]; az += q[1]; n++; }
      }
      if (!n) break;
      this.x += ax / n; this.z += az / n;
      const push = Math.hypot(ax / n, az / n);
      if (push > 0.02) this.speed *= 0.55;
    }
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (this.cantDriveThere(this.x + fx * dims.halfL * 0.95, this.z + fz * dims.halfL * 0.95) || this.cantDriveThere(this.x, this.z)) {
      this.x = px; this.z = pz; this.speed = -this.speed * 0.25;
    }
    const b = this.data.index.bounds;
    this.x = clamp(this.x, b.x0 + 20, b.x1 - 20);
    this.z = clamp(this.z, b.z0 + 20, b.z1 - 20);
    // the wheels' dirt: a little on roads, a lot off them
    const moved = Math.hypot(this.x - px, this.z - pz);
    this.metres += moved;
    if (this.shine > 0) this.shine = Math.max(0, this.shine - moved * 0.002);
  }

  /** The sea (the edge of the land) stops the car, unless there's a road there (a bridge, a causeway). */
  private cantDriveThere(x: number, z: number): boolean {
    if (this.data.isLand(x, z)) return false;
    const hit = this.data.roadAt(x, z, 3);
    return !hit;
  }

  private syncCar(dt: number) {
    const m = this.active(), d = this.dims();
    m.group.position.set(this.x, 0.02, this.z);
    m.group.rotation.y = this.yaw;
    for (const w of m.wheels) w.rotation.x -= (this.speed * dt) / d.wheelR;
    for (const s of m.steer) s.rotation.y = this.steer;
    this.roll += (-this.steerIn * this.speed * (this.bus ? 0.004 : 0.006) - this.roll) * Math.min(1, dt * 6);
    m.body.rotation.z = this.roll;
    this.bus?.setBrake(this.braking);
  }

  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private snapCamera() {
    this.moveCamera(0, true);
  }
  /**
   * While the paint menu is open or a bus is being painted: stand in the yard at the bus's front corner and look along its
   * side, so the bus (and the gantry sweeping along it) is in view above the panel. Far enough back for the screen's shape.
   */
  private bayCamera(): [number, number, number, number, number, number] | null {
    if (!this.bus || !(this.paintMenu || this.paintRun)) return null;
    const d = BUS_DIMS[this.bus.kind];
    const asp = this.camera.aspect;
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.min(asp, 2);
    const dist = Math.max(10, 4.5 + (d.length * 0.55) / tanH);
    const dirU = -0.72, dirV = 0.69;                       // from the bus toward the camera, in the lot's frame: its front-left
    const [px, pz] = lotToWorld(this.lot, BUS_BAY.u + dirU * dist, BUS_BAY.v + dirV * dist);
    const [cx, cz] = lotToWorld(this.lot, BUS_BAY.u, BUS_BAY.v);
    const y = 4.3 + (d.height - 3.1);
    // a panel at the side (wide screens, menu open): look a little past the bus so it sits on the left; a sheet below (tall screens): look lower so it sits high
    const side = this.paintMenu && asp > 1.25 && this.container.clientWidth >= 820;
    const sheet = this.paintMenu && !side && asp < 1.25;
    const f = [(cx - px) / dist, (cz - pz) / dist];
    const sx = side ? dist * tanH * 0.38 : 0;
    const pitch = sheet ? 0.4 : this.paintMenu ? 0.17 : 0.2;
    return [px, y, pz, cx - f[1] * sx, y - dist * Math.tan(pitch), cz + f[0] * sx];
  }

  private moveCamera(dt: number, jump = false) {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const sp = Math.abs(this.speed);
    let tx: number, ty: number, tz: number, lx: number, ly: number, lz: number;
    const bay = this.view === 'chase' ? this.bayCamera() : null;
    if (bay) [tx, ty, tz, lx, ly, lz] = bay;
    else if (this.view === 'high') {
      tx = this.x - fx * 26; ty = 115; tz = this.z - fz * 26;
      lx = this.x + fx * 8; ly = 0; lz = this.z + fz * 8;
    } else {
      const back = this.dims().cam + 1.5 + Math.min(sp, 30) * 0.12;
      tx = this.x - fx * back; ty = (this.bus ? 4.8 : 3.4) + Math.min(sp, 30) * 0.05; tz = this.z - fz * back;
      lx = this.x + fx * (this.bus ? 10 : 7); ly = this.bus ? 1.7 : 1.3; lz = this.z + fz * (this.bus ? 10 : 7);
    }
    const k = jump ? 1 : 1 - Math.exp(-dt * 5.5);
    const kl = jump ? 1 : 1 - Math.exp(-dt * 9);
    if (jump) { this.camPos.set(tx, ty, tz); this.camLook.set(lx, ly, lz); }
    else { this.camPos.lerp(new THREE.Vector3(tx, ty, tz), k); this.camLook.lerp(new THREE.Vector3(lx, ly, lz), kl); }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private sendHud() {
    const d = this.data;
    const hit = d.roadAt(this.x, this.z, 22, true) ?? null;
    const any = hit ? null : d.roadAt(this.x, this.z, 6, false);
    // dirt: a little for every metre, more off the road
    if (this.metres > 0.5) {
      const near = d.roadAt(this.x, this.z, 1, false);
      const surface = !near ? 'off' : near.road.c <= SERVICE ? 'road' : near.road.c === TRACK ? 'track' : 'off';
      this.dirt = dirtier(this.dirt, this.metres, inLot(this.lot, this.x, this.z, 0) ? 'road' : surface);
      if (!this.run && !this.paintRun) this.applyDirt(this.dirt, this.shine);
      this.metres = 0;
    }
    const [lat, lon] = toLatLon(d.index.origin, this.x, this.z);
    const nearby = d.poisNear(this.x, this.z, 160, undefined, 8).filter((p) => p.k !== 'stay').slice(0, 4).map((p) => ({ name: p.n, emoji: POI_EMOJI[p.k], label: POI_LABEL[p.k], d: p.d, kind: p.k }));
    const stays = d.poisNear(this.x, this.z, 2500, ['stay'], 1);
    const place = d.nearestPlace(this.x, this.z);
    this.cb.onHud?.({
      street: hit?.road.n ?? null,
      roadClass: (hit ?? any) ? ROAD_CLASSES[(hit ?? any)!.road.c] : null,
      suburb: place?.n ?? null,
      kmh: Math.round(Math.abs(this.speed) * 3.6),
      lat, lon, x: this.x, z: this.z, yaw: this.yaw,
      nearby,
      stay: stays[0] ? { name: stays[0].n, d: stays[0].d, ...(stays[0].t ? { type: stays[0].t } : {}), ...(stays[0].s ? { stars: stays[0].s } : {}) } : null,
      dirt: this.dirt, washes: this.washes, loading: this.loading,
    });
    if (this.loading !== this.lastLoading) this.lastLoading = this.loading;
  }

  /** Tests and debugging: what the car is doing. */
  debug() { return { x: this.x, z: this.z, yaw: this.yaw, speed: this.speed, dirt: this.dirt, washes: this.washes, loading: this.loading, tiles: this.world.tilesBuilt, lot: this.lot, run: !!this.run, ride: this.ride.id, paint: this.bus?.paint.livery ?? null, painting: !!this.paintRun, paintJobs: this.paintJobs }; }

  private resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.ro.disconnect();
    this.world.dispose();
    this.wash.dispose();
    this.busBay.dispose();
    this.raiwaiGate.dispose();
    for (const b of this.buses.values()) b.dispose();
    this.tint.dispose();
    disposeLabels();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
