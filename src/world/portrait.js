// Planet portraits (Phase 2, step 2): a small flat drawing of any planet, made from the same land
// maths as the 3D planet (shape.js), so a portrait looks like the planet you'd fly to: its real
// continents and seas, lit like a ball, with its rings, moons, buildings and the owner's symbol.
// Plain 2D canvas, no 3D code: the universe map can draw hundreds of these.
import { RAW, LOOK_COLOURS } from './colours.js';
import { normalizeWorld, normalizeBuildings, buildingsFromWorld, lookOf, markEmoji, TYPES } from './catalog.js';
import { makeShape, dirOf, smooth } from './shape.js';

const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const norm = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return { x: v.x / l, y: v.y / l, z: v.z / l }; };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

// The light, in the portrait's own frame (x right, y up, z towards you): upper left, a little in front.
const LIGHT = norm({ x: -0.55, y: 0.55, z: 0.63 });
// Each time of day tints the lit planet.
const TIME_TINT = { day: null, sunset: { col: [255, 170, 120], k: 0.22, dim: 0.95 }, night: { col: [70, 80, 190], k: 0.35, dim: 0.62 } };

/** The planet's colours (style + the owner's water/ring choices) as RGB triples. */
function coloursOf(w) {
  const raw = RAW[w.style] || RAW.dreamy, look = lookOf(w);
  const water = LOOK_COLOURS.water[look.water] || raw;
  return {
    raw, look,
    deep: hex(water.deep), shallow: hex(water.shallow), water: hex(water.water),
    sand: hex(raw.sand), grass: hex(raw.grass), grass2: hex(raw.grass2), forest: hex(raw.forest), desert: hex(raw.desert),
    rock: hex(raw.rock), rock2: hex(raw.rock2), snow: hex(raw.snow),
    rings: LOOK_COLOURS.rings[look.rings]?.ring || raw.ring,
  };
}

/**
 * Draw a planet. world: its look (as stored). Options:
 *   size: canvas width/height in pixels · buildings: its building list (else its usual ones)
 *   detail: samples across the planet (default: 32 for small sizes, 48 for bigger ones)
 *   mark: draw the owner's symbol badge (default true) · dots: show buildings as little lights (default true)
 * Returns a canvas.
 */
