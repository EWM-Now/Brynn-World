// The ground: continents, oceans, mountains, beaches, snow, and the trees, rocks and flowers on it.
// Heights come from seeded noise, so the same seed always makes the same planet.
// Every building gets a flat patch of land (a "site") so it sits neatly on the ground.
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { R, D2R, surfaceDir } from './helpers.js';
import { simplex3, fbm, mulberry32 } from './noise.js';
import { THINGS } from './catalog.js';
import { themeOf } from './themes.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** 0 → 1 as x goes from a to b (works with a > b too). */
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- the shape ---------------------------------------------------------------------
/**
 * height(x, y, z): metres above sea level (in world units) for a unit direction.
 * sites: [{ lat, lon, r, town }] flat patches for buildings.
 */
export function makeShape(cfg, sites) {
  const T = cfg.terrain;
  const nC = simplex3(cfg.seed), nM = simplex3(cfg.seed + 101), nW = simplex3(cfg.seed + 202), nD = simplex3(cfg.seed + 303);
  const seaRise = T.oceans ? themeOf(cfg.style).sea || 0 : 0; // island themes sit lower in the sea

  function raw(x, y, z) {
    const c = fbm(nC, x * 1.25, y * 1.25, z * 1.25, 5) * 1.8 + 0.02; // continents
    let h = c * 0.075 - seaRise;
    if (T.mountains) {
      const ridge = Math.max(0, 1 - Math.abs(fbm(nM, x * 2.4 + 5, y * 2.4, z * 2.4, 4)) * 2.6);
      h += smooth(0.04, 0.4, c) * ridge ** 3 * 0.11;
    }
    if (!T.oceans && h < 0) h *= 0.35; // no sea: low areas become gentle valleys
    if (T.snow && T.oceans) { // polar ice sits just above the sea
      const ice = smooth(0.93, 0.975, Math.abs(y));
      if (ice > 0) h = Math.max(h, ice * 0.015);
    }
    return h;
  }

  // Town buildings share one ground height so the square and its buildings line up
  // (the town square's spot on this planet, or its usual spot if there's no square).
  const plaza = sites.find((s) => s.type === 'plaza') || THINGS.find((t) => t.id === 'plaza'), pd = surfaceDir(plaza.lat, plaza.lon);
  const townH = clamp(raw(pd.x, pd.y, pd.z), 0.02, 0.045);
  const S = sites.map((s) => {
    const d = surfaceDir(s.lat, s.lon);
    return { x: d.x, y: d.y, z: d.z, c1: Math.cos(s.r * D2R), c2: Math.cos(s.r * 1.8 * D2R), h: s.town ? townH : clamp(raw(d.x, d.y, d.z), 0.02, 0.045) };
  });

  function height(x, y, z) {
    let h = raw(x, y, z);
    for (const s of S) {
      const dot = x * s.x + y * s.y + z * s.z;
      if (dot > s.c2) h += (s.h - h) * smooth(s.c2, s.c1, dot);
    }
    return h;
  }
  const moisture = (x, y, z) => fbm(nW, x * 1.7 + 3, y * 1.7, z * 1.7, 3);
  const grain = (x, y, z) => nD(x * 16, y * 16, z * 16);
  const desertAt = (y, m) => (T.deserts ? smooth(0.08, -0.12, m) * smooth(0.6, 0.3, Math.abs(y)) : 0);
  const snowAt = (y, h, d) => (T.snow ? Math.max(smooth(0.105, 0.13, h + d * 0.01), smooth(0.87, 0.93, Math.abs(y) + d * 0.04)) : 0);
  /** Is any building within this many of its own radiuses? */
  const nearSite = (x, y, z, pad = 1) => S.some((s) => x * s.x + y * s.y + z * s.z > 1 - (1 - s.c1) * pad * pad);

  return { height, moisture, grain, desertAt, snowAt, nearSite, sea: T.oceans, T };
}

// ---- the ground mesh -----------------------------------------------------------------
const baseSpheres = {};
function unitSphere(detail) { // merging the vertices is the slow part, so it's done once per size
  if (!baseSpheres[detail]) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    baseSpheres[detail] = mergeVertices(g);
  }
  return baseSpheres[detail].clone();
}

