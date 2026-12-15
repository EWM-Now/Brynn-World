// The buildings. On Brynn.World each one opens a panel (its `place` in catalog.js).
// Models are built in their own units and shrunk by `scale` when placed.
// Moving parts are passed as `keep` so they stay separate when the rest is merged.
import * as THREE from 'three';
import { R, mat, glow, mesh, box, cyl, cone, prism, group } from './helpers.js';

const STONE = '#d9d2c3', STONE2 = '#bdb4a3';

/** A stone base that reaches a little into the ground, so there's never a gap underneath. */
const plinth = (w, d, color = STONE) => box(w, 0.12, d, mat(color), 0, -0.04, 0);
const steps = (w, z, color = STONE2) => [box(w, 0.03, 0.06, mat(color), 0, 0.035, z), box(w * 0.8, 0.03, 0.05, mat(color), 0, 0.065, z - 0.02)];
const windowPane = (w, h, x, y, z, color = '#ffe7a0', k = 0.9) => box(w, h, 0.012, glow(color, k), x, y, z);
/** A window on a side wall (thin along x). */
const sidePane = (d, h, x, y, z, color = '#ffe7a0', k = 0.9) => box(0.012, h, d, glow(color, k), x, y, z);

// 🎭 The Theatre: live stream. Chase lights, plus spotlights while Brynn is live.
function theatre(ctx, t) {
  const g = group();
  const plum = mat('#4d1344'), plum2 = mat('#6e1f5f'), pink = glow('#ff6fb8', 0.5), gold = mat('#f2c14e');
  g.add(plinth(0.9, 0.66), ...steps(0.34, 0.32));
  g.add(box(0.72, 0.5, 0.5, plum, 0, 0.27, 0), box(0.54, 0.2, 0.42, plum2, 0, 0.62, 0));
  g.add(box(0.76, 0.03, 0.54, gold, 0, 0.53, 0)); // cornice
  for (const x of [-0.37, 0.37]) g.add(box(0.16, 0.82, 0.16, plum2, x, 0.43, 0.18), cone(0.13, 0.2, pink, x, 0.94, 0.18), box(0.18, 0.03, 0.18, gold, x, 0.84, 0.18));
  for (const z of [-0.12, 0.06]) for (const x of [-0.361, 0.361]) g.add(box(0.012, 0.12, 0.07, glow('#ffd1f0', 0.8), x, 0.3, z));
  g.add(mesh(new THREE.SphereGeometry(0.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), pink, 0, 0.72, 0));
  const star = mesh(new THREE.OctahedronGeometry(0.05), glow('#ffe066', 1.6), 0, 0.99, 0);
  g.add(box(0.26, 0.3, 0.02, mat('#14040f'), 0, 0.17, 0.255));
  g.add(box(0.09, 0.3, 0.03, mat('#d0215f'), -0.09, 0.17, 0.26), box(0.09, 0.3, 0.03, mat('#d0215f'), 0.09, 0.17, 0.26));
  const marquee = box(0.5, 0.09, 0.08, glow('#ffc94d', 0.7), 0, 0.41, 0.28);
  const bulbs = Array.from({ length: 9 }, (_, i) => mesh(new THREE.SphereGeometry(0.014, 8, 6), glow('#fffbe6', 1.5), -0.22 + i * 0.055, 0.41, 0.325));
  g.add(marquee, star, ...bulbs);

  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe8a3', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beams = group(...[-0.37, 0.37].map((x) => {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.4, 16, 1, true), beamMat);
    beam.position.y = 0.7; beam.rotation.x = Math.PI;
    const pivot = group(beam); pivot.position.set(x, 1.0, 0.18);
    return pivot;
  }));
  beams.visible = false;
  g.add(beams);

  const thing = ctx.makeThing(g, { t, turn: -0.5, labelY: 1.05, size: 'big', color: '#ff7fe0', keep: [marquee, star, beams, ...bulbs] });
  let live = false;
  ctx.onLive((v) => {
    live = v;
    beams.visible = live;
    thing.userData.labelEl?.replaceChildren(thing.userData.labelText, ...(live ? [Object.assign(document.createElement('span'), { className: 'live-tag', textContent: 'LIVE' })] : []));
  });
  ctx.onFrame((time) => {
    const step = Math.floor(time * (live ? 8 : 3));
    bulbs.forEach((b, i) => { b.material.emissiveIntensity = (step + i) % 3 === 0 ? 2.2 : 0.4; });
    star.rotation.y = time * 1.2;
    if (live) {
      marquee.material.emissiveIntensity = 0.8 + Math.sin(time * 6) * 0.4;
      beams.children.forEach((b, i) => { b.rotation.z = Math.sin(time * 0.9 + i * 2) * 0.5; });
    }
  });
}

