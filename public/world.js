// Brynn.World 3D planet. Drag to spin, scroll/pinch to zoom, click anything.
// Buildings fly the camera over and open a panel (via a 'world:open' event that app.js handles);
// small things (trees, rocket, fountain, stardust…) do something fun on the spot.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const R = 2;                       // planet radius
const D2R = Math.PI / 180;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function webglAvailable() {
  try { const c = document.createElement('canvas'); return Boolean(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
}

if (webglAvailable()) init();
else document.body.classList.add('no-webgl');

function init() {
  document.body.classList.add('webgl');
  const container = document.getElementById('world');

  // ---- renderer, scene, camera ------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(innerWidth, innerHeight);
  Object.assign(labelRenderer.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 300);
  // far enough back that the planet and its buildings fit the screen width
  const homeDistance = () => Math.max(9.5, 3.5 / (Math.tan(20 * D2R) * Math.min(innerWidth / innerHeight, 1.2)));
  camera.position.set(0, 1.2, homeDistance());
  scene.add(camera);

  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.07, enablePan: false, rotateSpeed: 0.55,
    minDistance: 4.6, maxDistance: 24, autoRotate: !reduceMotion, autoRotateSpeed: 0.45,
  });

  // Light follows the camera so whichever side you look at is lit.
  scene.add(new THREE.HemisphereLight('#ffe1f2', '#2b2160', 1.25));
  const sun = new THREE.DirectionalLight('#ffffff', 2.1);
  sun.position.set(5, 4, 3);
  camera.add(sun);

  // ---- shared helpers ----------------------------------------------------
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...o });
  const glow = (color, intensity = 1) => mat(color, { emissive: color, emissiveIntensity: intensity });
  const mesh = (geo, material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); return m; };
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (rt, rb, h, m, x, y, z, seg = 12) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
  const cone = (r, h, m, x, y, z, seg = 4) => { const c = mesh(new THREE.ConeGeometry(r, h, seg), m, x, y, z); if (seg === 4) c.rotation.y = Math.PI / 4; return c; };
  function prism(w, h, d, m, y = 0) { // triangular roof, base at y, apex at y+h
    const g = new THREE.CylinderGeometry(1, 1, d, 3);
    g.rotateX(-Math.PI / 2); g.scale(w / 1.732, h / 1.5, 1); g.translate(0, h / 3 + y, 0);
    return new THREE.Mesh(g, m);
  }
  const ease = (p) => 1 - Math.pow(1 - p, 3);
  const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const rand = (a, b) => a + Math.random() * (b - a);

  function dotTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  const DOT = dotTexture();

  // ---- the planet --------------------------------------------------------
  const globe = new THREE.Group();
  scene.add(globe);

  function moonTexture() {
    const W = 2048, H = 1024;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#f4b9d8'; g.fillRect(0, 0, W, H);
    const blob = (x, y, r, color) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    };
    for (let i = 0; i < 70; i++) blob(rand(0, W), rand(0, H), rand(60, 260), Math.random() < 0.5 ? 'rgba(226,110,175,.28)' : 'rgba(255,236,248,.35)');
    for (let i = 0; i < 650; i++) {
      const r = Math.pow(Math.random(), 2.2) * 46 + 5;
      const x = rand(0, W), y = rand(H * 0.04, H * 0.96);
      const stretch = 1 / Math.max(Math.cos((y / H - 0.5) * Math.PI), 0.25); // keep craters round on the sphere
      for (const dx of [0, -W, W]) {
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
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return tex;
  }

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(R, 96, 64),
    new THREE.MeshStandardMaterial({ map: moonTexture(), roughness: 0.95, emissive: '#ff8cc6', emissiveIntensity: 0.12 }),
  );
  globe.add(planet);

  // pink atmosphere glow
  scene.add(new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.2, 64, 64),
    new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color('#ff7ccb') } },
      vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; varying vec3 vN; void main(){ float i = pow(max(0.0, 0.68 - dot(vN, vec3(0.0, 0.0, 1.0))), 3.0); gl_FragColor = vec4(c * i * 0.9, i); }',
      side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }),
  ));

  // starfield
  {
    const n = 1400, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(rand(45, 110));
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, map: DOT, color: '#ffffff', transparent: true, depthWrite: false, opacity: 0.9 }));
    scene.add(stars);
  }

  // ---- placing things on the surface ------------------------------------
  // lat/lon in degrees. At the start the camera faces lon -90; lon 0 is the right edge, lon 180 the left.
  function surfaceDir(lat, lon) {
    const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
    return new THREE.Vector3(-Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
  }
  const southOf = (n) => new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y).normalize();
  const _basis = new THREE.Matrix4();
  // Stands obj upright on the surface, with its front (+Z) facing "south".
  function plant(obj, lat, lon, { lift = 0, turn = 0 } = {}) {
    const n = surfaceDir(lat, lon), z = southOf(n), x = new THREE.Vector3().crossVectors(n, z);
    _basis.makeBasis(x, n, z);
    obj.quaternion.setFromRotationMatrix(_basis);
    if (turn) obj.rotateY(turn);
    obj.position.copy(n).multiplyScalar(R + lift);
    obj.userData.normal = n;
    globe.add(obj);
    return obj;
  }

  // ---- interactive things ------------------------------------------------
  const things = [];       // outer groups that react to hover/click
  const hitTargets = [planet];
  const byId = {};

  function makeThing(inner, { id, lat, lon, lift = 0, turn = 0, label, labelY, color = '#fff', size = '', hover = 1.12, onClick, place }) {
    const outer = new THREE.Group();
    const top = labelY ?? new THREE.Box3().setFromObject(inner).max.y;
    outer.add(inner);
    plant(outer, lat, lon, { lift, turn });
    Object.assign(outer.userData, { id, inner, onClick, place, hoverTarget: 1, hoverScale: hover, busy: false });
    inner.traverse((o) => { if (o.isMesh) { o.userData.owner = outer; hitTargets.push(o); } });
    if (label) {
      const div = document.createElement('div');
      div.className = `place-label ${size}`; div.style.color = color; div.textContent = label;
      div.addEventListener('click', (e) => { e.stopPropagation(); activate(outer); });
      div.addEventListener('pointerenter', () => setHover(outer));
      div.addEventListener('pointerleave', () => setHover(null));
      const lo = new CSS2DObject(div); lo.position.set(0, top + 0.1, 0); outer.add(lo);
      outer.userData.labelEl = div; outer.userData.labelShown = true;
    }
    things.push(outer);
    if (id) byId[id] = outer;
    return outer;
  }

  // ---- animation helpers --------------------------------------------------
  const tweens = [];
  const tween = (ms, fn, done) => tweens.push({ t0: performance.now(), ms: reduceMotion ? Math.min(ms, 250) : ms, fn, done });

  function sparkle(at, color = '#fff2a8', n = 26, spread = 0.7) {
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos.set([at.x, at.y, at.z], i * 3); vel.push(new THREE.Vector3().randomDirection().multiplyScalar(rand(0.3, 1) * spread)); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color, size: 0.09, map: DOT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, m); scene.add(pts);
    tween(900, (p) => {
      const e = ease(p);
      for (let i = 0; i < n; i++) pos.set([at.x + vel[i].x * e, at.y + vel[i].y * e, at.z + vel[i].z * e], i * 3);
      geo.attributes.position.needsUpdate = true; m.opacity = 1 - p;
    }, () => { scene.remove(pts); geo.dispose(); m.dispose(); });
  }
  const worldTop = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).addScaledVector(o.userData.normal, 0.1);

  function boop(o) { // squash & stretch
    const inner = o.userData.inner;
    tween(650, (p) => { const k = Math.sin(p * Math.PI * 3) * (1 - p) * 0.28; inner.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6); }, () => inner.scale.set(1, 1, 1));
  }

  // camera flight to look at a spot on the planet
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

  let panelOpen = false;
  function activate(o) {
    const d = o.userData;
    if (d.place) {
      sparkle(worldTop(o), '#ffe9a8', 30);
      boop(o);
      flyTo(d.normal, Math.max(7, homeDistance() * 0.62), () => {
        panelOpen = true;
        window.dispatchEvent(new CustomEvent('world:open', { detail: d.place }));
      });
    } else d.onClick?.(o);
  }

  window.addEventListener('world:goto', (e) => byId[e.detail] && activate(byId[e.detail]));
  window.addEventListener('world:closed', () => {
    panelOpen = false;
    flyTo(camera.position.clone().normalize(), homeDistance(), () => { controls.autoRotate = !reduceMotion; });
  });

  // ---- BUILDINGS (each opens a panel) -----------------------------------
  // 🎭 The Theatre: live stream
  function buildTheatre() {
    const g = new THREE.Group();
    const plum = mat('#4d1344'), plum2 = mat('#6e1f5f'), pink = glow('#ff6fb8', 0.45), dark = mat('#14040f'), red = mat('#d0215f');
    g.add(box(0.72, 0.5, 0.5, plum, 0, 0.25, 0));
    g.add(box(0.54, 0.2, 0.42, plum2, 0, 0.6, 0));
    for (const x of [-0.37, 0.37]) { g.add(box(0.16, 0.8, 0.16, plum2, x, 0.4, 0.18)); g.add(cone(0.13, 0.2, pink, x, 0.9, 0.18)); }
    g.add(mesh(new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), pink, 0, 0.7, 0));
    g.add(mesh(new THREE.OctahedronGeometry(0.05), glow('#ffe066', 1.2), 0, 0.97, 0));
    g.add(box(0.26, 0.3, 0.02, dark, 0, 0.15, 0.255));
    g.add(box(0.09, 0.3, 0.03, red, -0.09, 0.15, 0.26), box(0.09, 0.3, 0.03, red, 0.09, 0.15, 0.26));
    const marquee = box(0.5, 0.09, 0.08, glow('#ffc94d', 0.7), 0, 0.39, 0.28); g.add(marquee);
    const bulbs = [];
    for (let i = 0; i < 9; i++) { const b = mesh(new THREE.SphereGeometry(0.014, 8, 6), glow('#fffbe6', 1.5), -0.22 + i * 0.055, 0.39, 0.325); bulbs.push(b); g.add(b); }
    // spotlight beams, shown only while live
    const beams = new THREE.Group(); beams.visible = false;
    const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe8a3', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const x of [-0.37, 0.37]) {
      const pivot = new THREE.Group(); pivot.position.set(x, 1.0, 0.18);
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.4, 16, 1, true), beamMat); b.position.y = 0.7; b.rotation.x = Math.PI;
      pivot.add(b); beams.add(pivot);
    }
    g.add(beams);
    Object.assign(g.userData, { marquee, bulbs, beams });
    return g;
  }
  const theatre = makeThing(buildTheatre(), { id: 'theatre', place: 'theatre', lat: 12, lon: -18, turn: -0.5, labelY: 1.0, label: '🎭 The Theatre', color: '#e46fd8', size: 'big' });

  // 📚 The Library: VODs & clips
  function buildLibrary() {
    const g = new THREE.Group();
    const stone = mat('#e9c97a'), wall = mat('#b98a32'), trim = mat('#f7e4a9'), roof = mat('#8d5d1d'), door = mat('#4b2a0a');
    g.add(box(0.8, 0.06, 0.58, stone, 0, 0.03, 0));
    g.add(box(0.64, 0.36, 0.42, wall, 0, 0.24, -0.03));
    for (const x of [-0.25, -0.085, 0.085, 0.25]) g.add(cyl(0.03, 0.033, 0.36, trim, x, 0.24, 0.22, 10));
    g.add(box(0.72, 0.05, 0.52, trim, 0, 0.445, 0));
    g.add(prism(0.74, 0.2, 0.52, roof, 0.47));
    g.add(box(0.12, 0.2, 0.02, door, 0, 0.16, 0.185));
    for (const x of [-0.19, 0.19]) g.add(box(0.08, 0.11, 0.02, glow('#ffe7a0', 0.8), x, 0.26, 0.185));
    // a big storybook on the roof
    const book = new THREE.Group(); book.position.set(0, 0.7, 0); book.rotation.z = 0.12;
    book.add(box(0.26, 0.035, 0.19, mat('#e05a5a'), 0, 0, 0), box(0.24, 0.035, 0.18, mat('#5a7de0'), 0.01, 0.035, 0), box(0.22, 0.035, 0.17, mat('#4fc28a'), -0.01, 0.07, 0));
    g.add(book);
    return g;
  }
  makeThing(buildLibrary(), { id: 'library', place: 'library', lat: 30, lon: -165, turn: 0.6, label: '📚 The Library', color: '#ffd400', size: 'big' });

  // 🏡 The Town: a green patch with the community buildings
  const TOWN = { lat: -34, lon: -90 };
  {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(R + 0.012, 64, 10, 0, Math.PI * 2, 0, 0.48), new THREE.MeshStandardMaterial({ color: '#2fa64c', roughness: 0.9 }));
    const g = new THREE.Group(); g.add(cap);
    // flower dots scattered across the grass
    const colors = ['#ffd84d', '#ff7ab8', '#ffffff', '#8fd3ff', '#ff6b6b'];
    for (let i = 0; i < 60; i++) {
      const a = rand(0, Math.PI * 2), t = Math.sqrt(Math.random()) * 0.44;
      const p = new THREE.Vector3(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)).multiplyScalar(R + 0.02);
      g.add(mesh(new THREE.SphereGeometry(0.012, 6, 4), glow(colors[i % colors.length], 0.4), p.x, p.y, p.z));
    }
    const town = makeThing(g, { id: 'town', lat: TOWN.lat, lon: TOWN.lon, hover: 1,
      label: '🏡 The Town', color: '#3fe07f', size: 'big',
      onClick: (o) => flyTo(o.userData.normal, 5.2) });
    town.position.set(0, 0, 0); // the cap is built around the planet's centre
    // put the label on the town's western edge, clear of the buildings
    town.children.find((c) => c.isCSS2DObject)?.position.copy(new THREE.Vector3(0, R + 0.05, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.5));
  }

  // 🏛️ Town Hall: Discord community
  function buildTownHall() {
    const g = new THREE.Group();
    const white = mat('#f4ede0'), blue = mat('#4f6cff'), trim = mat('#ffffff');
    g.add(box(0.36, 0.04, 0.28, mat('#d8d2c4'), 0, 0.02, 0));
    g.add(box(0.32, 0.2, 0.22, white, 0, 0.14, -0.01));
    for (const x of [-0.11, 0, 0.11]) g.add(cyl(0.016, 0.018, 0.2, trim, x, 0.14, 0.12, 8));
    g.add(cone(0.27, 0.16, blue, 0, 0.32, 0));
    g.add(box(0.06, 0.08, 0.06, white, 0, 0.42, 0), cone(0.05, 0.07, blue, 0, 0.495, 0));
    g.add(box(0.07, 0.1, 0.01, glow('#9fb3ff', 0.6), 0, 0.1, 0.1));
    return g;
  }
  makeThing(buildTownHall(), { id: 'townhall', place: 'townhall', lat: -24, lon: -100, label: '🏛️ Town Hall', color: '#7b8cff' });

  // 🕰️ Clock Tower: schedule (shows the visitor's real local time)
  let clockHands;
  function buildClockTower() {
    const g = new THREE.Group();
    const brick = mat('#d38c5c'), teal = glow('#3fd7c8', 0.35);
    g.add(box(0.15, 0.46, 0.15, brick, 0, 0.23, 0));
    g.add(box(0.18, 0.07, 0.18, mat('#f2d0a4'), 0, 0.49, 0));
    g.add(cone(0.15, 0.2, teal, 0, 0.62, 0));
    const face = cyl(0.055, 0.055, 0.01, glow('#fff8e6', 0.8), 0, 0.38, 0.078, 20); face.rotation.x = Math.PI / 2; g.add(face);
    const hands = new THREE.Group(); hands.position.set(0, 0.38, 0.086);
    const hour = box(0.008, 0.032, 0.004, mat('#2a1a10')); hour.geometry.translate(0, 0.016, 0);
    const minute = box(0.006, 0.046, 0.004, mat('#2a1a10')); minute.geometry.translate(0, 0.023, 0);
    hands.add(hour, minute); g.add(hands);
    clockHands = { hour, minute };
    return g;
  }
  makeThing(buildClockTower(), { id: 'clocktower', place: 'clocktower', lat: -30, lon: -68, label: '🕰️ Clock Tower', color: '#ffa65c' });

  // 🏡 Brynn's Cottage: about
  function buildCottage() {
    const g = new THREE.Group();
    g.add(box(0.22, 0.15, 0.18, mat('#ffe3bf'), 0, 0.075, 0));
    g.add(prism(0.27, 0.14, 0.22, mat('#e0565b'), 0.15));
    g.add(box(0.04, 0.09, 0.04, mat('#9a6a55'), 0.06, 0.27, -0.03));
    g.add(box(0.05, 0.08, 0.01, mat('#8a4b2c'), -0.04, 0.04, 0.092));
    g.add(box(0.045, 0.04, 0.01, glow('#ffd76a', 1), 0.05, 0.09, 0.092));
    return g;
  }
  makeThing(buildCottage(), { id: 'cottage', place: 'cottage', lat: -44, lon: -98, turn: 0.3, label: "🏡 Brynn's Cottage", color: '#ffc4a3', size: 'small' });

  // 📮 Post Office: links & socials
  function buildPostOffice() {
    const g = new THREE.Group();
    g.add(box(0.2, 0.16, 0.16, mat('#8fd0ff'), 0, 0.08, 0));
    g.add(prism(0.24, 0.1, 0.2, mat('#ff7a6b'), 0.16));
    g.add(box(0.1, 0.06, 0.01, glow('#ffffff', 0.6), 0, 0.1, 0.082)); // envelope sign
    const mailbox = new THREE.Group(); mailbox.position.set(0.14, 0, 0.1);
    mailbox.add(cyl(0.006, 0.006, 0.06, mat('#555'), 0, 0.03, 0, 6), box(0.04, 0.035, 0.05, mat('#e23d3d'), 0, 0.075, 0));
    g.add(mailbox);
    return g;
  }
  makeThing(buildPostOffice(), { id: 'postoffice', place: 'postoffice', lat: -43, lon: -76, turn: -0.3, label: '📮 Post Office', color: '#ff8f80', size: 'small' });

  // 🛍️ Merch Shop: products
  function buildMerchShop() {
    const g = new THREE.Group();
    const wall = mat('#7fe0c8'), trim = mat('#ffffff'), roof = mat('#3a8fd9');
    g.add(box(0.46, 0.04, 0.34, mat('#e8e2f5'), 0, 0.02, 0));
    g.add(box(0.4, 0.28, 0.28, wall, 0, 0.18, -0.01));
    g.add(prism(0.46, 0.16, 0.32, roof, 0.32));
    // striped awning over the shop front
    for (let i = 0; i < 6; i++) {
      const stripe = box(0.07, 0.012, 0.12, mat(i % 2 ? '#ffffff' : '#ff6fa8'), -0.175 + i * 0.07, 0.27, 0.18);
      stripe.rotation.x = 0.45; g.add(stripe);
    }
    // glowing shop window with a little T-shirt on display
    g.add(box(0.2, 0.12, 0.012, glow('#fff3c4', 0.7), -0.07, 0.16, 0.135));
    const shirt = new THREE.Group(); shirt.position.set(-0.07, 0.16, 0.145);
    const pink = mat('#ff4f9a');
    shirt.add(box(0.05, 0.06, 0.008, pink), box(0.025, 0.02, 0.008, pink, -0.033, 0.018, 0), box(0.025, 0.02, 0.008, pink, 0.033, 0.018, 0));
    g.add(shirt);
    g.add(box(0.08, 0.15, 0.012, mat('#2b5f9e'), 0.11, 0.075, 0.135)); // door
    g.add(mesh(new THREE.SphereGeometry(0.008, 6, 4), glow('#ffd84d', 1), 0.085, 0.075, 0.143));
    // rooftop sign: a shopping bag
    const bag = new THREE.Group(); bag.position.set(0, 0.56, 0.02);
    bag.add(box(0.13, 0.12, 0.06, glow('#ffd166', 0.55)));
    const handle = mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 16, Math.PI), mat('#8a5a00'), 0, 0.06, 0); bag.add(handle);
    g.add(bag);
    g.userData.bag = bag;
    return g;
  }
  const merchShop = makeThing(buildMerchShop(), { id: 'merch', place: 'merch', lat: 26, lon: -80, turn: 0.15, label: '🛍️ Merch Shop', color: '#5fe3c4' });

  // ---- LITTLE INTERACTIVE THINGS ------------------------------------------
  // ⛲ fountain: splashes
  {
    const g = new THREE.Group();
    g.add(cyl(0.09, 0.1, 0.04, mat('#c9d3e6'), 0, 0.02, 0, 16));
    g.add(cyl(0.078, 0.078, 0.012, glow('#5ad7ff', 0.6), 0, 0.04, 0, 16));
    g.add(cyl(0.012, 0.016, 0.09, mat('#c9d3e6'), 0, 0.08, 0, 8));
    g.add(cyl(0.04, 0.025, 0.02, mat('#c9d3e6'), 0, 0.13, 0, 12));
    makeThing(g, { lat: -34, lon: -86, onClick: (o) => {
      boop(o);
      for (let i = 0; i < 3; i++) setTimeout(() => sparkle(worldTop(o).addScaledVector(o.userData.normal, 0.08), '#7fe3ff', 22, 0.35), i * 180);
    } });
  }

  // 🌳 trees: wobble when clicked
  function buildTree(kind) {
    const g = new THREE.Group();
    g.add(cyl(0.012, 0.016, 0.07, mat('#7a4a2a'), 0, 0.035, 0, 6));
    const greens = ['#2e8b3e', '#3fae4f', '#1f7a3a', '#58c46a'];
    const c = greens[Math.floor(Math.random() * greens.length)];
    if (kind === 'pine') { g.add(cone(0.06, 0.1, mat(c), 0, 0.1, 0, 7), cone(0.045, 0.08, mat(c), 0, 0.16, 0, 7)); }
    else g.add(mesh(new THREE.IcosahedronGeometry(0.065, 0), mat(c), 0, 0.12, 0));
    return g;
  }
  const treeSpots = [[-19, -84], [-21, -116], [-35, -114], [-50, -84], [-25, -70], [-38, -100], [-52, -110], [-16, -100], [-30, -54], [-46, -62]];
  treeSpots.forEach(([lat, lon], i) => makeThing(buildTree(i % 3 ? 'round' : 'pine'), { lat, lon, onClick: (o) => {
    boop(o); sparkle(worldTop(o), '#9cff9c', 14, 0.35);
  } }));

  // 🍄 mushrooms dotted around the moon: bounce
  function buildMushroom() {
    const g = new THREE.Group();
    g.add(cyl(0.022, 0.028, 0.08, mat('#fff4e6'), 0, 0.04, 0, 8));
    g.add(mesh(new THREE.SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ff4f7b'), 0, 0.075, 0));
    for (let i = 0; i < 4; i++) { const a = i * 1.6; g.add(mesh(new THREE.SphereGeometry(0.01, 6, 4), mat('#ffffff'), Math.cos(a) * 0.035, 0.115, Math.sin(a) * 0.035)); }
    return g;
  }
  [[52, -110], [-8, 150], [-60, 40], [20, 60], [-12, -140]].forEach(([lat, lon]) => makeThing(buildMushroom(), { lat, lon, onClick: (o) => {
    const inner = o.userData.inner;
    tween(700, (p) => { inner.position.y = Math.sin(p * Math.PI) * 0.25; inner.rotation.y = p * Math.PI * 2; }, () => inner.position.set(0, 0, 0));
    sparkle(worldTop(o), '#ff9cc0', 16, 0.4);
  } }));

  // 💎 crystal garden: glows brighter when touched
  {
    const g = new THREE.Group(); const mats = [];
    [[0, 0, 0, 0.18, 0], [0.07, 0, 0.03, 0.12, 0.4], [-0.06, 0, 0.04, 0.1, -0.5], [0.02, 0, -0.07, 0.14, -0.3]].forEach(([x, y, z, h, tilt], i) => {
      const m = glow(i % 2 ? '#8fe9ff' : '#c49bff', 0.5); mats.push(m);
      const c = mesh(new THREE.OctahedronGeometry(0.05), m, x, h / 2, z); c.scale.set(0.8, h / 0.07, 0.8); c.rotation.z = tilt; g.add(c);
    });
    makeThing(g, { lat: 46, lon: 30, label: '💎 Crystal Garden', color: '#b9a4ff', size: 'small', onClick: (o) => {
      sparkle(worldTop(o), '#c9b6ff', 30, 0.6);
      tween(1400, (p) => mats.forEach((m) => (m.emissiveIntensity = 0.5 + Math.sin(p * Math.PI) * 2.5)));
    } });
  }

  // 🚩 Brynn's flag: waves
  {
    const g = new THREE.Group();
    g.add(cyl(0.008, 0.008, 0.42, mat('#e8e8f0'), 0, 0.21, 0, 6));
    const cloth = new THREE.Group(); cloth.position.set(0, 0.36, 0);
    const c = box(0.2, 0.12, 0.006, glow('#ff6fb8', 0.4)); c.position.x = 0.1; cloth.add(c);
    const heart = box(0.04, 0.04, 0.008, glow('#ffffff', 0.8), 0.1, 0, 0); heart.rotation.z = Math.PI / 4; cloth.add(heart);
    g.add(cloth);
    makeThing(g, { lat: 64, lon: -60, label: '🚩 Brynn was here', color: '#ff8fc8', size: 'small', onClick: (o) => {
      sparkle(worldTop(o), '#ffb3da', 20, 0.4);
      tween(1600, (p) => { cloth.rotation.y = Math.sin(p * Math.PI * 6) * 0.6 * (1 - p); });
    } });
  }

  // 🚀 rocket: launches and lands again
  {
    const g = new THREE.Group();
    g.add(cyl(0.05, 0.06, 0.26, mat('#f4f4fb'), 0, 0.17, 0, 14));
    g.add(cone(0.05, 0.1, glow('#ff4f7b', 0.3), 0, 0.35, 0, 14));
    g.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), glow('#5ad7ff', 0.9), 0, 0.22, 0.05));
    for (let i = 0; i < 3; i++) {
      const fin = box(0.008, 0.08, 0.06, glow('#ff4f7b', 0.2), 0, 0.07, 0);
      const holder = new THREE.Group(); holder.rotation.y = (i * Math.PI * 2) / 3; fin.position.z = 0.06; holder.add(fin); g.add(holder);
    }
    const flame = cone(0.04, 0.12, glow('#ffae3b', 2), 0, -0.01, 0, 10); flame.rotation.x = Math.PI; flame.visible = false; g.add(flame);
    const pad = cyl(0.12, 0.13, 0.02, mat('#8a8fb0'), 0, 0.01, 0, 16);
    plant(pad, 6, 95);
    makeThing(g, { lat: 6, lon: 95, lift: 0.02, label: '🚀 Rocket', color: '#ffffff', size: 'small', hover: 1.08, onClick: (o) => {
      if (o.userData.busy) return; o.userData.busy = true;
      const inner = o.userData.inner; flame.visible = true;
      tween(3000, (p) => {
        const up = p < 0.5 ? ease(p * 2) : 1 - easeInOut((p - 0.5) * 2);
        inner.position.y = up * 1.6; inner.rotation.y = p * Math.PI * 4;
        flame.scale.setScalar(0.8 + Math.random() * 0.6);
        flame.visible = p < 0.45 || p > 0.75;
      }, () => { inner.position.set(0, 0, 0); flame.visible = false; o.userData.busy = false; });
    } });
  }

  // 💡 lamp posts around the town (decor)
  [[-27, -92], [-40, -90], [-33, -78], [-28, -108]].forEach(([lat, lon]) => {
    const g = new THREE.Group();
    g.add(cyl(0.006, 0.008, 0.12, mat('#3a3550'), 0, 0.06, 0, 6), mesh(new THREE.SphereGeometry(0.018, 8, 6), glow('#ffe7a0', 1.6), 0, 0.13, 0));
    plant(g, lat, lon);
  });

  // ✨ floating stardust: click to collect
  let stardust = 0;
  const stardustEl = document.getElementById('stardust'), stardustCount = document.getElementById('stardustCount');
  const dustGeo = new THREE.OctahedronGeometry(0.055);
  const randomSpot = () => [rand(-65, 65), rand(-180, 180)];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    g.add(mesh(dustGeo, glow('#ffe066', 1.3)));
    g.add(mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))); // easier to click
    const [lat, lon] = randomSpot();
    const o = makeThing(g, { lat, lon, lift: rand(0.45, 0.8), hover: 1.4, onClick: (thing) => {
      if (thing.userData.busy) return; thing.userData.busy = true;
      sparkle(thing.getWorldPosition(new THREE.Vector3()), '#ffe066', 34, 0.6);
      stardust++; stardustCount.textContent = stardust; stardustEl.hidden = false;
      tween(300, (p) => thing.userData.inner.scale.setScalar(1 - p), () => {
        setTimeout(() => {
          const [la, lo] = randomSpot();
          plant(thing, la, lo, { lift: rand(0.45, 0.8) });
          tween(400, (p) => thing.userData.inner.scale.setScalar(ease(p)), () => (thing.userData.busy = false));
        }, 5000);
      });
    } });
    o.userData.bob = rand(0, Math.PI * 2);
  }

  // ---- live state from app.js -------------------------------------------
  let isLive = false;
  window.addEventListener('brynn:live', (e) => {
    isLive = Boolean(e.detail);
    theatre.userData.inner.userData.beams.visible = isLive;
    const lbl = theatre.userData.labelEl;
    lbl.textContent = '🎭 The Theatre';
    if (isLive) { const tag = document.createElement('span'); tag.className = 'live-tag'; tag.textContent = 'LIVE'; lbl.append(tag); }
  });

  // ---- pointer: hover + click (a drag is not a click) ---------------------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let hovered = null, pointerDirty = false, downAt = null;

  function setHover(o) {
    if (hovered === o) return;
    if (hovered) { hovered.userData.hoverTarget = 1; hovered.userData.labelEl?.classList.remove('hover'); }
    hovered = o;
    if (o) { o.userData.hoverTarget = o.userData.hoverScale; o.userData.labelEl?.classList.add('hover'); }
    renderer.domElement.classList.toggle('pointing', Boolean(o));
  }
  function pick(clientX, clientY) {
    pointer.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(hitTargets, false)[0];
    return hit?.object.userData.owner || null; // the planet itself has no owner
  }
  const canvas = renderer.domElement;
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { pointer.set(e.clientX, e.clientY); pointerDirty = true; } });
  canvas.addEventListener('pointerleave', () => setHover(null));
  canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || flying || panelOpen) return;
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    if (moved < 6 && performance.now() - downAt.t < 600) { const o = pick(e.clientX, e.clientY); if (o) activate(o); }
    downAt = null;
  });

  // pause the slow spin while the visitor is dragging, resume a few seconds later
  let resumeTimer;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(resumeTimer); });
  controls.addEventListener('end', () => { resumeTimer = setTimeout(() => { if (!panelOpen && !flying) controls.autoRotate = !reduceMotion; }, 4000); });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); labelRenderer.setSize(innerWidth, innerHeight);
  });

  // ---- main loop ----------------------------------------------------------
  const camDir = new THREE.Vector3();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), t = clock.getElapsedTime();

    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i], p = Math.min(1, (now - tw.t0) / tw.ms);
      tw.fn(p);
      if (p >= 1) { tweens.splice(i, 1); tw.done?.(); }
    }
    if (!flying) controls.update();

    if (pointerDirty) { pointerDirty = false; setHover(pick(pointer.x, pointer.y)); }

    camDir.copy(camera.position).normalize();
    for (const o of things) {
      const d = o.userData;
      const s = o.scale.x + (d.hoverTarget - o.scale.x) * 0.18;
      o.scale.setScalar(s);
      if (d.bob !== undefined && !d.busy) { d.inner.position.y = Math.sin(t * 1.6 + d.bob) * 0.05; d.inner.rotation.y = t + d.bob; }
      if (d.labelEl) { // hide labels on the far side of the planet
        const show = d.normal.dot(camDir) > (d.labelEl.classList.contains('small') ? 0.8 : 0.08);
        if (show !== d.labelShown) { d.labelShown = show; d.labelEl.classList.toggle('hidden', !show); }
      }
    }

    // theatre marquee chase lights (faster when live)
    const th = theatre.userData.inner.userData;
    th.bulbs.forEach((b, i) => (b.material.emissiveIntensity = ((Math.floor(t * (isLive ? 8 : 3)) + i) % 3 === 0) ? 2 : 0.4));
    if (isLive) { th.marquee.material.emissiveIntensity = 0.7 + Math.sin(t * 6) * 0.4; th.beams.children.forEach((b, i) => (b.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.5)); }

    // clock tower shows real local time
    const d = new Date();
    clockHands.minute.rotation.z = -((d.getMinutes() + d.getSeconds() / 60) / 60) * Math.PI * 2;
    clockHands.hour.rotation.z = -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2;

    merchShop.userData.inner.userData.bag.rotation.y = Math.sin(t * 1.2) * 0.4; // the bag sign sways
    stars.rotation.y = t * 0.005;
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });
}
