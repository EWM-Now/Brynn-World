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
};

const cache = {};
/** The style's colours as THREE.Color objects (lists stay as hex strings). */
export function palette(style) {
  if (cache[style]) return cache[style];
  const raw = RAW[style] || RAW.dreamy;
  const p = {};
  for (const [k, v] of Object.entries(raw)) p[k] = typeof v === 'string' && v.startsWith('#') ? new THREE.Color(v) : v;
  return (cache[style] = p);
}
