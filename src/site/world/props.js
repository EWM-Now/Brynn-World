// Little things that react on the spot when clicked: fountain, trees, mushrooms,
// crystals, flag, rocket, and the floating stardust you can collect.
import * as THREE from 'three';
import { mat, glow, mesh, box, cyl, cone, group, rand, ease, easeInOut } from './helpers.js';

function fountain(ctx) {
  const stone = mat('#c9d3e6');
  ctx.makeThing(group(
    cyl(0.09, 0.1, 0.04, stone, 0, 0.02, 0, 16),
    cyl(0.078, 0.078, 0.012, glow('#5ad7ff', 0.6), 0, 0.04, 0, 16),
    cyl(0.012, 0.016, 0.09, stone, 0, 0.08, 0, 8),
    cyl(0.04, 0.025, 0.02, stone, 0, 0.13, 0, 12),
  ), { lat: -34, lon: -86, onClick: (o) => {
    ctx.boop(o);
    for (let i = 0; i < 3; i++) setTimeout(() => ctx.sparkle(ctx.worldTop(o).addScaledVector(o.userData.normal, 0.08), '#7fe3ff', 22, 0.35), i * 180);
  } });
}

const TREE_SPOTS = [[-19, -84], [-21, -116], [-35, -114], [-50, -84], [-25, -70], [-38, -100], [-52, -110], [-16, -100], [-30, -54], [-46, -62]];
const GREENS = ['#2e8b3e', '#3fae4f', '#1f7a3a', '#58c46a'];
function trees(ctx) {
  TREE_SPOTS.forEach(([lat, lon], i) => {
    const leaf = mat(GREENS[i % GREENS.length]);
    const crown = i % 3
      ? [mesh(new THREE.IcosahedronGeometry(0.065, 0), leaf, 0, 0.12, 0)]
      : [cone(0.06, 0.1, leaf, 0, 0.1, 0, 7), cone(0.045, 0.08, leaf, 0, 0.16, 0, 7)];
    ctx.makeThing(group(cyl(0.012, 0.016, 0.07, mat('#7a4a2a'), 0, 0.035, 0, 6), ...crown), { lat, lon, onClick: (o) => {
      ctx.boop(o); ctx.sparkle(ctx.worldTop(o), '#9cff9c', 14, 0.35);
    } });
  });
}

function mushrooms(ctx) {
  const stem = mat('#fff4e6'), capMat = mat('#ff4f7b'), dots = mat('#ffffff');
  [[52, -110], [-8, 150], [-60, 40], [20, 60], [-12, -140]].forEach(([lat, lon]) => {
    const g = group(
      cyl(0.022, 0.028, 0.08, stem, 0, 0.04, 0, 8),
      mesh(new THREE.SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat, 0, 0.075, 0),
      ...Array.from({ length: 4 }, (_, i) => mesh(new THREE.SphereGeometry(0.01, 6, 4), dots, Math.cos(i * 1.6) * 0.035, 0.115, Math.sin(i * 1.6) * 0.035)),
    );
    ctx.makeThing(g, { lat, lon, onClick: (o) => {
      const inner = o.userData.inner;
      ctx.tween(700, (p) => { inner.position.y = Math.sin(p * Math.PI) * 0.25; inner.rotation.y = p * Math.PI * 2; }, () => inner.position.set(0, 0, 0));
      ctx.sparkle(ctx.worldTop(o), '#ff9cc0', 16, 0.4);
    } });
  });
}

function crystals(ctx) {
  const mats = [];
  const g = group(...[[0, 0, 0.18, 0], [0.07, 0.03, 0.12, 0.4], [-0.06, 0.04, 0.1, -0.5], [0.02, -0.07, 0.14, -0.3]].map(([x, z, h, tilt], i) => {
    const m = glow(i % 2 ? '#8fe9ff' : '#c49bff', 0.5); mats.push(m);
    const c = mesh(new THREE.OctahedronGeometry(0.05), m, x, h / 2, z);
    c.scale.set(0.8, h / 0.07, 0.8); c.rotation.z = tilt;
    return c;
  }));
  ctx.makeThing(g, { lat: 46, lon: 30, label: '💎 Crystal Garden', color: '#b9a4ff', size: 'small', onClick: (o) => {
    ctx.sparkle(ctx.worldTop(o), '#c9b6ff', 30, 0.6);
    ctx.tween(1400, (p) => mats.forEach((m) => { m.emissiveIntensity = 0.5 + Math.sin(p * Math.PI) * 2.5; }));
  } });
}

