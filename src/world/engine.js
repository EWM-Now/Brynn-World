// The 3D planet engine: renderer, camera, lights, glow, picking, animations and the frame loop.
// What's on the planet comes from a world config (catalog.js) and can be rebuilt at any time,
// which is how the Planet Builder updates live.
//
//   const world = createWorld(container, { mode: 'brynn', onOpen(place) {...} });
//   world.build(config);  world.goto('theatre');  world.home();  world.setLive(true);
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { R, D2R, ease, easeInOut, rand, dotTexture, surfaceDir, southOf, bake, disposeTree, group } from './helpers.js';
import { TYPES, normalizeWorld, buildingsFromWorld, normalizeBuildings, lookOf } from './catalog.js';
import { lookPalette } from './palettes.js';
import { createWeather } from './weather.js';
import { makeShape, buildGround, buildWater, buildPlants, findLand } from './terrain.js';
import { buildAtmosphere, buildClouds, buildRings, buildMoon } from './planet.js';
import { createSky } from './sky.js';
import { BUILDINGS } from './buildings.js';
import { buildDecor } from './decor.js';
import { EXTRAS } from './props.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function webglAvailable() {
  try { return Boolean(document.createElement('canvas').getContext('webgl2')); } // three.js needs WebGL 2
  catch { return false; }
}

/**
 * mode: 'brynn' (buildings open Brynn's panels through onOpen) or 'visit' (buildings just react).
 * names: label overrides, e.g. { cottage: "🏡 Brynn's Cottage" }.
 */
