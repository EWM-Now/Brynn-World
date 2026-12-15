// Extras that react when clicked: rocket, crystals, flower flag, mushrooms,
// the hot-air balloon, and the floating stardust you can collect.
import * as THREE from 'three';
import { R, mat, glow, mesh, box, cyl, cone, group, rand, ease, easeInOut } from './helpers.js';

function rocket(ctx, t) {
  const red = glow('#ff4f7b', 0.3);
  const fins = Array.from({ length: 3 }, (_, i) => {
    const holder = group(box(0.008, 0.08, 0.06, red, 0, 0.07, 0.06));
    holder.rotation.y = (i * Math.PI * 2) / 3;
    return holder;
  });
  const flame = cone(0.04, 0.12, glow('#ffae3b', 2.5), 0, -0.01, 0, 10);
  flame.rotation.x = Math.PI; flame.visible = false;
  // the launch pad stays put while the rocket flies
  ctx.decor(group(
    cyl(0.14, 0.15, 0.05, mat('#8a8fb0'), 0, 0, 0, 16),
    ...[0, 1, 2, 3].map((i) => { const l = mesh(new THREE.SphereGeometry(0.012, 6, 4), glow('#ff6b6b', 1.5), Math.cos(i * 1.57) * 0.12, 0.03, Math.sin(i * 1.57) * 0.12); return l; }),
  ), t.lat, t.lon, { scale: 0.75, bake: true });
  ctx.makeThing(group(
    cyl(0.05, 0.06, 0.26, mat('#f4f4fb'), 0, 0.17, 0, 14),
    cone(0.05, 0.1, red, 0, 0.35, 0, 14),
    mesh(new THREE.SphereGeometry(0.022, 10, 8), glow('#5ad7ff', 1), 0, 0.22, 0.05),
    ...fins, flame,
  ), { t, lift: 0.02, scale: 0.75, size: 'small', color: '#ffffff', hover: 1.08, keep: [flame], onClick: (o) => {
    if (o.userData.busy) return;
    o.userData.busy = true;
    const inner = o.userData.inner;
    ctx.sparkle(ctx.worldTop(o), '#ffae3b', 30, 0.5);
    ctx.tween(3200, (p) => {
      inner.position.y = (p < 0.5 ? ease(p * 2) : 1 - easeInOut((p - 0.5) * 2)) * 2.2;
      inner.rotation.y = p * Math.PI * 4;
      flame.scale.setScalar(0.8 + Math.random() * 0.6);
      flame.visible = p < 0.45 || p > 0.75;
    }, () => { inner.position.set(0, 0, 0); flame.visible = false; o.userData.busy = false; });
  } });
}

function crystals(ctx, t) {
  const mats = [];
  const g = group(...[[0, 0, 0.2, 0], [0.07, 0.03, 0.13, 0.4], [-0.06, 0.04, 0.11, -0.5], [0.02, -0.07, 0.15, -0.3], [-0.05, -0.05, 0.09, 0.6]].map(([x, z, h, tilt], i) => {
    const m = glow(i % 2 ? '#8fe9ff' : '#c49bff', 0.7); mats.push(m);
    const c = mesh(new THREE.OctahedronGeometry(0.05), m, x, h / 2, z);
    c.scale.set(0.8, h / 0.07, 0.8); c.rotation.z = tilt;
    return c;
  }), cyl(0.13, 0.15, 0.04, mat('#6b5a8a'), 0, -0.01, 0, 9));
  ctx.makeThing(g, { t, scale: 0.85, size: 'small', color: '#c9b6ff', keep: g.children.slice(0, 5), onClick: (o) => {
    ctx.sparkle(ctx.worldTop(o), '#c9b6ff', 34, 0.6);
    ctx.tween(1400, (p) => mats.forEach((m) => { m.emissiveIntensity = 0.7 + Math.sin(p * Math.PI) * 3; }));
  } });
  ctx.onFrame((time) => mats.forEach((m, i) => { m.emissiveIntensity = Math.max(m.emissiveIntensity * 0.98, 0.6 + Math.sin(time * 1.5 + i) * 0.25); }));
}

// 🌸 Brynn's flower flag: a waving cloth with the flower picture on it.
let flagTexture;
function flag(ctx, t) {
  const W = 0.46, H = 0.32, POLE = 0.8;
  if (!flagTexture) {
    flagTexture = new THREE.TextureLoader().load('/img/flag-flower.webp', () => ctx.redraw());
    flagTexture.colorSpace = THREE.SRGBColorSpace;
    flagTexture.anisotropy = 4;
    flagTexture.userData.shared = true;
  }
  const geo = new THREE.PlaneGeometry(W, H, 12, 1).translate(W / 2, 0, 0); // hinge on the pole side
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: flagTexture, emissiveMap: flagTexture, emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.9, side: THREE.DoubleSide,
  }));
  cloth.castShadow = true;
  const pivot = group(cloth); pivot.position.set(0.008, POLE - H / 2 - 0.01, 0);
  const pos = geo.attributes.position, baseX = Float32Array.from({ length: pos.count }, (_, i) => pos.getX(i));
  let flutter = 0;
  ctx.makeThing(group(
    cyl(0.012, 0.012, POLE, mat('#e8e8f0'), 0, POLE / 2, 0, 6),
    mesh(new THREE.SphereGeometry(0.024, 10, 8), glow('#ffd36b', 0.8), 0, POLE + 0.015, 0),
    cyl(0.05, 0.06, 0.04, mat('#cdbfa8'), 0, 0, 0, 8),
    pivot,
  ), { t, scale: 0.7, size: 'small', color: '#ff9fd0', label: `${t.emoji} ${ctx.names.flag || 'Flower Flag'}`, keep: [pivot], onClick: (o) => {
    ctx.sparkle(ctx.worldTop(o), '#ffb3da', 24, 0.4);
    ctx.tween(1800, (p) => { flutter = 1 - p; pivot.rotation.y = Math.sin(p * Math.PI * 6) * 0.5 * (1 - p); });
  } });
  ctx.onFrame((time) => {
    const amp = 0.012 + flutter * 0.05;
    for (let i = 0; i < pos.count; i++) {
      const x = baseX[i];
      pos.setZ(i, Math.sin(x * 15 - time * 4 * (1 + flutter * 2)) * amp * (x / W));
    }
    pos.needsUpdate = true;
  });
}