function flag(ctx) {
  // Brynn's flower flag: a waving cloth with the flower picture on it.
  const W = 0.46, H = 0.32, POLE = 0.8;
  const tex = new THREE.TextureLoader().load('/img/flag-flower.webp', () => ctx.tween(1, () => {}));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(W, H, 12, 1);
  geo.translate(W / 2, 0, 0); // hinge on the pole side
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.9, side: THREE.DoubleSide,
  }));
  const pivot = group(cloth); pivot.position.set(0.008, POLE - H / 2 - 0.01, 0);
  const pos = geo.attributes.position, baseX = Float32Array.from({ length: pos.count }, (_, i) => pos.getX(i));
  let flutter = 0;
  ctx.onFrame((t) => {
    const amp = 0.012 + flutter * 0.05;
    for (let i = 0; i < pos.count; i++) {
      const x = baseX[i];
      pos.setZ(i, Math.sin(x * 15 - t * 0.004 * (1 + flutter * 2)) * amp * (x / W));
    }
    pos.needsUpdate = true;
  });
  ctx.makeThing(group(
    cyl(0.012, 0.012, POLE, mat('#e8e8f0'), 0, POLE / 2, 0, 6),
    mesh(new THREE.SphereGeometry(0.024, 10, 8), glow('#ffd36b', 0.6), 0, POLE + 0.015, 0),
    pivot,
  ), {
    lat: 50, lon: -42, label: '🌸 Brynn was here', color: '#ff8fc8', size: 'small', onClick: (o) => {
      ctx.sparkle(ctx.worldTop(o), '#ffb3da', 24, 0.4);
      ctx.tween(1800, (p) => { flutter = 1 - p; pivot.rotation.y = Math.sin(p * Math.PI * 6) * 0.5 * (1 - p); });
    },
  });
}

function rocket(ctx) {
  const red = glow('#ff4f7b', 0.25);
  const fins = Array.from({ length: 3 }, (_, i) => {
    const fin = box(0.008, 0.08, 0.06, red, 0, 0.07, 0.06);
    const holder = group(fin); holder.rotation.y = (i * Math.PI * 2) / 3;
    return holder;
  });
  const flame = cone(0.04, 0.12, glow('#ffae3b', 2), 0, -0.01, 0, 10);
  flame.rotation.x = Math.PI; flame.visible = false;
  ctx.plant(cyl(0.12, 0.13, 0.02, mat('#8a8fb0'), 0, 0.01, 0, 16), 6, 95); // launch pad
  ctx.makeThing(group(
    cyl(0.05, 0.06, 0.26, mat('#f4f4fb'), 0, 0.17, 0, 14),
    cone(0.05, 0.1, red, 0, 0.35, 0, 14),
    mesh(new THREE.SphereGeometry(0.022, 10, 8), glow('#5ad7ff', 0.9), 0, 0.22, 0.05),
    ...fins, flame,
  ), { lat: 6, lon: 95, lift: 0.02, label: '🚀 Rocket', color: '#ffffff', size: 'small', hover: 1.08, onClick: (o) => {
    if (o.userData.busy) return;
    o.userData.busy = true;
    const inner = o.userData.inner;
    ctx.tween(3000, (p) => {
      inner.position.y = (p < 0.5 ? ease(p * 2) : 1 - easeInOut((p - 0.5) * 2)) * 1.6;
      inner.rotation.y = p * Math.PI * 4;
      flame.scale.setScalar(0.8 + Math.random() * 0.6);
      flame.visible = p < 0.45 || p > 0.75;
    }, () => { inner.position.set(0, 0, 0); flame.visible = false; o.userData.busy = false; });
  } });
}

function lamps(ctx) {
  const pole = mat('#3a3550');
  [[-27, -92], [-40, -90], [-33, -78], [-28, -108]].forEach(([lat, lon]) => ctx.plant(group(
    cyl(0.006, 0.008, 0.12, pole, 0, 0.06, 0, 6),
    mesh(new THREE.SphereGeometry(0.018, 8, 6), glow('#ffe7a0', 1.6), 0, 0.13, 0),
  ), lat, lon));
}

function stardust(ctx) {
  let count = 0;
  const counter = document.getElementById('stardust'), countEl = document.getElementById('stardustCount');
  const geo = new THREE.OctahedronGeometry(0.055), material = glow('#ffe066', 1.3);
  const hitGeo = new THREE.SphereGeometry(0.13, 8, 6), hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const spot = () => ({ lat: rand(-65, 65), lon: rand(-180, 180), lift: rand(0.45, 0.8) });

  for (let i = 0; i < 9; i++) {
    const s = spot();
    const o = ctx.makeThing(group(mesh(geo, material), mesh(hitGeo, hitMat)), { ...s, hover: 1.4, onClick: (thing) => {
      if (thing.userData.busy) return;
      thing.userData.busy = true;
      ctx.sparkle(thing.getWorldPosition(new THREE.Vector3()), '#ffe066', 34, 0.6);
      countEl.textContent = ++count;
      counter.hidden = false;
      ctx.tween(300, (p) => thing.userData.inner.scale.setScalar(1 - p), () => setTimeout(() => {
        const n = spot();
        ctx.plant(thing, n.lat, n.lon, { lift: n.lift });
        ctx.tween(400, (p) => thing.userData.inner.scale.setScalar(ease(p)), () => { thing.userData.busy = false; });
      }, 5000));
    } });
    const phase = rand(0, Math.PI * 2);
    ctx.onFrame((t) => {
      if (o.userData.busy) return;
      o.userData.inner.position.y = Math.sin(t * 1.6 + phase) * 0.05;
      o.userData.inner.rotation.y = t + phase;
    });
  }
}

export function addProps(ctx) {
  [fountain, trees, mushrooms, crystals, flag, rocket, lamps, stardust].forEach((add) => add(ctx));
}
