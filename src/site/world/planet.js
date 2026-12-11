// The pink cratered moon, its glow, and the starfield.
import * as THREE from 'three';
import { R, rand, dotTexture } from './helpers.js';

/** Paints the moon's surface on a canvas (no image download needed). */
function moonTexture(small) {
  const W = small ? 1024 : 2048, H = W / 2, k = W / 2048;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f4b9d8'; g.fillRect(0, 0, W, H);

  const blob = (x, y, r, color) => {
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  for (let i = 0; i < 70; i++) blob(rand(0, W), rand(0, H), rand(60, 260) * k, Math.random() < 0.5 ? 'rgba(226,110,175,.28)' : 'rgba(255,236,248,.35)');

  for (let i = 0; i < 650; i++) {
    const r = (Math.pow(Math.random(), 2.2) * 46 + 5) * k;
    const x = rand(0, W), y = rand(H * 0.04, H * 0.96);
    const stretch = 1 / Math.max(Math.cos((y / H - 0.5) * Math.PI), 0.25); // keeps craters round on the sphere
    for (const dx of [0, -W, W]) { // wrap around the seam
      if (x + dx + r * stretch < 0 || x + dx - r * stretch > W) continue;
      g.save(); g.translate(x + dx, y); g.scale(stretch, 1);
      const grd = g.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r);
      grd.addColorStop(0, 'rgba(255,225,242,.55)'); grd.addColorStop(0.7, 'rgba(222,104,168,.45)'); grd.addColorStop(1, 'rgba(222,104,168,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,245,252,.45)'; g.lineWidth = Math.max(1.5, r * 0.18);
      g.beginPath(); g.arc(0, 0, r * 0.92, Math.PI * 0.85, Math.PI * 2.15); g.stroke();
      g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function atmosphere() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.2, 48, 48),
    new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color('#ff7ccb') } },
      vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; varying vec3 vN; void main(){ float i = pow(max(0.0, 0.68 - dot(vN, vec3(0.0, 0.0, 1.0))), 3.0); gl_FragColor = vec4(c * i * 0.9, i); }',
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }),
  );
}

function starfield(n = 1400) {
  const pos = new Float32Array(n * 3), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(rand(45, 110)); pos.set([v.x, v.y, v.z], i * 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, map: dotTexture(), transparent: true, depthWrite: false, opacity: 0.9 }));
}

export function createPlanet(scene, { small = false } = {}) {
  const globe = new THREE.Group();
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(R, small ? 64 : 96, small ? 48 : 64),
    new THREE.MeshStandardMaterial({ map: moonTexture(small), roughness: 0.95, emissive: '#ff8cc6', emissiveIntensity: 0.12 }),
  );
  globe.add(planet);
  const stars = starfield(small ? 900 : 1400);
  scene.add(globe, atmosphere(), stars);
  return { globe, planet, stars };
}
