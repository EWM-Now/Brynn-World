// Which panel each kind of building opens, and where its code lives.
//
// Building types (theatre, townhall, merch…) live in src/world/catalog.js. A type that opens a panel
// names it here. Each panel is its own module, downloaded the first time a planet that has it needs
// it, so a planet only loads the panels for the buildings it actually has.
//
// Adding a panel = one module in this folder + one line in each list below.

const LOADERS = {
  theatre: () => import('./theatre.js'),     // Twitch: live stream player
  library: () => import('./library.js'),     // Twitch: past streams and clips
  community: () => import('./community.js'), // Discord: server, who's online, events
  events: () => import('./events.js'),       // Twitch: stream schedule
  home: () => import('./home.js'),           // the owner's bio
  links: () => import('./links.js'),         // every link in one place
  market: () => import('./market.js'),       // merch
};

/** Building type → the panel it opens. */
const PANEL_FOR_TYPE = {
  theatre: 'theatre', library: 'library', townhall: 'community', clocktower: 'events',
  cottage: 'home', postoffice: 'links', merch: 'market',
};

export const panelFor = (type) => PANEL_FOR_TYPE[type] || null;

const loaded = new Map();
/** The panel module for a building type (cached). Resolves to null for types without a panel. */
export function loadPanel(type) {
  const name = panelFor(type);
  if (!name) return Promise.resolve(null);
  if (!loaded.has(name)) loaded.set(name, LOADERS[name]().catch((e) => { loaded.delete(name); throw e; }));
  return loaded.get(name);
}
