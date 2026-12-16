// The planet's sky-level features: atmosphere glow, puffy clouds, rings and the moon.
import * as THREE from 'three';
import { R, rand } from './helpers.js';
import { mulberry32 } from './noise.js';

// The sun sits up and to the right of the camera (see engine.js), so in view space
// this is the direction light comes from. The atmosphere is brighter on that side.
export const SUN_VIEW_DIR = new THREE.Vector3(5, 4, 3).normalize();

/** A thin glowing rim hugging the planet, plus a soft halo around it. */
export function buildAtmosphere(pal) {
  const vert = 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  const shared = { c: { value: pal.atmo.clone() }, sun: { value: SUN_VIEW_DIR } };
  const rim = new THREE.Mesh(new THREE.SphereGeometry(R * 1.045, 96, 64), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: vert,
    fragmentShader: `uniform vec3 c; uniform vec3 sun; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - max(dot(vN, vV), 0.0), 3.2);
        float lit = 0.35 + 0.75 * max(dot(vN, sun), 0.0);
        gl_FragColor = vec4(c * f * lit * 1.3, f);
        #include <colorspace_fragment>
      }`,
  }));
  // Halo: brightness depends on how close each view ray passes to the planet's centre.
  const halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.3, 64, 48), new THREE.ShaderMaterial({
    uniforms: { ...shared, inner: { value: R * 0.99 }, outer: { value: R * 1.3 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    vertexShader: 'varying vec3 vPos; varying vec3 vCenter; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vPos = mv.xyz; vCenter = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 c; uniform vec3 sun; uniform float inner, outer; varying vec3 vPos; varying vec3 vCenter;
      void main() {
        vec3 dir = normalize(vPos);
        float along = dot(vCenter, dir);
        vec3 closest = dir * along - vCenter;
        float k = 1.0 - smoothstep(inner, outer, length(closest));
        k *= k;
        float lit = 0.45 + 0.75 * max(dot(normalize(closest), sun), 0.0);
        gl_FragColor = vec4(c * k * lit * 0.85, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  rim.renderOrder = 2; halo.renderOrder = 2;
  const g = new THREE.Group();
  g.add(halo, rim);
  return g;
}

/** Puffy low-poly clouds drifting around the planet. They cast soft shadows on the ground. */
export function buildClouds(pal, seed, small, amount = 1) {
  const rnd = mulberry32(seed + 55);
  const count = Math.round((small ? 14 : 22) * amount), puffs = 6;
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const material = new THREE.MeshStandardMaterial({ color: pal.cloud, roughness: 1, flatShading: true, transparent: true, opacity: 0.9, emissive: pal.cloud, emissiveIntensity: 0.12 });
  const im = new THREE.InstancedMesh(geo, material, count * puffs);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let i = 0;
  for (let c = 0; c < count; c++) {
    const z = rnd() * 1.6 - 0.8, a = rnd() * 6.283, r = Math.sqrt(1 - z * z);
    dir.set(r * Math.cos(a), z, r * Math.sin(a));
    t1.crossVectors(dir, up).normalize(); t2.crossVectors(dir, t1);
    q.setFromUnitVectors(up, dir);
    const alt = R + 0.5 + rnd() * 0.18, size = 0.6 + rnd() * 0.5;
    for (let k = 0; k < puffs; k++) {
      const along = (k - puffs / 2 + 0.5) * 0.075 * size + (rnd() - 0.5) * 0.04, side = (rnd() - 0.5) * 0.08 * size;
      const ps = (0.05 + rnd() * 0.035) * size * (1 - Math.abs(k - puffs / 2 + 0.5) / puffs);
      p.copy(dir).multiplyScalar(alt).addScaledVector(t1, along).addScaledVector(t2, side).addScaledVector(dir, ps * 0.3);
      s.set(ps * 1.25, ps * 0.85, ps * 1.1);
      im.setMatrixAt(i++, m.compose(p, q, s));
    }
  }
  im.castShadow = true;
  im.renderOrder = 3;
  const pivot = new THREE.Group();
  pivot.rotation.z = 0.25;
  pivot.add(im);
  return { group: pivot, spin: im };
}

/** Rings: a flat band with a striped texture. */
export function buildRings(pal, seed) {
  const rnd = mulberry32(seed + 77);
  const inner = R * 1.6, outer = R * 2.45;
  const geo = new THREE.RingGeometry(inner, outer, 180, 1);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - inner) / (outer - inner), 0.5);
  const c = document.createElement('canvas'); c.width = 512; c.height = 4;
  const g = c.getContext('2d');
  for (let x = 0; x < 512;) {
    const w = 2 + Math.floor(rnd() * 22);
    const fade = Math.min(1, x / 40, (512 - x) / 40);
    g.globalAlpha = (0.15 + rnd() * 0.7) * fade;
    g.fillStyle = pal.ring[Math.floor(rnd() * pal.ring.length)];
    g.fillRect(x, 0, w, 4);
    x += w;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ring = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1,
    emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25,
  }));
  ring.rotation.set(-Math.PI / 2 + 0.38, 0.22, 0);
  ring.receiveShadow = true;
  ring.renderOrder = 4;
  return ring;
}

function moonTexture(pal, seed) {
  const rnd = mulberry32(seed + 99);
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = pal.moon[0]; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) {
    const r = Math.pow(rnd(), 2) * 22 + 3, x = rnd() * W, y = H * 0.08 + rnd() * H * 0.84;
    const grd = g.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,.35)'); grd.addColorStop(0.65, pal.moon[1]); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.55; g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMoon(pal, seed, { dist = 5.4, tilt = 0 } = {}) {
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24), new THREE.MeshStandardMaterial({ map: moonTexture(pal, seed), roughness: 0.95, emissive: '#ffffff', emissiveIntensity: 0.06 }));
  moon.castShadow = true;
  const holder = new THREE.Group();
  holder.add(moon);
  moon.position.set(dist, 0, 0);
  const orbit = new THREE.Group();
  orbit.rotation.set(0.35 + tilt, rand(0, 6), 0.2);
  orbit.add(holder);
  return { orbit, holder, moon };
}