// 📚 The Library: past streams & clips
function library(ctx, t) {
  const trim = mat('#f7e4a9');
  const g = group(
    plinth(0.86, 0.66),
    ...steps(0.4, 0.33),
    box(0.8, 0.06, 0.58, mat('#e9c97a'), 0, 0.04, 0),
    box(0.64, 0.36, 0.42, mat('#b98a32'), 0, 0.25, -0.03),
    ...[-0.25, -0.085, 0.085, 0.25].map((x) => cyl(0.03, 0.033, 0.36, trim, x, 0.25, 0.22, 10)),
    box(0.72, 0.05, 0.52, trim, 0, 0.455, 0),
    prism(0.74, 0.2, 0.52, mat('#8d5d1d'), 0.48),
    box(0.12, 0.2, 0.02, mat('#4b2a0a'), 0, 0.17, 0.185),
    ...[-0.19, 0.19].map((x) => windowPane(0.08, 0.11, x, 0.27, 0.185)),
    ...[-0.321, 0.321].flatMap((x) => [-0.16, 0, 0.14].map((z) => sidePane(0.07, 0.1, x, 0.27, z - 0.03))),
  );
  const books = group(box(0.26, 0.035, 0.19, mat('#e05a5a')), box(0.24, 0.035, 0.18, mat('#5a7de0'), 0.01, 0.035, 0), box(0.22, 0.035, 0.17, mat('#4fc28a'), -0.01, 0.07, 0));
  books.position.set(0, 0.72, 0); books.rotation.z = 0.12;
  g.add(books);
  ctx.makeThing(g, { t, turn: 0.6, size: 'big', color: '#ffd84d', keep: [books] });
  ctx.onFrame((time) => { books.position.y = 0.72 + Math.sin(time * 1.4) * 0.02; books.rotation.y = Math.sin(time * 0.7) * 0.3; });
}

// 🏛️ Town Hall: Discord
function townHall(ctx, t) {
  const white = mat('#f4ede0'), blue = mat('#5b72ff');
  const flag = box(0.08, 0.05, 0.004, glow('#ff6fb8', 0.4), 0.04, 0.69, 0);
  const flagPivot = group(flag);
  ctx.makeThing(group(
    plinth(0.42, 0.34),
    ...steps(0.2, 0.17),
    box(0.32, 0.2, 0.22, white, 0, 0.15, -0.01),
    ...[-0.11, -0.037, 0.037, 0.11].map((x) => cyl(0.014, 0.016, 0.2, mat('#ffffff'), x, 0.15, 0.12, 8)),
    box(0.36, 0.03, 0.26, white, 0, 0.265, 0),
    cone(0.27, 0.16, blue, 0, 0.36, 0),
    box(0.07, 0.09, 0.07, white, 0, 0.46, 0), cone(0.055, 0.08, blue, 0, 0.545, 0),
    cyl(0.004, 0.004, 0.16, mat('#d8d8e8'), 0, 0.64, 0, 5),
    windowPane(0.07, 0.1, 0, 0.11, 0.1, '#bfc9ff', 0.8),
    ...[-0.1, 0.1].map((x) => windowPane(0.045, 0.06, x, 0.17, 0.1, '#bfc9ff', 0.8)),
    flagPivot,
  ), { t, color: '#9aa8ff', keep: [flagPivot] });
  ctx.onFrame((time) => { flagPivot.rotation.y = Math.sin(time * 2.1) * 0.35; });
}

