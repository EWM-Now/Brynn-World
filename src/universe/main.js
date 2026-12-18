// The universe map (/universe): Phase 2, step 4.
//
//   /universe            every galaxy as a swirl, with a peek at its planets
//   /universe/g/<slug>   one galaxy: its planets laid out like seeds in a sunflower
//   /universe/open       "open space": planets that aren't in any galaxy
//   /universe/list       the same planets as cards, with lists (featured, trending...), filters and search
//
// Everything is plain HTML buttons and links over a 2D star canvas, so it works with a keyboard and a
// screen reader, on phones, and without 3D. Planets are drawn as 2D portraits (src/world/portrait.js).
// Moving between views zooms, and travelling to a planet plays a short warp; both are skipped for
// people who ask their device for less motion.
import '../shared/polyfills.js';
import { $, $$, el, fmt } from '../shared/dom.js';
import { planetPortrait } from '../world/portrait.js';
import { STYLES } from '../world/catalog.js';
import { INTERESTS } from '../shared/interests.js';
import { startSky } from './sky.js';
import { warpTo, planetHref } from './warp.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const DPR = Math.min(2, window.devicePixelRatio || 1);
const INTEREST = Object.fromEntries(INTERESTS.map((i) => [i.id, i]));
const OPEN_SWATCH = ['#45c8f0', '#c3cbee', '#ffcc33'];
const swatchOf = (theme) => STYLES.find((s) => s.id === theme)?.swatch || OPEN_SWATCH;

let galaxyData = null;     // GET /api/universe/galaxies (once per visit)
let current = null;        // what's on screen: { view, galaxy?, planets? }
let listState = null;      // the list view's filters and what's loaded
let firstRoute = true;

startSky($('#sky'), calm);
fillFilters();
wire();
route();

// ---- getting data ---------------------------------------------------------------------------------
async function api(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'The universe is out of reach right now. Try again in a moment.');
  return body;
}
async function galaxies() {
  if (!galaxyData) galaxyData = await api('/api/universe/galaxies');
  return galaxyData;
}

// ---- which view: read the address ------------------------------------------------------------------
function where() {
  const path = location.pathname.replace(/\/+$/, '');
  const g = path.match(/^\/universe\/g\/([a-z0-9-]{2,32})$/)?.[1];
  if (g) return { view: 'galaxy', slug: g };
  if (path === '/universe/open') return { view: 'open' };
  if (path === '/universe/list') return { view: 'list' };
  return { view: 'universe' };
}

function go(href) {
  if (href === location.pathname + location.search) return;
  history.pushState(null, '', href);
  route();
}

async function route() {
  const to = where();
  problem('');
  $('#planetCard').open && $('#planetCard').close();
  $$('.uni-views a').forEach((a) => a.setAttribute('aria-current', String((to.view === 'list') === (a.dataset.view === 'list'))));
  try {
    if (to.view === 'list') await showList();
    else await showMap(to);
  } catch (e) {
    problem(e.message);
  }
  if (!firstRoute) $(to.view === 'list' ? '#listTitle' : '#mapTitle').focus({ preventScroll: true });
  firstRoute = false;
}

