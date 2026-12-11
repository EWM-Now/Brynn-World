// The buildings. Each opens a panel when clicked (its `place` matches a panel in panels.js).
// To move one, change its lat/lon.
import * as THREE from 'three';
import { R, mat, glow, mesh, box, cyl, cone, prism, group, rand } from './helpers.js';

// 🎭 The Theatre: live stream. Chase lights, plus spotlights while Brynn is live.
function theatre(ctx) {
  const g = group();
  const plum = mat('#4d1344'), plum2 = mat('#6e1f5f'), pink = glow('#ff6fb8', 0.45);
  g.add(box(0.72, 0.5, 0.5, plum, 0, 0.25, 0), box(0.54, 0.2, 0.42, plum2, 0, 0.6, 0));
  for (const x of [-0.37, 0.37]) g.add(box(0.16, 0.8, 0.16, plum2, x, 0.4, 0.18), cone(0.13, 0.2, pink, x, 0.9, 0.18));
  g.add(mesh(new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), pink, 0, 0.7, 0));
  g.add(mesh(new THREE.OctahedronGeometry(0.05), glow('#ffe066', 1.2), 0, 0.97, 0));
  g.add(box(0.26, 0.3, 0.02, mat('#14040f'), 0, 0.15, 0.255));
  g.add(box(0.09, 0.3, 0.03, mat('#d0215f'), -0.09, 0.15, 0.26), box(0.09, 0.3, 0.03, mat('#d0215f'), 0.09, 0.15, 0.26));
  const marquee = box(0.5, 0.09, 0.08, glow('#ffc94d', 0.7), 0, 0.39, 0.28);
  const bulbs = Array.from({ length: 9 }, (_, i) => mesh(new THREE.SphereGeometry(0.014, 8, 6), glow('#fffbe6', 1.5), -0.22 + i * 0.055, 0.39, 0.325));
  g.add(marquee, ...bulbs);

  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe8a3', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beams = group(...[-0.37, 0.37].map((x) => {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.4, 16, 1, true), beamMat);
    beam.position.y = 0.7; beam.rotation.x = Math.PI;
    const pivot = group(beam); pivot.position.set(x, 1.0, 0.18);
    return pivot;
  }));
  beams.visible = false;
  g.add(beams);

  const thing = ctx.makeThing(g, { id: 'theatre', place: 'theatre', lat: 12, lon: -18, turn: -0.5, labelY: 1.0, label: '🎭 The Theatre', color: '#e46fd8', size: 'big' });

  let live = false;
  window.addEventListener('brynn:live', (e) => {
    live = Boolean(e.detail);
    beams.visible = live;
    thing.userData.labelEl.replaceChildren('🎭 The Theatre', ...(live ? [Object.assign(document.createElement('span'), { className: 'live-tag', textContent: 'LIVE' })] : []));
  });
  ctx.onFrame((t) => {
    const step = Math.floor(t * (live ? 8 : 3));
    bulbs.forEach((b, i) => { b.material.emissiveIntensity = (step + i) % 3 === 0 ? 2 : 0.4; });
    if (live) {
      marquee.material.emissiveIntensity = 0.7 + Math.sin(t * 6) * 0.4;
      beams.children.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.5; });
    }
  });
}

// 📚 The Library: past streams & clips
function library(ctx) {
  const trim = mat('#f7e4a9');
  const g = group(
    box(0.8, 0.06, 0.58, mat('#e9c97a'), 0, 0.03, 0),
    box(0.64, 0.36, 0.42, mat('#b98a32'), 0, 0.24, -0.03),
    ...[-0.25, -0.085, 0.085, 0.25].map((x) => cyl(0.03, 0.033, 0.36, trim, x, 0.24, 0.22, 10)),
    box(0.72, 0.05, 0.52, trim, 0, 0.445, 0),
    prism(0.74, 0.2, 0.52, mat('#8d5d1d'), 0.47),
    box(0.12, 0.2, 0.02, mat('#4b2a0a'), 0, 0.16, 0.185),
    ...[-0.19, 0.19].map((x) => box(0.08, 0.11, 0.02, glow('#ffe7a0', 0.8), x, 0.26, 0.185)),
  );
  const books = group(box(0.26, 0.035, 0.19, mat('#e05a5a')), box(0.24, 0.035, 0.18, mat('#5a7de0'), 0.01, 0.035, 0), box(0.22, 0.035, 0.17, mat('#4fc28a'), -0.01, 0.07, 0));
  books.position.set(0, 0.7, 0); books.rotation.z = 0.12;
  g.add(books);
  ctx.makeThing(g, { id: 'library', place: 'library', lat: 30, lon: -165, turn: 0.6, label: '📚 The Library', color: '#ffd400', size: 'big' });
}