function groundColor(shape, pal, x, y, z, h, out) {
  const m = shape.moisture(x, y, z), d = shape.grain(x, y, z);
  if (shape.sea && h < 0) { // sea floor: light near the shore, dark in the deep (seen through the water)
    return out.copy(pal.shallow).lerp(pal.deep, smooth(-0.004, -0.07, h)).multiplyScalar(1 + d * 0.04);
  }
  out.copy(pal.grass).lerp(pal.grass2, smooth(-0.35, 0.35, d * 0.5 + m));
  if (shape.T.forests) out.lerp(pal.forest, smooth(0.05, 0.28, m) * 0.85);
  out.lerp(pal.desert, shape.desertAt(y, m));
  if (shape.sea) out.lerp(pal.sand, smooth(0.011, 0.004, h + d * 0.002)); // beaches
  out.lerp(pal.rock, smooth(0.06, 0.09, h + d * 0.012));
  out.lerp(pal.rock2, smooth(0.09, 0.12, h + d * 0.012) * 0.6);
  out.lerp(pal.snow, shape.snowAt(y, h, d));
  return out.multiplyScalar(1 + d * 0.05);
}

export function buildGround(shape, pal, small) {
  const geo = unitSphere(small ? 44 : 64);
  const pos = geo.attributes.position, n = pos.count;
  const colors = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const h = shape.height(x, y, z), r = R + h;
    pos.setXYZ(i, x * r, y * r, z * r);
    groundColor(shape, pal, x, y, z, h, c);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// ---- water ------------------------------------------------------------------------
export function buildWater(pal, small, { ripples = true } = {}) {
  const uTime = { value: 0 };
  const glow = pal.waterGlow;
  const m = new THREE.MeshStandardMaterial({
    color: pal.water, roughness: glow ? 0.6 : 0.16, metalness: 0.05,
    transparent: pal.waterOpacity < 1, opacity: pal.waterOpacity,
    emissive: glow || '#000000', emissiveIntensity: glow ? pal.waterGlowK : 0,
  });
  // Ripples: nudge the surface normal with moving waves so the light shimmers.
  if (ripples) m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSea;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSea;\nuniform float uTime;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 q = vSea * 9.0;
        vec3 wave = vec3(sin(q.y * 1.7 + uTime * 1.1) + sin(q.z * 2.3 - uTime * 0.9),
                         sin(q.z * 1.9 + uTime * 1.3) + sin(q.x * 2.1 - uTime * 0.7),
                         sin(q.x * 1.5 + uTime * 0.8) + sin(q.y * 2.6 + uTime * 1.2));
        normal = normalize(normal + wave * 0.05);`);
  };
  if (ripples) m.customProgramCacheKey = () => 'brynn-water';
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, small ? 72 : 112, small ? 48 : 80), m);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return { mesh, uTime };
}

// ---- trees, rocks and flowers ------------------------------------------------------------
const UP = new THREE.Vector3(0, 1, 0);

function randomDir(rnd, out) {
  const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
  return out.set(s * Math.cos(a), z, s * Math.sin(a));
}

/** Matrix that stands an object on the ground at dir, with a random turn. */
function standAt(shape, dir, scale, yaw, sink, m) {
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
  const p = dir.clone().multiplyScalar(R + shape.height(dir.x, dir.y, dir.z) - sink);
  return m.compose(p, q, scale);
}

export function buildPlants(shape, pal, cfg, small) {
  const T = cfg.terrain, rnd = mulberry32(cfg.seed + 7);
  const group = new THREE.Group();
  const dir = new THREE.Vector3(), mtx = new THREE.Matrix4();
  const pickables = [];

  // Trees ---------------------------------------------------------------------
  const TR = themeOf(cfg.style).trees;
  const want = Math.round((T.forests ? (small ? 480 : 950) : 50) * (TR.density ?? 1));
  const spots = [];
  for (let tries = 0; spots.length < want && tries < want * 14; tries++) {
    randomDir(rnd, dir);
    const h = shape.height(dir.x, dir.y, dir.z);
    if ((shape.sea && h < 0.01) || h > 0.1 || shape.nearSite(dir.x, dir.y, dir.z, 1.15)) continue;
    const m = shape.moisture(dir.x, dir.y, dir.z);
    if (shape.desertAt(dir.y, m) > 0.4 && !TR.noPine) continue;
    const chance = T.forests ? smooth(-0.05, 0.25, m) * 0.95 + 0.03 : 0.08;
    if (rnd() > chance) continue;
    const snowy = shape.snowAt(dir.y, h, 0) > 0.4;
    // (The order of the rnd() calls is what keeps planets made before P2 exactly as they were.)
    const pine = TR.noPine ? snowy : snowy || h > 0.055 || Boolean(TR.allPine) || (TR.extraPine ? rnd() < TR.extraPine : false) || rnd() < 0.3;
    const kind = pine ? 'pine' : TR.kinds ? pickKind(TR.kinds, rnd()) : 'round';
    spots.push({ dir: dir.clone(), pine, kind, s: 0.32 + rnd() * 0.26, yaw: rnd() * 6.3, snowy });
  }
  if (spots.length) {
    const trunkGeo = new THREE.CylinderGeometry(0.011, 0.016, 0.08, 5).translate(0, 0.04, 0);
    const leafMat = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.85 });
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: pal.trunk, roughness: 0.9 }), spots.length);
    // One instanced mesh per crown shape. round and pine always exist (classic planets add them in that order).
    const kinds = ['round', 'pine', ...Object.keys(TR.kinds || {}).filter((k) => k !== 'round' && k !== 'pine')];
    const crowns = Object.fromEntries(kinds.map((k) => {
      const im = new THREE.InstancedMesh(CROWNS[k](), leafMat, Math.max(1, spots.filter((s) => s.kind === k).length));
      im.count = 0;
      return [k, im];
    }));
    const pineColour = TR.pine ? new THREE.Color(TR.pine) : null;
    const col = new THREE.Color(), tm = new THREE.Matrix4(), tScale = new THREE.Vector3();
    const trees = [];
    spots.forEach((s, i) => {
      const scale = new THREE.Vector3().setScalar(s.s);
      standAt(shape, s.dir, scale, s.yaw, 0.006, mtx);
      // Trunks: taller for palms and flat-tops, none for cactuses.
      const tk = TRUNK[s.kind];
      if (tk) { tm.copy(mtx).multiply(new THREE.Matrix4().makeScale(...tScale.set(tk[0], tk[1], tk[0]).toArray())); } else tm.copy(mtx);
      trunks.setMatrixAt(i, tm);
      const crown = crowns[s.kind], ci = crown.count++;
      crown.setMatrixAt(ci, mtx);
      col.set(s.snowy ? pal.snow : s.pine && pineColour ? pineColour : pal.leaves[Math.floor(rnd() * pal.leaves.length)]);
      if (s.pine && pineColour && !s.snowy) rnd(); // keep the random sequence the same either way
      col.multiplyScalar(0.85 + rnd() * 0.25);
      crown.setColorAt(ci, col);
      trees.push({ crown, ci, ti: i, base: mtx.clone(), tbase: tm.clone(), s: s.s });
    });
    const meshes = kinds.map((k) => crowns[k]).filter((im) => im.count > 0 || im === crowns.round || im === crowns.pine);
    for (const im of [trunks, ...meshes]) { im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); }
    group.add(trunks, ...meshes);
    // Clicking a tree makes it wobble (handled by the engine through `pickables`).
    const lookup = new Map(trees.map((t) => [`${t.crown.uuid}:${t.ci}`, t]));
    const onPick = (mesh, id) => lookup.get(`${mesh.uuid}:${id}`);
    pickables.push({ meshes, kind: 'tree', find: onPick, trunks });
  }

  // Rocks on the mountains --------------------------------------------------------
  if (T.mountains) {
    const rocks = [];
    for (let tries = 0; rocks.length < (small ? 70 : 140) && tries < 6000; tries++) {
      randomDir(rnd, dir);
      const h = shape.height(dir.x, dir.y, dir.z);
      if (h < 0.05 || shape.nearSite(dir.x, dir.y, dir.z, 1.1)) continue;
      rocks.push(standAt(shape, dir, new THREE.Vector3(0.6 + rnd(), 0.4 + rnd() * 0.6, 0.6 + rnd()), rnd() * 6.3, 0.01, new THREE.Matrix4()));
    }
    if (rocks.length) {
      const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.03, 0), new THREE.MeshStandardMaterial({ color: pal.rock2, flatShading: true, roughness: 0.95 }), rocks.length);
      rocks.forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = true; im.receiveShadow = true;
      group.add(im);
    }
  }

  // Flower meadows -------------------------------------------------------------------
  if (T.meadows) {
    const flowers = [];
    const centre = new THREE.Vector3(), off = new THREE.Vector3(), tan1 = new THREE.Vector3(), tan2 = new THREE.Vector3();
    for (let c = 0, tries = 0; c < (small ? 22 : 36) && tries < 3000; tries++) {
      randomDir(rnd, centre);
      const h = shape.height(centre.x, centre.y, centre.z);
      if ((shape.sea && h < 0.012) || h > 0.06 || shape.snowAt(centre.y, h, 0) > 0.3) continue;
      if (shape.desertAt(centre.y, shape.moisture(centre.x, centre.y, centre.z)) > 0.3) continue;
      c++;
      tan1.crossVectors(centre, Math.abs(centre.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
      tan2.crossVectors(centre, tan1);
      for (let k = 0; k < 26; k++) {
        const a = rnd() * 6.3, rr = Math.sqrt(rnd()) * 0.07;
        off.copy(centre).addScaledVector(tan1, Math.cos(a) * rr).addScaledVector(tan2, Math.sin(a) * rr).normalize();
        const fh = shape.height(off.x, off.y, off.z);
        if ((shape.sea && fh < 0.01) || shape.nearSite(off.x, off.y, off.z, 0.95)) continue;
        flowers.push({ m: standAt(shape, off.clone(), new THREE.Vector3().setScalar(0.7 + rnd() * 0.6), 0, -0.004, new THREE.Matrix4()), c: pal.flowers[Math.floor(rnd() * pal.flowers.length)] });
      }
    }
    if (flowers.length) {
      const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.011, 0), new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.12 }), flowers.length);
      const col = new THREE.Color();
      flowers.forEach((f, i) => { im.setMatrixAt(i, f.m); im.setColorAt(i, col.set(f.c)); });
      group.add(im);
    }
  }
  // The theme's own little things (lanterns, pumpkins, shells …) ------------------------------
  const props = buildProps(shape, pal, cfg, small);
  if (props) group.add(props);
  return { group, pickables };
}

// ---- tree shapes ---------------------------------------------------------------------------------
const ni = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (...gs) => mergeGeometries(gs.map(ni));
/** A weighted pick: kinds = { palm: 0.8, round: 0.2 }, r in [0, 1). */
function pickKind(kinds, r) {
  const total = Object.values(kinds).reduce((a, b) => a + b, 0);
  let x = r * total;
  for (const [k, w] of Object.entries(kinds)) { x -= w; if (x < 0) return k; }
  return Object.keys(kinds)[0];
}
// Trunk stretch [width, height] per crown shape (missing = the usual trunk; null = no trunk).
const TRUNK = { palm: [0.75, 2.3], flat: [0.9, 1.5], tall: [1, 1.2], cactus: [0, 0] };
const CROWNS = {
  round: () => new THREE.IcosahedronGeometry(0.062, 0).translate(0, 0.12, 0),
  pine: () => merge(
    new THREE.ConeGeometry(0.062, 0.11, 6).translate(0, 0.1, 0),
    new THREE.ConeGeometry(0.045, 0.09, 6).translate(0, 0.165, 0)),
  // a fluffy cloud of blossom
  blossom: () => merge(
    new THREE.IcosahedronGeometry(0.05, 0).translate(0, 0.13, 0),
    new THREE.IcosahedronGeometry(0.04, 0).translate(0.042, 0.108, 0.016),
    new THREE.IcosahedronGeometry(0.04, 0).translate(-0.036, 0.112, -0.026),
    new THREE.IcosahedronGeometry(0.036, 0).translate(0.006, 0.1, -0.046),
    new THREE.IcosahedronGeometry(0.034, 0).translate(-0.01, 0.168, 0.012)),
  // a tall oval, like a poplar in autumn
  tall: () => new THREE.IcosahedronGeometry(0.05, 0).scale(1, 1.75, 1).translate(0, 0.17, 0),
  // a wide flat top on a tall trunk (savanna tree)
  flat: () => merge(
    new THREE.IcosahedronGeometry(0.078, 0).scale(1, 0.3, 1).translate(0, 0.128, 0),
    new THREE.IcosahedronGeometry(0.05, 0).scale(1, 0.3, 1).translate(0.02, 0.145, -0.01)),
  // a cactus with two arms
  cactus: () => merge(
    new THREE.CylinderGeometry(0.019, 0.022, 0.15, 7).translate(0, 0.07, 0),
    new THREE.SphereGeometry(0.019, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.145, 0),
    new THREE.CylinderGeometry(0.011, 0.011, 0.04, 6).rotateZ(Math.PI / 2).translate(0.03, 0.07, 0),
    new THREE.CylinderGeometry(0.011, 0.011, 0.05, 6).translate(0.05, 0.09, 0),
    new THREE.CylinderGeometry(0.01, 0.01, 0.034, 6).rotateZ(Math.PI / 2).translate(-0.028, 0.05, 0),
    new THREE.CylinderGeometry(0.01, 0.01, 0.042, 6).translate(-0.045, 0.067, 0)),
  // palm fronds fanned out at the top of a tall trunk
  palm: () => merge(
    new THREE.IcosahedronGeometry(0.022, 0).translate(0, 0.186, 0),
    ...Array.from({ length: 7 }, (_, i) => new THREE.ConeGeometry(0.02, 0.1, 4).scale(1, 1, 0.35)
      .rotateZ(-Math.PI / 2 - 0.4).translate(0.05, 0.172, 0).rotateY((i / 7) * Math.PI * 2 + 0.3))),
};

// ---- theme props ----------------------------------------------------------------------------------
// Each kind: geo (made once per planet), colours (a list, or a palette key), size range, and an
// optional glow (a second, lit shape at the same spot, e.g. a lantern's light).
const PROP_KINDS = {
  lantern: {
    geo: () => merge(
      new THREE.BoxGeometry(0.024, 0.012, 0.024).translate(0, 0.006, 0),
      new THREE.BoxGeometry(0.01, 0.034, 0.01).translate(0, 0.029, 0),
      new THREE.BoxGeometry(0.026, 0.006, 0.026).translate(0, 0.046, 0),
      new THREE.ConeGeometry(0.024, 0.016, 4).rotateY(Math.PI / 4).translate(0, 0.07, 0)),
    glow: () => new THREE.BoxGeometry(0.016, 0.014, 0.016).translate(0, 0.056, 0),
    glowColour: '#ffd27a', colours: 'rock', size: [0.9, 1.2],
  },
  stone: { geo: () => new THREE.DodecahedronGeometry(0.016, 0).scale(1, 0.5, 1.2), colours: 'rock', size: [0.7, 1.4] },
  pumpkin: {
    geo: () => merge(
      new THREE.SphereGeometry(0.022, 9, 6).scale(1, 0.72, 1).translate(0, 0.014, 0),
      new THREE.CylinderGeometry(0.003, 0.004, 0.014, 5).translate(0, 0.034, 0)),
    colours: ['#f08a2a', '#e8782a', '#ffa83a', '#d9662a'], size: [0.7, 1.4],
  },
  leafpile: { geo: () => new THREE.IcosahedronGeometry(0.03, 0).scale(1, 0.32, 1), colours: 'leaves', size: [0.7, 1.5] },
  mesa: {
    geo: () => merge(
      new THREE.CylinderGeometry(0.036, 0.052, 0.13, 7).translate(0, 0.06, 0),
      new THREE.CylinderGeometry(0.044, 0.036, 0.022, 7).translate(0, 0.135, 0)),
    colours: 'rock', size: [0.8, 1.5],
  },
  boulder: { geo: () => new THREE.DodecahedronGeometry(0.026, 0).scale(1, 0.75, 1), colours: 'rock2', size: [0.6, 1.4] },
  shell: {
    geo: () => new THREE.SphereGeometry(0.011, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1.3),
    colours: ['#fff0e6', '#ffc2b0', '#ffd9a8', '#ffe8f0'], size: [0.7, 1.3],
  },
  coral: {
    geo: () => merge(
      new THREE.ConeGeometry(0.008, 0.022, 5).translate(0, 0.011, 0),
      new THREE.ConeGeometry(0.007, 0.018, 5).translate(0, 0.009, 0).rotateZ(0.6).translate(0.007, 0, 0),
      new THREE.ConeGeometry(0.007, 0.016, 5).translate(0, 0.008, 0).rotateX(-0.6).translate(0, 0, -0.007)),
    colours: ['#ff6a8a', '#ff9a5a', '#c07aff', '#ffd84d', '#ff7ad0'], size: [0.9, 1.4],
  },
};
const WHERE = {
  land: (shape, h) => (shape.sea ? h > 0.014 : h > -0.01) && h < 0.06,
  beach: (shape, h) => shape.sea && h > 0.001 && h < 0.013,
  shallow: (shape, h) => shape.sea && h > -0.034 && h < -0.01,
  high: (shape, h) => h > 0.04 && h < 0.1,
};

function buildProps(shape, pal, cfg, small) {
  const list = themeOf(cfg.style).props;
  if (!list.length) return null;
  const rnd = mulberry32(cfg.seed + 11), dir = new THREE.Vector3();
  const group = new THREE.Group();
  for (const { kind, count, where } of list) {
    const K = PROP_KINDS[kind], ok = WHERE[where];
    if (!K || !ok) continue;
    const want = Math.round(count * (small ? 0.6 : 1)), mats = [];
    for (let tries = 0; mats.length < want && tries < want * 60; tries++) {
      randomDir(rnd, dir);
      const h = shape.height(dir.x, dir.y, dir.z);
      if (!ok(shape, h) || shape.snowAt(dir.y, h, 0) > 0.3 || shape.nearSite(dir.x, dir.y, dir.z, 1.15)) continue;
      let sc = K.size[0] + rnd() * (K.size[1] - K.size[0]);
      if (where === 'shallow') sc = Math.min(sc, (-h - 0.003) / 0.022); // stays under the water (coral is 0.022 tall)
      mats.push(standAt(shape, dir, new THREE.Vector3().setScalar(sc), rnd() * 6.3, where === 'shallow' ? 0 : 0.003, new THREE.Matrix4()));
    }
    if (!mats.length) continue;
    const colours = Array.isArray(K.colours) ? K.colours : [].concat(pal[K.colours]);
    const im = new THREE.InstancedMesh(K.geo(), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), mats.length);
    const col = new THREE.Color();
    mats.forEach((m, i) => {
      im.setMatrixAt(i, m);
      const c = colours[Math.floor(rnd() * colours.length)];
      im.setColorAt(i, col.set(c).multiplyScalar(0.9 + rnd() * 0.2));
    });
    im.castShadow = where !== 'shallow'; im.receiveShadow = true;
    group.add(im);
    if (K.glow) {
      const g = new THREE.InstancedMesh(K.glow(), new THREE.MeshStandardMaterial({ color: K.glowColour, emissive: K.glowColour, emissiveIntensity: 1.4 }), mats.length);
      mats.forEach((m, i) => g.setMatrixAt(i, m));
      group.add(g);
    }
  }
  return group;
}

/** Nearest spot on dry land to lat/lon (searches outward), or null. */
export function findLand(shape, lat, lon) {
  for (let ring = 0; ring <= 30; ring += 3) {
    for (let a = 0; a < 360; a += ring ? 30 : 360) {
      const la = lat + Math.sin(a * D2R) * ring, lo = lon + Math.cos(a * D2R) * ring;
      const d = surfaceDir(la, lo);
      const h = shape.height(d.x, d.y, d.z);
      if ((!shape.sea || h > 0.015) && h < 0.08 && !shape.nearSite(d.x, d.y, d.z, 1.1)) return { lat: la, lon: lo };
    }
  }
  return null;
}
