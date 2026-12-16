// Decorations an owner places on their planet (Personalization P5): trees, lamps, paths, benches...
// Every kind is drawn with instancing: one draw call per colour of each kind, however many are placed.
// A decoration is { k: kind id (see DECOR in catalog.js), lat, lon, r: turn in degrees }.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { R, D2R, mat, glow, surfaceDir, southOf } from './helpers.js';

// ---- the models: lists of [geometry, colour, glow?] in world units (a cottage is ~0.18 wide) ----
const at = (g, x, y, z) => g.translate(x, y, z);
const cylG = (rt, rb, h, seg = 7) => new THREE.CylinderGeometry(rt, rb, h, seg);
const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ballG = (r, detail = 0) => new THREE.IcosahedronGeometry(r, detail);
const WOOD = '#9a6a45', DARK = '#3a3550', LEAF = '#5cc46a', LEAF2 = '#3f9f5a', PINE = '#2f8a63', STONE = '#b8b2a6';

const MODELS = {
  tree: () => [
    [at(cylG(0.006, 0.009, 0.05), 0, 0.025, 0), WOOD],
    [at(ballG(0.034, 1), 0, 0.072, 0), LEAF],
    [at(ballG(0.022, 0), 0.018, 0.058, 0.01), LEAF2],
  ],
  pine: () => [
    [at(cylG(0.005, 0.007, 0.03), 0, 0.015, 0), WOOD],
    [at(new THREE.ConeGeometry(0.03, 0.06, 7), 0, 0.05, 0), PINE],
    [at(new THREE.ConeGeometry(0.022, 0.05, 7), 0, 0.085, 0), PINE],
  ],
  bush: () => [
    [at(ballG(0.022, 1), 0, 0.014, 0), LEAF],
    [at(ballG(0.017, 1), 0.02, 0.01, 0.006), LEAF2],
    [at(ballG(0.015, 1), -0.018, 0.009, -0.004), LEAF2],
  ],
  flowers: () => {
    const parts = [[at(cylG(0.042, 0.045, 0.01, 10), 0, 0.003, 0), '#7a4e33'], [at(cylG(0.038, 0.038, 0.004, 10), 0, 0.009, 0), LEAF2]];
    const colours = ['#ff6fa8', '#ffd84d', '#ffffff', '#b98cff', '#ff8a5c'];
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4, d = 0.008 + (i % 4) * 0.009;
      parts.push([at(ballG(0.008, 0), Math.cos(a) * d, 0.016, Math.sin(a) * d), colours[i % colours.length]]);
    }
    return parts;
  },
  lamp: () => [
    [at(cylG(0.004, 0.006, 0.1), 0, 0.05, 0), DARK],
    [at(cylG(0.012, 0.014, 0.008), 0, 0.004, 0), DARK],
    [at(new THREE.ConeGeometry(0.016, 0.014, 6), 0, 0.122, 0), DARK],
    [at(new THREE.SphereGeometry(0.012, 10, 8), 0, 0.106, 0), '#ffe7a0', 2],
  ],
  bench: () => [
    [at(boxG(0.07, 0.006, 0.024), 0, 0.022, 0), WOOD],
    [at(boxG(0.07, 0.022, 0.005), 0, 0.038, -0.011), WOOD],
    ...[-0.03, 0.03].flatMap((x) => [[at(boxG(0.005, 0.022, 0.022), x, 0.011, 0), DARK]]),
  ],
  path: () => [[-0.035, 0.004], [0, -0.004], [0.035, 0.003]].map(([x, z], i) => {
    const g = cylG(0.016 - i * 0.001, 0.017, 0.006, 7); g.rotateY(i);
    return [at(g, x, 0.001, z), i % 2 ? '#cfc8ba' : STONE];
  }),
  fence: () => [
    ...[-0.035, 0, 0.035].map((x) => [at(boxG(0.006, 0.04, 0.006), x, 0.02, 0), '#fff4e6']),
    [at(boxG(0.08, 0.005, 0.004), 0, 0.03, 0), '#fff4e6'],
    [at(boxG(0.08, 0.005, 0.004), 0, 0.015, 0), '#fff4e6'],
  ],
  rock: () => {
    const g = new THREE.DodecahedronGeometry(0.03, 0); g.scale(1.2, 0.75, 1);
    return [[at(g, 0, 0.012, 0), '#9c968c'], [at(ballG(0.014, 0), 0.03, 0.004, 0.01), STONE]];
  },
  crystal: () => [[0, 0.05, 0, 1], [0.018, 0.03, 0.008, 0.6], [-0.016, 0.026, -0.006, 0.55]].map(([x, y, z, s], i) => {
    const g = new THREE.OctahedronGeometry(0.02 * s, 0); g.scale(0.7, 2.2, 0.7); g.rotateZ((i - 1) * 0.25);
    return [at(g, x, y, z), '#7fe3ff', 0.8];
  }),
  mushroom: () => {
    const cap = new THREE.SphereGeometry(0.032, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.75, 1);
    return [
      [at(cylG(0.009, 0.012, 0.045, 8), 0, 0.022, 0), '#fff1dc'],
      [at(cap, 0, 0.043, 0), '#e8475f'],
      ...[[0.014, 0.06, 0.012], [-0.016, 0.058, 0.006], [0.002, 0.066, -0.014]].map(([x, y, z]) => [at(ballG(0.0055, 0), x, y, z), '#ffffff']),
    ];
  },
  lantern: () => [
    [at(cylG(0.003, 0.004, 0.08), 0, 0.04, 0), WOOD],
    [at(boxG(0.03, 0.004, 0.004), 0.013, 0.08, 0), WOOD],
    [at(cylG(0.01, 0.01, 0.022, 8), 0.024, 0.062, 0), '#ff5a4f', 1.1],
  ],
};