// 🏡 The Town: a green patch with flowers. Clicking it zooms in.
const TOWN = { lat: -34, lon: -90 };
function town(ctx) {
  const g = group(new THREE.Mesh(
    new THREE.SphereGeometry(R + 0.012, 64, 10, 0, Math.PI * 2, 0, 0.48),
    new THREE.MeshStandardMaterial({ color: '#2fa64c', roughness: 0.9 }),
  ));
  // 60 flowers drawn in one go (instanced), instead of 60 separate objects
  const colors = ['#ffd84d', '#ff7ab8', '#ffffff', '#8fd3ff', '#ff6b6b'].map((c) => new THREE.Color(c));
  const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial(), 60);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) {
    const a = rand(0, Math.PI * 2), t = Math.sqrt(Math.random()) * 0.44;
    m.makeTranslation(new THREE.Vector3(Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)).multiplyScalar(R + 0.02));
    flowers.setMatrixAt(i, m);
    flowers.setColorAt(i, colors[i % colors.length]);
  }
  g.add(flowers);
  ctx.makeThing(g, {
    id: 'town', ...TOWN, atCenter: true, hover: 1, label: '🏡 The Town', color: '#3fe07f', size: 'big',
    labelAt: new THREE.Vector3(0, R + 0.05, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.5), // western edge
    onClick: (o) => ctx.flyTo(o.userData.normal, 5.2),
  });
}

// 🏛️ Town Hall: Discord
function townHall(ctx) {
  const white = mat('#f4ede0'), blue = mat('#4f6cff');
  ctx.makeThing(group(
    box(0.36, 0.04, 0.28, mat('#d8d2c4'), 0, 0.02, 0),
    box(0.32, 0.2, 0.22, white, 0, 0.14, -0.01),
    ...[-0.11, 0, 0.11].map((x) => cyl(0.016, 0.018, 0.2, mat('#ffffff'), x, 0.14, 0.12, 8)),
    cone(0.27, 0.16, blue, 0, 0.32, 0),
    box(0.06, 0.08, 0.06, white, 0, 0.42, 0), cone(0.05, 0.07, blue, 0, 0.495, 0),
    box(0.07, 0.1, 0.01, glow('#9fb3ff', 0.6), 0, 0.1, 0.1),
  ), { id: 'townhall', place: 'townhall', lat: -24, lon: -100, label: '🏛️ Town Hall', color: '#7b8cff' });
}

// 🕰️ Clock Tower: schedule. Its hands show the visitor's real time.
function clockTower(ctx) {
  const face = cyl(0.055, 0.055, 0.01, glow('#fff8e6', 0.8), 0, 0.38, 0.078, 20);
  face.rotation.x = Math.PI / 2;
  const hand = (w, len) => { const h = box(w, len, 0.004, mat('#2a1a10')); h.geometry.translate(0, len / 2, 0); return h; };
  const hour = hand(0.008, 0.032), minute = hand(0.006, 0.046);
  const hands = group(hour, minute); hands.position.set(0, 0.38, 0.086);
  ctx.makeThing(group(
    box(0.15, 0.46, 0.15, mat('#d38c5c'), 0, 0.23, 0),
    box(0.18, 0.07, 0.18, mat('#f2d0a4'), 0, 0.49, 0),
    cone(0.15, 0.2, glow('#3fd7c8', 0.35), 0, 0.62, 0),
    face, hands,
  ), { id: 'clocktower', place: 'clocktower', lat: -30, lon: -68, label: '🕰️ Clock Tower', color: '#ffa65c' });

  let lastMinute = -1;
  ctx.onFrame(() => {
    const d = new Date();
    if (d.getMinutes() === lastMinute) return; // only needs updating once a minute
    lastMinute = d.getMinutes();
    minute.rotation.z = -(d.getMinutes() / 60) * Math.PI * 2;
    hour.rotation.z = -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2;
  });
}

