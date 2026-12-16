// Colours for each planet style (the ids match STYLES in catalog.js).
import * as THREE from 'three';
import { RAW, LOOK_COLOURS } from './colours.js';

const lookCache = {};
/** The style's colours with the planet's own sky / water / ring choices on top. */
export function lookPalette(style, look) {
  const key = `${style}|${look?.sky}|${look?.water}|${look?.rings}`;
  if (lookCache[key]) return lookCache[key];
  const base = palette(style);
  const over = { ...LOOK_COLOURS.sky[look?.sky], ...LOOK_COLOURS.rings[look?.rings] };
  const water = LOOK_COLOURS.water[look?.water];
  if (!water && !Object.keys(over).length) return (lookCache[key] = base);
  const p = { ...base, ...over };
  if (water) {
    Object.assign(p, { deep: new THREE.Color(water.deep), shallow: new THREE.Color(water.shallow), water: new THREE.Color(water.water), waterOpacity: water.waterOpacity });
    delete p.waterGlow; delete p.waterGlowK; // lava's glow goes with lava's water
  }
  return (lookCache[key] = p);
}

const cache = {};
/** The style's colours as THREE.Color objects (lists stay as hex strings). */
export function palette(style) {
  if (cache[style]) return cache[style];
  const raw = RAW[style] || RAW.dreamy;
  const p = {};
  for (const [k, v] of Object.entries(raw)) p[k] = typeof v === 'string' && v.startsWith('#') ? new THREE.Color(v) : v;
  return (cache[style] = p);
}
