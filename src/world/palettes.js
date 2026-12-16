// Colours for each planet style (the ids match STYLES in catalog.js).
import * as THREE from 'three';

const RAW = {
  // Brynn's flower: pink, turquoise and sunny yellow
  dreamy: {
    deep: '#1c6fa6', shallow: '#7fe3ea', water: '#3cc6d8', waterOpacity: 0.78,
    sand: '#ffe2bd', grass: '#8fdc86', grass2: '#c3ec8e', forest: '#5cbf7a', desert: '#ffcf86',
    rock: '#b89be0', rock2: '#9273c7', snow: '#fff5fb',
    leaves: ['#ff8fc8', '#f26db3', '#ffb3dc', '#5fcf9a', '#7fe0a8'], trunk: '#8a5a44',
    flowers: ['#ffd84d', '#ff7ab8', '#ffffff', '#8fd3ff', '#c89bff'],
    atmo: '#ff7ccb', rim: '#ff9fd8', cloud: '#fff4fb', ring: ['#ffd1ec', '#c8f3f7', '#ffe9b8', '#e3c8ff'],
    moon: ['#e8dff0', '#bfb0d6'], sky: ['#5a2a8a', '#173f7a', '#7a2a66'],
  },
  earth: {
    deep: '#0b3a73', shallow: '#3fa7c9', water: '#1d6fa8', waterOpacity: 0.82,
    sand: '#e6d49c', grass: '#5c9e3c', grass2: '#88b04a', forest: '#2f6b2c', desert: '#d8ae62',
    rock: '#7d6f62', rock2: '#5a4f47', snow: '#ffffff',
    leaves: ['#3f8f3a', '#4fa246', '#36803a', '#5cae4a'], trunk: '#6b4a2f',
    flowers: ['#ffe14d', '#ff6b6b', '#ffffff', '#b38bff'],
    atmo: '#6fb6ff', rim: '#9fd0ff', cloud: '#ffffff', ring: ['#d8cbb0', '#bfb39a', '#e8dcc0'],
    moon: ['#d6d6d6', '#9a9a9a'], sky: ['#1a2f6a', '#0f3a5a', '#3a2a6a'],
  },
  candy: {
    deep: '#c23d8f', shallow: '#ffc2e6', water: '#ff8fd0', waterOpacity: 0.8,
    sand: '#fff3b0', grass: '#a6f0c6', grass2: '#c8f7a8', forest: '#7fdcb0', desert: '#ffd59a',
    rock: '#ffb0a8', rock2: '#f08a9a', snow: '#ffffff',
    leaves: ['#ff7fb0', '#ffd166', '#8fd3ff', '#c39bff', '#7fe0a8'], trunk: '#c98a6a',
    flowers: ['#ff5fa2', '#ffe14d', '#5fd0ff', '#ffffff'],
    atmo: '#ffb3e6', rim: '#ffd1f0', cloud: '#ffffff', ring: ['#ff9fd0', '#9ff0c8', '#fff1a8', '#c8b6ff'],
    moon: ['#fff1f8', '#ffc8e4'], sky: ['#7a2a7a', '#2a4a8a', '#8a3a5a'],
  },
  frost: {
    deep: '#1b4f8a', shallow: '#a8e2ff', water: '#5fb3e8', waterOpacity: 0.72,
    sand: '#e8f4ff', grass: '#d4ecf7', grass2: '#bfe0f0', forest: '#7fa9c9', desert: '#e0e6f0',
    rock: '#8ea3c0', rock2: '#6c82a3', snow: '#ffffff',
    leaves: ['#4f7fa6', '#6f9fc0', '#3f6a8f', '#e8f4ff'], trunk: '#5a4a5a',
    flowers: ['#bfe8ff', '#ffffff', '#c8b6ff'],
    atmo: '#9fe0ff', rim: '#d0f0ff', cloud: '#ffffff', ring: ['#e8f6ff', '#bfe0f0', '#ffffff'],
    moon: ['#f0f6ff', '#b8c8dc'], sky: ['#1a3a7a', '#0f4a6a', '#3a3a8a'],
  },
  lava: {
    deep: '#3a0a00', shallow: '#ff8a3d', water: '#e8430f', waterOpacity: 1, waterGlow: '#ff3300', waterGlowK: 0.55,
    sand: '#5a3a2a', grass: '#4a3636', grass2: '#5a4040', forest: '#2e2222', desert: '#6a4a30',
    rock: '#2b2326', rock2: '#1f1a1c', snow: '#9a8a86',
    leaves: ['#ff7a2a', '#ffb347', '#3a2a2a'], trunk: '#1a1414',
    flowers: ['#ffb347', '#ff5a1f', '#ffe14d'],
    atmo: '#ff6a2a', rim: '#ff9a5a', cloud: '#8a7a78', ring: ['#5a3a2a', '#8a4a2a', '#3a2a2a'],
    moon: ['#8a7a78', '#5a4a48'], sky: ['#6a1a1a', '#3a1a3a', '#6a3a1a'],
  },
  alien: {
    deep: '#0d6a5a', shallow: '#9affe0', water: '#2fd8a4', waterOpacity: 0.82, waterGlow: '#1fd99a', waterGlowK: 0.18,
    sand: '#d8f27a', grass: '#7b4fd6', grass2: '#9a6ae6', forest: '#3fd1a8', desert: '#c9f26b',
    rock: '#3a2d6b', rock2: '#2a1f52', snow: '#efe0ff',
    leaves: ['#5affc8', '#c9f26b', '#ff6ad5', '#7dff9a'], trunk: '#2a1f52',
    flowers: ['#ff6ad5', '#5affc8', '#ffe14d'],
    atmo: '#7dff9a', rim: '#b0ffc8', cloud: '#e8ffe8', ring: ['#5affc8', '#7b4fd6', '#c9f26b'],
    moon: ['#cfc0ff', '#8a78c8'], sky: ['#1a5a4a', '#3a1a7a', '#1a3a6a'],
  },
  // Deep forest, mossy meadows, autumn leaves
  woodland: {
    deep: '#1f4a5a', shallow: '#6fa8a0', water: '#3f7f86', waterOpacity: 0.84,
    sand: '#c9b27a', grass: '#5f8f3f', grass2: '#86a64a', forest: '#2f5a2a', desert: '#b8935a',
    rock: '#7a6a5a', rock2: '#5a4c40', snow: '#f4f1e8',
    leaves: ['#2f6a2f', '#3f7a35', '#c9772f', '#d9a23f', '#a8452f'], trunk: '#5a3a24',
    flowers: ['#ffd84d', '#ffffff', '#d96a4a', '#b38bff'],
    atmo: '#b8d98a', rim: '#d9e8b0', cloud: '#fbf7ee', ring: ['#c9b27a', '#8a6a4a', '#d9c99a'],
    moon: ['#e8e0d0', '#b0a690'], sky: ['#2a3a5a', '#1f4a4a', '#4a3a2a'],
  },
  // Turquoise lagoons, white beaches, bright jungle
  tropical: {
    deep: '#0a6a9a', shallow: '#6ff2e8', water: '#1fc9d0', waterOpacity: 0.74,
    sand: '#fff0c2', grass: '#3fbf5a', grass2: '#7fdc5a', forest: '#1f9a4a', desert: '#ffd98a',
    rock: '#a88a6a', rock2: '#7f6a52', snow: '#ffffff',
    leaves: ['#1faa4a', '#3fcf5a', '#0f8a3f', '#7fe05a'], trunk: '#8a5a34',
    flowers: ['#ff4f7a', '#ffb02f', '#ff7ad0', '#ffffff', '#ffe14d'],
    atmo: '#5fe8ff', rim: '#9ff4ff', cloud: '#ffffff', ring: ['#ffe9b8', '#9ff0e8', '#ffb3c8'],
    moon: ['#fff6e0', '#d8c8a0'], sky: ['#1a5a8a', '#0f6a7a', '#6a3a7a'],
  },
  // Moonlit purple stone, dark red roses, a misty sky
  gothic: {
    deep: '#120a1f', shallow: '#4a3a6a', water: '#2a1f3f', waterOpacity: 0.9, waterGlow: '#5a2a7a', waterGlowK: 0.12,
    sand: '#5a4a5f', grass: '#3a2f4a', grass2: '#4a3a5a', forest: '#1f1a2a', desert: '#6a5a6a',
    rock: '#4a4258', rock2: '#2e2838', snow: '#d8d0e0',
    leaves: ['#2a1f3a', '#3f2a4f', '#5a1f3a', '#1f1a2a'], trunk: '#1a1218',
    flowers: ['#a81f3a', '#d8d0e0', '#5a1f6a', '#ff3a5a'],
    atmo: '#8a5aaa', rim: '#b08ad0', cloud: '#c8c0d0', ring: ['#5a4a6a', '#8a1a3a', '#b8a8c8'],
    moon: ['#e8e4f0', '#a8a0b8'], sky: ['#2a1a3a', '#1a1028', '#3a1a2a'],
  },
  // Night-blue ground, golden sands and starlight
  celestial: {
    deep: '#0a1240', shallow: '#4a6ad8', water: '#2a3aa8', waterOpacity: 0.86, waterGlow: '#4a6aff', waterGlowK: 0.22,
    sand: '#f2d98a', grass: '#2a3a8a', grass2: '#3a4aa0', forest: '#1a2470', desert: '#e8c45a',
    rock: '#c8d0ff', rock2: '#8a98e0', snow: '#ffffff',
    leaves: ['#f2c94c', '#c8d8ff', '#ffe9a8', '#8aa0ff'], trunk: '#3a3a6a',
    flowers: ['#f2c94c', '#ffffff', '#c8d8ff', '#ffe9a8'],
    atmo: '#8aa8ff', rim: '#ffe9a8', cloud: '#e8eeff', ring: ['#f2c94c', '#c8d8ff', '#ffffff', '#8aa0ff'],
    moon: ['#fff4d0', '#d8c08a'], sky: ['#1a1a5a', '#0a1a4a', '#3a2a6a'],
  },
  // Neon lights on dark ground
  cyberpunk: {
    deep: '#0a0418', shallow: '#2bf0ff', water: '#0f3a5a', waterOpacity: 0.95, waterGlow: '#2bf0ff', waterGlowK: 0.35,
    sand: '#3a2a5a', grass: '#1a1036', grass2: '#2a1a4a', forest: '#120a26', desert: '#4a2a6a',
    rock: '#2a2a3a', rock2: '#1a1a26', snow: '#c8f8ff',
    leaves: ['#ff2bd6', '#2bf0ff', '#b02bff', '#f7ff2b'], trunk: '#1a1a26',
    flowers: ['#ff2bd6', '#2bf0ff', '#f7ff2b'],
    atmo: '#ff2bd6', rim: '#2bf0ff', cloud: '#6a5a8a', ring: ['#ff2bd6', '#2bf0ff', '#b02bff'],
    moon: ['#c8c0e8', '#6a5a9a'], sky: ['#3a0a4a', '#0a1a4a', '#4a0a3a'],
  },

  // ---- added in Personalization P2 (their trees and props are in themes.js) ----------------------
  // Spring: pink blossom, fresh green grass, pale stone
  cherry: {
    deep: '#2a5f9a', shallow: '#9fe0ef', water: '#5ab8dc', waterOpacity: 0.78,
    sand: '#f6e6d2', grass: '#9ad889', grass2: '#c4e89a', forest: '#6fbf78', desert: '#f0d0a0',
    rock: '#c8bfc8', rock2: '#a89aa8', snow: '#fff8fb',
    leaves: ['#ffb3d6', '#ff94c2', '#ffd1e6', '#ffc2dc', '#f77fb3'], trunk: '#5a3a3a',
    flowers: ['#ffffff', '#ffc2dc', '#ffe48a', '#f77fb3'],
    atmo: '#ffb3d9', rim: '#ffd6ea', cloud: '#fff7fb', ring: ['#ffd1e6', '#ffffff', '#d6f0d0'],
    moon: ['#fff4f8', '#e0c8d4'], sky: ['#4a3a8a', '#2a4a8a', '#8a4a7a'],
  },
  // Amber, rust and gold under a warm dusk
  autumn: {
    deep: '#1f4060', shallow: '#7fa8a8', water: '#3f7a88', waterOpacity: 0.84,
    sand: '#e0c08a', grass: '#a8a04a', grass2: '#c8a84a', forest: '#7a6a30', desert: '#d0a060',
    rock: '#8a7060', rock2: '#6a5446', snow: '#f8f2e8',
    leaves: ['#e8782a', '#d9502a', '#f2b33a', '#c0402a', '#f5d04a'], trunk: '#4a2e1e',
    flowers: ['#f2b33a', '#ffffff', '#d9502a', '#a86ad0'],
    atmo: '#ffb070', rim: '#ffd0a0', cloud: '#fff4e6', ring: ['#e8a05a', '#c0563a', '#f2d08a'],
    moon: ['#f6e6c8', '#c8a878'], sky: ['#4a2a4a', '#2a2a5a', '#6a3a2a'],
  },
  // Sun-baked sand, red rock, a small oasis sea
  desert: {
    deep: '#1a6a8a', shallow: '#7fe0d8', water: '#2fb0c0', waterOpacity: 0.8,
    sand: '#ffe2a8', grass: '#e8b86a', grass2: '#f0c880', forest: '#c89a50', desert: '#f2c27a',
    rock: '#c0663f', rock2: '#9a4a30', snow: '#fff6ea',
    leaves: ['#5f9a4a', '#6fae4f', '#4f8a3f', '#7fbf5a'], trunk: '#7a5a3a',
    flowers: ['#ff5a7a', '#ffd84d', '#ffffff', '#ff9a3a'],
    atmo: '#ffc080', rim: '#ffe0b0', cloud: '#fff8ee', ring: ['#e8a35a', '#c0563a', '#ffe2a8'],
    moon: ['#fff0d8', '#d8b890'], sky: ['#5a2a4a', '#2a3a6a', '#7a4a2a'],
  },
  // Deep blue sea, white-sand islands, bright coral
  oceanic: {
    deep: '#06407a', shallow: '#5ff0ea', water: '#1aa0d8', waterOpacity: 0.7,
    sand: '#fff3cf', grass: '#4fcf6a', grass2: '#8fe070', forest: '#2fa856', desert: '#ffe0a0',
    rock: '#9a8a7a', rock2: '#7a6a5a', snow: '#ffffff',
    leaves: ['#2fbf5a', '#4fd86a', '#1fa04a', '#7fe86a'], trunk: '#9a6a3f',
    flowers: ['#ff5a8a', '#ffd84d', '#ffffff', '#ff9a5a'],
    atmo: '#6ae0ff', rim: '#aaf0ff', cloud: '#ffffff', ring: ['#bff4ff', '#ffe9b8', '#7fd8f0'],
    moon: ['#f4fbff', '#b8d0dc'], sky: ['#0f4a8a', '#0a5a7a', '#3a3a8a'],
  },
};

