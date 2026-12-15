// Space around the planet: a soft nebula, twinkling stars, and the odd shooting star.
import * as THREE from 'three';
import { rand } from './helpers.js';

const NOISE_GLSL = `
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }`;

function nebula() {
  const uniforms = {
    base: { value: new THREE.Color('#070a1e') },
    c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() },
  };
  const m = new THREE.Mesh(new THREE.SphereGeometry(160, 48, 24), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 base, c1, c2, c3; varying vec3 vP; ${NOISE_GLSL}
      void main() {
        vec3 p = vP * 2.4;
        float a = fbm(p), b = fbm(p * 1.6 + 7.0), c = fbm(p * 0.8 - 3.0);
        vec3 col = base;
        col += c1 * smoothstep(0.48, 0.82, a) * 0.5;
        col += c2 * smoothstep(0.5, 0.85, b) * 0.4;
        col += c3 * smoothstep(0.55, 0.9, a * c * 1.7) * 0.45;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = -10;
  return { mesh: m, uniforms };
}

function stars(n, pixelRatio) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n);
  const v = new THREE.Vector3(), c = new THREE.Color();
  const tints = ['#ffffff', '#ffffff', '#cfe0ff', '#ffd6ec', '#fff1c8'];
  for (let i = 0; i < n; i++) {
    v.randomDirection().multiplyScalar(rand(60, 140));
    pos.set([v.x, v.y, v.z], i * 3);
    c.set(tints[i % tints.length]).multiplyScalar(rand(0.5, 1.4));
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = Math.random() < 0.06 ? rand(4, 7) : rand(1.5, 3.4);
    phase[i] = rand(0, 6.3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  const uniforms = { uTime: { value: 0 }, uScale: { value: pixelRatio } };
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `attribute float size; attribute float phase; uniform float uTime, uScale; varying vec3 vC; varying float vA;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vA = 0.6 + 0.4 * sin(uTime * (1.2 + fract(phase) * 1.6) + phase);
        gl_PointSize = size * uScale * (0.75 + vA * 0.35);
        vC = color;
      }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; gl_FragColor = vec4(vC * vA * a, a);
        #include <colorspace_fragment>
      }`,
  }));
  pts.renderOrder = -9;
  return { points: pts, uniforms };
}

/** Shooting stars live on the camera so they always streak across the view. */
function shootingStars(camera, tween) {
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  let next = 4 + Math.random() * 6;
  return (t) => {
    if (t < next) return;
    next = t + 7 + Math.random() * 10;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1.6, 1.6, 1.8, 0, 0, 0]), 3));
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    camera.add(line);
    const z = -70, x0 = rand(-40, 40), y0 = rand(10, 28), dx = rand(-1, 1) > 0 ? -1 : 1;
    const len = rand(6, 12), speed = rand(26, 40);
    tween(1100, (p) => {
      const hx = x0 + dx * speed * p, hy = y0 - speed * 0.45 * p;
      geo.attributes.position.array.set([hx, hy, z, hx - dx * len * (1 - p * 0.5), hy + len * 0.45 * (1 - p * 0.5), z]);
      geo.attributes.position.needsUpdate = true;
      mat.opacity = Math.sin(p * Math.PI);
    }, () => { camera.remove(line); geo.dispose(); });
  };
}

export function createSky(scene, camera, tween, { small, pixelRatio }) {
  const neb = nebula();
  const st = stars(small ? 1100 : 2200, pixelRatio);
  scene.add(neb.mesh, st.points);
  const shoot = shootingStars(camera, tween);
  let on = true;
  return {
    /** Hide or show the whole sky (stars, nebula, shooting stars). */
    setVisible(v) { on = v; neb.mesh.visible = v; st.points.visible = v; },
    setColors(sky) { neb.uniforms.c1.value.set(sky[0]); neb.uniforms.c2.value.set(sky[1]); neb.uniforms.c3.value.set(sky[2]); },
    setPixelRatio(pr) { st.uniforms.uScale.value = pr; },
    update(t, reduceMotion) {
      st.uniforms.uTime.value = t;
      st.points.rotation.y = t * 0.004;
      if (!reduceMotion && on) shoot(t);
    },
  };
}
