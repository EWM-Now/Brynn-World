// Entry point for the public site (Brynn.World).
import '../shared/polyfills.js';
import { setupPanels, loadSite, loadFeeds, showPlaces, planetSlug, previewing } from './panels.js';
import { createWorld, webglAvailable } from '../world/engine.js';
import { $ } from '../shared/dom.js';
import { avatarEmoji } from '../shared/avatars.js';
import { setTabIcon } from '../world/icon.js';

arriveFromWarp();
setupPanels();
// The ⚙️ studio link: always on Brynn.World (it asks for the password); on other planets only for their team.
if (planetSlug && planetSlug !== 'brynn') $('.admin-link').hidden = true;
start();
showAccount();

/** Top-left: "Sign in", or your picture and name once you're signed in. Hidden until accounts are switched on. */
async function showAccount() {
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin' });
    if (!res.ok) return;
    const me = await res.json();
    const link = $('#accountLink');
    if (me.signedIn) {
      $('#accountPic').textContent = avatarEmoji(me.user.avatar);
      $('#accountName').textContent = me.user.displayName;
      link.title = 'Your account';
      if (planetSlug && planetSlug !== 'brynn') {
        const mine = await fetch('/api/studio', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (mine?.planets?.some((p) => p.slug === planetSlug)) {
          const gear = $('.admin-link');
          gear.href = `/studio/${planetSlug}`;
          gear.hidden = false;
        }
      }
    } else {
      link.href = `/account?next=${encodeURIComponent(location.pathname)}`;
    }
    link.hidden = false;
  } catch { /* offline: just no button */ }
}

async function start() {
  const site = await loadSite();
  if (site?.missing || site?.unreachable) return showMissing(site.unreachable);
  if (previewing && site?.preview) showPreviewBanner();
  else if (planetSlug && planetSlug !== 'brynn') {
    const btn = $('#reportBtn');
    btn.hidden = false;
    btn.addEventListener('click', () => import('./report.js').then((m) => m.openReport(planetSlug, site.displayName)));
  }
  let world = null;
  if (webglAvailable()) {
    try {
      const name = site?.displayName || 'Brynn';
      world = createWorld($('#world'), {
        mode: 'brynn',
        names: { cottage: `${name}'s Cottage`, flag: `${name} was here` },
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
  if (!previewing) countVisit();
  if (planetSlug && planetSlug !== 'brynn' && site?.world) {
    setTabIcon(site.world, site.buildings);
    showWelcome(site.displayName, site.world.identity?.welcome);
  }
}

/** Came here through the universe map: the way back goes to the galaxy (or list) you came from, and the
 * warp's '#warp' comes off the address once its flash has faded (world.css does the fading). */
function arriveFromWarp() {
  try {
    const from = sessionStorage.getItem('bw:from');
    if (from && /^\/universe(\/[a-z0-9/~-]*)?(\?[\w=&%.~+-]*)?$/i.test(from)) $('#universeLink').href = from;
  } catch { /* storage blocked: the link goes to the universe's front page */ }
  if (location.hash === '#warp') setTimeout(() => history.replaceState(history.state, '', location.pathname + location.search), 900);
}

/** Tell the universe someone visited (an anonymous count for "trending"; nothing about you is sent or kept). */
function countVisit() {
  setTimeout(() => {
    fetch('/api/universe/visit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slug: planetSlug || '' }), keepalive: true, credentials: 'omit' }).catch(() => {});
  }, 4000); // after the planet has loaded, never in its way
}

/** The planet's welcome message (its owner wrote it): a little card that greets visitors, then fades. */
function showWelcome(name, text) {
  if (!text) return;
  const card = document.createElement('div');
  card.className = 'welcome-card';
  card.setAttribute('role', 'status');
  const title = document.createElement('strong');
  title.textContent = `Welcome to ${name || 'this planet'}!`;
  const body = document.createElement('p');
  body.textContent = text; // plain text only
  const close = Object.assign(document.createElement('button'), { type: 'button', className: 'welcome-close', textContent: '×' });
  close.setAttribute('aria-label', 'Close the welcome message');
  const hide = () => { card.classList.add('gone'); setTimeout(() => card.remove(), 500); };
  close.addEventListener('click', hide);
  card.append(close, title, body);
  setTimeout(() => document.body.append(card), 2800); // after the fly-in
  setTimeout(hide, 16000);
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
    Object.assign(document.createElement('a'), { href: '/', className: 'missing-link', textContent: 'Visit Brynn.World' }),
    Object.assign(document.createElement('a'), { href: '/build/', className: 'missing-link', textContent: 'Build your own planet' }),
    Object.assign(document.createElement('a'), { href: '/universe', className: 'missing-link', textContent: 'Explore the universe' }),
  );
}

/** Preview mode: a banner so nobody mistakes the draft for the live planet. */
function showPreviewBanner() {
  const bar = document.createElement('div');
  bar.className = 'preview-banner';
  bar.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = 'Preview: only your team sees this until you publish.';
  const back = Object.assign(document.createElement('a'), { href: `/studio/${planetSlug}`, textContent: 'Back to studio' });
  bar.append(text, back);
  document.body.append(bar);
  document.body.classList.add('previewing');
}
