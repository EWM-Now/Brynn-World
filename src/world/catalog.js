// Everything that can go on a planet: styles, terrain and things (buildings + extras).
// Shared by the site, the Planet Builder and the server (which checks saved planets),
// so this file must not import anything.
//
// ⚠ Only ever ADD to the END of TERRAIN and THINGS. Share links store the checkboxes by position.

export const STYLES = [
  { id: 'dreamy', name: 'Dreamy', swatch: ['#ec6fb7', '#5fcfd6', '#f6cf7c'] },
  { id: 'earth', name: 'Earth', swatch: ['#1f6fb0', '#4f9a3a', '#e8d6a0'] },
  { id: 'candy', name: 'Candy', swatch: ['#ff8fd0', '#9ff0c8', '#fff1a8'] },
  { id: 'frost', name: 'Frost', swatch: ['#5fb3e8', '#e8f6ff', '#9fc4e0'] },
  { id: 'lava', name: 'Lava', swatch: ['#ff5a1f', '#3b2a2a', '#ffb347'] },
  { id: 'alien', name: 'Alien', swatch: ['#5affc8', '#7b4fd6', '#c9f26b'] },
  { id: 'woodland', name: 'Woodland', swatch: ['#3f7a3a', '#a8743f', '#d9c27a'] },
  { id: 'tropical', name: 'Tropical', swatch: ['#18c4c9', '#3fbf5a', '#ffe08a'] },
  { id: 'gothic', name: 'Gothic', swatch: ['#3a1f4a', '#8a1a3a', '#b8a8c8'] },
  { id: 'celestial', name: 'Celestial', swatch: ['#1a2a6a', '#f2c94c', '#c8d8ff'] },
  { id: 'cyberpunk', name: 'Cyberpunk', swatch: ['#ff2bd6', '#1a1036', '#2bf0ff'] },
  // Added in Personalization P2: themes with their own trees and props (see themes.js).
  { id: 'cherry', name: 'Blossom', full: 'Cherry Blossom', swatch: ['#ff9ac8', '#8fcf8a', '#fff0f6'] },
  { id: 'autumn', name: 'Autumn', full: 'Autumn Hollow', swatch: ['#d9772f', '#7a4a2a', '#ffd27a'] },
  { id: 'desert', name: 'Desert', full: 'Desert Frontier', swatch: ['#e8a35a', '#c0563a', '#ffe2a8'] },
  { id: 'oceanic', name: 'Oceanic', full: 'Oceanic', swatch: ['#1aa0d8', '#ffe9b8', '#7ff0f0'] },
];

export const TERRAIN = [
  { id: 'oceans', name: 'Oceans', emoji: '🌊' },
  { id: 'mountains', name: 'Mountains', emoji: '🏔️' },
  { id: 'forests', name: 'Forests', emoji: '🌲' },
  { id: 'meadows', name: 'Flower meadows', emoji: '🌼' },
  { id: 'snow', name: 'Snowy poles', emoji: '❄️' },
  { id: 'deserts', name: 'Deserts', emoji: '🏜️', off: true },
  { id: 'clouds', name: 'Clouds', emoji: '☁️' },
  { id: 'rings', name: 'Planet rings', emoji: '🪐', off: true },
  { id: 'moon', name: 'Moon', emoji: '🌙' },
];

