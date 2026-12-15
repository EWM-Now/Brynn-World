// Entry point for the public site (Brynn.World).
import '../shared/polyfills.js';
import { setupPanels, loadSite, loadFeeds, showPlaces, planetSlug } from './panels.js';
import { createWorld, webglAvailable } from '../world/engine.js';
import { $ } from '../shared/dom.js';

setupPanels();
start();

async function start() {
  const site = await loadSite();
  if (site?.missing || site?.unreachable) return showMissing(site.unreachable);
  let world = null;
  if (webglAvailable()) {
    try {
      const name = site?.displayName || 'Brynn';
      world = createWorld($('#world'), {
        mode: 'brynn',
        names: { cottage: `🏡 ${name}'s Cottage`, flag: `${name} was here` },
        onOpen: (place) => window.dispatchEvent(new CustomEvent('world:open', { detail: place })),
        onStardust: (n) => { $('#stardustCount').textContent = n; $('#stardust').hidden = false; },
        onReady: () => $('#loading')?.classList.add('done'),
      });
      world.build(site?.world, site?.buildings); // the planet's own list of buildings
      document.body.classList.add('webgl');
      showPlaces(world.has);
      window.addEventListener('world:goto', (e) => world.goto(e.detail));
      window.addEventListener('world:closed', () => world.home());
      window.addEventListener('brynn:live', (e) => world.setLive(e.detail));
    } catch (e) {
      console.error('The 3D planet could not start', e);
      world = null;
      $('#world').replaceChildren();
    }
  }
  if (!world) { // no 3D: the bottom bar becomes a plain menu, so the site still works
    document.body.classList.add('no-webgl');
    $('#loading')?.classList.add('done');
  }
  loadFeeds(); // after the planet exists, so it hears the 'live' signal
}

/** /p/<name> where no planet (or no public planet) exists. */
function showMissing(unreachable = false) {
  document.title = unreachable ? 'Planet out of reach · Brynn.World' : 'No planet here (yet) · Brynn.World';
  document.body.classList.add('no-planet');
  $('#loading')?.classList.add('done');
  $('.world-title').textContent = unreachable ? 'Out of reach' : 'No planet here… yet';
  $('.hint').textContent = unreachable
    ? 'This planet is behind a cosmic cloud right now. Try again in a minute.'
    : `Nobody has claimed "${planetSlug}" in this part of space.`;
  $('#heroStatus').replaceChildren(
    Object.assign(document.createElement('a'), { href: '/', className: 'missing-link', textContent: '🪐 Visit Brynn.World' }),
    Object.assign(document.createElement('a'), { href: '/build/', className: 'missing-link', textContent: '🌍 Build your own planet' }),
  );
}