// ---- the map ----------------------------------------------------------------------------------------
async function showMap(to) {
  $('#listView').hidden = true;
  const view = $('#mapView');
  const from = current;
  const zoomTo = from?.view === 'universe' && to.view !== 'universe' ? $(`.galaxy-node[data-slug="${to.slug || '~open'}"]`) : null;
  if (view.hidden) view.hidden = false;

  const data = await galaxies();
  let next;
  if (to.view === 'universe') next = { view: 'universe' };
  else if (to.view === 'open') {
    next = { view: 'open', galaxy: { slug: '~open', name: 'Open space', emoji: '✨', description: 'Planets drifting free, not in any galaxy yet.', theme: null } };
  } else {
    const g = data.galaxies.find((x) => x.slug === to.slug);
    if (!g) {
      current = { view: 'missing' };
      setHead('Nowhere to be found', 'That galaxy isn\'t on the map. It may have been renamed.', true);
      $('#stage').replaceChildren();
      $('#mapMore').hidden = true;
      return;
    }
    next = { view: 'galaxy', galaxy: g };
  }
  if (next.galaxy) {
    const q = next.view === 'open' ? 'open=1' : `galaxy=${encodeURIComponent(next.galaxy.slug)}`;
    const r = await api(`/api/universe/planets?list=all&${q}&limit=48`);
    next.planets = r.planets;
    next.more = r.more;
  }

  // Zoom out of the old view (into the galaxy that was picked), then into the new one.
  const moving = !calm.matches && from && from.view !== 'missing';
  const stage = $('#stage');
  if (moving) {
    const inward = next.view !== 'universe';
    const origin = zoomTo ? centreOf(zoomTo, stage) : '50% 50%';
    await stage.animate([{ transform: 'scale(1)', opacity: 1, transformOrigin: origin },
      { transform: `scale(${inward ? 2.6 : 0.5})`, opacity: 0, transformOrigin: origin }],
    { duration: 380, easing: 'cubic-bezier(.5,0,.9,.4)' }).finished.catch(() => {});
  }
  current = next;
  if (next.view === 'universe') drawUniverse(data);
  else drawGalaxy(next);
  if (moving) {
    const inward = next.view !== 'universe';
    stage.animate([{ transform: `scale(${inward ? 0.55 : 1.8})`, opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
      { duration: 460, easing: 'cubic-bezier(.2,.9,.3,1.15)' });
  }
}

const centreOf = (node, stage) => {
  const a = node.getBoundingClientRect(), b = stage.getBoundingClientRect();
  return `${a.left + a.width / 2 - b.left}px ${a.top + a.height / 2 - b.top}px`;
};

function setHead(title, sub, back) {
  $('#mapTitle').textContent = title;
  $('#mapSub').textContent = sub;
  $('#mapBack').hidden = !back;
  document.title = back ? `${title} · The Universe · Brynn.World` : 'The Universe · Brynn.World';
}

/** Every galaxy (with planets) as a swirl in a loose ring, each with up to five little planets orbiting it. */
function drawUniverse(data) {
  const nodes = data.galaxies.filter((g) => g.planets > 0);
  if (data.openSpace.planets > 0) {
    nodes.push({ slug: '~open', name: 'Open space', emoji: '✨', planets: data.openSpace.planets, preview: data.openSpace.preview, theme: null });
  }
  const total = nodes.reduce((n, g) => n + g.planets, 0);
  setHead('The Universe', total
    ? `${fmt(total)} ${total === 1 ? 'planet' : 'planets'} in ${nodes.length} ${nodes.length === 1 ? 'place' : 'places'}. Pick a galaxy to fly in.`
    : 'No planets are out here yet.', false);
  $('#mapMore').hidden = true;
  const stage = $('#stage');
  const { width: W, height: H } = stage.getBoundingClientRect();
  let size = Math.round(Math.max(84, Math.min(170, Math.min(W, H) / (nodes.length > 4 ? 3.4 : 2.6))));
  let spots = ringSpots(nodes.length, W, H, size);
  for (let k = 0; k < 4 && nodes.length > 1; k++) { // shrink until neighbours (and their names) don't touch
    const fits = Math.round(Math.max(64, Math.min(size, closest(spots, 1.35) * 0.74)));
    if (fits === size) break;
    size = fits;
    spots = ringSpots(nodes.length, W, H, size);
  }
  stage.replaceChildren(...nodes.map((g, i) => {
    const [c1, c2, c3] = swatchOf(g.theme);
    const href = g.slug === '~open' ? '/universe/open' : `/universe/g/${g.slug}`;
    const orbit = el('span', { class: 'orbit', 'aria-hidden': 'true' }, ...(g.preview || []).slice(0, 5).map((p, k, all) => {
      const c = planetPortrait(p.world, { size: Math.round(size * 0.26 * DPR), dots: false, mark: false });
      c.className = 'peek';
      c.style.setProperty('--a', `${(360 / all.length) * k}deg`);
      return c;
    }));
    const node = el('a', { class: 'galaxy-node', href, 'data-slug': g.slug, 'aria-label': `${g.name}: ${g.planets} ${g.planets === 1 ? 'planet' : 'planets'}` },
      el('span', { class: 'swirl', 'aria-hidden': 'true' }, el('span', { class: 'core', text: g.emoji || '🌌' })),
      orbit,
      el('span', { class: 'node-label' }, el('b', { text: g.name }), el('small', { text: `${g.planets} ${g.planets === 1 ? 'planet' : 'planets'}` })));
    node.style.setProperty('--c1', c1); node.style.setProperty('--c2', c2); node.style.setProperty('--c3', c3);
    node.style.setProperty('--size', `${size}px`);
    node.style.setProperty('--spin', `${40 + (hash(g.slug) % 30)}s`);
    place(node, spots[i]);
    return node;
  }));
  if (!nodes.length) stage.append(el('p', { class: 'empty-space' }, 'The universe is quiet. ', el('a', { href: '/build/', text: 'Build the first planet' }), '?'));
}

/** One galaxy: its planets spread like sunflower seeds, the most visited nearest the middle. */
function drawGalaxy({ galaxy, planets, more }) {
  const n = planets.length;
  setHead(`${galaxy.emoji || '🌌'} ${galaxy.name}`, galaxy.description || `${n} ${n === 1 ? 'planet' : 'planets'}`, true);
  const listHref = galaxy.slug === '~open' ? '/universe/list?list=all&galaxy=open' : `/universe/list?list=all&galaxy=${galaxy.slug}`;
  const moreEl = $('#mapMore');
  moreEl.hidden = !more;
  if (more) moreEl.replaceChildren('More planets live here. ', el('a', { href: listHref, 'data-nav': '', text: 'See them all in the list' }), '.');
  const stage = $('#stage');
  const { width: W, height: H } = stage.getBoundingClientRect();
  const [c1, c2, c3] = swatchOf(galaxy.theme);
  stage.style.setProperty('--c1', c1); stage.style.setProperty('--c2', c2); stage.style.setProperty('--c3', c3);
  if (!n) {
    stage.replaceChildren(el('p', { class: 'empty-space', text: 'No planets here yet.' }));
    return;
  }
  // Spread them like sunflower seeds, then make each planet as big as the closest gap allows.
  const spread = (margin, labelRoom) => planets.map((_, i) => {
    const t = n === 1 ? 0 : Math.sqrt((i + 0.5) / n), a = i * 2.39996323; // the golden angle
    return [W / 2 + Math.cos(a) * t * Math.max(0, W / 2 - margin), (H - labelRoom) / 2 + Math.sin(a) * t * Math.max(0, (H - labelRoom) / 2 - margin)];
  });
  const fit = (spots) => Math.round(Math.max(34, Math.min(150, closest(spots, 1.25) * 0.7, Math.min(W, H) * 0.45)));
  let spots = spread(40, 0);
  let size = fit(spots);
  for (let k = 0; k < 2; k++) { // with the real size known, keep planets (and names) inside the edges
    spots = spread(size / 2 + 8, size >= 64 ? 22 : 0);
    size = Math.min(size, fit(spots));
  }
  const labels = size >= 64;
  stage.replaceChildren(el('span', { class: 'galaxy-glow', 'aria-hidden': 'true' }), ...planets.map((p, i) => {
    const art = planetPortrait(p.world, { size: Math.round(size * DPR), buildings: p.buildings });
    art.className = 'art';
    const btn = el('button', { type: 'button', class: `planet-node${labels ? '' : ' no-label'}`, 'aria-label': `${p.name}${p.featured ? ' (featured)' : ''}` },
      art, p.featured && el('span', { class: 'star', 'aria-hidden': 'true', text: '⭐' }),
      labels && el('span', { class: 'node-name', text: p.name }));
    btn.style.setProperty('--size', `${size}px`);
    btn.style.setProperty('--bob', `${(i % 7) * -0.6}s`);
    btn.addEventListener('click', () => openCard(p, btn));
    place(btn, spots[i]);
    return btn;
  }));
}

function place(node, [x, y]) {
  node.style.setProperty('--x', `${Math.round(x)}px`);
  node.style.setProperty('--y', `${Math.round(y)}px`);
}

/** Spots for n galaxies: one in the middle, a few round it, more in an outer ring. */
function ringSpots(n, W, H, size) {
  const cx = W / 2, cy = H / 2 - 10;
  if (n === 1) return [[cx, cy]];
  const rx = Math.max(0, W / 2 - size * 0.75), ry = Math.max(0, H / 2 - size * 0.8);
  const spots = [];
  const inner = n > 7 ? Math.min(6, Math.floor(n / 2)) : 0;
  for (let i = 0; i < n; i++) {
    const ring = i < inner ? 0.48 : 1;
    const count = i < inner ? inner : n - inner;
    const k = i < inner ? i : i - inner;
    const a = -Math.PI / 2 + (k / count) * Math.PI * 2 + (i < inner ? 0.4 : 0);
    spots.push([cx + Math.cos(a) * rx * ring, cy + Math.sin(a) * ry * ring]);
  }
  return spots;
}

/** The smallest distance between two spots. Names sit underneath, so up-and-down distance counts extra. */
function closest(spots, tall) {
  let gap = Infinity;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
    gap = Math.min(gap, Math.hypot(spots[i][0] - spots[j][0], (spots[i][1] - spots[j][1]) * tall));
  }
  return gap;
}

function hash(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

// ---- a planet's card ---------------------------------------------------------------------------------
function openCard(p, from) {
  const card = $('#planetCard');
  const art = planetPortrait(p.world, { size: Math.round(150 * DPR), buildings: p.buildings, detail: 1 });
  $('#cardArt').replaceChildren(art);
  $('#cardName').textContent = p.name;
  $('#cardTag').textContent = p.tagline;
  $('#cardTag').hidden = !p.tagline;
  $('#cardChips').replaceChildren(...chips(p));
  $('#cardMeta').textContent = metaLine(p);
  const go = $('#cardGo');
  go.href = planetHref(p.slug);
  go.onclick = (e) => { if (plainClick(e)) { e.preventDefault(); travel(p.slug); } };
  card.onclose = () => from?.isConnected && from.focus({ preventScroll: true });
  card.showModal();
  go.focus();
}

function chips(p) {
  const out = [];
  if (p.official) out.push(el('li', { class: 'chip official', text: '✓ Official' }));
  if (p.featured) out.push(el('li', { class: 'chip', text: '⭐ Featured' }));
  if (p.galaxy) out.push(el('li', { class: 'chip', text: `${p.galaxy.emoji || '🌌'} ${p.galaxy.name}` }));
  for (const id of p.interests || []) if (INTEREST[id]) out.push(el('li', { class: 'chip', text: `${INTEREST[id].emoji} ${INTEREST[id].name}` }));
  return out;
}
const metaLine = (p) => (p.visits7d ? `👀 ${fmt(p.visits7d)} ${p.visits7d === 1 ? 'visit' : 'visits'} this week` : 'Waiting for its first visitors this week');

const plainClick = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

function travel(slug) {
  sessionStorage.setItem('bw:from', location.pathname + location.search);
  warpTo(planetHref(slug), $('#warp'), calm.matches);
}

// ---- the list view ----------------------------------------------------------------------------------
function fillFilters() {
  $('#fInterest').append(...INTERESTS.map((i) => el('option', { value: i.id, text: `${i.emoji} ${i.name}` })));
}

async function showList() {
  $('#mapView').hidden = true;
  $('#listView').hidden = false;
  current = { view: 'list' };
  document.title = 'All the planets · The Universe · Brynn.World';
  const qs = new URLSearchParams(location.search);
  const data = await galaxies();
  const sel = $('#fGalaxy');
  if (sel.options.length <= 2) sel.append(...data.galaxies.filter((g) => g.planets > 0).map((g) => el('option', { value: g.slug, text: `${g.emoji} ${g.name}` })));
  const q = (qs.get('q') || '').slice(0, 40);
  listState = {
    list: ['featured', 'trending', 'new', 'random', 'all'].includes(qs.get('list')) ? qs.get('list') : (q ? 'all' : 'featured'),
    galaxy: qs.get('galaxy') || '', interest: qs.get('interest') || '', q, offset: 0,
  };
  if (![...sel.options].some((o) => o.value === listState.galaxy)) listState.galaxy = '';
  if (!INTEREST[listState.interest]) listState.interest = '';
  sel.value = listState.galaxy;
  $('#fInterest').value = listState.interest;
  $('#q').value = q;
  $$('.list-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.list === listState.list)));
  $('#listTitle').textContent = q ? `Planets called "${q}"` : 'All the planets';
  $('#cards').replaceChildren();
  await loadCards();
}

async function loadCards() {
  const s = listState;
  const qs = new URLSearchParams({ list: s.list, limit: '24', offset: String(s.offset) });
  if (s.galaxy === 'open') qs.set('open', '1'); else if (s.galaxy) qs.set('galaxy', s.galaxy);
  if (s.interest) qs.set('interest', s.interest);
  if (s.q) qs.set('q', s.q);
  $('#moreBtn').hidden = true;
  $('#listNote').textContent = 'Looking…';
  const r = await api(`/api/universe/planets?${qs}`);
  if (s !== listState) return; // the filters changed while this was loading
  $('#cards').append(...r.planets.map(card));
  const shown = $('#cards').children.length;
  $('#listNote').textContent = shown ? `${shown}${r.more ? '+' : ''} ${shown === 1 ? 'planet' : 'planets'}` : emptyNote(s);
  $('#moreBtn').hidden = !r.more || s.list === 'random';
  s.offset += r.planets.length;
}

const emptyNote = (s) => (s.q ? `No planets match "${s.q}".`
  : s.list === 'featured' ? 'Nothing is featured here right now. Try "All".'
    : s.list === 'trending' ? 'Nobody\'s been visiting here this week. Try "New".'
      : 'No planets here yet.');

function card(p) {
  const href = planetHref(p.slug);
  const art = planetPortrait(p.world, { size: Math.round(88 * DPR), buildings: p.buildings });
  art.className = 'card-pic';
  const a = el('a', { class: 'card', href },
    art,
    el('span', { class: 'card-body' },
      el('b', { class: 'card-title', text: p.name }),
      p.tagline && el('span', { class: 'card-line', text: p.tagline }),
      el('ul', { class: 'chips' }, ...chips(p)),
      el('span', { class: 'card-visits', text: metaLine(p) })));
  a.addEventListener('click', (e) => { if (plainClick(e)) { e.preventDefault(); travel(p.slug); } });
  return el('li', {}, a);
}

function setFilters(change) {
  const s = { ...listState, ...change };
  const qs = new URLSearchParams();
  qs.set('list', s.list);
  if (s.galaxy) qs.set('galaxy', s.galaxy);
  if (s.interest) qs.set('interest', s.interest);
  if (s.q) qs.set('q', s.q);
  history.replaceState(null, '', `/universe/list?${qs}`);
  showList().catch((e) => problem(e.message));
}

// ---- buttons and links --------------------------------------------------------------------------------
function wire() {
  // Links inside the page change the view without reloading.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/universe"]');
    if (!a || !plainClick(e) || a.target) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });
  window.addEventListener('popstate', route);

  $$('.list-tabs button').forEach((b) => b.addEventListener('click', () => setFilters({ list: b.dataset.list, q: b.dataset.list === 'all' ? listState.q : '' })));
  $('#fGalaxy').addEventListener('change', (e) => setFilters({ galaxy: e.target.value }));
  $('#fInterest').addEventListener('change', (e) => setFilters({ interest: e.target.value }));
  $('#moreBtn').addEventListener('click', () => loadCards().catch((e) => problem(e.message)));

  // Search: as you type in the list; Enter on the map jumps to the list.
  let timer;
  const search = () => {
    const q = $('#q').value.trim().slice(0, 40);
    if (current?.view === 'list') setFilters({ q, list: q ? 'all' : listState.list });
    else if (q) go(`/universe/list?list=all&q=${encodeURIComponent(q)}`);
  };
  $('#q').addEventListener('input', () => { clearTimeout(timer); if (current?.view === 'list') timer = setTimeout(search, 300); });
  $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); search(); });

  $('#surprise').addEventListener('click', async () => {
    const btn = $('#surprise');
    btn.disabled = true;
    try {
      const r = await api('/api/universe/planets?list=random&limit=12');
      const pick = r.planets[Math.floor(Math.random() * r.planets.length)]; // the server mixes them; this mixes again
      if (pick) travel(pick.slug);
      else problem('There are no planets to visit yet.');
    } catch (e) { problem(e.message); } finally { btn.disabled = false; }
  });

  $('#cardClose').addEventListener('click', () => $('#planetCard').close());
  $('#planetCard').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }); // tap outside

  // Lay the map out again when the window changes size.
  let resize;
  window.addEventListener('resize', () => {
    clearTimeout(resize);
    resize = setTimeout(() => {
      if (current?.view === 'universe' && galaxyData) drawUniverse(galaxyData);
      else if (current?.planets) drawGalaxy(current);
    }, 200);
  });
  // Coming back with the browser's Back button after a warp: show the page again, not the white flash.
  window.addEventListener('pageshow', () => { $('#warp').hidden = true; });
}

function problem(msg) {
  $('#problem').textContent = msg;
  $('#problem').hidden = !msg;
}