// kind: 'building' or 'extra' (only changes which list it shows in).
// place: the panel it opens on Brynn.World. lat/lon: where it stands.
// r: how wide (in degrees) the ground is flattened for it. town: shares the town's ground height.
export const THINGS = [
  { id: 'theatre', kind: 'building', name: 'The Theatre', emoji: '🎭', place: 'theatre', lat: 12, lon: -22, r: 9 },
  { id: 'library', kind: 'building', name: 'The Library', emoji: '📚', place: 'library', lat: 26, lon: -150, r: 8 },
  { id: 'townhall', kind: 'building', name: 'Town Hall', emoji: '🏛️', place: 'townhall', lat: -25, lon: -99, r: 6, town: true },
  { id: 'clocktower', kind: 'building', name: 'Clock Tower', emoji: '🕰️', place: 'clocktower', lat: -29, lon: -72, r: 5, town: true },
  { id: 'cottage', kind: 'building', name: 'Cottage', emoji: '🏡', place: 'cottage', lat: -43, lon: -97, r: 5, town: true },
  { id: 'postoffice', kind: 'building', name: 'Post Office', emoji: '📮', place: 'postoffice', lat: -42, lon: -76, r: 5, town: true },
  { id: 'merch', kind: 'building', name: 'Merch Shop', emoji: '🛍️', place: 'merch', lat: 24, lon: -78, r: 7 },
  { id: 'plaza', kind: 'building', name: 'Town Square', emoji: '⛲', lat: -34, lon: -86, r: 13, town: true },
  { id: 'lighthouse', kind: 'building', name: 'Lighthouse', emoji: '🗼', lat: -8, lon: -136, r: 5 },
  { id: 'windmill', kind: 'building', name: 'Windmill', emoji: '🌾', lat: 46, lon: -112, r: 5 },
  { id: 'rocket', kind: 'extra', name: 'Rocket', emoji: '🚀', lat: 6, lon: 95, r: 5 },
  { id: 'crystals', kind: 'extra', name: 'Crystal Garden', emoji: '💎', lat: 46, lon: 30, r: 4 },
  { id: 'flag', kind: 'extra', name: 'Flower Flag', emoji: '🌸', lat: 50, lon: -50, r: 3 },
  { id: 'mushrooms', kind: 'extra', name: 'Bouncy Mushrooms', emoji: '🍄' },
  { id: 'balloon', kind: 'extra', name: 'Hot-air Balloon', emoji: '🎈' },
  { id: 'stardust', kind: 'extra', name: 'Stardust to collect', emoji: '✨' },
];

const pick = (list, obj) => Object.fromEntries(list.map((t) => [t.id, typeof obj?.[t.id] === 'boolean' ? obj[t.id] : !t.off]));

export const DEFAULT_WORLD = { v: 1, name: '', style: 'dreamy', seed: 2024, terrain: pick(TERRAIN), things: pick(THINGS) };

/** Turn anything (saved file, share link, request body) into a valid planet. */
export function normalizeWorld(w) {
  const src = w && typeof w === 'object' ? w : {};
  return {
    v: 1,
    name: String(src.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24),
    style: STYLES.some((s) => s.id === src.style) ? src.style : DEFAULT_WORLD.style,
    seed: Number.isInteger(src.seed) && src.seed >= 0 && src.seed < 1e6 ? src.seed : DEFAULT_WORLD.seed,
    terrain: pick(TERRAIN, src.terrain),
    things: pick(THINGS, src.things),
    // Sky, water and weather: only stored when something differs from the usual (so planets made
    // before these existed come out exactly as they were).
    ...(isDefaultLook(src.look) ? {} : { look: normalizeLook(src.look) }),
    // Decorations an owner placed (Personalization P5): only stored when there are some.
    ...withDecor(src.decor),
    // The planet's identity (P6): its icon mark, welcome message and arrival spot, when set.
    ...withIdentity(src.identity),
  };
}

