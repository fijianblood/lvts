// The cinematic sky (Josese, 1 Jan 2027): a real dome instead of a flat picture, with a sun and a moon that cross it, drifting
// clouds and the real mountains round Suva (skyline.ts); and water and wet roads that mirror it. It's all done in the
// materials' own shaders from one small noise picture, so it costs phones little and works at every Picture setting.
import * as THREE from 'three';
import type { Sky } from './daynight.ts';
import { SKYLINE } from './skyline.ts';

const rad = Math.PI / 180;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mod24 = (h: number) => ((h % 24) + 24) % 24;

/**
 * Hour -> where the sun stands: the direction round the map (degrees, 0 is +x, 90 is +z) and how high (degrees). Raiwai is
 * turned on the real map (raiwaiTurn.ts), so real east is 293° here and real west 113°: it comes up in the east, passes north
 * as it does in Fiji for most of the year, and goes down in the west. Never under 7°, or shadows would run off for ever.
 */
const PATH: [number, number, number][] = [[6, 293, 7], [8, 255, 24], [10, 205, 46], [12.5, 172, 54], [15, 150, 40], [17, 130, 21], [18.6, 113, 7]];
/** The moon keeps one place all night. */
const MOON = { around: 158, up: 40 };

/** Where the light comes from at an hour: the sun by day, the moon by night, easing from one to the other in the dark of dusk and dawn. */
export function lightAt(hour: number): { around: number; up: number } {
  const h = mod24(hour);
  const first = PATH[0], last = PATH[PATH.length - 1];
  if (h >= first[0] && h <= last[0]) {
    for (let i = 0; i < PATH.length - 1; i++) {
      const [h0, a0, u0] = PATH[i], [h1, a1, u1] = PATH[i + 1];
      if (h <= h1) { const t = (h - h0) / (h1 - h0); return { around: a0 + (a1 - a0) * t, up: u0 + (u1 - u0) * t }; }
    }
  }
  const t = h > last[0] ? ease((h - 19.3) / 0.7) : h > 5 ? 1 - ease((h - 5) / 0.7) : 1;
  const from = h > last[0] ? last : first;
  return { around: from[1] + (MOON.around - from[1]) * t, up: from[2] + (MOON.up - from[2]) * t };
}

/** The same as a unit vector pointing at the sun or moon. */
export function lightDir(hour: number, out = new THREE.Vector3()): THREE.Vector3 {
  const { around, up } = lightAt(hour);
  return out.set(Math.cos(around * rad) * Math.cos(up * rad), Math.sin(up * rad), Math.sin(around * rad) * Math.cos(up * rad));
}

/** How wet the roads are, 0 to 1: Suva's rain comes in the evening and the night, and the sun dries it. */
export function wetAt(hour: number): number {
  const h = mod24(hour);
  return 0.12 + 0.7 * Math.max(1 - ease((h - 6.5) / 3), ease((h - 16.5) / 1.8));
}

