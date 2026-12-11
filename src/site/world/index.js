// The 3D planet engine: renderer, camera, drag/zoom, hover & click, animations, and the frame loop.
// Buildings (buildings.js) and props (props.js) plug in through the `ctx` object below.
//
// Talks to panels.js with window events:
//   world:open  (planet → page)  a building was clicked; open its panel
//   world:goto  (page → planet)  a bottom-bar button was clicked; fly there
//   world:closed (page → planet) the panel was closed; zoom back out
//   brynn:live  (page → planet)  Twitch live status
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { R, D2R, ease, easeInOut, rand, dotTexture, surfaceDir, southOf } from './helpers.js';
import { createPlanet } from './planet.js';
import { addBuildings } from './buildings.js';
import { addProps } from './props.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function webglAvailable() {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
}

export function startWorld() {
  if (!webglAvailable()) { document.body.classList.add('no-webgl'); return; }
  document.body.classList.add('webgl');
  const container = document.getElementById('world');
  const small = Math.min(innerWidth, innerHeight) < 700; // phones get a lighter planet

  // ---- renderer, scene, camera ---------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 1.75));
  renderer.setSize(innerWidth, innerHeight);
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(innerWidth, innerHeight);
  labelRenderer.domElement.className = 'label-layer';
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 300);
  // Far enough back that the planet and its buildings fit the screen width.
  const homeDistance = () => Math.max(9.5, 3.5 / (Math.tan(20 * D2R) * Math.min(innerWidth / innerHeight, 1.2)));
  camera.position.set(0, 1.2, homeDistance());
  scene.add(camera);

  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.07, enablePan: false, rotateSpeed: 0.55,
    minDistance: 4.6, maxDistance: 24, autoRotate: !reduceMotion, autoRotateSpeed: 0.45,
  });

  // The sun is attached to the camera, so whichever side you look at is lit.
  scene.add(new THREE.HemisphereLight('#ffe1f2', '#2b2160', 1.25));
  const sun = new THREE.DirectionalLight('#ffffff', 2.1);
  sun.position.set(5, 4, 3);
  camera.add(sun);

  const { globe, planet, stars } = createPlanet(scene, { small });

  // ---- animation helpers -----------------------------------------------------
  const tweens = [];
  const frameHooks = [];
  const tween = (ms, fn, done) => tweens.push({ t0: performance.now(), ms: reduceMotion ? Math.min(ms, 250) : ms, fn, done });

  function sparkle(at, color = '#fff2a8', n = 26, spread = 0.7) {
    const pos = new Float32Array(n * 3);
    const vel = Array.from({ length: n }, () => new THREE.Vector3().randomDirection().multiplyScalar(rand(0.3, 1) * spread));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color, size: 0.09, map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, m);
    scene.add(pts);
    tween(900, (p) => {
      const e = ease(p);
      for (let i = 0; i < n; i++) pos.set([at.x + vel[i].x * e, at.y + vel[i].y * e, at.z + vel[i].z * e], i * 3);
      geo.attributes.position.needsUpdate = true;
      m.opacity = 1 - p;
    }, () => { scene.remove(pts); geo.dispose(); m.dispose(); });
  }

  const worldTop = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).addScaledVector(o.userData.normal, 0.1);

  function boop(o) { // squash & stretch
    const inner = o.userData.inner;
    tween(650, (p) => { const k = Math.sin(p * Math.PI * 3) * (1 - p) * 0.28; inner.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6); }, () => inner.scale.set(1, 1, 1));
  }

  let flying = false;
  function flyTo(normal, distance, done) {
    const fromDir = camera.position.clone().normalize(), fromLen = camera.position.length();
    const toDir = normal.clone().addScaledVector(southOf(normal), 0.35).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(fromDir, toDir), qt = new THREE.Quaternion();
    flying = true; controls.autoRotate = false; controls.enabled = false;
    tween(1000, (p) => {
      const e = easeInOut(p);
      qt.identity().slerp(q, e);
      camera.position.copy(fromDir).applyQuaternion(qt).multiplyScalar(fromLen + (distance - fromLen) * e);
      camera.lookAt(0, 0, 0);
    }, () => { flying = false; controls.enabled = true; controls.update(); done?.(); });
  }

  // ---- things on the surface ---------------------------------------------------
  const basis = new THREE.Matrix4();
  /** Stand obj upright on the planet at lat/lon, front (+Z) facing south. */
  function plant(obj, lat, lon, { lift = 0, turn = 0 } = {}) {
    const n = surfaceDir(lat, lon), z = southOf(n);
    basis.makeBasis(new THREE.Vector3().crossVectors(n, z), n, z);
    obj.quaternion.setFromRotationMatrix(basis);
    if (turn) obj.rotateY(turn);
    obj.position.copy(n).multiplyScalar(R + lift);
    obj.userData.normal = n;
    globe.add(obj);
    return obj;
  }

  const things = [];          // everything that reacts to hover/click
  const hitTargets = [planet];
  const byId = {};
  let hovered = null, panelOpen = false;

  /**
   * Put a clickable thing on the planet.
   * place: opens that panel · onClick: custom action · label: floating name
   * size: '' | 'big' | 'small' (small labels only show when facing the camera)
   */
  function makeThing(inner, { id, lat, lon, lift = 0, turn = 0, label, labelY, labelAt, color = '#fff', size = '', hover = 1.12, onClick, place, atCenter = false }) {
    const outer = new THREE.Group();
    const top = labelY ?? new THREE.Box3().setFromObject(inner).max.y;
    outer.add(inner);
    plant(outer, lat, lon, { lift, turn });
    if (atCenter) outer.position.set(0, 0, 0); // shapes built around the planet's centre (the town)
    Object.assign(outer.userData, { id, inner, onClick, place, hoverTarget: 1, hoverScale: hover, busy: false });
    inner.traverse((o) => { if (o.isMesh) { o.userData.owner = outer; hitTargets.push(o); } });

    if (label) {
      const div = document.createElement('div');
      div.className = `place-label ${size}`;
      div.style.color = color;
      div.textContent = label;
      div.addEventListener('click', (e) => { e.stopPropagation(); if (!flying && !panelOpen) activate(outer); });
      div.addEventListener('pointerenter', () => setHover(outer));
      div.addEventListener('pointerleave', () => setHover(null));
      const lo = new CSS2DObject(div);
      lo.position.copy(labelAt ?? new THREE.Vector3(0, top + 0.1, 0));
      outer.add(lo);
      Object.assign(outer.userData, { labelEl: div, labelShown: true, labelMinDot: size === 'small' ? 0.8 : 0.08 });
    }
    things.push(outer);
    if (id) byId[id] = outer;
    return outer;
  }

  function activate(o) {
    const d = o.userData;
    if (!d.place) return d.onClick?.(o);
    sparkle(worldTop(o), '#ffe9a8', 30);
    boop(o);
    flyTo(d.normal, Math.max(7, homeDistance() * 0.62), () => {
      panelOpen = true;
      window.dispatchEvent(new CustomEvent('world:open', { detail: d.place }));
    });
  }

  const ctx = { scene, globe, plant, makeThing, tween, sparkle, boop, worldTop, flyTo, onFrame: (fn) => frameHooks.push(fn) };
  addBuildings(ctx);
  addProps(ctx);

  window.addEventListener('world:goto', (e) => { if (byId[e.detail] && !flying) activate(byId[e.detail]); });
  window.addEventListener('world:closed', () => {
    panelOpen = false;
    flyTo(camera.position.clone().normalize(), homeDistance(), () => { controls.autoRotate = !reduceMotion; });
  });

  // ---- pointer: hover + click (a drag is not a click) -------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const canvas = renderer.domElement;
  let mouse = null, downAt = null;

  function setHover(o) {
    if (hovered === o) return;
    if (hovered) { hovered.userData.hoverTarget = 1; hovered.userData.labelEl?.classList.remove('hover'); }
    hovered = o;
    if (o) { o.userData.hoverTarget = o.userData.hoverScale; o.userData.labelEl?.classList.add('hover'); }
    canvas.classList.toggle('pointing', Boolean(o));
  }
  function pick(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(hitTargets, false)[0]?.object.userData.owner || null; // the bare planet has no owner
  }

  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerleave', () => { mouse = null; setHover(null); });
  canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    const start = downAt; downAt = null;
    if (!start || flying || panelOpen) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6 && performance.now() - start.t < 600) {
      const o = pick(e.clientX, e.clientY);
      if (o) activate(o);
    }
  });

  // Pause the slow spin while someone drags; resume a few seconds after they let go.
  let resumeTimer;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(resumeTimer); });
  controls.addEventListener('end', () => {
    resumeTimer = setTimeout(() => { if (!panelOpen && !flying) controls.autoRotate = !reduceMotion; }, 4000);
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    labelRenderer.setSize(innerWidth, innerHeight);
  });

  // ---- frame loop -------------------------------------------------------------
  const camDir = new THREE.Vector3();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    // While a panel covers the planet and nothing is moving, skip drawing entirely (saves battery).
    if (panelOpen && !tweens.length) return;

    const now = performance.now(), t = clock.getElapsedTime();
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i], p = Math.min(1, (now - tw.t0) / tw.ms);
      tw.fn(p);
      if (p >= 1) { tweens.splice(i, 1); tw.done?.(); }
    }
    if (!flying) controls.update();
    if (mouse) { setHover(pick(mouse.x, mouse.y)); mouse = null; }

    camDir.copy(camera.position).normalize();
    for (const o of things) {
      const d = o.userData;
      if (Math.abs(o.scale.x - d.hoverTarget) > 0.001) o.scale.setScalar(o.scale.x + (d.hoverTarget - o.scale.x) * 0.18);
      if (d.labelEl) { // hide labels on the far side of the planet
        const show = d.normal.dot(camDir) > d.labelMinDot;
        if (show !== d.labelShown) { d.labelShown = show; d.labelEl.classList.toggle('hidden', !show); }
      }
    }
    for (const fn of frameHooks) fn(t);
    stars.rotation.y = t * 0.005;

    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });
}