// ---- planet identity (Personalization P6) ------------------------------------------------------
// mark: a symbol on the planet's icon (the icon itself is drawn from the planet: see icon.js).
// welcome: a short hello for visitors. arrival: the id of the building visitors first fly to.
export const MARKS = [
  { id: 'none', name: 'No symbol', emoji: '' },
  { id: 'star', name: 'Star', emoji: '⭐' },
  { id: 'heart', name: 'Heart', emoji: '💖' },
  { id: 'flower', name: 'Flower', emoji: '🌸' },
  { id: 'moon', name: 'Moon', emoji: '🌙' },
  { id: 'crown', name: 'Crown', emoji: '👑' },
  { id: 'music', name: 'Music', emoji: '🎵' },
  { id: 'game', name: 'Game', emoji: '🎮' },
  { id: 'paw', name: 'Paw', emoji: '🐾' },
  { id: 'leaf', name: 'Leaf', emoji: '🍃' },
  { id: 'gem', name: 'Gem', emoji: '💎' },
  { id: 'rainbow', name: 'Rainbow', emoji: '🌈' },
  { id: 'sparkles', name: 'Sparkles', emoji: '✨' },
];
export const MAX_WELCOME = 140;
/** Any value → a clean identity with every key ('' / 'none' when unset). */
export function normalizeIdentity(src) {
  const o = src && typeof src === 'object' ? src : {};
  const welcome = String(o.welcome ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_WELCOME);
  const arrival = String(o.arrival ?? '').toLowerCase();
  return {
    mark: MARKS.some((m) => m.id === o.mark) ? o.mark : 'none',
    welcome,
    arrival: /^[a-z0-9](?:-?[a-z0-9]){0,39}$/.test(arrival) ? arrival : '',
  };
}
function withIdentity(src) {
  const id = normalizeIdentity(src);
  if (id.mark === 'none' && !id.welcome && !id.arrival) return {};
  const out = {};
  if (id.mark !== 'none') out.mark = id.mark;
  if (id.welcome) out.welcome = id.welcome;
  if (id.arrival) out.arrival = id.arrival;
  return { identity: out };
}
export const markEmoji = (id) => MARKS.find((m) => m.id === id)?.emoji || '';

// ---- decorations (Personalization P5) ----------------------------------------------------------
// Small things an owner places anywhere on land: { k: kind id, lat, lon, r: turn in degrees }.
// Each kind is drawn in one batch (instancing), so even the maximum stays light. Ids are stored:
// never rename or reuse one.
export const DECOR = [
  { id: 'tree', name: 'Round tree', emoji: '🌳' },
  { id: 'pine', name: 'Pine tree', emoji: '🌲' },
  { id: 'bush', name: 'Bush', emoji: '🌿' },
  { id: 'flowers', name: 'Flower garden', emoji: '🌷' },
  { id: 'lamp', name: 'Street lamp', emoji: '💡' },
  { id: 'bench', name: 'Bench', emoji: '🪑' },
  { id: 'path', name: 'Stepping stones', emoji: '🪨' },
  { id: 'fence', name: 'Fence', emoji: '🚧' },
  { id: 'rock', name: 'Boulder', emoji: '⛰️' },
  { id: 'crystal', name: 'Crystal', emoji: '💎' },
  { id: 'mushroom', name: 'Giant mushroom', emoji: '🍄' },
  { id: 'lantern', name: 'Paper lantern', emoji: '🏮' },
];
export const MAX_DECOR = 120;
const DECOR_IDS = new Set(DECOR.map((d) => d.id));
const round1 = (v) => Math.round(v * 10) / 10;

/** Any value → a clean decoration list (unknown kinds and bad spots dropped, at most MAX_DECOR). */
export function normalizeDecor(list) {
  const out = [];
  for (const d of Array.isArray(list) ? list : []) {
    if (!d || typeof d !== 'object' || !DECOR_IDS.has(d.k)) continue;
    const lat = Number(d.lat), lon = Number(d.lon), r = Number(d.r);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 88 || Math.abs(lon) > 180) continue;
    out.push({ k: d.k, lat: round1(lat), lon: round1(lon), r: Number.isFinite(r) ? ((Math.round(r / 15) * 15) % 360 + 360) % 360 : 0 });
    if (out.length >= MAX_DECOR) break;
  }
  return out;
}
const withDecor = (list) => { const d = normalizeDecor(list); return d.length ? { decor: d } : {}; };

