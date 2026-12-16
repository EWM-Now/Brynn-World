// Weather around the planet (Personalization P3): snow, rain, petals, leaves or fireflies.
// Everything falls toward the planet's centre (it's a tiny world: "down" is always inward),
// then starts again high up. One draw call per kind; positions are updated on the CPU each frame.
import * as THREE from 'three';
import { R, dotTexture } from './helpers.js';
import { mulberry32 } from './noise.js';

// count: on a computer (phones get about half) · speed: how fast it falls (units a second)
// size: dot size · sway: sideways drift · colours: a list, or a palette key
const KINDS = {
  snow: { count: 900, speed: 0.12, size: 0.13, sway: 0.25, colours: ['#ffffff', '#eef6ff'], opacity: 0.95 },
  rain: { count: 700, speed: 1.4, length: 0.09, colours: ['#bfe4ff', '#9fd0f0'], opacity: 0.55 },
  petals: { count: 520, speed: 0.1, size: 0.15, sway: 0.6, colours: ['#ffb3d6', '#ff94c2', '#ffe1ee'], opacity: 0.95 },
  leaves: { count: 480, speed: 0.13, size: 0.16, sway: 0.55, colours: ['#e8782a', '#d9502a', '#f2b33a', '#c0402a'], opacity: 0.95 },
  fireflies: { count: 260, size: 0.17, colours: ['#fff1a0', '#d8ff8a', '#ffe070'], opacity: 1, glow: true },
};
const TOP = R + 1.05, LOW = R + 0.035;

/**
 * A weather system, or null for 'none'.
 * Returns { object, update(t) }: add object to the planet, call update every frame with the time in seconds.
 */
export function createWeather(kind, { small = false, calm = false, seed = 1 } = {}) {
  const K = KINDS[kind];
  if (!K) return null;
  const rnd = mulberry32(seed + 31);
  const n = Math.round(K.count * (small ? 0.5 : 1) * (calm ? 0.5 : 1));
  const dirs = new Float32Array(n * 3), rad = new Float32Array(n), phase = new Float32Array(n), base = [];
  const v = new THREE.Vector3();
  const randomDir = (i) => {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    dirs[i * 3] = r * Math.cos(a); dirs[i * 3 + 1] = z; dirs[i * 3 + 2] = r * Math.sin(a);
  };
  for (let i = 0; i < n; i++) {
    randomDir(i);
    rad[i] = kind === 'fireflies' ? R + 0.06 + rnd() * 0.2 : LOW + rnd() * (TOP - LOW);
    phase[i] = rnd() * 100;
  }
  const colours = K.colours.map((c) => new THREE.Color(c));
  const col = new Float32Array(n * 3 * (kind === 'rain' ? 2 : 1));
  for (let i = 0; i < n; i++) {
    const c = colours[Math.floor(rnd() * colours.length)];
    base.push(c);
    for (let k = 0; k < (kind === 'rain' ? 2 : 1); k++) c.toArray(col, (i * (kind === 'rain' ? 2 : 1) + k) * 3);
  }

  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3 * (kind === 'rain' ? 2 : 1));
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), TOP + 0.2);
  let object;
  if (kind === 'rain') {
    object = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: K.opacity, depthWrite: false }));
  } else {
    object = new THREE.Points(geo, new THREE.PointsMaterial({
      size: K.size, map: dotTexture(), vertexColors: true, transparent: true, opacity: K.opacity, depthWrite: false,
      blending: K.glow ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true,
    }));
  }
  object.renderOrder = 6;
  object.frustumCulled = false;

  // A sideways nudge for things that drift: turn the direction a little around a tilted axis.
  const axis = new THREE.Vector3(0.3, 1, 0.2).normalize(), q = new THREE.Quaternion();
  let last = null;
  function update(t) {
    const dt = last === null ? 0 : Math.min(0.1, t - last);
    last = t;
    const slow = calm ? 0.35 : 1;
    for (let i = 0; i < n; i++) {
      const ix = i * 3;
      v.set(dirs[ix], dirs[ix + 1], dirs[ix + 2]);
      if (kind === 'fireflies') {
        // wander gently just above the ground and blink
        const p = phase[i];
        q.setFromAxisAngle(axis, Math.sin(t * 0.4 + p) * 0.0025 * slow);
        v.applyQuaternion(q);
        const r = rad[i] + Math.sin(t * 0.9 + p) * 0.03;
        const blink = Math.max(0, Math.sin(t * (1.2 + (p % 1)) + p)) ** 3;
        const c = base[i];
        col[ix] = c.r * blink; col[ix + 1] = c.g * blink; col[ix + 2] = c.b * blink;
        dirs[ix] = v.x; dirs[ix + 1] = v.y; dirs[ix + 2] = v.z;
        pos[ix] = v.x * r; pos[ix + 1] = v.y * r; pos[ix + 2] = v.z * r;
        continue;
      }
      rad[i] -= K.speed * dt * slow * (0.75 + (phase[i] % 1) * 0.5);
      if (rad[i] < LOW) { randomDir(i); rad[i] = TOP; v.set(dirs[ix], dirs[ix + 1], dirs[ix + 2]); }
      if (K.sway) {
        q.setFromAxisAngle(axis, Math.sin(t * 0.8 + phase[i]) * K.sway * 0.004 * slow);
        v.applyQuaternion(q);
        dirs[ix] = v.x; dirs[ix + 1] = v.y; dirs[ix + 2] = v.z;
      }
      const r = rad[i];
      if (kind === 'rain') {
        const j = i * 6;
        pos[j] = v.x * r; pos[j + 1] = v.y * r; pos[j + 2] = v.z * r;
        const r2 = r + K.length;
        pos[j + 3] = v.x * r2; pos[j + 4] = v.y * r2; pos[j + 5] = v.z * r2;
      } else {
        pos[ix] = v.x * r; pos[ix + 1] = v.y * r; pos[ix + 2] = v.z * r;
      }
    }
    geo.attributes.position.needsUpdate = true;
    if (kind === 'fireflies') geo.attributes.color.needsUpdate = true;
  }
  update(0);
  return { object, update };
}