// 🕰️ Clock Tower: schedule. Its hands show the visitor's real time.
function clockTower(ctx, t) {
  const face = cyl(0.055, 0.055, 0.01, glow('#fff8e6', 0.9), 0, 0.4, 0.078, 20);
  face.rotation.x = Math.PI / 2;
  const back = face.clone(); back.position.z = -0.078;
  const hand = (w, len) => { const h = box(w, len, 0.004, mat('#2a1a10')); h.geometry.translate(0, len / 2, 0); return h; };
  const hour = hand(0.008, 0.032), minute = hand(0.006, 0.046);
  const hands = group(hour, minute); hands.position.set(0, 0.4, 0.086);
  const bell = mesh(new THREE.SphereGeometry(0.03, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glow('#ffd36b', 0.5), 0, 0.5, 0);
  ctx.makeThing(group(
    plinth(0.22, 0.22),
    box(0.15, 0.48, 0.15, mat('#d38c5c'), 0, 0.24, 0),
    box(0.17, 0.03, 0.17, mat('#f2d0a4'), 0, 0.12, 0),
    ...[-0.0755, 0.0755].map((x) => sidePane(0.04, 0.06, x, 0.24, 0, '#ffd38a', 0.8)),
    box(0.2, 0.03, 0.2, mat('#f2d0a4'), 0, 0.475, 0),
    ...[[-0.08, -0.08], [-0.08, 0.08], [0.08, -0.08], [0.08, 0.08]].map(([x, z]) => box(0.025, 0.08, 0.025, mat('#f2d0a4'), x, 0.53, z)),
    box(0.2, 0.025, 0.2, mat('#f2d0a4'), 0, 0.58, 0),
    cone(0.155, 0.2, glow('#3fd7c8', 0.35), 0, 0.69, 0),
    face, back, hands, bell,
  ), { t, color: '#ffb26b', keep: [hands, bell] });

  let lastMinute = -1;
  ctx.onFrame((time) => {
    bell.rotation.z = Math.sin(time * 2) * 0.15;
    const d = new Date();
    if (d.getMinutes() === lastMinute) return; // hands only need updating once a minute
    lastMinute = d.getMinutes();
    minute.rotation.z = -(d.getMinutes() / 60) * Math.PI * 2;
    hour.rotation.z = -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2;
  });
}

// 🏡 The Cottage: about. Smoke puffs out of the chimney.
function cottage(ctx, t) {
  const smokeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0.75, flatShading: true });
  const puffs = Array.from({ length: 4 }, () => mesh(new THREE.IcosahedronGeometry(0.03, 0), smokeMat));
  const smoke = group(...puffs); smoke.position.set(0.06, 0.32, -0.03);
  const fence = [-0.15, -0.09, -0.03, 0.03, 0.09, 0.15].map((x) => box(0.012, 0.05, 0.012, mat('#fff4e6'), x, 0.025, 0.17));
  ctx.makeThing(group(
    plinth(0.3, 0.26, '#cdbfa8'),
    box(0.22, 0.15, 0.18, mat('#ffe3bf'), 0, 0.085, 0),
    prism(0.27, 0.14, 0.22, mat('#e0565b'), 0.16),
    box(0.04, 0.1, 0.04, mat('#9a6a55'), 0.06, 0.27, -0.03),
    box(0.05, 0.08, 0.01, mat('#8a4b2c'), -0.04, 0.05, 0.092),
    windowPane(0.045, 0.04, 0.05, 0.1, 0.092, '#ffd76a', 1.1),
    sidePane(0.045, 0.04, 0.111, 0.1, 0, '#ffd76a', 1.1),
    sidePane(0.045, 0.04, -0.111, 0.1, 0, '#ffd76a', 1.1),
    ...fence, box(0.32, 0.01, 0.01, mat('#fff4e6'), 0, 0.04, 0.17),
    smoke,
  ), { t, size: 'small', color: '#ffc4a3', label: ctx.names.cottage, keep: [smoke] });
  ctx.onFrame((time) => {
    puffs.forEach((p, i) => {
      const k = (time * 0.35 + i / puffs.length) % 1;
      p.position.set(Math.sin(k * 6 + i) * 0.02, k * 0.22, 0);
      p.scale.setScalar(0.5 + k * 1.3 * (1 - k * 0.6));
    });
    smokeMat.opacity = 0.7;
  });
}

// 📮 Post Office: links & socials
function postOffice(ctx, t) {
  const flagUp = box(0.006, 0.02, 0.025, mat('#ffd84d'), 0.025, 0.1, 0);
  const mailbox = group(cyl(0.006, 0.006, 0.06, mat('#555555'), 0, 0.03, 0, 6), box(0.04, 0.035, 0.05, mat('#e23d3d'), 0, 0.075, 0), flagUp);
  mailbox.position.set(0.15, 0, 0.12);
  ctx.makeThing(group(
    plinth(0.28, 0.24, '#cdd6e6'),
    box(0.2, 0.17, 0.16, mat('#8fd0ff'), 0, 0.09, 0),
    prism(0.24, 0.1, 0.2, mat('#ff7a6b'), 0.175),
    box(0.11, 0.05, 0.01, glow('#ffffff', 0.7), 0, 0.14, 0.082),
    box(0.05, 0.07, 0.01, mat('#2b5f9e'), 0, 0.045, 0.082),
    ...[-0.1005, 0.1005].map((x) => sidePane(0.06, 0.05, x, 0.1, 0, '#e8f6ff', 0.8)),
    mailbox,
  ), { t, turn: -0.3, size: 'small', color: '#ff9f90', keep: [flagUp] });
  ctx.onFrame((time) => { flagUp.rotation.z = Math.max(0, Math.sin(time * 1.5)) * 0.9; });
}