// ---- sky, water and weather (Personalization P3) -----------------------------------------------
// Each is one choice from a short list; the first option is the usual look ('theme' = the style's
// own colours). Ids are stored, and share links store each choice by position: only ADD options
// to the END of a list, and new lists to the end of LOOK.
export const LOOK = [
  { id: 'time', name: 'Time of day', options: [['day', 'Day'], ['sunset', 'Sunset'], ['night', 'Night']] },
  { id: 'weather', name: 'Weather', options: [['none', 'Clear'], ['snow', 'Snow'], ['rain', 'Rain'], ['petals', 'Petals'], ['leaves', 'Leaves'], ['fireflies', 'Fireflies']] },
  { id: 'clouds', name: 'Clouds', options: [['normal', 'Some'], ['few', 'Few'], ['lots', 'Lots']] },
  { id: 'moons', name: 'Moons', options: [['1', 'One'], ['2', 'Two'], ['3', 'Three']] },
  { id: 'sky', name: 'Space colour', options: [['theme', 'Style'], ['sunset', 'Sunset'], ['aurora', 'Aurora'], ['deep', 'Deep blue'], ['berry', 'Berry']] },
  { id: 'water', name: 'Water', options: [['theme', 'Style'], ['lagoon', 'Lagoon'], ['sapphire', 'Sapphire'], ['emerald', 'Emerald'], ['rose', 'Rose'], ['gold', 'Gold']] },
  { id: 'rings', name: 'Rings', options: [['theme', 'Style'], ['ice', 'Ice'], ['dust', 'Dust'], ['rainbow', 'Rainbow'], ['gold', 'Gold']] },
];
export const DEFAULT_LOOK = Object.fromEntries(LOOK.map((l) => [l.id, l.options[0][0]]));
/** Any value → a full, valid look (unknown choices become the usual one). */
export function normalizeLook(src) {
  const o = src && typeof src === 'object' ? src : {};
  return Object.fromEntries(LOOK.map((l) => {
    const v = String(o[l.id] ?? '');
    return [l.id, l.options.some(([id]) => id === v) ? v : l.options[0][0]];
  }));
}
export const isDefaultLook = (src) => LOOK.every((l) => normalizeLook(src)[l.id] === DEFAULT_LOOK[l.id]);
/** The planet's look, filled in. */
export const lookOf = (world) => normalizeLook(world?.look);

// ---- share links: "style.seed.terrainBits.thingBits.name[,look]" ------------------------
// The look (if any) comes after a comma, which encodeURIComponent never leaves in a name.
const bits = (list, obj) => list.reduce((n, t, i) => n + (obj[t.id] ? 2 ** i : 0), 0).toString(36);
const unbits = (list, s) => {
  const n = parseInt(s, 36) || 0;
  return Object.fromEntries(list.map((t, i) => [t.id, Math.floor(n / 2 ** i) % 2 === 1]));
};

const lookCode = (look) => LOOK.map((l) => Math.max(0, l.options.findIndex(([id]) => id === look[l.id])).toString(36)).join('');
const unlookCode = (code) => Object.fromEntries(LOOK.map((l, i) => [l.id, l.options[parseInt(code[i] || '0', 36)]?.[0]]));
export const encodeWorld = (w) => [w.style, w.seed.toString(36), bits(TERRAIN, w.terrain), bits(THINGS, w.things), encodeURIComponent(w.name)].join('.')
  + (w.look && !isDefaultLook(w.look) ? `,${lookCode(normalizeLook(w.look))}` : '');

export function decodeWorld(code) {
  try {
    const [main, lk = ''] = String(code).split(',');
    const [style, seed, t, th, ...name] = main.split('.');
    if (th === undefined) return null;
    return normalizeWorld({ style, seed: parseInt(seed, 36), terrain: unbits(TERRAIN, t), things: unbits(THINGS, th), name: decodeURIComponent(name.join('.')), look: unlookCode(lk) });
  } catch { return null; }
}

// ---- buildings on a planet ---------------------------------------------------------------
// THINGS above are the TYPES of building (what each looks like, how much ground it needs).
// A planet has a LIST of buildings, each one a type placed somewhere:
//   { id, type, name, lat, lon, rotation }
//   id: unique on the planet (Brynn.World uses the type id, e.g. 'theatre', which its panels open by)
//   lat/lon: where it stands (null for things that float: balloon, mushrooms, stardust)
//   rotation: extra turn in degrees
//   look: (optional) how it looks: { style, colour, sign }. Left out when it's the usual look.
// New building types are added to THINGS (and given a 3D model); planets then just list them.

export const TYPES = Object.fromEntries(THINGS.map((t) => [t.id, t]));
export const MAX_BUILDINGS = 64;