// ---- colour choices that override a style's own (Personalization P3; ids match LOOK in catalog.js) ----
const LOOK_COLOURS = {
  sky: {
    sunset: { sky: ['#8a3a4a', '#5a2a6a', '#b0602a'] },
    aurora: { sky: ['#1a7a6a', '#2a4a9a', '#5a2a8a'] },
    deep: { sky: ['#0f2a6a', '#0a1a4a', '#1a3a7a'] },
    berry: { sky: ['#7a1a5a', '#4a1a6a', '#8a2a3a'] },
  },
  water: {
    lagoon: { deep: '#0a6a9a', shallow: '#6ff2e8', water: '#1fc9d0', waterOpacity: 0.74 },
    sapphire: { deep: '#0a2a7a', shallow: '#4a8ae8', water: '#1a4ab8', waterOpacity: 0.82 },
    emerald: { deep: '#0a4a3a', shallow: '#5fe0a0', water: '#1a9a6a', waterOpacity: 0.8 },
    rose: { deep: '#8a2a6a', shallow: '#ffc2e6', water: '#f07ac0', waterOpacity: 0.8 },
    gold: { deep: '#7a4a0a', shallow: '#ffe08a', water: '#e8b03a', waterOpacity: 0.85 },
  },
  rings: {
    ice: { ring: ['#e8f6ff', '#bfe0f0', '#ffffff', '#9fd0f0'] },
    dust: { ring: ['#c9b27a', '#8a6a4a', '#d9c99a', '#a88a6a'] },
    rainbow: { ring: ['#ff6a6a', '#ffb347', '#ffe14d', '#6fdc7a', '#5fb3ff', '#b38bff'] },
    gold: { ring: ['#f2c94c', '#ffe9a8', '#d8a83a', '#fff4d0'] },
  },
};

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
