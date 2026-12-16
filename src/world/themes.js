// What grows and stands on a planet of each style: its trees, its little props, and how much of it
// is sea. The colours live in palettes.js; the list of styles (ids, names) in catalog.js.
// Plain data, no imports, so anything can read it.
//
// trees:
//   kinds     which crown shapes grow on low ground, with weights (round, pine, blossom, tall, flat,
//             cactus, palm). Mountains and snow always grow pines (unless noPine).
//   allPine   every tree is a pine (Frost)
//   extraPine an extra chance of a pine (Woodland)
//   noPine    no pines at all, except on snow (Desert)
//   density   1 = as usual; less is sparser
//   pine      a colour for pines only (otherwise they take the leaf colours)
// props: [{ kind, count, where }] small things scattered around (see PROP_KINDS in terrain.js)
//   where: 'land' | 'beach' | 'shallow' (under the water) | 'high'
// sea: how much higher the sea sits (0 = as usual), for island planets.
//
// ⚠ The first 11 styles must keep growing exactly what they grew before P2, so every planet made
// before then looks the same: they only use round + pine, the way terrain.js always chose them.

const CLASSIC = { trees: { kinds: null }, props: [], sea: 0 };

export const THEMES = {
  dreamy: CLASSIC,
  earth: CLASSIC,
  candy: CLASSIC,
  frost: { ...CLASSIC, trees: { kinds: null, allPine: true } },
  lava: CLASSIC,
  alien: CLASSIC,
  woodland: { ...CLASSIC, trees: { kinds: null, extraPine: 0.5 } },
  tropical: CLASSIC,
  gothic: CLASSIC,
  celestial: CLASSIC,
  cyberpunk: CLASSIC,

  // ---- added in Personalization P2 ------------------------------------------------------------
  // Pink blossom trees, stone lanterns along the paths, a soft spring sky.
  cherry: {
    trees: { kinds: { blossom: 0.72, round: 0.28 }, density: 1, pine: '#4f7a4a' },
    props: [{ kind: 'lantern', count: 26, where: 'land' }, { kind: 'stone', count: 40, where: 'land' }],
    sea: 0,
  },
  // Tall amber trees, pumpkins and piles of fallen leaves.
  autumn: {
    trees: { kinds: { tall: 0.5, round: 0.5 }, density: 1.1, pine: '#2f5a3a' },
    props: [{ kind: 'pumpkin', count: 46, where: 'land' }, { kind: 'leafpile', count: 70, where: 'land' }],
    sea: 0,
  },
  // Cactuses and flat-topped trees, red rock towers, boulders.
  desert: {
    trees: { kinds: { cactus: 0.72, flat: 0.28 }, density: 0.45, noPine: true },
    props: [{ kind: 'mesa', count: 16, where: 'land' }, { kind: 'boulder', count: 60, where: 'land' }],
    sea: 0,
  },
  // Mostly sea: little islands with palms, shells on the beaches and coral under the water.
  oceanic: {
    trees: { kinds: { palm: 0.8, round: 0.2 }, density: 1.2, noPine: true },
    props: [{ kind: 'shell', count: 70, where: 'beach' }, { kind: 'coral', count: 90, where: 'shallow' }],
    sea: 0.036,
  },
};

/** The theme for a style id (unknown ids get the classic one). */
export const themeOf = (style) => THEMES[style] || CLASSIC;