/** The building list a world's checkboxes describe, each type at its usual spot (builder, share links). */
export function buildingsFromWorld(world) {
  const w = normalizeWorld(world);
  return THINGS.filter((t) => w.things[t.id]).map((t) => ({
    id: t.id, type: t.id, name: t.name, lat: t.lat ?? null, lon: t.lon ?? null, rotation: 0,
  }));
}

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

/** Turn any list (from the database, a request, a file) into a valid building list. Unknown types are dropped. */
export function normalizeBuildings(list) {
  const seen = new Set();
  const out = [];
  for (const b of Array.isArray(list) ? list : []) {
    const type = TYPES[b?.type];
    if (!type) continue;
    const id = String(b.id ?? type.id).replace(/[^a-z0-9-]/gi, '').slice(0, 40) || type.id;
    if (seen.has(id)) continue;
    seen.add(id);
    const lat = num(b.lat, -85, 85), lon = num(b.lon, -180, 180);
    out.push({
      id, type: type.id,
      name: String(b.name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || type.name,
      lat: lat === null || lon === null ? null : lat, lon: lat === null || lon === null ? null : lon,
      rotation: num(b.rotation, -360, 360) ?? 0,
      ...withBuildingLook(type.id, b.look),
    });
    if (out.length >= MAX_BUILDINGS) break;
  }
  return out;
}

// ---- building looks: what a building does stays the same, how it looks is up to the owner ----------
// style: the shape (roofs, tops, trims). colour: a paint set. sign: a painted name sign in front.
// Only real buildings (not the floating extras) have looks.
export const BUILDING_LOOK = {
  style: [
    { id: 'classic', name: 'Classic', emoji: '🏠' },
    { id: 'storybook', name: 'Storybook', emoji: '🍄' },
    { id: 'starlight', name: 'Starlight', emoji: '⭐' },
  ],
  colour: [
    { id: 'classic', name: 'Usual' },
    { id: 'candy', name: 'Candy', wall: '#ffd6e8', roof: '#ff6fa8', trim: '#8fe3d0' },
    { id: 'sunny', name: 'Sunny', wall: '#ffe9a8', roof: '#ff9f43', trim: '#ffffff' },
    { id: 'ocean', name: 'Ocean', wall: '#cfe8ff', roof: '#2f6fd6', trim: '#7fe3ff' },
    { id: 'meadow', name: 'Meadow', wall: '#e4f5c8', roof: '#4caf6a', trim: '#c58b4e' },
    { id: 'twilight', name: 'Twilight', wall: '#6a5acd', roof: '#2a2160', trim: '#ffd84d' },
    { id: 'snow', name: 'Snowy', wall: '#f6f8ff', roof: '#9fc3ff', trim: '#cfd8ea' },
    { id: 'berry', name: 'Berry', wall: '#f3c6ff', roof: '#8e2f8f', trim: '#ffe28a' },
  ],
};
export const DEFAULT_BUILDING_LOOK = { style: 'classic', colour: 'classic', sign: false };

/** A clean building look with every key; anything unknown falls back to the usual. */
export function normalizeBuildingLook(l) {
  const src = l && typeof l === 'object' ? l : {};
  const ok = (list, v) => (list.some((o) => o.id === v) ? v : 'classic');
  return { style: ok(BUILDING_LOOK.style, src.style), colour: ok(BUILDING_LOOK.colour, src.colour), sign: src.sign === true };
}

/** `{ look }` when a building has a look of its own, otherwise nothing (so plain buildings stay as they were). */
export function withBuildingLook(typeId, l) {
  if (TYPES[typeId]?.kind !== 'building' || !l) return {};
  const look = normalizeBuildingLook(l);
  const differs = Object.keys(DEFAULT_BUILDING_LOOK).some((k) => look[k] !== DEFAULT_BUILDING_LOOK[k]);
  return differs ? { look } : {};
}

// ---- plots: the spots a planet owner can put a building on -----------------------------------
// The first 13 are the catalog's usual spots (so every planet made so far is already on plots);
// the rest are spread around the far side. Big plots fit the big buildings (theatre, library, shop,
// town square). Things that float (balloon, mushrooms, stardust) don't use a plot.
export const PLOTS = [
  { id: 'sunny-hill', name: 'Sunny Hill', lat: 12, lon: -22, big: true },
  { id: 'willow-bend', name: 'Willow Bend', lat: 26, lon: -150, big: true },
  { id: 'town-west', name: 'Town: West Corner', lat: -25, lon: -99 },
  { id: 'town-east', name: 'Town: East Corner', lat: -29, lon: -72 },
  { id: 'town-lane', name: 'Town: South Lane', lat: -43, lon: -97 },
  { id: 'town-row', name: 'Town: Market Row', lat: -42, lon: -76 },
  { id: 'market-hill', name: 'Market Hill', lat: 24, lon: -78, big: true },
  { id: 'town-square', name: 'Town Square', lat: -34, lon: -86, big: true },
  { id: 'harbor-point', name: 'Harbor Point', lat: -8, lon: -136 },
  { id: 'breezy-ridge', name: 'Breezy Ridge', lat: 46, lon: -112 },
  { id: 'starfield', name: 'Starfield', lat: 6, lon: 95 },
  { id: 'crystal-cliffs', name: 'Crystal Cliffs', lat: 46, lon: 30 },
  { id: 'flag-peak', name: 'Flag Peak', lat: 50, lon: -50 },
  { id: 'far-meadow', name: 'Far Meadow', lat: 20, lon: 20, big: true },
  { id: 'lagoon-shore', name: 'Lagoon Shore', lat: -15, lon: 50, big: true },
  { id: 'moonrise-hill', name: 'Moonrise Hill', lat: 30, lon: 140, big: true },
  { id: 'dusk-valley', name: 'Dusk Valley', lat: -30, lon: 150, big: true },
  { id: 'coral-cape', name: 'Coral Cape', lat: 10, lon: 175 },
  { id: 'twilight-glade', name: 'Twilight Glade', lat: -50, lon: 20 },
  { id: 'echo-bluff', name: 'Echo Bluff', lat: 40, lon: 75 },
  { id: 'hidden-cove', name: 'Hidden Cove', lat: -20, lon: -165 },
  { id: 'frosty-rim', name: 'Frosty Rim', lat: -55, lon: 120 },
  { id: 'dawn-point', name: 'Dawn Point', lat: 60, lon: 150 },
  // Added with drag-to-place (Personalization step P1): more room, spread evenly between the others.
  { id: 'aurora-peak', name: 'Aurora Peak', lat: 58, lon: -152 },
  { id: 'meadow-gate', name: 'Meadow Gate', lat: 22, lon: -49 },
  { id: 'pebble-beach', name: 'Pebble Beach', lat: 19, lon: -114, big: true },
  { id: 'sunflower-rise', name: 'Sunflower Rise', lat: 14, lon: 64 },
  { id: 'comet-crest', name: 'Comet Crest', lat: 7, lon: 124, big: true },
  { id: 'mossy-hollow', name: 'Mossy Hollow', lat: 1, lon: -91 },
  { id: 'honey-dell', name: 'Honey Dell', lat: -4, lon: -51 },
  { id: 'bubble-bay', name: 'Bubble Bay', lat: -5, lon: 2, big: true },
  { id: 'lantern-lane', name: 'Lantern Lane', lat: -19, lon: 122 },
  { id: 'sleepy-shoal', name: 'Sleepy Shoal', lat: -20, lon: 90 },
  { id: 'clover-field', name: 'Clover Field', lat: -22, lon: -28, big: true },
  { id: 'snowdrop-dale', name: 'Snowdrop Dale', lat: -40, lon: 60 },
  { id: 'driftwood-isle', name: 'Driftwood Isle', lat: -44, lon: -142, big: true },
  { id: 'polar-perch', name: 'Polar Perch', lat: -51, lon: 173 },
  { id: 'misty-moor', name: 'Misty Moor', lat: -56, lon: -30 },
];

/** The plot at this position, or null. */
export const plotAt = (lat, lon) => PLOTS.find((p) => p.lat === lat && p.lon === lon) || null;
/** Does this building type float (no plot)? */
export const floats = (type) => TYPES[type]?.lat === undefined;
/** Does this building type need a big plot? */
export const needsBigPlot = (type) => (TYPES[type]?.r || 0) > 6;