// 🛍️ Merch Shop: products. The shopping-bag sign on the roof sways.
function merchShop(ctx, t) {
  const pink = mat('#ff4f9a');
  const shirt = group(box(0.05, 0.06, 0.008, pink), box(0.025, 0.02, 0.008, pink, -0.033, 0.018, 0), box(0.025, 0.02, 0.008, pink, 0.033, 0.018, 0));
  shirt.position.set(-0.07, 0.17, 0.145);
  const bag = group(box(0.13, 0.12, 0.06, glow('#ffd166', 0.6)), mesh(new THREE.TorusGeometry(0.035, 0.008, 6, 16, Math.PI), mat('#8a5a00'), 0, 0.06, 0));
  bag.position.set(0, 0.58, 0.02);
  const awning = Array.from({ length: 6 }, (_, i) => {
    const stripe = box(0.07, 0.012, 0.12, mat(i % 2 ? '#ffffff' : '#ff6fa8'), -0.175 + i * 0.07, 0.28, 0.18);
    stripe.rotation.x = 0.45;
    return stripe;
  });
  ctx.makeThing(group(
    plinth(0.5, 0.4, '#e8e2f5'),
    box(0.46, 0.04, 0.34, mat('#e8e2f5'), 0, 0.03, 0),
    box(0.4, 0.28, 0.28, mat('#7fe0c8'), 0, 0.19, -0.01),
    prism(0.46, 0.16, 0.32, mat('#3a8fd9'), 0.33),
    ...awning,
    box(0.2, 0.12, 0.012, glow('#fff3c4', 0.8), -0.07, 0.17, 0.135), shirt,
    box(0.08, 0.15, 0.012, mat('#2b5f9e'), 0.11, 0.085, 0.135),
    mesh(new THREE.SphereGeometry(0.008, 6, 4), glow('#ffd84d', 1), 0.085, 0.085, 0.143),
    ...[-0.201, 0.201].flatMap((x) => [-0.08, 0.06].map((z) => sidePane(0.08, 0.08, x, 0.18, z, '#fff3c4', 0.8))),
    bag,
  ), { t, turn: 0.15, color: '#6ff0d0', keep: [bag] });
  ctx.onFrame((time) => { bag.rotation.y = Math.sin(time * 1.2) * 0.4; });
}

// ⛲ Town Square: a round cobbled square with a fountain and street lamps.
function plaza(ctx, t) {
  const capAngle = 0.13; // radians of the planet the square covers
  const h = ctx.groundAt(t.lat, t.lon);
  const square = new THREE.Mesh(
    new THREE.SphereGeometry(R + h + 0.004, 48, 3, 0, Math.PI * 2, 0, capAngle),
    new THREE.MeshStandardMaterial({ color: '#d8cdbb', roughness: 0.95 }),
  );
  const border = new THREE.Mesh(
    new THREE.SphereGeometry(R + h + 0.006, 48, 1, 0, Math.PI * 2, capAngle * 0.94, capAngle * 0.06),
    mat('#a89880'),
  );
  square.receiveShadow = true; border.receiveShadow = true;
  ctx.decor(group(square, border), t.lat, t.lon, { atCenter: true });

  // the fountain in the middle (clickable)
  const stone = mat('#c9d3e6');
  const water = glow('#5ad7ff', 0.7);
  const jet = mesh(new THREE.CylinderGeometry(0.006, 0.014, 0.12, 6), glow('#bff4ff', 1.2), 0, 0.2, 0);
  ctx.makeThing(group(
    cyl(0.11, 0.12, 0.05, stone, 0, 0.0, 0, 18),
    cyl(0.095, 0.095, 0.012, water, 0, 0.026, 0, 18),
    cyl(0.014, 0.018, 0.1, stone, 0, 0.07, 0, 8),
    cyl(0.045, 0.028, 0.022, stone, 0, 0.125, 0, 14),
    cyl(0.038, 0.038, 0.008, water, 0, 0.134, 0, 14),
    jet,
  ), { t, label: '', color: '#8fe3ff', scale: 0.75, keep: [jet], onClick: (o) => {
    ctx.boop(o);
    for (let i = 0; i < 3; i++) setTimeout(() => ctx.sparkle(ctx.worldTop(o).addScaledVector(o.userData.normal, 0.06), '#7fe3ff', 22, 0.3), i * 160);
    ctx.flyTo(o.userData.normal, 5.6);
  } });
  ctx.onFrame((time) => { jet.scale.y = 0.85 + Math.sin(time * 7) * 0.15; });

  // lamps around the edge
  const pole = mat('#3a3550');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.decor(group(
      cyl(0.005, 0.007, 0.11, pole, 0, 0.055, 0, 6),
      mesh(new THREE.SphereGeometry(0.016, 8, 6), glow('#ffe7a0', 2), 0, 0.12, 0),
    ), t.lat + Math.sin(a) * 6, t.lon + Math.cos(a) * 6 / Math.cos(t.lat * Math.PI / 180), { lift: 0.004, bake: true });
  }
}

