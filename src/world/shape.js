// The shape of a planet's land: pure maths from its seed and terrain choices (no 3D code), so the
// 3D planet (terrain.js) and its flat portrait (portrait.js) always agree.
import { simplex3, fbm } from './noise.js';
import { THINGS } from './catalog.js';
import { themeOf } from './themes.js';

const D2R = Math.PI / 180;
/** The unit direction for a lat/lon (the same numbers as helpers.js surfaceDir, as a plain object). */
export function dirOf(lat, lon) {
  const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
  return { x: -Math.sin(phi) * Math.cos(th), y: Math.cos(phi), z: Math.sin(phi) * Math.sin(th) };
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** 0 → 1 as x goes from a to b (works with a > b too). */
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- the shape ---------------------------------------------------------------------
/**
 * height(x, y, z): metres above sea level (in world units) for a unit direction.
 * sites: [{ lat, lon, r, town }] flat patches for buildings.
 */
export function makeShape(cfg, sites) {
  const T = cfg.terrain;
  const nC = simplex3(cfg.seed), nM = simplex3(cfg.seed + 101), nW = simplex3(cfg.seed + 202), nD = simplex3(cfg.seed + 303);
  const seaRise = T.oceans ? themeOf(cfg.style).sea || 0 : 0; // island themes sit lower in the sea

  function raw(x, y, z) {
    const c = fbm(nC, x * 1.25, y * 1.25, z * 1.25, 5) * 1.8 + 0.02; // continents
    let h = c * 0.075 - seaRise;
    if (T.mountains) {
      const ridge = Math.max(0, 1 - Math.abs(fbm(nM, x * 2.4 + 5, y * 2.4, z * 2.4, 4)) * 2.6);
      h += smooth(0.04, 0.4, c) * ridge ** 3 * 0.11;
    }
    if (!T.oceans && h < 0) h *= 0.35; // no sea: low areas become gentle valleys
    if (T.snow && T.oceans) { // polar ice sits just above the sea
      const ice = smooth(0.93, 0.975, Math.abs(y));
      if (ice > 0) h = Math.max(h, ice * 0.015);
    }
    return h;
  }

  // Town buildings share one ground height so the square and its buildings line up
  // (the town square's spot on this planet, or its usual spot if there's no square).
  const plaza = sites.find((s) => s.type === 'plaza') || THINGS.find((t) => t.id === 'plaza'), pd = dirOf(plaza.lat, plaza.lon);
  const townH = clamp(raw(pd.x, pd.y, pd.z), 0.02, 0.045);
  const S = sites.map((s) => {
    const d = dirOf(s.lat, s.lon);
    return { x: d.x, y: d.y, z: d.z, c1: Math.cos(s.r * D2R), c2: Math.cos(s.r * 1.8 * D2R), h: s.town ? townH : clamp(raw(d.x, d.y, d.z), 0.02, 0.045) };
  });

  function height(x, y, z) {
    let h = raw(x, y, z);
    for (const s of S) {
      const dot = x * s.x + y * s.y + z * s.z;
      if (dot > s.c2) h += (s.h - h) * smooth(s.c2, s.c1, dot);
    }
    return h;
  }
  const moisture = (x, y, z) => fbm(nW, x * 1.7 + 3, y * 1.7, z * 1.7, 3);
  const grain = (x, y, z) => nD(x * 16, y * 16, z * 16);
  const desertAt = (y, m) => (T.deserts ? smooth(0.08, -0.12, m) * smooth(0.6, 0.3, Math.abs(y)) : 0);
  const snowAt = (y, h, d) => (T.snow ? Math.max(smooth(0.105, 0.13, h + d * 0.01), smooth(0.87, 0.93, Math.abs(y) + d * 0.04)) : 0);
  /** Is any building within this many of its own radiuses? */
  const nearSite = (x, y, z, pad = 1) => S.some((s) => x * s.x + y * s.y + z * s.z > 1 - (1 - s.c1) * pad * pad);

  return { height, moisture, grain, desertAt, snowAt, nearSite, sea: T.oceans, T };
}

