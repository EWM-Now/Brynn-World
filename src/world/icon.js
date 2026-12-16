// A planet's icon (Personalization P6), drawn from the planet itself: its style's colours, the owner's
// water/ring choices, land shapes from its seed, rings and moon if it has them, and the owner's mark.
// Plain 2D canvas, no 3D code, so any page can use it (browser tab icon, account page, Studio).
import { RAW, LOOK_COLOURS } from './colours.js';
import { normalizeWorld, markEmoji } from './catalog.js';

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Draw the icon of `world` on a new square canvas `size` pixels wide. */
export function planetIcon(world, size = 128) {
  const w = normalizeWorld(world), look = w.look || {}, T = w.terrain;
  const raw = RAW[w.style] || RAW.dreamy;
  const water = LOOK_COLOURS.water[look.water] || raw;
  const ringCols = LOOK_COLOURS.rings[look.rings]?.ring || raw.ring;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const k = c.getContext('2d'), s = size / 128, cx = 64 * s, cy = 66 * s, r = 40 * s;
  const ring = (front) => {
    if (!T.rings) return;
    k.save();
    k.translate(cx, cy); k.rotate(-0.35);
    ringCols.slice(0, 3).forEach((col, i) => {
      k.beginPath();
      k.ellipse(0, 0, (58 - i * 5) * s, (15 - i * 1.3) * s, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
      k.strokeStyle = col; k.lineWidth = 3.2 * s; k.stroke();
    });
    k.restore();
  };
  // glow, then the back half of the rings
  const halo = k.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.35);
  halo.addColorStop(0, raw.atmo); halo.addColorStop(1, 'rgba(0,0,0,0)');
  k.globalAlpha = 0.55; k.fillStyle = halo; k.fillRect(0, 0, size, size); k.globalAlpha = 1;
  ring(false);
  // the planet: sea (or plain land), then land shapes from its seed, then a soft shade
  k.save();
  k.beginPath(); k.arc(cx, cy, r, 0, Math.PI * 2); k.clip();
  const sea = k.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  sea.addColorStop(0, T.oceans ? water.shallow : raw.grass2); sea.addColorStop(1, T.oceans ? water.deep : raw.grass);
  k.fillStyle = sea; k.fillRect(0, 0, size, size);
  const rand = rng(w.seed * 7 + 3), land = [raw.grass, raw.grass2, raw.forest];
  for (let i = 0; i < (T.oceans ? 6 : 9); i++) {
    const x = cx + (rand() - 0.5) * r * 1.8, y = cy + (rand() - 0.5) * r * 1.8, rr = r * (0.18 + rand() * 0.28);
    k.fillStyle = T.oceans ? raw.sand : raw.forest;
    k.beginPath(); k.ellipse(x, y, rr * 1.12, rr * 0.92, rand() * 3, 0, Math.PI * 2); k.fill();
    k.fillStyle = land[i % land.length];
    k.beginPath(); k.ellipse(x, y, rr, rr * 0.8, rand() * 3, 0, Math.PI * 2); k.fill();
  }
  if (T.snow) { k.fillStyle = raw.snow; k.fillRect(cx - r, cy - r, r * 2, r * 0.22); }
  const shade = k.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.2, cx, cy, r * 1.05);
  shade.addColorStop(0, 'rgba(255,255,255,0.28)'); shade.addColorStop(0.55, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(10,10,40,0.38)');
  k.fillStyle = shade; k.fillRect(0, 0, size, size);
  k.restore();
  k.beginPath(); k.arc(cx, cy, r, 0, Math.PI * 2); k.strokeStyle = raw.rim; k.lineWidth = 2.5 * s; k.stroke();
  ring(true);
  // a moon, top left
  if (T.moon) {
    k.beginPath(); k.arc(22 * s, 22 * s, 10 * s, 0, Math.PI * 2); k.fillStyle = raw.moon[0]; k.fill();
    k.beginPath(); k.arc(19 * s, 20 * s, 2.6 * s, 0, Math.PI * 2); k.fillStyle = raw.moon[1]; k.fill();
  }
  // the owner's mark in a little badge, bottom right
  const mark = markEmoji(w.identity?.mark);
  if (mark) {
    k.beginPath(); k.arc(100 * s, 100 * s, 20 * s, 0, Math.PI * 2);
    k.fillStyle = '#fff6e0'; k.fill(); k.lineWidth = 3 * s; k.strokeStyle = '#1b2a6b'; k.stroke();
    k.font = `${22 * s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    k.textAlign = 'center'; k.textBaseline = 'middle';
    k.fillText(mark, 100 * s, 102 * s);
  }
  return c;
}

/** Use the planet's icon as this page's browser-tab icon. */
export function setTabIcon(world) {
  try {
    const url = planetIcon(world, 64).toDataURL('image/png');
    let link = document.querySelector('link[rel="icon"]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
    link.type = 'image/png'; link.href = url;
  } catch { /* keep the usual icon */ }
}