function mushrooms(ctx) {
  const stem = mat('#fff4e6'), capMat = mat('#ff4f7b'), dots = mat('#ffffff');
  [[52, -100], [-8, 150], [-60, 40], [20, 60], [-12, -150], [-2, -60]].forEach(([lat, lon]) => {
    const spot = ctx.findLand(lat, lon);
    if (!spot) return;
    const g = group(
      cyl(0.022, 0.028, 0.08, stem, 0, 0.04, 0, 8),
      mesh(new THREE.SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), capMat, 0, 0.075, 0),
      ...Array.from({ length: 5 }, (_, i) => mesh(new THREE.SphereGeometry(0.01, 6, 4), dots, Math.cos(i * 1.3) * 0.036, 0.113, Math.sin(i * 1.3) * 0.036)),
    );
    ctx.makeThing(g, { t: null, ...spot, scale: 0.8, onClick: (o) => {
      const inner = o.userData.inner;
      ctx.tween(700, (p) => { inner.position.y = Math.sin(p * Math.PI) * 0.3; inner.rotation.y = p * Math.PI * 2; }, () => inner.position.set(0, 0, 0));
      ctx.sparkle(ctx.worldTop(o), '#ff9cc0', 16, 0.4);
    } });
  });
}

// 🎈 Hot-air balloon drifting slowly around the planet.
function balloon(ctx, t) {
  const stripes = ['#ff6fb8', '#ffd84d', '#5fcfd6', '#ffffff'];
  const env = group(...Array.from({ length: 8 }, (_, i) => {
    const seg = mesh(new THREE.SphereGeometry(0.16, 4, 12, (i * Math.PI) / 4, Math.PI / 4), mat(stripes[i % stripes.length]));
    seg.scale.set(1, 1.15, 1);
    return seg;
  }));
  env.position.y = 0.34;
  const flame = cone(0.02, 0.07, glow('#ffae3b', 3), 0, 0.17, 0, 8);
  flame.visible = false;
  const basket = group(
    box(0.08, 0.06, 0.08, mat('#a0703f'), 0, 0.03, 0),
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => { const r = cyl(0.003, 0.003, 0.15, mat('#5a3a2a'), x * 0.035, 0.13, z * 0.035, 4); r.rotation.set(z * 0.18, 0, -x * 0.18); return r; }),
  );
  const model = group(env, basket, flame);
  const holder = group();
  holder.rotation.x = Math.PI / 2; // the balloon's "up" points away from the planet
  holder.position.set(0, 0, R + 0.95);
  const orbit = group(holder);
  orbit.rotation.set(0.5, 0, 0.3);
  ctx.decor(orbit, 0, 0, { raw: true });
  const thing = ctx.makeThing(model, { t, free: holder, scale: 0.8, size: 'small', color: '#ffd84d', keep: [flame], onClick: (o) => {
    if (o.userData.busy) return;
    o.userData.busy = true;
    flame.visible = true;
    ctx.sparkle(o.getWorldPosition(new THREE.Vector3()), '#ffae3b', 20, 0.3);
    ctx.tween(1800, (p) => { o.userData.inner.position.y = Math.sin(p * Math.PI) * 0.35; flame.scale.setScalar(0.8 + Math.random() * 0.5); },
      () => { flame.visible = false; o.userData.busy = false; });
  } });
  ctx.onFrame((time) => {
    orbit.rotation.y = time * 0.05;
    thing.position.y = Math.sin(time * 0.8) * 0.04;
  });
}

function stardust(ctx) {
  const geo = new THREE.OctahedronGeometry(0.05), material = glow('#ffe066', 1.8);
  const hitGeo = new THREE.SphereGeometry(0.13, 8, 6), hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const spot = () => ({ lat: rand(-65, 65), lon: rand(-180, 180), lift: rand(0.5, 0.85) });

  for (let i = 0; i < 9; i++) {
    const hit = mesh(hitGeo, hitMat);
    const o = ctx.makeThing(group(mesh(geo, material), hit), { t: null, ...spot(), scale: 1, hover: 1.4, shadow: false, keep: [hit], onClick: (thing) => {
      if (thing.userData.busy) return;
      thing.userData.busy = true;
      ctx.sparkle(thing.getWorldPosition(new THREE.Vector3()), '#ffe066', 34, 0.6);
      ctx.collect();
      ctx.tween(300, (p) => thing.userData.inner.scale.setScalar(1 - p), () => ctx.later(5000, () => {
        const n = spot();
        ctx.move(thing, n.lat, n.lon, n.lift);
        ctx.tween(400, (p) => thing.userData.inner.scale.setScalar(ease(p)), () => { thing.userData.busy = false; });
      }));
    } });
    const phase = rand(0, Math.PI * 2);
    ctx.onFrame((time) => {
      if (o.userData.busy) return;
      o.userData.inner.position.y = Math.sin(time * 1.6 + phase) * 0.05;
      o.userData.inner.rotation.y = time + phase;
    });
  }
}

export const EXTRAS = { rocket, crystals, flag, mushrooms, balloon, stardust };
