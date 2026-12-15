// The pop-up panel a building opens, and the data that fills it.
//
// Each kind of building has its own panel module (src/panels/). This file owns the shared dialog,
// the planet's data (site text, Twitch, Discord), and the parts of the page outside panels: the
// "live" status line and the no-3D menu. It never touches Three.js: the 3D world sends 'world:open'.
import { icon, TYPE_ICON } from '../shared/icons.js';
import { $, $$, el, fmt, getJSON } from '../shared/dom.js';
import { TYPES, normalizeBuildings, buildingsFromWorld } from '../world/catalog.js';
import { loadPanel, panelFor } from '../panels/registry.js';

const dateTime = (iso, opts) => new Date(iso).toLocaleString(undefined, opts);

const dialog = $('#placeDialog');
const body = $('#placeBody');
// Which planet this page shows: /p/<name> in the address, or (on the homepage) the one this domain belongs to.
export const planetSlug = location.pathname.match(/^\/p\/([a-z0-9-]+)\/?$/i)?.[1]?.toLowerCase() || null;
const api = (what) => (planetSlug ? `/api/planets/${planetSlug}${what ? `/${what}` : ''}` : `/api/public/${what || 'site'}`);
// ?preview on a planet's page: its owner/editors see their unpublished draft (the server checks who's asking).
export const previewing = Boolean(planetSlug) && new URLSearchParams(location.search).has('preview');

// The planet's data. Panels get it when they're made and again whenever a feed updates.
const data = { site: null, twitch: null, discord: null };
let buildings = [];             // this planet's buildings ({ id, type, name, … })
const panels = new Map();       // building id → its panel, made the first time it opens
let shown = null;               // the panel on screen

// ---- opening & closing ------------------------------------------------------------
const buildingFor = (idOrDetail) => {
  const id = typeof idOrDetail === 'string' ? idOrDetail : idOrDetail?.id;
  return buildings.find((b) => b.id === id) || null;
};

function panelOf(b) {
  if (!panels.has(b.id)) {
    panels.set(b.id, loadPanel(b.type).then((mod) => {
      if (!mod) return null;
      const type = TYPES[b.type];
      const p = mod.create({ building: { id: b.id, type: b.type, name: b.name, emoji: type.emoji, defaultName: type.name }, site: data.site });
      p.update(data);
      body.append(p.node);
      return p;
    }).catch((e) => { panels.delete(b.id); throw e; }));
  }
  return panels.get(b.id);
}

/** Open the panel for a building (its id, or the details the 3D world sends). */
export async function openPlace(which) {
  const b = buildingFor(which);
  if (!b || !panelFor(b.type) || !data.site) return;
  let p;
  try { p = await panelOf(b); } catch (e) {
    console.warn('Couldn\'t load that panel', e);
    window.dispatchEvent(new CustomEvent('world:closed'));
    return;
  }
  if (!p) return;
  if (shown && shown !== p) shown.close?.();
  shown = p;
  for (const n of body.children) n.classList.toggle('active', n === p.node);
  p.open?.();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function onClose() {
  shown?.close?.();
  shown = null;
  window.dispatchEvent(new CustomEvent('world:closed'));
}

export function setupPanels() {
  dialog.addEventListener('close', onClose);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // backdrop click
  $('#dialogClose').addEventListener('click', () => dialog.close());
  window.addEventListener('world:open', (e) => openPlace(e.detail));
}

// ---- the planet's data ------------------------------------------------------------
function refresh() {
  for (const p of panels.values()) p.then((panel) => panel?.update(data)).catch(() => {});
}

/** Load the planet's text, links, merch and buildings. Returns the site data (or null). */
export async function loadSite() {
  let s = null;
  try {
    const res = await fetch(previewing ? `/api/studio/${planetSlug}/preview` : api(''), { credentials: 'same-origin' });
    if (res.status === 404 || res.status === 401 || res.status === 400) return { missing: true };
    if (res.status === 503) return { unreachable: true };
    s = await res.json();
  } catch { return null; }
  if (!s || s.error) return null;
  data.site = s;
  buildings = s.buildings ? normalizeBuildings(s.buildings) : buildingsFromWorld(s.world);
  $$('[data-bind]').forEach((n) => { if (s[n.dataset.bind]) n.textContent = s[n.dataset.bind]; });
  document.title = `${s.displayName}.World`;
  buildMenu();
  // Fetch the panels this planet has while the visitor looks around, so they open instantly.
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
  idle(() => [...new Set(buildings.map((b) => b.type))].forEach((t) => loadPanel(t).catch(() => {})));
  return s;
}

/**
 * The menu of places: shown instead of the 3D planet when 3D can't run. One button per building
 * with a panel (has: whether the 3D world placed it, when there is one).
 */
function buildMenu(has = () => true) {
  $('.places').replaceChildren(...buildings.filter((b) => panelFor(b.type) && has(b.id)).map((b) => el('button', {
    'data-place': b.id,
    onclick: () => {
      // With 3D: fly the globe there first. Without: open the panel directly.
      if (document.body.classList.contains('webgl')) window.dispatchEvent(new CustomEvent('world:goto', { detail: b.id }));
      else openPlace(b.id);
    },
  }, icon(TYPE_ICON[b.type] || 'star'), el('span', { text: b.name.replace(/^The /, '') }), b.type === 'theatre' && el('i', { class: 'live-dot', hidden: true }))));
}
/** Only list buildings the 3D world actually placed. */
export const showPlaces = (has) => buildMenu(has);

async function loadTwitch() {
  const t = await getJSON(api('twitch'));
  data.twitch = t;
  refresh();
  if (!t?.configured || t.error) return;
  const status = $('#heroStatus');
  window.dispatchEvent(new CustomEvent('brynn:live', { detail: t.live }));
  $$('.places .live-dot').forEach((d) => { d.hidden = !t.live; });
  status.classList.toggle('is-live', t.live);
  if (t.live) {
    status.textContent = `LIVE in the Theatre: ${t.stream.title} · ${fmt(t.stream.viewers)} watching`;
  } else {
    const next = t.schedule.find((s) => !s.canceled);
    status.textContent = next ? `Next show: ${dateTime(next.start, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}` : '';
  }
}

async function loadDiscord() {
  data.discord = await getJSON(api('discord'));
  refresh();
}

/** Twitch + Discord (after loadSite). Twitch refreshes every 2 minutes while the tab is visible. */
export async function loadFeeds() {
  await Promise.all([loadTwitch(), loadDiscord()]);
  setInterval(() => { if (!document.hidden) loadTwitch(); }, 120_000);
}