export function createWorld(container, { mode = 'visit', names = {}, onOpen, onStardust, onReady, onSelect } = {}) {
  const small = Math.min(innerWidth, innerHeight) < 700; // phones get a lighter planet
  const touch = /iPad|iPhone|iPod|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  const highQuality = /[?&]hq\b/.test(location.search); // skips the automatic quality drop (for testing)
  // The steady look: glow, shadows, floating labels and extra sharpness are OFF, because on real
  // devices (phones and computers) one of them made the picture flash; with them off it's steady.
  // Each can be switched back on from the address bar for testing: ?glow ?shadow ?labels ?hd.
  // ?nosky ?nowater turn those off, and ?lite turns everything optional off.
  const has = (name) => new RegExp(`[?&]${name}\\b`).test(location.search);
  const lite = has('lite');
  const off = (name) => lite || has(`no${name}`);
  const on = (name) => !lite && has(name);
  const flags = [...['glow', 'shadow', 'labels', 'hd'].filter(on).map((f) => `+${f}`), ...['sky', 'water'].filter(off).map((f) => `-${f}`)];
  // Glow needs extra full-screen images in graphics memory, which phones and tablets don't have to spare.
  const glow = on('glow') && !touch && !small;
  const hd = on('hd');
  let fitW = innerWidth, fitH = innerHeight; // the size everything was last set up for

  /** Sharpness: as crisp as the screen allows, within a pixel budget that keeps memory use safe. */
  function pickPixelRatio() {
    const budget = glow ? 2.4e6 : touch ? 1.6e6 : 3.5e6; // drawn pixels
    const fit = Math.sqrt(budget / (innerWidth * innerHeight));
    return hd ? Math.max(1, Math.min(devicePixelRatio, glow ? 1.5 : 2, fit)) : 1;
  }

  // ---- renderer, scene, camera ---------------------------------------------
  // With glow on, the glow stage smooths edges itself, so the screen buffer doesn't need to (saves memory).
  const renderer = new THREE.WebGLRenderer({ antialias: !glow, powerPreference: glow ? 'high-performance' : 'default' });
  let pixelRatio = pickPixelRatio();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const shadows = on('shadow') && !touch;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  container.appendChild(canvas);
  // If the browser takes the graphics away (low memory, tab in the background), wait for it to come back
  // and carry on: three.js re-uploads everything itself. (Reloading the page here caused a reload loop.)
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; losses++; });
  canvas.addEventListener('webglcontextrestored', () => { contextLost = false; });
  let contextLost = false, losses = 0;

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(innerWidth, innerHeight);
  labelRenderer.domElement.className = 'label-layer';
  const showLabels = on('labels');
  if (!showLabels) labelRenderer.domElement.style.display = 'none'; // names show in the panels instead
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070a1e');
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 400);
  // Far enough back that the planet and its buildings fit the screen width.
  const homeDistance = () => Math.max(9.5, 3.6 / (Math.tan(20 * D2R) * Math.min(innerWidth / innerHeight, 1.2)));
  camera.position.set(0, 1.3, homeDistance());
  scene.add(camera);

  // Soft reflections on everything, from a simple built-in studio scene.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  pmrem.dispose();

  // The sun rides with the camera (up and to the right), so the side you look at is always lit.
  const hemi = new THREE.HemisphereLight('#fff4fb', '#3a2f6a', 0.45);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff4e6', 2.0);
  sun.position.set(5, 4, 3);
  sun.castShadow = shadows; // phones and tablets skip shadows: smoother, and far less graphics memory
  sun.shadow.mapSize.setScalar(touch || small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  camera.add(sun);
  const rimLight = new THREE.DirectionalLight('#ff9fd8', 0.7); // tints the far edge of the planet
  rimLight.position.set(-6, -1, -5);
  camera.add(rimLight);

  // Time of day (the planet's own choice): the light's colour and strength. 'day' is the usual look.
  const TIMES = {
    day: { sun: '#fff4e6', sunI: 2.0, sky: '#fff4fb', ground: '#3a2f6a', hemiI: 0.45, exposure: 1.05, rimK: 1 },
    sunset: { sun: '#ffb27a', sunI: 1.75, sky: '#ffd0b0', ground: '#4a2a5a', hemiI: 0.5, exposure: 1.02, rimK: 1.2 },
    night: { sun: '#8fa4ff', sunI: 0.55, sky: '#5a6ad0', ground: '#120e30', hemiI: 0.3, exposure: 0.86, rimK: 0.7 },
  };
  function setTime(name, pal) {
    const t = TIMES[name] || TIMES.day;
    sun.color.set(t.sun); sun.intensity = t.sunI;
    hemi.color.set(t.sky); hemi.groundColor.set(t.ground); hemi.intensity = t.hemiI;
    renderer.toneMappingExposure = t.exposure;
    rimLight.color.copy(pal.rim); rimLight.intensity = 0.7 * t.rimK;
  }

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.07, enablePan: false, rotateSpeed: 0.55,
    minDistance: 4.4, maxDistance: 24, autoRotate: !reduceMotion, autoRotateSpeed: 0.4,
    minPolarAngle: 0.3, maxPolarAngle: Math.PI - 0.3, // never straight over a pole (the view flips there)
  });

  // Glow (bloom) for lights, windows, lava and crystals. Computers only; switched off on slow ones.
  let composer = null, bloom = null;
  if (glow) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.45, 1.0);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.setPixelRatio(pixelRatio);
    composer.setSize(innerWidth, innerHeight);
  }

  // ---- animation helpers -----------------------------------------------------
  let gen = 0; // bumps on every rebuild, so old planets' timers and tweens stop
  const tweens = [];
  const tween = (ms, fn, done, owner = 0) => tweens.push({ t0: performance.now(), ms: reduceMotion ? Math.min(ms, 250) : ms, fn, done, owner });
  const sky = createSky(scene, camera, tween, { small, pixelRatio });
  if (off('sky')) sky.setVisible(false);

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

  const worldTop = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).addScaledVector(o.userData.normal, 0.08);

  function boop(o) { // squash & stretch
    const inner = o.userData.inner;
    tween(650, (p) => { const k = Math.sin(p * Math.PI * 3) * (1 - p) * 0.28; inner.scale.set(1 + k * 0.6, 1 - k, 1 + k * 0.6); }, () => inner.scale.set(1, 1, 1));
  }

  let flying = false;
  /** Fly the camera to look at `normal` from `distance` away (slightly from the south, so you see fronts). */
  function flyTo(normal, distance, done, { ms = 1000, tilt = 0.35 } = {}) {
    const fromDir = camera.position.clone().normalize(), fromLen = camera.position.length();
    const toDir = normal.clone().addScaledVector(southOf(normal), tilt).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(fromDir, toDir), qt = new THREE.Quaternion();
    flying = true; controls.autoRotate = false; controls.enabled = false;
    tween(ms, (p) => {
      const e = easeInOut(p);
      qt.identity().slerp(q, e);
      camera.position.copy(fromDir).applyQuaternion(qt).multiplyScalar(fromLen + (distance - fromLen) * e);
      camera.lookAt(0, 0, 0);
    }, () => { flying = false; controls.enabled = true; controls.update(); done?.(); });
  }

  // ---- the planet (everything below is rebuilt by build()) ----------------------
  let root = null, shape = null, cfg = null, water = null;
  let things = [], hitTargets = [], byId = {}, planetHooks = [], liveHooks = [];
  let hovered = null, panelOpen = false, live = false, stardust = 0, built = false;
  // An invisible ball for picking, so things behind the planet can't be clicked.
  const occluder = new THREE.Mesh(new THREE.SphereGeometry(R + 0.015, 32, 16));
  const basis = new THREE.Matrix4();
  const groundH = (n) => (shape ? shape.height(n.x, n.y, n.z) : 0);

  /** Stand obj upright on the ground at lat/lon, front (+Z) facing south. */
  function plant(obj, lat, lon, { lift = 0, turn = 0 } = {}) {
    const n = surfaceDir(lat, lon), z = southOf(n);
    basis.makeBasis(new THREE.Vector3().crossVectors(n, z), n, z);
    obj.quaternion.setFromRotationMatrix(basis);
    if (turn) obj.rotateY(turn);
    obj.position.copy(n).multiplyScalar(R + groundH(n) + lift);
    obj.userData.normal = n;
    if (obj.parent !== root) root.add(obj);
    return obj;
  }

  function setShadows(obj, cast = true) {
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const additive = o.material.blending === THREE.AdditiveBlending;
      o.castShadow = cast && !additive;
      o.receiveShadow = !additive;
    });
  }

  /** Something decorative on the planet (not clickable). */
  function decor(obj, lat, lon, { lift = 0, atCenter = false, scale = 1, bake: doBake = false, raw = false } = {}) {
    if (doBake) bake(obj);
    if (scale !== 1) obj.scale.multiplyScalar(scale);
    setShadows(obj);
    if (raw) { root.add(obj); return obj; }
    plant(obj, lat, lon, { lift });
    if (atCenter) obj.position.set(0, 0, 0); // shapes built around the planet's centre
    return obj;
  }

  /**
   * Put a clickable thing on the planet.
   * t: its catalog entry (name, emoji, place, lat/lon) or null · place: opens its panel (onOpen gets { id, type, name })
   * onClick: custom action · keep: moving parts (not merged) · free: a group to hang it on instead of planting
   * size: '' | 'big' | 'small' (small labels only show when facing the camera)
   */
  function makeThing(model, {
    t, lat, lon, lift = 0, turn = 0, label, labelY, color = '#fff', size = '', scale = 0.6, keep = [],
    hover = 1.12, onClick, free, shadow = true,
  }) {
    turn += (t?.rotation || 0) * D2R; // the planet owner's own turn for this building
    if (keep) bake(model, keep);
    model.scale.setScalar(scale);
    setShadows(model, shadow);
    model.updateMatrixWorld(true);
    const top = labelY != null ? labelY * scale : new THREE.Box3().setFromObject(model).max.y;
    const inner = group(model), outer = group(inner);
    if (free) { free.add(outer); outer.userData.normal = new THREE.Vector3(0, 1, 0); }
    else plant(outer, lat ?? t.lat, lon ?? t.lon, { lift, turn });
    Object.assign(outer.userData, {
      id: t?.id, inner, onClick, free: Boolean(free), place: mode === 'brynn' && t?.place ? { id: t.id, type: t.type || t.id, name: t.name } : null, building: t?.kind === 'building',
      hoverTarget: 1, hoverScale: hover, busy: false,
    });
    model.traverse((o) => { if (o.isMesh && o.material.blending !== THREE.AdditiveBlending) { o.userData.owner = outer; hitTargets.push(o); } });

    const text = label ?? (t ? `${t.emoji} ${t.name}` : null);
    if (text && showLabels) {
      const div = document.createElement('div');
      div.className = `place-label ${size}`;
      div.style.color = color;
      div.textContent = text;
      div.addEventListener('click', (e) => { e.stopPropagation(); if (!flying && !panelOpen) activate(outer); });
      div.addEventListener('pointerenter', () => setHover(outer));
      div.addEventListener('pointerleave', () => setHover(null));
      const lo = new CSS2DObject(div);
      lo.position.set(0, top + 0.06, 0);
      outer.add(lo);
      Object.assign(outer.userData, { labelEl: div, labelText: text, labelShown: true, labelMinDot: size === 'small' ? 0.72 : 0.1 });
    }
    things.push(outer);
    if (t?.id) byId[t.id] = outer;
    return outer;
  }

  function activate(o) {
    const d = o.userData;
    if (d.place && onOpen) {
      sparkle(worldTop(o), '#ffe9a8', 30);
      boop(o);
      flyTo(d.normal, Math.max(6.6, homeDistance() * 0.6), () => { panelOpen = true; onOpen(d.place); });
      return;
    }
    if (d.onClick) return d.onClick(o);
    // a building on someone's own planet: a little celebration and a closer look
    sparkle(worldTop(o), '#ffe9a8', 30);
    boop(o);
    if (d.building) flyTo(d.normal, Math.max(6, homeDistance() * 0.58));
  }

  function bounceTree(pick, point) {
    const tree = pick.entry.find(pick.mesh, pick.id);
    if (!tree || tree.busy) return;
    tree.busy = true;
    sparkle(point, '#9cff9c', 14, 0.3);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), m = new THREE.Matrix4();
    const squash = new THREE.Matrix4(), tm = new THREE.Matrix4(), trunkOwn = new THREE.Matrix4();
    tree.base.decompose(p, q, s);
    // the trunk's own stretch (palms are taller, cactuses have none), kept while the tree wobbles
    if (tree.tbase) trunkOwn.copy(tree.base).invert().multiply(tree.tbase);
    tween(650, (k) => {
      const w = Math.sin(k * Math.PI * 3) * (1 - k) * 0.3;
      m.compose(p, q, s.clone().multiply(new THREE.Vector3(1 + w * 0.6, 1 - w, 1 + w * 0.6)));
      tm.copy(m).multiply(tree.tbase ? trunkOwn : squash.identity());
      tree.crown.setMatrixAt(tree.ci, m); pick.entry.trunks.setMatrixAt(tree.ti, tm);
      tree.crown.instanceMatrix.needsUpdate = true; pick.entry.trunks.instanceMatrix.needsUpdate = true;
    }, () => { tree.busy = false; }, gen);
  }

  /**
   * Build (or rebuild) the whole planet: config is its look (style, seed, terrain), buildings its list
   * of buildings ({ id, type, name, lat, lon, rotation }). Without a list, the config's checkboxes
   * decide which buildings stand at their usual spots (the Planet Builder and share links work that way).
   */
  function build(config, buildings) {
    cfg = normalizeWorld(config);
    const list = buildings ? normalizeBuildings(buildings) : buildingsFromWorld(cfg);
    const myGen = ++gen;
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].owner) tweens.splice(i, 1); // old planet's animations
    if (root) { scene.remove(root); disposeTree(root); }
    root = new THREE.Group();
    scene.add(root);
    things = []; hitTargets = [occluder]; byId = {}; planetHooks = []; liveHooks = []; hovered = null; water = null;
    canvas.classList.remove('pointing');

    const look = lookOf(cfg), T = cfg.terrain;
    const pal = lookPalette(cfg.style, look);
    sky.setColors(pal.sky);
    setTime(look.time, pal);
    const sites = list.filter((b) => TYPES[b.type].r && b.lat !== null)
      .map((b) => ({ lat: b.lat, lon: b.lon, r: TYPES[b.type].r, town: TYPES[b.type].town, type: b.type }));
    shape = makeShape(cfg, sites);

    root.add(buildGround(shape, pal, small));
    if (T.oceans) { water = buildWater(pal, small, { ripples: !off('water') }); root.add(water.mesh); }
    root.add(buildAtmosphere(pal));

    const plants = buildPlants(shape, pal, cfg, small);
    root.add(plants.group);
    for (const entry of plants.pickables) for (const m of entry.meshes) { m.userData.pickable = entry; hitTargets.push(m); }

    if (T.clouds) {
      const c = buildClouds(pal, cfg.seed, small, { few: 0.45, normal: 1, lots: 1.9 }[look.clouds] || 1);
      root.add(c.group);
      planetHooks.push((t) => { c.spin.rotation.y = t * 0.012; });
    }
    if (T.rings) root.add(buildRings(pal, cfg.seed));

    // ctx: what buildings and extras use to put themselves on the planet
    const ctx = {
      names, makeThing, decor, sparkle, boop, worldTop, flyTo,
      tween: (ms, fn, done) => tween(ms, fn, done, myGen),
      onFrame: (fn) => planetHooks.push(fn),
      onLive: (fn) => { liveHooks.push(fn); fn(live); },
      groundAt: (lat, lon) => groundH(surfaceDir(lat, lon)),
      findLand: (lat, lon) => findLand(shape, lat, lon),
      later: (ms, fn) => setTimeout(() => { if (gen === myGen) fn(); }, ms),
      move: (o, lat, lon, lift) => plant(o, lat, lon, { lift }),
      collect: () => onStardust?.(++stardust),
      redraw: () => {},
    };

    if (T.moon) {
      // Up to three moons: the first is the usual one; the others are smaller, further out and slower.
      const MOONS = [{ dist: 5.4, size: 1, speed: 0.035 }, { dist: 6.5, size: 0.62, speed: 0.022, tilt: -0.5 }, { dist: 7.4, size: 0.45, speed: 0.05, tilt: 0.9 }];
      MOONS.slice(0, Number(look.moons) || 1).forEach((mo, i) => {
        const m = buildMoon(pal, cfg.seed + i * 17, mo);
        root.add(m.orbit);
        makeThing(m.moon, { t: { emoji: '🌙', name: 'Moon' }, free: m.holder, scale: mo.size, keep: null, size: 'small', color: '#e8e0ff', shadow: true, onClick: (o) => {
          sparkle(o.getWorldPosition(new THREE.Vector3()), '#f0e8ff', 30, 0.6);
          tween(900, (p) => { o.userData.inner.rotation.y = easeInOut(p) * Math.PI * 2; }, null, myGen);
        } });
        const start = rand(0, 6.3);
        planetHooks.push((t) => { m.orbit.rotation.y = start + t * mo.speed; });
      });
    }

    // Weather (snow, rain, petals, leaves, fireflies), drifting down onto the planet.
    const weather = createWeather(look.weather, { small, calm: reduceMotion, seed: cfg.seed });
    if (weather) { root.add(weather.object); planetHooks.push(weather.update); }

    for (const b of list) {
      const type = TYPES[b.type];
      // t: the type's details with this building's own id, name, spot and turn on top
      const t = { ...type, id: b.id, type: type.id, name: b.name, rotation: b.rotation, ...(b.look ? { look: b.look } : {}), ...(b.lat !== null ? { lat: b.lat, lon: b.lon } : {}) };
      const make = BUILDINGS[type.id] || EXTRAS[type.id];
      try { make?.(ctx, t, pal); }
      catch (e) { console.error(`Couldn't build ${b.id}`, e); }
    }

    decorGroup = null; // the old one went with the old planet
    drawDecor();
    drawSpots();
    if (!built) { built = true; intro(); }
    return cfg;
  }

  // ---- decorations (trees, lamps, benches... an owner placed) --------------------------------
  let decorGroup = null;
  function drawDecor() {
    if (decorGroup) { root.remove(decorGroup); disposeTree(decorGroup); }
    decorGroup = buildDecor(cfg.decor, { groundH, oceans: cfg.terrain.oceans });
    root.add(decorGroup);
  }
  /** Where a screen point touches the planet: { lat, lon, land } or null. */
  function surfaceAt(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(occluder, false)[0];
    if (!hit) return null;
    const n = hit.point.clone().normalize();
    const lat = 90 - Math.acos(Math.max(-1, Math.min(1, n.y))) / D2R;
    let lon = Math.atan2(n.z, -n.x) / D2R - 180;
    if (lon < -180) lon += 360;
    return { lat, lon, land: !cfg.terrain.oceans || groundH(n) >= 0.002 };
  }
  let decorating = null;

  // The first view: swoop in from deep space.
  /** Where visitors arrive: the planet's chosen arrival building (on its public page), else null. */
  function arrivalDir() {
    const o = mode === 'brynn' && cfg.identity?.arrival ? byId[cfg.identity.arrival] : null;
    return o?.userData.normal ? o.userData.normal.clone().addScaledVector(southOf(o.userData.normal), 0.35).normalize() : null;
  }
  function intro() {
    const arrive = arrivalDir();
    if (arrive) {
      const dist = camera.position.length();
      camera.position.copy(arrive).multiplyScalar(dist); camera.lookAt(0, 0, 0); controls.update();
      // hold still on the arrival spot for a while before the slow spin starts again
      controls.autoRotate = false;
      setTimeout(() => { if (!panelOpen && !flying && !downAt) controls.autoRotate = !reduceMotion; }, 9000);
    }
    if (reduceMotion) return;
    const end = camera.position.clone();
    const startDir = end.clone().normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), -1.1).add(new THREE.Vector3(0, 0.5, 0)).normalize();
    const endDir = end.clone().normalize(), dist = end.length();
    const q = new THREE.Quaternion().setFromUnitVectors(startDir, endDir), qt = new THREE.Quaternion();
    flying = true; controls.enabled = false;
    tween(2600, (p) => {
      const e = easeInOut(p);
      qt.identity().slerp(q, e);
      camera.position.copy(startDir).applyQuaternion(qt).multiplyScalar(dist * (2.6 - 1.6 * e));
      camera.lookAt(0, 0, 0);
    }, () => { flying = false; controls.enabled = true; controls.update(); });
  }

  // ---- placing: glowing spots a building can be moved to (the Planet Studio) ----
  // placing = { spots: [{ id, lat, lon, big, state: 'free' | 'here' | 'no' }], moving: building id, onPick(spotId) }
  let placing = null, spotGroup = null, dragging = false, dragSpot = null;
  const spotMats = {
    // Drawn over clouds and hills (no depth test); spots on the far side are hidden each frame instead.
    free: new THREE.MeshBasicMaterial({ color: '#ffcc33', transparent: true, opacity: 0.95, depthWrite: false, depthTest: false }),
    here: new THREE.MeshBasicMaterial({ color: '#ff9ad1', transparent: true, opacity: 0.95, depthWrite: false, depthTest: false }),
    no: new THREE.MeshBasicMaterial({ color: '#c3cbee', transparent: true, opacity: 0.3, depthWrite: false, depthTest: false }),
    edge: new THREE.MeshBasicMaterial({ color: '#0b1230', transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }),
  };
  function drawSpots() {
    if (spotGroup) { spotGroup.parent?.remove(spotGroup); spotGroup.traverse((o) => o.geometry?.dispose()); spotGroup = null; }
    if (!placing || !root) return;
    spotGroup = new THREE.Group();
    for (const sp of placing.spots) {
      const r = sp.big ? 0.17 : 0.12;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.6, r, 32).rotateX(-Math.PI / 2), spotMats[sp.state] || spotMats.no);
      // a dark outline so the spot reads on any colour of ground
      ring.add(new THREE.Mesh(new THREE.RingGeometry(r, r * 1.14, 32).rotateX(-Math.PI / 2), spotMats.edge));
      if (sp.state === 'free') ring.add(new THREE.Mesh(new THREE.CircleGeometry(r * 0.32, 20).rotateX(-Math.PI / 2), spotMats[sp.state]));
      ring.traverse((m) => { m.renderOrder = 20; });
      ring.children[0].renderOrder = 19;
      plant(ring, sp.lat, sp.lon, { lift: 0.05 });
      root.remove(ring); spotGroup.add(ring);
      ring.userData.spot = sp;
    }
    root.add(spotGroup);
    const eye = new THREE.Vector3();
    planetHooks.push((t) => {
      if (!spotGroup) return;
      eye.copy(camera.position).normalize();
      for (const m of spotGroup.children) {
        m.visible = m.userData.normal.dot(eye) > 0.2;
        if (m.userData.spot.state === 'free' && dragSpot !== m.userData.spot) m.scale.setScalar(1 + Math.sin(t * 4) * (reduceMotion ? 0 : 0.08));
      }
    });
  }
  /** The free spot nearest to where the pointer touches the planet, or null. */
  function spotUnder(x, y) {
    if (!placing) return null;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(occluder, false)[0];
    if (!hit) return null;
    const dir = hit.point.clone().normalize();
    let best = null, bestDot = Math.cos(14 * D2R);
    for (const sp of placing.spots) {
      if (sp.state !== 'free' && sp.state !== 'here') continue;
      const d = surfaceDir(sp.lat, sp.lon).dot(dir);
      if (d > bestDot) { best = sp; bestDot = d; }
    }
    return best;
  }
  function markSpot(sp) {
    dragSpot = sp;
    spotGroup?.children.forEach((m) => m.scale.setScalar(m.userData.spot === sp ? 1.6 : 1));
  }

  // ---- pointer: hover + click (a drag is not a click) -------------------------
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let mouse = null, downAt = null;

  function setHover(o) {
    if (hovered === o) return;
    if (hovered) { hovered.userData.hoverTarget = 1; hovered.userData.labelEl?.classList.remove('hover'); }
    hovered = o;
    if (o) { o.userData.hoverTarget = o.userData.hoverScale; o.userData.labelEl?.classList.add('hover'); }
  }
  function pick(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(hitTargets, false)[0];
    if (!hit) return null;
    if (hit.object.userData.owner) return { thing: hit.object.userData.owner };
    if (hit.object.userData.pickable) return { tree: { entry: hit.object.userData.pickable, mesh: hit.object, id: hit.instanceId }, point: hit.point };
    return null; // the bare ground
  }

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
    if (dragging) markSpot(spotUnder(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointerleave', () => { mouse = null; setHover(null); canvas.classList.remove('pointing'); });
  canvas.addEventListener('pointerdown', (e) => {
    downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    // Placing: grabbing the building that's being moved drags it instead of spinning the planet.
    if (placing && !flying && pick(e.clientX, e.clientY)?.thing?.userData.id === placing.moving) {
      dragging = true; controls.enabled = false; canvas.setPointerCapture?.(e.pointerId); markSpot(null);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    const start = downAt; downAt = null;
    if (dragging) {
      dragging = false; controls.enabled = true;
      const sp = spotUnder(e.clientX, e.clientY);
      markSpot(null);
      if (sp && placing) placing.onPick(sp.id);
      return;
    }
    if (!start || flying || panelOpen) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6 && performance.now() - start.t < 600) {
      if (placing) { const sp = spotUnder(e.clientX, e.clientY); if (sp) { placing.onPick(sp.id); return; } }
      if (decorating) { const at = surfaceAt(e.clientX, e.clientY); if (at) decorating.onTap(at); return; }
      const p = pick(e.clientX, e.clientY);
      if (p?.thing && onSelect && p.thing.userData.id) onSelect(p.thing.userData.id);
      if (p?.thing) activate(p.thing);
      else if (p?.tree) bounceTree(p.tree, p.point);
    }
  });

  // Pause the slow spin while someone drags; resume a few seconds after they let go.
  let resumeTimer;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(resumeTimer); });
  controls.addEventListener('end', () => {
    resumeTimer = setTimeout(() => { if (!panelOpen && !flying) controls.autoRotate = !reduceMotion; }, 4000);
  });

  // Slide the planet sideways/up on screen (e.g. to make room for a side panel), smoothly.
  const shift = { x: 0, y: 0, tx: 0, ty: 0 };
  function applyShift() {
    if (Math.abs(shift.x) < 0.5 && Math.abs(shift.y) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(innerWidth, innerHeight, shift.x, shift.y, innerWidth, innerHeight);
  }

  // Resizing re-creates the big drawing buffers, so it happens at most once per frame, only when the
  // size really changed. (Phone browsers fire lots of resize events as their address bar slides.)
  let resizeQueued = false;
  let resizes = 0;
  function resize() {
    resizeQueued = false;
    if (innerWidth === fitW && innerHeight === fitH) return;
    resizes++;
    fitW = innerWidth; fitH = innerHeight;
    pixelRatio = pickPixelRatio();
    camera.aspect = innerWidth / innerHeight;
    applyShift();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(innerWidth, innerHeight);
    if (composer) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(innerWidth, innerHeight);
    }
    labelRenderer.setSize(innerWidth, innerHeight);
    sky.setPixelRatio(pixelRatio);
  }
  addEventListener('resize', () => { resizeQueued = true; });

  // ---- automatic quality: if frames stay slow, drop the glow, then shadows ----
  // Each step is a cheap switch (nothing is re-created), so there's no flicker when it happens.
  let quality = 0, slowTime = 0, slowFrames = 0;
  const startedAt = performance.now();
  function checkSpeed(dt) {
    if (highQuality || quality >= 2 || performance.now() - startedAt < 4000 || dt > 0.25) return;
    slowTime += dt; slowFrames++;
    if (slowTime < 3) return;
    const avg = slowTime / slowFrames;
    slowTime = 0; slowFrames = 0;
    if (avg < 1 / 30) return;
    quality++;
    if (quality === 1 && bloom?.enabled) bloom.enabled = false;
    else { quality = 2; sun.castShadow = false; }
  }

  // ---- frame loop -------------------------------------------------------------
  const camDir = new THREE.Vector3(), wp = new THREE.Vector3(), seg = new THREE.Vector3();
  const hiddenBehindPlanet = (p) => { // does the line from camera to p pass through the planet?
    seg.subVectors(p, camera.position);
    const k = THREE.MathUtils.clamp(-camera.position.dot(seg) / seg.lengthSq(), 0, 1);
    return seg.multiplyScalar(k).add(camera.position).length() < R * 1.02;
  };
  const timer = new THREE.Timer();
  let readySent = false;
  renderer.setAnimationLoop((stamp) => {
    timer.update(stamp);
    const dt = timer.getDelta();
    // While a panel covers the planet and nothing is moving, skip drawing entirely (saves battery).
    if (!root || contextLost || (panelOpen && !tweens.length)) return;
    if (resizeQueued) resize();

    const now = performance.now(), t = timer.getElapsed();
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i], p = Math.min(1, (now - tw.t0) / tw.ms);
      tw.fn(p);
      if (p >= 1) { tweens.splice(i, 1); tw.done?.(); }
    }
    if (!flying) controls.update();
    if (mouse) {
      const p = pick(mouse.x, mouse.y);
      setHover(p?.thing || null);
      canvas.classList.toggle('pointing', Boolean(p));
      mouse = null;
    }

    camDir.copy(camera.position).normalize();
    for (const o of things) {
      const d = o.userData;
      if (Math.abs(o.scale.x - d.hoverTarget) > 0.001) o.scale.setScalar(o.scale.x + (d.hoverTarget - o.scale.x) * 0.18);
      if (d.free) d.normal.copy(o.getWorldPosition(wp)).normalize();
      if (d.labelEl) { // hide labels on the far side of the planet
        const show = d.free ? !hiddenBehindPlanet(o.getWorldPosition(wp)) : d.normal.dot(camDir) > d.labelMinDot;
        if (show !== d.labelShown) { d.labelShown = show; d.labelEl.classList.toggle('hidden', !show); }
      }
    }
    if (shift.x !== shift.tx || shift.y !== shift.ty) {
      shift.x += (shift.tx - shift.x) * 0.12; shift.y += (shift.ty - shift.y) * 0.12;
      if (Math.abs(shift.tx - shift.x) < 0.5 && Math.abs(shift.ty - shift.y) < 0.5) { shift.x = shift.tx; shift.y = shift.ty; }
      applyShift();
    }
    for (const fn of planetHooks) fn(t);
    if (water) water.uTime.value = t;
    sky.update(t, reduceMotion);

    if (composer) composer.render(); else renderer.render(scene, camera);
    if (showLabels) labelRenderer.render(scene, camera);
    checkSpeed(dt);
    if (!readySent) { readySent = true; container.classList.add('ready'); onReady?.(); }
    if (debugEl) showDebug(dt);
  });

  // ---- ?debug in the address bar shows a small info box (handy for screenshots when something's off) ----
  const debugEl = /[?&]debug\b/.test(location.search) ? document.body.appendChild(document.createElement('pre')) : null;
  if (debugEl) debugEl.style.cssText = 'position:fixed;left:8px;bottom:90px;z-index:99;margin:0;padding:8px 10px;font:12px/1.4 monospace;color:#cfe;background:rgba(0,0,0,.75);border-radius:8px;pointer-events:none';
  let dbgT = 0, dbgN = 0, slowest = 0, hitches = 0;
  function showDebug(dt) {
    dbgT += dt; dbgN++;
    if (dt > 0.1) hitches++; // a frame that took longer than 1/10 s
    slowest = Math.max(slowest, dt);
    if (dbgT < 0.5) return;
    const i = renderer.info;
    debugEl.textContent = [
      `build ${__BUILD__}${flags.length ? `  ${flags.join(' ')}` : ''}`,
      `fps ${Math.round(dbgN / dbgT)}  size ${canvas.width}x${canvas.height} @${pixelRatio.toFixed(2)}`,
      `glow ${composer ? (bloom.enabled ? 'on' : 'off (slow)') : 'none'}  shadows ${sun.castShadow ? 'on' : 'off'}  ${touch ? 'touch' : 'desktop'}${small ? ' small' : ''}`,
      `draws ${i.render.calls}  tris ${(i.render.triangles / 1000).toFixed(0)}k  gfx lost ${losses}x`,
      `resizes ${resizes}  hitches ${hitches}  slowest ${Math.round(slowest * 1000)}ms  zoom ${camera.position.length().toFixed(1)}`,
    ].join('\n');
    dbgT = 0; dbgN = 0; slowest = 0;
  }

  return {
    build,
    get config() { return cfg; },
    /** Fly to a thing and open it (same as clicking it). */
    goto(id) { if (byId[id] && !flying) activate(byId[id]); },
    has: (id) => Boolean(byId[id]),
    /** Zoom back out after a panel closes. */
    home() {
      panelOpen = false;
      flyTo(camera.position.clone().normalize(), homeDistance(), () => { controls.autoRotate = !reduceMotion; }, { tilt: 0 });
    },
    setLive(v) { live = Boolean(v); liveHooks.forEach((fn) => fn(live)); },
    /** Move the planet on screen by x/y pixels (positive x = planet moves left). */
    setShift(x, y = 0) { shift.tx = x; shift.ty = y; },
    /** Show spots a building can move to (tap one, or drag the building onto one); null hides them. */
    setPlacing(p) { placing = p || null; dragging = false; controls.enabled = !flying; drawSpots(); },
    /** Decorating: taps on the planet go to onTap({ lat, lon, land }) instead of opening things; null stops. */
    setDecorating(d) { decorating = d || null; canvas.classList.toggle('decorating', Boolean(decorating)); },
    /** Redraw just the decorations (much quicker than build()). */
    setDecor(list) { if (!cfg) return; cfg = normalizeWorld({ ...cfg, decor: list }); drawDecor(); },
    /** Turn the camera to look at a spot, without opening anything. */
    look(lat, lon) { if (!flying) flyTo(surfaceDir(lat, lon), homeDistance() * 0.85, null, { tilt: 0 }); },
  };
}