// 🗼 Lighthouse: a striped tower whose beam sweeps the sea. Click for a flash.
function lighthouse(ctx, t) {
  const red = mat('#e8475f'), white = mat('#fbf7ef');
  const stripes = [0, 1, 2, 3].map((i) => cyl(0.085 - i * 0.012, 0.095 - i * 0.012, 0.13, i % 2 ? white : red, 0, 0.065 + i * 0.13, 0, 14));
  const lamp = mesh(new THREE.SphereGeometry(0.04, 12, 8), glow('#fff2b0', 2.2), 0, 0.6, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beamGeo = new THREE.ConeGeometry(0.09, 0.9, 16, 1, true).translate(0, -0.45, 0).rotateZ(Math.PI / 2);
  const beam = group(mesh(beamGeo, beamMat), mesh(beamGeo, beamMat));
  beam.children[1].rotation.y = Math.PI;
  beam.position.y = 0.6;
  const g = group(
    cyl(0.16, 0.2, 0.1, mat('#8a8578'), 0, -0.02, 0, 9),
    ...stripes,
    cyl(0.07, 0.07, 0.02, mat('#3a3550'), 0, 0.53, 0, 14),
    cyl(0.05, 0.05, 0.1, new THREE.MeshStandardMaterial({ color: '#cfefff', transparent: true, opacity: 0.45, roughness: 0.1 }), 0, 0.59, 0, 12),
    lamp,
    cone(0.065, 0.08, red, 0, 0.68, 0, 12),
    beam,
  );
  let boost = 0;
  ctx.makeThing(g, { t, color: '#ffd9a8', size: 'small', keep: [lamp, beam], onClick: (o) => {
    ctx.boop(o); ctx.sparkle(ctx.worldTop(o), '#fff2b0', 30, 0.5);
    ctx.tween(1600, (p) => { boost = 1 - p; });
  } });
  ctx.onFrame((time) => {
    beam.rotation.y = time * (0.9 + boost * 6);
    beamMat.opacity = 0.2 + boost * 0.35;
    lamp.material.emissiveIntensity = 2.2 + boost * 3;
  });
}

// 🌾 Windmill: blades turn all day. Click to make them whirl.
function windmill(ctx, t) {
  const blades = group(...[0, 1, 2, 3].map((i) => {
    const arm = group(box(0.018, 0.26, 0.008, mat('#7a4a2a'), 0, 0.14, 0), box(0.06, 0.2, 0.006, mat('#fff4e0'), 0.035, 0.16, 0.004));
    arm.rotation.z = (i * Math.PI) / 2;
    return arm;
  }), mesh(new THREE.SphereGeometry(0.025, 10, 8), mat('#7a4a2a')));
  blades.position.set(0, 0.44, 0.11);
  const g = group(
    plinth(0.24, 0.24, '#cdbfa8'),
    cyl(0.075, 0.11, 0.4, mat('#fff1dc'), 0, 0.2, 0, 8),
    cone(0.1, 0.13, mat('#e0565b'), 0, 0.46, 0, 8),
    box(0.05, 0.08, 0.012, mat('#8a4b2c'), 0, 0.04, 0.1),
    windowPane(0.035, 0.035, 0, 0.24, 0.088, '#ffd76a', 1),
    blades,
  );
  let spin = 1;
  ctx.makeThing(g, { t, color: '#ffe08a', size: 'small', keep: [blades], onClick: (o) => {
    ctx.sparkle(ctx.worldTop(o), '#ffe9a8', 24, 0.45);
    ctx.tween(2200, (p) => { spin = 1 + (1 - p) * 9; });
  } });
  let angle = 0, last = 0;
  ctx.onFrame((time) => { angle += (time - last) * spin * 0.9; last = time; blades.rotation.z = angle; });
}

export const BUILDINGS = { theatre, library, townhall: townHall, clocktower: clockTower, cottage, postoffice: postOffice, merch: merchShop, plaza, lighthouse, windmill };