// ── one noise picture for clouds, ripples and puddles ───────────────────────
const SIZE = 256;
/** How far round each spot is looked at to even the big shapes out (pixels each way). */
const AROUND = 18;
/** The average of the pixels round each one, along the rows (step 1) or the columns (step SIZE), wrapping at the edges. */
function around(v: Float32Array, reach: number, step: number): Float32Array {
  const out = new Float32Array(v.length), other = step === 1 ? SIZE : 1;
  for (let line = 0; line < SIZE; line++) {
    const at = (k: number) => v[line * other + (((k % SIZE) + SIZE) % SIZE) * step];
    let sum = 0;
    for (let k = -reach; k <= reach; k++) sum += at(k);
    for (let k = 0; k < SIZE; k++) { out[line * other + k * step] = sum / (2 * reach + 1); sum += at(k + reach + 1) - at(k - reach); }
  }
  return out;
}
/** Soft noise that repeats without a seam. Two kinds: big shapes in red, finer ones in green. */
function noisePicture(): THREE.DataTexture {
  const layer = (cells: number, seed: number) => {
    const v = new Float32Array(cells * cells);
    let s = seed;
    for (let i = 0; i < v.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; v[i] = s / 4294967296; }
    return (x: number, y: number) => {
      const fx = (x / SIZE) * cells, fy = (y / SIZE) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = ease(fx - x0), ty = ease(fy - y0), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const a = v[y0 * cells + x0] * (1 - tx) + v[y0 * cells + x1] * tx, b = v[y1 * cells + x0] * (1 - tx) + v[y1 * cells + x1] * tx;
      return a * (1 - ty) + b * ty;
    };
  };
  const pick = (first: number, seed: number) => [0, 1, 2, 3, 4].map((o) => ({ at: layer(first << o, seed + o * 977), w: 0.5 ** (o + 1) })).filter((_, o) => (first << o) <= 128);
  const big = pick(9, 11), fine = pick(12, 47);
  const data = new Uint8Array(SIZE * SIZE * 4);
  // the shapes are measured against what's round them, so no part of the picture is all cloud or all clear: without this the
  // clouds drifted into a bunch on one side of the sky (Josese, 1 Jan 2027)
  const even = (layers: typeof big) => {
    const raw = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) raw[y * SIZE + x] = layers.reduce((n, l) => n + l.at(x, y) * l.w, 0);
    const round = around(around(raw, AROUND, 1), AROUND, SIZE);
    return raw.map((v, i) => Math.min(1, Math.max(0, 0.484 + (v - round[i]) * 1.15)));
  };
  const shapes = even(big), finer = even(fine);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4;
    data[i] = shapes[i / 4] * 255;
    data[i + 1] = finer[i / 4] * 255;
    data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** The skyline in a 1-pixel-tall picture: each band of mountains in its own colour channel. */
const TALL = 300;
function skylinePicture(): THREE.DataTexture {
  const n = SKYLINE[0].length, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let b = 0; b < 3; b++) data[i * 4 + b] = Math.min(255, (SKYLINE[b][i] / TALL) * 255); data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** The mountains stand this many times taller than they really look from Raiwai, so you notice them over the roofs. */
export const TALLER = 2.2;

/** The clouds: how big (smaller is bigger), how fast they drift, and the noise where they start and are thickest. */
const CLOUD = { size: 0.3, drift: [0.0011, 0.0004], from: 0.47, full: 0.57 } as const;
/** How much cloud is in a direction, 0 to 1, the same sum as the dome's shader (for the tests). */
export function cloudAt(noise: Uint8Array, x: number, up: number, z: number, time: number): number {
  const look = (u: number, v: number, c: number) => noise[(Math.floor((((v % 1) + 1) % 1) * SIZE) * SIZE + Math.floor((((u % 1) + 1) % 1) * SIZE)) * 4 + c] / 255;
  const u = (x / (up + 0.24)) * CLOUD.size + time * CLOUD.drift[0], v = (z / (up + 0.24)) * CLOUD.size + time * CLOUD.drift[1];
  return ease((look(u, v, 0) * 0.66 + look(u * 2.7 + 0.37, v * 2.7 + 0.37, 1) * 0.34 - CLOUD.from) / (CLOUD.full - CLOUD.from));
}

