// Shape and material helpers for the low-poly buildings, plus small maths helpers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const R = 2;                // planet radius (sea level)
export const D2R = Math.PI / 180;

// Plain materials are shared by colour (fewer GPU objects) and survive planet rebuilds.
// Glowing ones are made fresh, because some get animated on their own (bulbs, crystals).
const matCache = new Map();
export function mat(color) {
  if (!matCache.has(color)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.72, flatShading: true });
    m.userData.shared = true;
    matCache.set(color, m);
  }
  return matCache.get(color);
}
export const glow = (color, intensity = 1) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, flatShading: true, emissive: color, emissiveIntensity: intensity });

export function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  return m;
}
export const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
export const cyl = (rt, rb, h, m, x, y, z, seg = 12) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
export function cone(r, h, m, x, y, z, seg = 4) {
  const c = mesh(new THREE.ConeGeometry(r, h, seg), m, x, y, z);
  if (seg === 4) c.rotation.y = Math.PI / 4; // square roofs line up with the walls
  return c;
}
/** Triangular roof: base at y, apex at y + h, running front to back. */
export function prism(w, h, d, m, y = 0) {
  const g = new THREE.CylinderGeometry(1, 1, d, 3);
  g.rotateX(-Math.PI / 2); g.scale(w / 1.732, h / 1.5, 1); g.translate(0, h / 3 + y, 0);
  return new THREE.Mesh(g, m);
}
export const group = (...kids) => { const g = new THREE.Group(); if (kids.length) g.add(...kids); return g; };

/**
 * Merge every still part of a model into one mesh per material: a building made of
 * 40 boxes becomes ~6 draw calls. Parts listed in `keep` (things that move) stay separate.
 */
export function bake(root, keep = []) {
  const keepSet = new Set(keep);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const byMat = new Map(), gone = [], rel = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o === root) return;
    for (let p = o; p && p !== root; p = p.parent) if (keepSet.has(p)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
    gone.push(o);
  });
  for (const o of gone) { o.parent.remove(o); o.geometry.dispose(); }
  for (const [m, geos] of byMat) {
    const merged = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    root.add(new THREE.Mesh(merged, m));
  }
  return root;
}

/** Free a planet's GPU memory (shared materials are kept for the next planet). */
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.isCSS2DObject) o.element.remove();
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData.shared) continue;
      for (const v of Object.values(m)) if (v?.isTexture && !v.userData.shared) v.dispose();
      m.dispose();
    }
  });
}

export const ease = (p) => 1 - Math.pow(1 - p, 3);
export const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
export const rand = (a, b) => a + Math.random() * (b - a);

let dot;
/** Soft round dot, used for sparkles. */
export function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  dot = new THREE.CanvasTexture(c);
  dot.userData.shared = true;
  return dot;
}

// ---- positions on the planet ---------------------------------------------------
// lat/lon in degrees. At the start the camera faces lon -90; lon 0 is the right edge, lon 180 the left.
export function surfaceDir(lat, lon) {
  const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
  return new THREE.Vector3(-Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
}
/** The direction along the surface towards the south pole. */
export const southOf = (n) => {
  const s = new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y);
  return s.lengthSq() < 1e-6 ? new THREE.Vector3(0, 0, 1) : s.normalize();
};
