// The Planet Builder: anyone can design their own planet and share it with a link.
// The planet lives in the address bar (#style.seed.terrain.things.name) and in this browser's
// storage, so nothing is saved on the server unless the admin chooses "Use on Brynn.World".
import '../shared/polyfills.js';
import { createWorld, webglAvailable } from '../world/engine.js';
import { STYLES, TERRAIN, THINGS, DEFAULT_WORLD, normalizeWorld, encodeWorld, decodeWorld } from '../world/catalog.js';
import { $, $$, el } from '../shared/dom.js';

const STORE = 'brynnworld:planet';
const randomSeed = () => Math.floor(Math.random() * 999_999);
const wide = () => innerWidth >= 900;

function loadSaved() {
  try { const raw = localStorage.getItem(STORE); return raw ? normalizeWorld(JSON.parse(raw)) : null; }
  catch { return null; }
}

const shared = decodeWorld(location.hash.slice(1));
let visiting = Boolean(shared);
let cfg = shared || loadSaved() || normalizeWorld({ ...DEFAULT_WORLD, seed: randomSeed() });
let world = null;

// ---- the panel --------------------------------------------------------------
function check(group, item) {
  const input = el('input', { type: 'checkbox', 'data-group': group, 'data-id': item.id });
  return el('label', { class: 'check' }, input, el('span', { text: `${item.emoji} ${item.name}` }));
}

function renderPanel() {
  $('#styles').replaceChildren(...STYLES.map((s) => el('button', {
    class: 'style-btn', role: 'radio', 'data-style': s.id, title: s.name,
    onclick: () => update({ style: s.id }),
  }, Object.assign(el('i'), { style: `background: radial-gradient(circle at 35% 30%, ${s.swatch[2]}, ${s.swatch[0]} 55%, ${s.swatch[1]})` }), el('span', { text: s.name }))));
  $('#terrainChecks').replaceChildren(...TERRAIN.map((t) => check('terrain', t)));
  $('#buildingChecks').replaceChildren(...THINGS.filter((t) => t.kind === 'building').map((t) => check('things', t)));
  $('#extraChecks').replaceChildren(...THINGS.filter((t) => t.kind === 'extra').map((t) => check('things', t)));
  $$('.check input').forEach((input) => input.addEventListener('change', () => {
    update({ [input.dataset.group]: { ...cfg[input.dataset.group], [input.dataset.id]: input.checked } });
  }));
}

function syncPanel() {
  $$('.style-btn').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.style === cfg.style)));
  $$('.check input').forEach((i) => { i.checked = Boolean(cfg[i.dataset.group][i.dataset.id]); });
  if (document.activeElement !== $('#nameInput')) $('#nameInput').value = cfg.name;
  const title = cfg.name || 'My Planet';
  $('#planetTitle').textContent = title;
  $('#visitName').textContent = title;
  document.title = `${title}.World · Planet Builder`;
}

// ---- changes ----------------------------------------------------------------
let rebuildTimer;
function update(patch, { rebuild = true } = {}) {
  cfg = normalizeWorld({ ...cfg, ...patch });
  syncPanel();
  save();
  if (rebuild && world) {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => world.build(cfg), 90); // clicking quickly only rebuilds once
  }
}

function save() {
  if (visiting) return; // looking at someone else's planet doesn't overwrite yours
  try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch { /* private mode: link still works */ }
  history.replaceState(null, '', `#${encodeWorld(cfg)}`);
}

function setOpen(open) {
  $('#builder').classList.toggle('closed', !open);
  document.body.classList.toggle('building', open);
  $('#builderToggle').setAttribute('aria-expanded', String(open));
  world?.setShift(open && wide() ? 190 : 0, open && !wide() ? innerHeight * 0.2 : 0);
}

function startBuilding() {
  visiting = false;
  document.body.classList.remove('visiting');
  $('#visitBanner').hidden = true;
  setOpen(true);
  save();
}

const flash = (id, text, err = false) => {
  const m = $(id);
  m.textContent = text; m.classList.toggle('err', err);
  clearTimeout(m._t); m._t = setTimeout(() => { m.textContent = ''; }, 4000);
};

async function share() {
  const url = `${location.origin}/build/#${encodeWorld(cfg)}`;
  const title = `${cfg.name || 'My Planet'}.World`;
  try {
    if (navigator.share && !wide()) { await navigator.share({ title, text: `Come visit ${title} 🪐`, url }); return; }
    await navigator.clipboard.writeText(url);
    flash('#shareMsg', 'Link copied! Send it to a friend 💌');
  } catch (e) {
    if (e?.name === 'AbortError') return; // they closed the share sheet
    window.prompt('Copy your planet link:', url);
  }
}

// ---- admin: put this planet on the homepage ------------------------------------
async function setupAdmin() {
  const r = await fetch('/api/admin/settings', { credentials: 'same-origin' }).catch(() => null);
  if (!r?.ok) return;
  $('#adminBox').hidden = false;
  const loadMain = async () => {
    const s = await fetch('/api/public/site').then((x) => x.json()).catch(() => null);
    if (!s?.world) return flash('#adminMsg', "Couldn't load it. Try again.", true);
    if (visiting) startBuilding();
    update(s.world);
    flash('#adminMsg', "Loaded Brynn.World's planet ✓");
  };
  $('#loadMainBtn').addEventListener('click', loadMain);
  $('#saveMainBtn').addEventListener('click', async () => {
    const res = await fetch('/api/admin/settings', {
      method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ world: cfg }),
    }).catch(() => null);
    if (res?.ok) flash('#adminMsg', "Saved ✓ It's on Brynn.World now.");
    else flash('#adminMsg', res?.status === 401 ? 'Please sign in again on the admin page.' : "Couldn't save. Try again.", true);
  });
  if (new URLSearchParams(location.search).has('brynn')) loadMain();
}

// ---- start --------------------------------------------------------------------
renderPanel();
syncPanel();
$('#nameInput').addEventListener('input', (e) => update({ name: e.target.value }, { rebuild: false }));
$('#rerollBtn').addEventListener('click', () => update({ seed: randomSeed() }));
$('#resetBtn').addEventListener('click', () => update({ ...DEFAULT_WORLD, seed: randomSeed() }));
$('#shareBtn').addEventListener('click', share);
$('#builderToggle').addEventListener('click', () => setOpen(true));
$('#builderClose').addEventListener('click', () => setOpen(false));
$('#remixBtn').addEventListener('click', startBuilding);
addEventListener('hashchange', () => { // someone pasted a different planet link into this tab
  const next = decodeWorld(location.hash.slice(1));
  if (next && encodeWorld(next) !== encodeWorld(cfg)) { cfg = next; syncPanel(); world?.build(cfg); }
});

if (webglAvailable()) {
  document.body.classList.add('webgl');
  world = createWorld($('#world'), {
    mode: 'visit',
    onStardust: (n) => { $('#stardustCount').textContent = n; $('#stardust').hidden = false; },
    onReady: () => $('#loading').classList.add('done'),
  });
  world.build(cfg);
} else {
  $('#loading').classList.add('done');
  $('#hint').textContent = "Your browser can't show 3D planets, but you can still design one and share the link.";
}

if (visiting) {
  document.body.classList.add('visiting');
  $('#visitBanner').hidden = false;
  setOpen(false);
} else {
  setOpen(true);
  save();
}
addEventListener('resize', () => setOpen(!$('#builder').classList.contains('closed')));
setupAdmin();