export function planetPortrait(world, { size = 128, buildings = null, detail = 0, mark = true, dots = true } = {}) {
  const w = normalizeWorld(world), T = w.terrain, C = coloursOf(w);
  const list = buildings ? normalizeBuildings(buildings) : buildingsFromWorld(w);
  const standing = list.filter((b) => TYPES[b.type]?.r && b.lat !== null);
  const shape = makeShape(w, standing.map((b) => ({ lat: b.lat, lon: b.lon, r: TYPES[b.type].r, town: TYPES[b.type].town, type: b.type })));

  // Which side faces you: the arrival building if the owner chose one, else the side the 3D planet opens on.
  const arrival = standing.find((b) => b.id === w.identity?.arrival);
  const f = arrival ? norm(dirOf(arrival.lat - 12, arrival.lon)) : norm({ x: 0, y: 0.16, z: 1 });
  const right = norm(cross({ x: 0, y: 1, z: 0 }, f)), up = cross(f, right);

  const c = document.createElement('canvas');
  c.width = c.height = size;
  const k = c.getContext('2d'), s = size / 128;
  const cx = 64 * s, cy = 66 * s, r = (T.rings ? 38 : 44) * s;

  // ---- the sphere, sampled on a small grid and scaled up smoothly ----
  const G = detail || (size <= 72 ? 32 : 48);
  const img = new ImageData(G, G), px = img.data;
  const tint = TIME_TINT[C.look.time];
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) {
      const x = ((i + 0.5) / G) * 2 - 1, y = 1 - ((j + 0.5) / G) * 2, rr = x * x + y * y;
      if (rr > 1.02) continue;
      const z = Math.sqrt(Math.max(0, 1 - rr));
      const n = { x: right.x * x + up.x * y + f.x * z, y: right.y * x + up.y * y + f.y * z, z: right.z * x + up.z * y + f.z * z };
      const h = shape.height(n.x, n.y, n.z);
      let col;
      if (T.oceans && h < 0) {
        col = mix(mix(C.shallow, C.deep, smooth(-0.004, -0.05, h)), C.water, 0.35);
      } else {
        const m = shape.moisture(n.x, n.y, n.z);
        col = T.forests && m > 0.12 ? mix(C.grass, C.forest, smooth(0.12, 0.3, m)) : mix(C.grass, C.grass2, smooth(-0.2, 0.2, m));
        const dz = shape.desertAt(n.y, m);
        if (dz > 0) col = mix(col, C.desert, dz);
        if (T.oceans && h < 0.006) col = mix(C.sand, col, smooth(0.001, 0.006, h));
        if (h > 0.06) col = mix(col, C.rock, smooth(0.06, 0.09, h));
        const sn = shape.snowAt(n.y, h, 0);
        if (sn > 0) col = mix(col, C.snow, sn);
      }
      // light: soft wrap-around shading, brighter towards the light, a little rim glow
      const lit = 0.42 + 0.68 * Math.max(0, x * LIGHT.x + y * LIGHT.y + z * LIGHT.z);
      col = [col[0] * lit, col[1] * lit, col[2] * lit];
      if (tint) col = mix(col, tint.col, tint.k).map((v) => v * tint.dim);
      const o = (j * G + i) * 4;
      px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
    }
  }
  const small = document.createElement('canvas');
  small.width = small.height = G;
  small.getContext('2d').putImageData(img, 0, 0);

  const ring = (front) => {
    if (!T.rings) return;
    k.save(); k.translate(cx, cy); k.rotate(-0.35);
    C.rings.slice(0, 4).forEach((col, i) => {
      k.beginPath();
      k.ellipse(0, 0, r * (1.62 - i * 0.12), r * (0.4 - i * 0.03), 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
      k.strokeStyle = col; k.globalAlpha = 0.9; k.lineWidth = 3 * s; k.stroke();
    });
    k.restore(); k.globalAlpha = 1;
  };

  // glow behind, back of the rings, the sphere, its rim, the front of the rings
  const halo = k.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.32);
  halo.addColorStop(0, C.raw.atmo); halo.addColorStop(1, 'rgba(0,0,0,0)');
  k.globalAlpha = 0.6; k.fillStyle = halo; k.fillRect(0, 0, size, size); k.globalAlpha = 1;
  ring(false);
  k.save();
  k.beginPath(); k.arc(cx, cy, r, 0, Math.PI * 2); k.clip();
  k.imageSmoothingEnabled = true; k.imageSmoothingQuality = 'high';
  k.drawImage(small, cx - r, cy - r, r * 2, r * 2);
  // clouds: a few soft wisps, from the seed
  if (T.clouds) {
    let seed = w.seed * 9301 + 49297;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    k.fillStyle = C.raw.cloud; k.globalAlpha = 0.5;
    const count = { few: 2, normal: 4, lots: 7 }[C.look.clouds] || 4;
    for (let i = 0; i < count; i++) {
      k.beginPath(); k.ellipse(cx + (rnd() - 0.5) * r * 1.5, cy + (rnd() - 0.5) * r * 1.5, r * (0.18 + rnd() * 0.16), r * 0.06, -0.2, 0, Math.PI * 2); k.fill();
    }
    k.globalAlpha = 1;
  }
  // the edge darkens a little, like a ball
  const shadeG = k.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.3, cx, cy, r * 1.02);
  shadeG.addColorStop(0, 'rgba(255,255,255,0.14)'); shadeG.addColorStop(0.6, 'rgba(255,255,255,0)'); shadeG.addColorStop(1, 'rgba(8,8,40,0.42)');
  k.fillStyle = shadeG; k.fillRect(cx - r, cy - r, r * 2, r * 2);
  // buildings: little warm lights where they stand (on the side facing you)
  if (dots) {
    for (const b of standing) {
      const d = dirOf(b.lat, b.lon), fz = dot(d, f);
      if (fz < 0.2) continue;
      const bx = cx + dot(d, right) * r, by = cy - dot(d, up) * r, rad = Math.max(1.3, (TYPES[b.type].r > 7 ? 2.6 : 1.9) * s);
      k.beginPath(); k.arc(bx, by, rad + 0.9 * s, 0, Math.PI * 2); k.fillStyle = 'rgba(20,16,50,0.55)'; k.fill();
      k.beginPath(); k.arc(bx, by, rad, 0, Math.PI * 2); k.fillStyle = '#ffe9a8'; k.fill();
    }
  }
  k.restore();
  k.beginPath(); k.arc(cx, cy, r, 0, Math.PI * 2); k.strokeStyle = C.raw.rim; k.globalAlpha = 0.8; k.lineWidth = 2.2 * s; k.stroke(); k.globalAlpha = 1;
  ring(true);

  // moons (up to three), top left
  if (T.moon) {
    const moons = Number(C.look.moons) || 1;
    [[20, 20, 9.5], [36, 12, 5.5], [11, 37, 4.5]].slice(0, moons).forEach(([mx, my, mr]) => {
      k.beginPath(); k.arc(mx * s, my * s, mr * s, 0, Math.PI * 2); k.fillStyle = C.raw.moon[0]; k.fill();
      k.beginPath(); k.arc((mx - mr * 0.3) * s, (my - mr * 0.2) * s, mr * 0.28 * s, 0, Math.PI * 2); k.fillStyle = C.raw.moon[1]; k.fill();
    });
  }
  // the owner's symbol, bottom right
  const sym = mark ? markEmoji(w.identity?.mark) : '';
  if (sym) {
    k.beginPath(); k.arc(102 * s, 102 * s, 19 * s, 0, Math.PI * 2);
    k.fillStyle = '#fff6e0'; k.fill(); k.lineWidth = 3 * s; k.strokeStyle = '#1b2a6b'; k.stroke();
    k.font = `${21 * s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    k.textAlign = 'center'; k.textBaseline = 'middle';
    k.fillText(sym, 102 * s, 104 * s);
  }
  return c;
}