// ── the dome ────────────────────────────────────────────────────────────────
const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
}`;
const FRAG = /* glsl */ `
#include <common>
uniform vec3 uZenith, uMid, uHorizon, uHaze, uSunCol, uSun;
uniform float uNight, uGold, uTime, uHills, uDisc;   // uDisc 0: this is the light map, not the picture
uniform sampler2D uNoise, uSkyline;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float up = d.y;
  // pale by the horizon, deeper blue overhead
  vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.3, up));
  col = mix(col, uZenith, smoothstep(0.18, 0.85, up));
  // the sun's glow: wide and low at golden hour, tight by day, faint round the moon
  float s = max(dot(d, uSun), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.45, abs(up - uSun.y * 0.5));
  col += uSunCol * (pow(s, 6.0) * 0.34 * uGold * low + pow(s, 48.0) * mix(0.22, 0.5, uGold) * (1.0 - uNight * 0.75) + pow(s, 400.0) * 0.5 * (1.0 - uNight * 0.6));
  // stars all over, down to the hills: one in some of the little boxes the dome passes through, each with its own brightness and twinkle
  if (uNight > 0.01 && up > 0.0) {
    vec3 g = d * 34.0, cell = floor(g);
    vec3 h = fract(sin(vec3(dot(cell, vec3(127.1, 311.7, 74.7)), dot(cell, vec3(269.5, 183.3, 246.1)), dot(cell, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    vec3 star = normalize(cell + 0.3 + 0.4 * h);
    float px = max(length(fwidth(d)), 0.0004), size = max(px * 0.6, 0.0009) * (0.8 + 0.7 * h.z);
    float on = step(fract(h.x * 17.31 + h.y * 5.7), 0.1);
    float twinkle = 0.8 + 0.2 * sin(uTime * (1.5 + 3.0 * h.y) + h.x * 40.0);
    col += vec3(1.0, 0.97, 0.9) * on * (1.0 - smoothstep(size * 0.5, size * 1.4, distance(d, star))) * (0.35 + 0.65 * h.z * h.z + 0.2) * twinkle * uNight * uDisc * smoothstep(0.0, 0.12, up);
  }
  // clouds on a flat layer, drifting, lit from the sun's side
  if (up > 0.02) {
    vec2 p = d.xz / (up + 0.24) * ${CLOUD.size} + vec2(uTime * ${CLOUD.drift[0]}, uTime * ${CLOUD.drift[1]});
    float n = texture2D(uNoise, p).r * 0.66 + texture2D(uNoise, p * 2.7 + 0.37).g * 0.34;
    #ifdef LITE
    float toSun = n;   // phones: no second look towards the sun for the clouds' bright side
    #else
    float toSun = texture2D(uNoise, p + uSun.xz * 0.02).r * 0.66 + texture2D(uNoise, (p + uSun.xz * 0.02) * 2.7 + 0.37).g * 0.34;
    #endif
    float c = smoothstep(${CLOUD.from}, ${CLOUD.full}, n) * smoothstep(0.02, 0.14, up);
    float lit = clamp(0.66 + (n - toSun) * 4.0 - smoothstep(0.56, 0.72, n) * 0.3, 0.0, 1.0);
    vec3 shade = mix(mix(uMid, vec3(0.72, 0.78, 0.86), 0.7 * (1.0 - uGold)), uZenith, 0.28);
    vec3 bright = mix(vec3(1.0), uSunCol, 0.75 * uGold);
    vec3 cloud = mix(mix(shade, bright, lit), uHorizon * 1.6, uNight * 0.85) + uSunCol * pow(s, 10.0) * 0.35 * (1.0 - c) * (1.0 - uNight);
    col = mix(col, cloud, c * mix(0.92, 0.55, uNight));
  }
  // the disc: the sun, or the moon with its seas
  float disc = smoothstep(0.99955, 0.99975, s);
  float moon = smoothstep(0.9990, 0.9992, s) * uNight;
  col += uDisc * (uSunCol * disc * (1.0 - uNight) * 6.0 + vec3(0.95, 0.97, 1.0) * moon * (0.55 + 0.5 * texture2D(uNoise, d.xy * 5.0).r));
  // the mountains: nearest band darkest, each one further away sinking into the haze
  float deg = degrees(asin(clamp(up, -1.0, 1.0)));
  vec3 tall = texture2D(uSkyline, vec2(atan(d.z, d.x) / 6.2831853, 0.5)).rgb * ${((TALL / 100) * TALLER).toFixed(2)} * uHills;
  float aa = max(fwidth(deg), 0.02);
  vec3 green = mix(vec3(0.10, 0.20, 0.17), uZenith, 0.35) * mix(1.0, 0.16, uNight);
  for (int i = 2; i >= 0; i--) {
    float h = i == 2 ? tall.b : i == 1 ? tall.g : tall.r;
    float far = i == 2 ? 0.74 : i == 1 ? 0.56 : 0.36;
    float in_ = smoothstep(-aa, aa, h - deg) * step(0.15, h);
    vec3 face = mix(green, uHaze, far + 0.22 * (1.0 - clamp(deg / max(h, 0.1), 0.0, 1.0)));
    face += uSunCol * pow(s, 5.0) * 0.22 * uGold;
    col = mix(col, face, in_);
  }
  // under the horizon everything is haze (what's drawn there ends before it)
  col = mix(col, uHaze, smoothstep(0.004, -0.01, up));
  // as light, the sky is paler than it looks (or every shadow turns blue)
  if (uDisc < 0.5) col = mix(vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(1.06, 1.03, 1.0), col, 0.42);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What the sky, the water and the wet roads all read. */
function makeUniforms() {
  return {
    uZenith: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() },
    uSunCol: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) },
    uNight: { value: 0 }, uGold: { value: 0 }, uTime: { value: 0 }, uWet: { value: 0 },
    uNoise: { value: noisePicture() as THREE.Texture },
  };
}

// ── water and wet roads ─────────────────────────────────────────────────────
const SURFACE_VERT = /* glsl */ `varying vec3 vSkyPos;`;
const SURFACE_FRAG = /* glsl */ `
varying vec3 vSkyPos;
uniform vec3 uZenith, uMid, uHorizon, uSunCol, uSun;
uniform float uNight, uGold, uTime, uWet;
uniform sampler2D uNoise;
// the sky a mirror would show in that direction (the same colours as the dome, without the clouds)
vec3 skyMirror(vec3 r, float sharp) {
  float up = max(r.y, 0.0), s = max(dot(r, uSun), 0.0);
  vec3 c = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.3, up)), uZenith, smoothstep(0.18, 0.85, up));
  return c + uSunCol * (pow(s, 8.0) * 0.35 * uGold + pow(s, sharp) * mix(2.2, 0.5, uNight));
}
`;
const WATER = /* glsl */ `
{
  vec3 toEye = cameraPosition - vSkyPos;
  float away = length(toEye);
  vec3 eye = toEye / away;
  vec2 p = vSkyPos.xz;
  vec2 drift = vec2(uTime * 0.012, uTime * 0.008);
  vec2 a = texture2D(uNoise, p * 0.012 + drift).rg, b = texture2D(uNoise, p.yx * 0.047 - drift * 1.7).rg;
  #ifdef LITE
  vec2 fine = b;
  #else
  vec2 fine = texture2D(uNoise, p * 0.19 + drift.yx * 4.0).rg;
  #endif
  vec2 tilt = ((a + b) * 0.6 + fine * 0.8 - 0.97) * mix(0.42, 0.1, smoothstep(10.0, 260.0, away));
  vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y));
  float glance = pow(1.0 - max(dot(eye, n), 0.0), 4.0);
  vec3 r = reflect(-eye, n);
  r.y = abs(r.y);
  outgoingLight = mix(outgoingLight * (0.86 + (a.g - 0.5) * 0.5), skyMirror(r, 180.0), clamp(0.05 + 0.85 * glance, 0.0, 0.9));
  diffuseColor.a = mix(diffuseColor.a, 1.0, glance);
}`;
const ROAD = /* glsl */ `
if (uWet > 0.01) {
  vec3 toEye = cameraPosition - vSkyPos;
  float away = length(toEye);
  vec3 eye = toEye / away;
  vec2 p = vSkyPos.xz;
  float low = texture2D(uNoise, p * 0.009).r * 0.65 + texture2D(uNoise, p * 0.06).g * 0.35;
  // puddles where the road is low, and a damp sheen everywhere when it has rained
  float puddle = smoothstep(0.66 - uWet * 0.2, 0.71 - uWet * 0.2, low);
  float damp = uWet * 0.45 * (1.0 - puddle);
  vec2 grain = (texture2D(uNoise, p * 2.3).rg - 0.48) * mix(0.1, 0.02, puddle);
  vec3 n = normalize(vec3(grain.x, 1.0, grain.y));
  float glance = pow(1.0 - max(dot(eye, n), 0.0), 4.0);
  vec3 sky = skyMirror(reflect(-eye, n), mix(30.0, 260.0, puddle));
  outgoingLight *= 1.0 - 0.3 * max(puddle, damp);
  outgoingLight = mix(outgoingLight, sky, clamp((0.06 + 0.8 * glance) * max(puddle, damp), 0.0, 0.82) * (1.0 - smoothstep(120.0, 420.0, away) * 0.5));
}`;

export class CinematicSky {
  readonly uniforms = makeUniforms();
  readonly dome: THREE.Mesh;
  private own = { uHills: { value: 0 }, uDisc: { value: 1 }, uSkyline: { value: skylinePicture() as THREE.Texture } };
  private mat: THREE.ShaderMaterial;
  private lite: boolean;
  private env?: THREE.WebGLRenderTarget;
  private envScene = new THREE.Scene();
  private ground = new THREE.MeshBasicMaterial({ side: THREE.BackSide });

  /** `lite`: fewer looks at the noise picture, for phones. */
  constructor(lite = false) {
    this.lite = lite;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...this.uniforms, ...this.own }, defines: lite ? { LITE: '' } : {}, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -30;   // before everything: the real Suva's sea and land are drawn without depth, right after it
    this.dome.userData.sky = true;
    const copy = new THREE.Mesh(this.dome.geometry, this.mat);
    copy.frustumCulled = false;
    copy.renderOrder = -30;
    const floor = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 8, 0, Math.PI * 2, Math.PI / 2 + 0.03, Math.PI / 2 - 0.03), this.ground);
    this.envScene.add(copy, floor);
  }

  /** The colours, the sun's place and the wetness for an hour. `hills`: show the mountains (once the made-up hills have gone). */
  set(hour: number, sky: Sky, hills: boolean) {
    const u = this.uniforms;
    u.uZenith.value.copy(sky.zenith); u.uMid.value.copy(sky.mid); u.uHorizon.value.copy(sky.horizon); u.uHaze.value.copy(sky.fog);
    u.uSunCol.value.copy(sky.sun);
    lightDir(hour, u.uSun.value);
    u.uNight.value = sky.stars;
    const h = mod24(hour);
    // how golden: from the sun's own colour being low in the sky, gone by the dark
    u.uGold.value = Math.max(ease((h - 16.2) / 1.8) * (1 - ease((h - 18.9) / 0.9)), ease((h - 5.3) / 0.7) * (1 - ease((h - 6.6) / 1.6)));
    u.uWet.value = wetAt(hour);
    this.own.uHills.value = hills ? 1 : 0;
  }

  /** The sky as light on everything shiny (an environment map). Ask now and then, not every frame. */
  light(renderer: THREE.WebGLRenderer): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.own.uDisc.value = 0;   // the sun lamp already makes that glint
    this.ground.color.copy(this.uniforms.uHaze.value).lerp(new THREE.Color('#c9bfae'), 0.45).multiplyScalar(0.62 * (1 - 0.8 * this.uniforms.uNight.value));
    const next = pmrem.fromScene(this.envScene, 0.02, 0.1, 20);
    this.own.uDisc.value = 1;
    pmrem.dispose();
    this.env?.dispose();
    this.env = next;
    return next.texture;
  }

  private surface(m: THREE.Material, code: string, key: string) {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      if (this.lite) sh.fragmentShader = `#define LITE\n${sh.fragmentShader}`;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${SURFACE_VERT}`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSkyPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${SURFACE_FRAG}`)
        .replace('#include <opaque_fragment>', `${code}\n#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => key;
    m.needsUpdate = true;
  }
  /** Ripples, the sky's reflection and the sun's glitter on a flat piece of water. */
  water = (m: THREE.Material) => { this.surface(m, WATER, 'noqublox-water-1'); };
  /** Puddles and a damp shine on a road, when it's wet. */
  road = (m: THREE.Material) => { this.surface(m, ROAD, 'noqublox-road-1'); };

  dispose() {
    this.env?.dispose();
    this.uniforms.uNoise.value.dispose();
    this.own.uSkyline.value.dispose();
    this.dome.geometry.dispose();
    this.mat.dispose();
    (this.envScene.children[1] as THREE.Mesh).geometry.dispose();
    this.ground.dispose();
  }
}

/** The film look, last of all: a touch more contrast and colour, and softly darker corners. */
export const FILM = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.06);
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * 0.38;
  gl_FragColor = vec4(c, 1.0);
}`,
};
