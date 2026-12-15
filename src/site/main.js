// Entry point for the public site (Brynn.World).
import { setupPanels, loadSite, loadFeeds, showPlaces } from './panels.js';
import { createWorld, webglAvailable } from '../world/engine.js';
import { $ } from '../shared/dom.js';

setupPanels();
const site = await loadSite();

if (webglAvailable()) {
  document.body.classList.add('webgl');
  const name = site?.displayName || 'Brynn';
  const world = createWorld($('#world'), {
    mode: 'brynn',
    names: { cottage: `🏡 ${name}'s Cottage`, flag: `${name} was here` },
    onOpen: (place) => window.dispatchEvent(new CustomEvent('world:open', { detail: place })),
    onStardust: (n) => { $('#stardustCount').textContent = n; $('#stardust').hidden = false; },
    onReady: () => $('#loading')?.classList.add('done'),
  });
  world.build(site?.world);
  showPlaces(world.has);
  window.addEventListener('world:goto', (e) => world.goto(e.detail));
  window.addEventListener('world:closed', () => world.home());
  window.addEventListener('brynn:live', (e) => world.setLive(e.detail));
} else {
  document.body.classList.add('no-webgl'); // the bottom bar becomes a plain menu
  $('#loading')?.classList.add('done');
}
loadFeeds(); // after the planet exists, so it hears the 'live' signal