// 🏡 Brynn's Cottage: about
function cottage(ctx) {
  ctx.makeThing(group(
    box(0.22, 0.15, 0.18, mat('#ffe3bf'), 0, 0.075, 0),
    prism(0.27, 0.14, 0.22, mat('#e0565b'), 0.15),
    box(0.04, 0.09, 0.04, mat('#9a6a55'), 0.06, 0.27, -0.03),
    box(0.05, 0.08, 0.01, mat('#8a4b2c'), -0.04, 0.04, 0.092),
    box(0.045, 0.04, 0.01, glow('#ffd76a', 1), 0.05, 0.09, 0.092),
  ), { id: 'cottage', place: 'cottage', lat: -44, lon: -98, turn: 0.3, label: "🏡 Brynn's Cottage", color: '#ffc4a3', size: 'small' });
}

// 📮 Post Office: links & socials
function postOffice(ctx) {
  const mailbox = group(cyl(0.006, 0.006, 0.06, mat('#555555'), 0, 0.03, 0, 6), box(0.04, 0.035, 0.05, mat('#e23d3d'), 0, 0.075, 0));
  mailbox.position.set(0.14, 0, 0.1);
  ctx.makeThing(group(
    box(0.2, 0.16, 0.16, mat('#8fd0ff'), 0, 0.08, 0),
    prism(0.24, 0.1, 0.2, mat('#ff7a6b'), 0.16),
    box(0.1, 0.06, 0.01, glow('#ffffff', 0.6), 0, 0.1, 0.082),
    mailbox,
  ), { id: 'postoffice', place: 'postoffice', lat: -43, lon: -76, turn: -0.3, label: '📮 Post Office', color: '#ff8f80', size: 'small' });
}

// 🛍️ Merch Shop: products. The shopping-bag sign on the roof sways.
function merchShop(ctx) {
  const pink = mat('#ff4f9a');
  const shirt = group(box(0.05, 0.06, 0.008, pink), box(0.025, 0.02, 0.008, pink, -0.033, 0.018, 0), box(0.025, 0.02, 0.008, pink, 0.033, 0.018, 0));
  shirt.position.set(-0.07, 0.16, 0.145);
  const bag = group(box(0.13, 0.12, 0.06, glow('#ffd166', 0.55)), mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 16, Math.PI), mat('#8a5a00'), 0, 0.06, 0));
  bag.position.set(0, 0.56, 0.02);
  const awning = Array.from({ length: 6 }, (_, i) => {
    const stripe = box(0.07, 0.012, 0.12, mat(i % 2 ? '#ffffff' : '#ff6fa8'), -0.175 + i * 0.07, 0.27, 0.18);
    stripe.rotation.x = 0.45;
    return stripe;
  });
  ctx.makeThing(group(
    box(0.46, 0.04, 0.34, mat('#e8e2f5'), 0, 0.02, 0),
    box(0.4, 0.28, 0.28, mat('#7fe0c8'), 0, 0.18, -0.01),
    prism(0.46, 0.16, 0.32, mat('#3a8fd9'), 0.32),
    ...awning,
    box(0.2, 0.12, 0.012, glow('#fff3c4', 0.7), -0.07, 0.16, 0.135), shirt,
    box(0.08, 0.15, 0.012, mat('#2b5f9e'), 0.11, 0.075, 0.135),
    mesh(new THREE.SphereGeometry(0.008, 6, 4), glow('#ffd84d', 1), 0.085, 0.075, 0.143),
    bag,
  ), { id: 'merch', place: 'merch', lat: 26, lon: -80, turn: 0.15, label: '🛍️ Merch Shop', color: '#5fe3c4' });
  ctx.onFrame((t) => { bag.rotation.y = Math.sin(t * 1.2) * 0.4; });
}

export function addBuildings(ctx) {
  [theatre, library, town, townHall, clockTower, cottage, postOffice, merchShop].forEach((build) => build(ctx));
}
