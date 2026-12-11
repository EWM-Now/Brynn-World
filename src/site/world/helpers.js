// Shape and material helpers for building the little low-poly world.
import * as THREE from 'three';

export const R = 2;                // planet radius
export const D2R = Math.PI / 180;

// Plain materials are shared by colour (fewer GPU objects). Glowing ones are made fresh,
// because some get animated individually (marquee bulbs, crystals).
const matCache = new Map();
export function mat(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true }));
  return matCache.get(color);
}
export const glow = (color, intensity = 1) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, emissive: color, emissiveIntensity: intensity });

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

export const ease = (p) => 1 - Math.pow(1 - p, 3);
export const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
export const rand = (a, b) => a + Math.random() * (b - a);

let dot;
/** Soft round dot, used for stars and sparkles. */
export function dotTexture() {
  if (dot) return dot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(c));
}

// ---- positions on the planet ---------------------------------------------------
// lat/lon in degrees. At the start the camera faces lon -90; lon 0 is the right edge, lon 180 the left.
export function surfaceDir(lat, lon) {
  const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
  return new THREE.Vector3(-Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
}
/** The direction along the surface towards the south pole. */
export const southOf = (n) => new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y).normalize();