// Each kind's parts merged by colour, built once and shared (the geometries are never disposed).
const cache = new Map();
function kindParts(k) {
  if (cache.has(k)) return cache.get(k);
  const byColour = new Map();
  for (const [g, colour, k2 = 0] of MODELS[k]()) {
    const key = `${colour}|${k2}`;
    const flat = g.index ? g.toNonIndexed() : g;
    for (const a of Object.keys(flat.attributes)) if (a !== 'position' && a !== 'normal') flat.deleteAttribute(a);
    if (!byColour.has(key)) byColour.set(key, { colour, glowK: k2, geos: [] });
    byColour.get(key).geos.push(flat);
  }
  const parts = [...byColour.values()].map(({ colour, glowK, geos }) => {
    const geo = mergeGeometries(geos);
    geo.userData.shared = true;
    return { geo, colour, glowK };
  });
  cache.set(k, parts);
  return parts;
}

// A steady "random" number per spot, so a decoration keeps its size from visit to visit.
const wobble = (lat, lon) => { const x = Math.sin(lat * 12.9898 + lon * 78.233) * 43758.5453; return x - Math.floor(x); };

/**
 * Build the decorations. groundH(dir) is the ground height; on planets with seas, anything that would
 * stand in water is left out (the Studio doesn't let it be put there, this is just a safety net).
 */
export function buildDecor(list, { groundH, oceans }) {
  const group = new THREE.Group();
  group.name = 'decor';
  const byKind = new Map();
  for (const d of list || []) {
    if (!MODELS[d.k]) continue;
    const n = surfaceDir(d.lat, d.lon), h = groundH(n);
    if (oceans && h < 0.002) continue;
    if (!byKind.has(d.k)) byKind.set(d.k, []);
    byKind.get(d.k).push({ d, n, h });
  }
  const basis = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  for (const [k, items] of byKind) {
    const mats = items.map(({ d, n, h }) => {
      const z = southOf(n);
      basis.makeBasis(new THREE.Vector3().crossVectors(n, z), n, z);
      q.setFromRotationMatrix(basis).multiply(turn.setFromAxisAngle(up, (d.r || 0) * D2R));
      pos.copy(n).multiplyScalar(R + h - 0.002);
      scl.setScalar(1.3 * (0.9 + wobble(d.lat, d.lon) * 0.25)); // a little bigger than the wild trees, so they read well
      return m.compose(pos, q, scl).clone();
    });
    for (const part of kindParts(k)) {
      const material = part.glowK ? glow(part.colour, part.glowK) : mat(part.colour);
      const im = new THREE.InstancedMesh(part.geo, material, mats.length);
      mats.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      im.castShadow = !part.glowK; im.receiveShadow = true;
      group.add(im);
    }
  }
  return group;
}
