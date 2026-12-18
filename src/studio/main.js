// /studio/<planet>: the Planet Studio. Owners and editors change their planet here.
// Every change is saved as a private draft (visitors don't see it) until someone presses Publish.
// The server checks everything again; this page only helps people get it right first time.
import '../shared/polyfills.js';
import { createWorld, webglAvailable } from '../world/engine.js';
import { THINGS, TYPES, PLOTS, STYLES, BUILDING_LOOK, DECOR, MAX_DECOR, MARKS, MAX_WELCOME, normalizeIdentity, plotAt, floats, needsBigPlot, normalizeWorld, normalizeBuildingLook, withBuildingLook } from '../world/catalog.js';
import { renderControls, renderLook, syncControls } from '../build/controls.js';
import { avatarEmoji } from '../shared/avatars.js';
import { $, $$, el, timeAgo } from '../shared/dom.js';
import { icon, TYPE_ICON } from '../shared/icons.js';
import { planetIcon, setTabIcon } from '../world/icon.js';

const slug = location.pathname.match(/^\/studio\/([a-z0-9-]+)\/?$/i)?.[1]?.toLowerCase() || '';
const wide = () => innerWidth >= 900;
const randomSeed = () => Math.floor(Math.random() * 999_999);
const SOCIALS = ['youtube', 'tiktok', 'instagram', 'x'];

let info = null;   // { planet, role, plots, limits, … } from the server
let draft = null;  // what's being edited: { name, world, buildings, tagline, about, socials, twitch, discord, merch, interests, galaxy }
let hasChanges = false;
let world = null;

async function api(method, url, body) {
  const res = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status, data });
  return data;
}
const isOwner = () => info?.role === 'owner';
function problem(text) { $('#problem').textContent = text || ''; $('#problem').hidden = !text; }
function flash(id, text, err = false) {
  const m = $(id);
  m.textContent = text; m.classList.toggle('err', err);
  clearTimeout(m._t); if (text) m._t = setTimeout(() => { m.textContent = ''; }, 5000);
}

// ---- the little status chip: saved / unpublished / saving ---------------------------
function chip(state) {
  const c = $('#saveChip');
  const text = { saving: 'Saving…', draft: '● Unpublished', live: '✓ Published', error: '⚠ Not saved' }[state];
  c.textContent = text; c.className = `chip ${state}`;
  $('#publishBtn').disabled = state === 'live' || state === 'saving';
  $('#discardBtn').disabled = state === 'live';
}

// ---- saving the draft --------------------------------------------------------------------
let saveTimer = null, saving = null, dirty = false;
function changed({ rebuild = true, key = null } = {}) {
  remember(key);
  dirty = true;
  chip('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 700);
  if (rebuild) rebuild3D();
  refreshTitle();
  drawIdentity(); // the icon follows the look; the arrival list follows the buildings
}
async function save() {
  clearTimeout(saveTimer);
  if (saving) { await saving; if (!dirty) return; }
  if (!dirty) return;
  dirty = false;
  saving = api('PUT', `/api/studio/${slug}/draft`, { draft }).then((r) => {
    hasChanges = r.hasChanges;
    problem('');
    if (!dirty) chip('draft');
  }).catch((e) => {
    chip('error');
    problem(e.message);
    if (e.status === 401 || e.status === 404) gate('lost');
  }).finally(() => { saving = null; });
  return saving;
}
// Leaving with a change not yet sent: send it anyway.
addEventListener('pagehide', () => {
  if (!dirty) return;
  fetch(`/api/studio/${slug}/draft`, { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draft }) });
});

// ---- undo / redo (kept in this browser; the server only sees each result, checked as usual) --------
// Each change keeps a copy of the draft from before it. Typing in one box counts as one step.
const MAX_HISTORY = 100;
let past = [], future = [], current = null, lastKey = null, lastAt = 0;
function historyButtons() {
  $('#undoBtn').disabled = !past.length;
  $('#redoBtn').disabled = !future.length;
}
function remember(key) {
  const now = JSON.stringify(draft);
  if (current === null || now === current) { current = now; return; }
  const sameRun = key && key === lastKey && performance.now() - lastAt < 1500;
  if (!sameRun) { past.push(current); if (past.length > MAX_HISTORY) past.shift(); }
  future = []; current = now; lastKey = key; lastAt = performance.now();
  historyButtons();
}
function resetHistory() { past = []; future = []; current = JSON.stringify(draft); lastKey = null; historyButtons(); }
function applyState(json) {
  stopPlacing();
  draft = JSON.parse(json); current = json; lastKey = null;
  fillForm();
  dirty = true; chip('saving');
  clearTimeout(saveTimer); saveTimer = setTimeout(save, 700);
  rebuild3D(); historyButtons();
}
function undo() { if (!past.length) return; future.push(current); applyState(past.pop()); flash('#footMsg', 'Undone.'); }
function redo() { if (!future.length) return; past.push(current); applyState(future.pop()); flash('#footMsg', 'Redone.'); }
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || $('#editor').hidden) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  if (e.target.closest?.('input, textarea, select')) return; // text boxes undo their own typing
  e.preventDefault();
  if (k === 'y' || e.shiftKey) redo(); else undo();
});

// ---- 3D preview -------------------------------------------------------------------------------
function rebuild3D(focus) {
  if (!world) return;
  clearTimeout(rebuild3D.t);
  rebuild3D.t = setTimeout(() => {
    world.build(draft.world, draft.buildings);
    if (focus) setTimeout(() => world.goto(focus), 120);
  }, 120);
}
function refreshTitle() {
  const title = draft?.name || info?.planet.name || 'My Planet';
  $('#planetTitle').textContent = title;
  document.title = `${title}.World · Planet Studio`;
}

// ---- tabs ------------------------------------------------------------------------------------
function showTab(name) {
  if (name !== 'buildings') stopPlacing();
  world?.setDecorating(name === 'decor' ? { onTap: decorTap } : null);
  if (name === 'decor') drawDecorPane();
  $$('#tabs [data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
  $$('.pane').forEach((p) => { p.hidden = p.dataset.pane !== name; });
  if (name === 'shop') drawShop();
  if (name === 'settings') drawSettings();
  $('#scroller').scrollTop = 0;
}
$$('#tabs [data-tab]').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

// ---- Look ---------------------------------------------------------------------------------------
const hiddenBox = () => el('div');
renderControls({ styles: $('#styles'), terrain: $('#terrainChecks'), buildings: hiddenBox(), extras: hiddenBox() },
  () => draft.world, (patch) => { draft.world = normalizeWorld({ ...draft.world, ...patch }); syncControls($('#studio'), draft.world); changed(); });
renderLook($('#lookControls'), () => draft.world, (patch) => { draft.world = normalizeWorld({ ...draft.world, ...patch }); syncControls($('#studio'), draft.world); changed(); });
$('#rerollBtn').addEventListener('click', () => { draft.world = { ...draft.world, seed: randomSeed() }; changed(); });
$('#nameInput').addEventListener('input', (e) => { draft.name = e.target.value; draft.world = { ...draft.world, name: e.target.value.trim().slice(0, 24) }; changed({ rebuild: false, key: 'name' }); });

// ---- Buildings ------------------------------------------------------------------------------------
const plotOf = (b) => (b.plot ? PLOTS.find((p) => p.id === b.plot) : plotAt(b.lat, b.lon));
const takenPlots = (except) => new Set(draft.buildings.filter((b) => b !== except).map((b) => plotOf(b)?.id).filter(Boolean));
const fits = (type, plot) => !needsBigPlot(type) || plot.big;
function newId(type) {
  const ids = new Set(draft.buildings.map((b) => b.id));
  let id = type;
  for (let n = 2; ids.has(id); n++) id = `${type}-${n}`;
  return id;
}
function setPlot(b, plot) { b.plot = plot.id; b.lat = plot.lat; b.lon = plot.lon; }

// A building's look (style, colours, name sign): opened under its row with the brush button.
let lookOpenId = null;
function lookPanel(b) {
  const cur = normalizeBuildingLook(b.look);
  const set = (key, value) => {
    const { look } = withBuildingLook(b.type, { ...cur, [key]: value });
    if (look) b.look = look; else delete b.look; // the usual look isn't stored at all
    drawBuildings();
    changed({ rebuild: false });
    rebuild3D(b.id);
  };
  const radio = (key, opt, attrs, ...kids) => el('button', {
    type: 'button', role: 'radio', 'aria-checked': String(cur[key] === opt.id), onclick: () => set(key, opt.id), ...attrs,
  }, ...kids);
  const sign = el('input', { type: 'checkbox', checked: cur.sign, onchange: (e) => set('sign', e.target.checked) });
  return el('div', { class: 'blook' },
    el('div', { class: 'blook-row' }, el('span', { class: 'blook-label', text: 'Style' }),
      el('div', { class: 'look-opts', role: 'radiogroup', 'aria-label': `${b.name} style` },
        ...BUILDING_LOOK.style.map((o) => radio('style', o, { class: 'look-opt' }, `${o.emoji} ${o.name}`)))),
    el('div', { class: 'blook-row' }, el('span', { class: 'blook-label', text: 'Colours' }),
      el('div', { class: 'swatches', role: 'radiogroup', 'aria-label': `${b.name} colours` },
        ...BUILDING_LOOK.colour.map((o) => {
          const sw = radio('colour', o, { class: `swatch${o.wall ? '' : ' usual'}`, title: o.name, 'aria-label': o.name });
          // colours set through the style object (the page's security rules don't allow style="" text)
          if (o.wall) for (const k of ['wall', 'roof', 'trim']) sw.style.setProperty(`--${k}`, o[k]);
          return sw;
        }))),
    el('label', { class: 'blook-sign' }, sign, ' Painted name sign out front'),
  );
}

function drawBuildings() {
  const taken = (b) => takenPlots(b);
  $('#blist').replaceChildren(...draft.buildings.map((b) => {
    const type = TYPES[b.type];
    const name = el('input', { value: b.name, maxlength: 40, 'aria-label': `${type.name} name` });
    name.addEventListener('input', () => { b.name = name.value; changed({ rebuild: false, key: `bname:${b.id}` }); });
    name.addEventListener('change', () => rebuild3D(b.id));
    let where;
    if (floats(b.type)) {
      where = el('span', { class: 'floaty', text: 'floats around the sky' });
    } else {
      const used = taken(b), here = plotOf(b);
      where = el('select', { 'aria-label': `Where ${b.name} stands` }, ...PLOTS.map((p) => el('option', {
        value: p.id, selected: here?.id === p.id,
        disabled: (used.has(p.id) || !fits(b.type, p)) && here?.id !== p.id,
      }, `${p.big ? '★ ' : ''}${p.name}${used.has(p.id) ? ' (taken)' : ''}`)));
      where.addEventListener('change', () => { setPlot(b, PLOTS.find((p) => p.id === where.value)); drawBuildings(); changed({ rebuild: false }); rebuild3D(b.id); });
    }
    const turn = (deg) => () => { b.rotation = ((Number(b.rotation) || 0) + deg + 540) % 360 - 180; changed({ rebuild: false }); rebuild3D(b.id); };
    const moving = movingId === b.id;
    const styled = TYPES[b.type].kind === 'building', lookOpen = styled && lookOpenId === b.id;
    return el('li', { class: `brow${moving ? ' moving' : ''}${lookOpen ? ' styling' : ''}`, 'data-id': b.id },
      el('span', { class: 'bemoji', title: type.name }, icon(TYPE_ICON[type.id] || 'star')),
      el('div', { class: 'bmain' }, name, where),
      el('div', { class: 'bbtns' },
        !floats(b.type) && el('button', { type: 'button', class: 'icon-btn', title: `Turn left ${TURN_STEP}°`, 'aria-label': `Turn ${b.name} left`, onclick: turn(-TURN_STEP) }, icon('turnLeft')),
        !floats(b.type) && el('button', { type: 'button', class: 'icon-btn', title: `Turn right ${TURN_STEP}°`, 'aria-label': `Turn ${b.name} right`, onclick: turn(TURN_STEP) }, icon('turnRight')),
        !floats(b.type) && world && el('button', { type: 'button', class: `icon-btn${moving ? ' on' : ''}`, title: 'Move it on the planet', 'aria-label': `Move ${b.name} on the planet`, 'aria-pressed': String(moving),
          onclick: () => (moving ? stopPlacing() : startPlacing(b)) }, icon('move')),
        styled && el('button', { type: 'button', class: `icon-btn${lookOpen ? ' on' : ''}`, title: 'Change how it looks', 'aria-label': `Change how ${b.name} looks`, 'aria-expanded': String(lookOpen),
          onclick: () => { lookOpenId = lookOpen ? null : b.id; drawBuildings(); if (!lookOpen) rebuild3D(b.id); } }, icon('brush')),
        el('button', { type: 'button', class: 'icon-btn danger', title: 'Take away', 'aria-label': `Take away ${b.name}`, onclick: () => {
          if (movingId === b.id) stopPlacing();
          draft.buildings = draft.buildings.filter((x) => x !== b); drawBuildings(); changed();
        } }, icon('close'))),
      lookOpen && lookPanel(b));
  }));
  drawAddOptions();
}

// ---- planet identity: icon symbol, welcome message, arrival spot ----------------------------------
function setIdentity(patch, key = null) {
  draft.world = normalizeWorld({ ...draft.world, identity: { ...normalizeIdentity(draft.world.identity), ...patch } });
  changed({ rebuild: false, key });
}
function drawIcon() {
  if (!draft) return;
  $('#iconPreview').replaceChildren(planetIcon(draft.world, 176, draft.buildings));
  setTabIcon(draft.world, draft.buildings);
}
function drawIdentity() {
  if (!draft) return;
  const id = normalizeIdentity(draft.world.identity);
  $('#markChips').replaceChildren(...MARKS.map((m) => el('button', {
    type: 'button', class: 'mark', role: 'radio', 'aria-checked': String(id.mark === m.id), title: m.name, 'aria-label': m.name,
    onclick: () => { setIdentity({ mark: m.id }); drawIdentity(); },
  }, m.emoji || '–')));
  if (document.activeElement !== $('#welcomeInput')) $('#welcomeInput').value = id.welcome;
  $('#welcomeCount').textContent = `${$('#welcomeInput').value.length}/${MAX_WELCOME}`;
  // Arrival: any building that stands on the ground (floating ones move around).
  const standing = draft.buildings.filter((b) => !floats(b.type));
  $('#arrivalSelect').replaceChildren(
    el('option', { value: '', selected: !id.arrival }, 'Anywhere (the whole planet)'),
    ...standing.map((b) => el('option', { value: b.id, selected: id.arrival === b.id }, `${TYPES[b.type].emoji} ${b.name}`)));
  drawIcon();
}
$('#welcomeInput').addEventListener('input', (e) => {
  setIdentity({ welcome: e.target.value }, 'welcome');
  $('#welcomeCount').textContent = `${e.target.value.length}/${MAX_WELCOME}`;
});
$('#arrivalSelect').addEventListener('change', (e) => setIdentity({ arrival: e.target.value }));

// ---- decorations: pick a kind (or the eraser), then tap the planet --------------------------------
let decorTool = DECOR[0].id;
const ERASER = { id: 'erase', name: 'Eraser', emoji: '🧽' };
const decorList = () => draft.world.decor || [];
/** Degrees between two spots on the planet. */
function apart(a, b) {
  const r = Math.PI / 180;
  const c = Math.sin(a.lat * r) * Math.sin(b.lat * r) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lon - b.lon) * r);
  return Math.acos(Math.max(-1, Math.min(1, c))) / r;
}
function decorSay(text, err = false) { flash('#decorMsg', text, err); }
function setDecor(list) {
  draft.world = normalizeWorld({ ...draft.world, decor: list });
  changed({ rebuild: false });
  world?.setDecor(draft.world.decor || []);
  drawDecorPane();
}
function decorTap({ lat, lon, land }) {
  const list = decorList();
  if (decorTool === 'erase') {
    let best = -1, bestD = 4;
    list.forEach((d, i) => { const g = apart(d, { lat, lon }); if (g < bestD) { best = i; bestD = g; } });
    if (best < 0) return decorSay('Nothing to take away there. Tap right on a decoration.', true);
    const gone = DECOR.find((k) => k.id === list[best].k);
    setDecor(list.filter((_, i) => i !== best));
    return decorSay(`Took away the ${gone?.name.toLowerCase() || 'decoration'}.`);
  }
  if (!land) return decorSay('That\'s water. Decorations need land.', true);
  if (list.length >= MAX_DECOR) return decorSay(`That's the most a planet can have (${MAX_DECOR}). Take some away first.`, true);
  const blocker = draft.buildings.find((b) => b.lat !== null && TYPES[b.type]?.r && apart(b, { lat, lon }) < TYPES[b.type].r * 0.6);
  if (blocker) return decorSay(`That's on top of ${blocker.name}. Try a little further away.`, true);
  if (list.some((d) => apart(d, { lat, lon }) < 1.2)) return decorSay('Something is already there. Try a little further away.', true);
  const kind = DECOR.find((k) => k.id === decorTool);
  setDecor([...list, { k: decorTool, lat, lon, r: Math.floor(Math.random() * 24) * 15 }]);
  decorSay(`${kind.emoji} ${kind.name} added.`);
}
function drawDecorPane() {
  if (!draft) return;
  $('#decorTools').replaceChildren(...[...DECOR, ERASER].map((k) => el('button', {
    type: 'button', class: 'decor-tool', role: 'radio', 'aria-checked': String(decorTool === k.id), 'data-kind': k.id,
    onclick: () => { decorTool = k.id; drawDecorPane(); decorSay(k.id === 'erase' ? 'Tap a decoration on the planet to take it away.' : `Tap the planet to add a ${k.name.toLowerCase()}.`); },
  }, el('span', { class: 'em', 'aria-hidden': 'true', text: k.emoji }), k.name)));
  const n = decorList().length;
  $('#decorCount').textContent = `${n} of ${MAX_DECOR} placed`;
  $('#decorClear').disabled = !n;
}
$('#decorClear').addEventListener('click', () => {
  if (!decorList().length || !confirm('Take away every decoration? (You can undo this.)')) return;
  setDecor([]);
  decorSay('All decorations taken away.');
});

// ---- moving a building on the planet: tap a glowing spot, or drag the building onto one --------------
const TURN_STEP = 15;
let movingId = null;
function spotsFor(b) {
  const used = takenPlots(b), here = plotOf(b);
  return PLOTS.map((p) => ({
    id: p.id, lat: p.lat, lon: p.lon, big: Boolean(p.big),
    state: p.id === here?.id ? 'here' : used.has(p.id) || !fits(b.type, p) ? 'no' : 'free',
  }));
}
function startPlacing(b) {
  if (!world) return;
  movingId = b.id;
  world.setPlacing({
    spots: spotsFor(b), moving: b.id,
    onPick: (spotId) => {
      const target = draft.buildings.find((x) => x.id === movingId), plot = PLOTS.find((p) => p.id === spotId);
      stopPlacing();
      if (!target || !plot || plotOf(target)?.id === plot.id) return;
      setPlot(target, plot);
      drawBuildings();
      changed({ rebuild: false });
      rebuild3D(target.id);
      flash('#footMsg', `${target.name} moved to ${plot.name}.`);
    },
  });
  if (b.lat !== null) world.look(b.lat, b.lon);
  $('#placingText').textContent = `Moving ${b.name}: tap a yellow spot, or drag it onto one.`;
  $('#placingBar').hidden = false;
  drawBuildings();
}
function stopPlacing() {
  if (!movingId) return;
  movingId = null;
  world?.setPlacing(null);
  $('#placingBar').hidden = true;
  drawBuildings();
}
$('#placingDone').addEventListener('click', stopPlacing);
addEventListener('keydown', (e) => { if (e.key === 'Escape') stopPlacing(); });
/** A building was tapped on the planet: show its row. */
function selectBuilding(id) {
  if (movingId || $('#editor').hidden) return;
  const row = $$('#blist [data-id]').find((r) => r.dataset.id === id);
  if (!row) return;
  showTab('buildings');
  row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  row.classList.remove('picked'); void row.offsetWidth; row.classList.add('picked');
}

function freePlotFor(type) {
  const used = takenPlots();
  return PLOTS.find((p) => !used.has(p.id) && fits(type, p)) || null;
}
function drawAddOptions() {
  const full = draft.buildings.length >= (info?.limits?.buildings || 24);
  const present = new Set(draft.buildings.map((b) => b.type));
  const options = THINGS.map((t) => {
    const why = full ? 'full' : floats(t.id) ? (present.has(t.id) ? 'have' : '') : (freePlotFor(t.id) ? '' : 'no spot')
      || (t.id === 'plaza' && present.has('plaza') ? 'have' : '');
    return el('option', { value: t.id, disabled: Boolean(why) }, `${t.name}${why === 'have' ? ' (have one)' : why === 'no spot' ? ' (no free spot)' : ''}`);
  });
  const keep = $('#addType').value;
  $('#addType').replaceChildren(...options);
  const first = options.find((o) => o.value === keep && !o.disabled) || options.find((o) => !o.disabled);
  if (first) $('#addType').value = first.value;
  $('#addBtn').disabled = full || !first;
  $('#addNote').textContent = full ? `That's the most a planet can have (${info?.limits?.buildings || 24}).` : '';
}
$('#addBtn').addEventListener('click', () => {
  const type = $('#addType').value;
  const t = TYPES[type];
  if (!t) return;
  const b = { id: newId(type), type, name: t.name, lat: null, lon: null, rotation: 0 };
  if (!floats(type)) {
    const plot = freePlotFor(type);
    if (!plot) return;
    setPlot(b, plot);
  }
  draft.buildings.push(b);
  drawBuildings();
  changed({ rebuild: false });
  rebuild3D(b.id);
  $('#blist').lastElementChild?.querySelector('input')?.focus();
});

// ---- About & links -------------------------------------------------------------------------------
const bindText = (sel, key) => $(sel).addEventListener('input', (e) => { draft[key] = e.target.value; changed({ rebuild: false, key }); });
bindText('#taglineInput', 'tagline');
bindText('#aboutInput', 'about');
bindText('#twitchInput', 'twitch');
bindText('#discordInput', 'discord');
$$('[data-social]').forEach((i) => i.addEventListener('input', () => { draft.socials = { ...draft.socials, [i.dataset.social]: i.value }; changed({ rebuild: false, key: `social:${i.dataset.social}` }); }));

// ---- Galaxy & interests (help people find this planet) --------------------------------------------------
function drawFindMe() {
  const gals = info.galaxies || [];
  const mine = gals.find((g) => g.slug === draft.galaxy);
  // Official galaxies are the team's to give: they only show here when this planet is already in one.
  const choices = gals.filter((g) => !g.official || g.slug === draft.galaxy);
  $('#galaxySelect').replaceChildren(el('option', { value: '' }, '— None yet —'),
    ...choices.map((g) => el('option', { value: g.slug, selected: g.slug === draft.galaxy }, `${g.name}${g.official ? ' (given by the Brynn.World team)' : ''}`)));
  $('#galaxySelect').value = mine ? mine.slug : '';
  $('#galaxyNote').textContent = mine?.description || 'Pick the galaxy that fits your planet best.';
  const max = info.limits?.interests || 5;
  const picked = new Set(draft.interests || []);
  $('#interestCount').textContent = `(${picked.size} of ${max})`;
  $('#interestChips').replaceChildren(...(info.interests || []).map((it) => el('button', {
    type: 'button', 'aria-pressed': String(picked.has(it.id)), disabled: !picked.has(it.id) && picked.size >= max,
    onclick: () => {
      draft.interests = picked.has(it.id) ? draft.interests.filter((x) => x !== it.id) : [...draft.interests, it.id];
      drawFindMe(); changed({ rebuild: false });
    },
  }, it.name)));
}
$('#galaxySelect').addEventListener('change', (e) => { draft.galaxy = e.target.value; drawFindMe(); changed({ rebuild: false }); });

// ---- Shop ---------------------------------------------------------------------------------------------
$('#storeInput').addEventListener('input', (e) => { draft.merch = { ...draft.merch, storeUrl: e.target.value }; changed({ rebuild: false, key: 'store' }); });
function drawShop() {
  const hasShop = draft.buildings.some((b) => b.type === 'merch');
  $('#shopNote').textContent = hasShop ? 'These show in your Merch Shop building.'
    : 'Add a Merch Shop on the Buildings tab so visitors can find these.';
  $('#storeInput').value = draft.merch.storeUrl || '';
  $('#ilist').replaceChildren(...draft.merch.items.map((it, i) => {
    const field = (key, label, attrs = {}) => {
      const input = el('input', { value: it[key] || '', placeholder: label, 'aria-label': label, autocomplete: 'off', ...attrs });
      input.addEventListener('input', () => { it[key] = input.value; changed({ rebuild: false, key: `item:${i}:${key}` }); });
      return input;
    };
    return el('li', { class: 'irow' },
      el('div', { class: 'igrid' },
        field('name', 'Item name', { maxlength: 80 }), field('price', 'Price', { maxlength: 20 }),
        field('url', 'Link (https://…)', { maxlength: 300, inputmode: 'url' }), field('image', 'Picture link (https://…)', { maxlength: 300, inputmode: 'url' })),
      el('button', { type: 'button', class: 'icon-btn danger', 'aria-label': 'Remove item', onclick: () => {
        draft.merch.items.splice(i, 1); drawShop(); changed({ rebuild: false });
      } }, icon('close')));
  }));
  $('#addItemBtn').disabled = draft.merch.items.length >= 24;
}
$('#addItemBtn').addEventListener('click', () => {
  draft.merch.items.push({ name: '', price: '', url: '', image: '' });
  drawShop();
  $('#ilist').lastElementChild?.querySelector('input')?.focus();
});

// ---- Settings: visibility + team ---------------------------------------------------------------------
function drawSettings() {
  const link = $('#planetLink');
  link.href = `/p/${slug}`; link.textContent = `${location.host}/p/${slug}`;
  // How many came (never who): anonymous totals, refreshed every few minutes.
  const v = info.planet.visits7d || 0;
  $('#visitsNote').textContent = info.planet.publishedAt ? `👀 ${v} ${v === 1 ? 'visit' : 'visits'} in the last 7 days (just a count: nobody's name or details are kept).` : '';
  $$('#visBox input').forEach((r) => { r.checked = r.value === info.planet.visibility; r.disabled = !isOwner(); });
  $('#visNote').textContent = isOwner() ? 'This changes straight away (no need to publish).' : 'Only the owner can change this.';
  $('#teamForm').hidden = !isOwner();
  loadTeam();
  loadVersions();
}

// ---- history & layouts (Settings tab) ---------------------------------------------------------------------
const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
async function loadVersions() {
  try { drawVersions(await api('GET', `/api/studio/${slug}/versions`)); } catch (e) { flash('#versionMsg', e.message, true); }
}
function versionRow(v) {
  const title = v.kind === 'named' ? v.name : when(v.createdAt);
  const sub = [v.kind === 'named' ? timeAgo(v.createdAt) : '', `${v.buildings} building${v.buildings === 1 ? '' : 's'}`, STYLES.find((st) => st.id === v.style)?.name || '', v.by ? `by @${v.by}` : '']
    .filter(Boolean).join(' · ');
  return el('li', { class: 'vrow' },
    el('div', { class: 'vmain' }, el('b', { text: title }), el('small', { text: sub })),
    el('button', { type: 'button', class: 'btn btn-ghost small', 'aria-label': `Load ${title}`, onclick: () => restoreVersion(v, title) }, 'Load'),
    v.kind === 'named' && el('button', { type: 'button', class: 'icon-btn danger', title: 'Remove', 'aria-label': `Remove ${title}`, onclick: () => removeLayout(v) }, icon('close')));
}
function drawVersions(r) {
  $('#namedCount').textContent = `(${r.named.length} of ${r.maxNamed})`;
  $('#namedList').replaceChildren(...(r.named.length ? r.named.map(versionRow) : [el('li', { class: 'vempty', text: 'None yet.' })]));
  $('#publishedList').replaceChildren(...(r.published.length ? r.published.map(versionRow)
    : [el('li', { class: 'vempty', text: 'Your next publish will be kept here.' })]));
  $('#layoutForm button').disabled = r.named.length >= r.maxNamed;
}
async function restoreVersion(v, title) {
  if (!confirm(`Load "${title}" into your draft?\n\nVisitors won't see it until you publish, and you can undo it.`)) return;
  await save();
  try {
    const r = await api('POST', `/api/studio/${slug}/versions/${v.id}/restore`);
    load(r.draft, true, { keepHistory: true });
    flash('#versionMsg', r.note || 'Loaded into your draft. Publish when you\'re happy with it.');
  } catch (e) { flash('#versionMsg', e.message, true); }
}
async function removeLayout(v) {
  if (!confirm(`Remove the layout "${v.name}"?`)) return;
  try { drawVersions(await api('DELETE', `/api/studio/${slug}/versions/${v.id}`)); flash('#versionMsg', 'Layout removed.'); } catch (e) { flash('#versionMsg', e.message, true); }
}
$('#layoutForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#layoutName').value.trim();
  if (!name) return $('#layoutName').focus();
  await save();
  try {
    drawVersions(await api('POST', `/api/studio/${slug}/versions`, { name }));
    $('#layoutName').value = '';
    flash('#versionMsg', `Saved "${name}".`);
  } catch (err) { flash('#versionMsg', err.message, true); }
});
$$('#visBox input').forEach((r) => r.addEventListener('change', async () => {
  try {
    const res = await api('PUT', `/api/studio/${slug}/visibility`, { visibility: r.value });
    info.planet.visibility = res.visibility;
    flash('#teamMsg', res.visibility === 'public' ? 'Your planet is public.' : 'Your planet is hidden from visitors.');
  } catch (e) { flash('#teamMsg', e.message, true); drawSettings(); }
}));
async function loadTeam() {
  try { drawTeam((await api('GET', `/api/studio/${slug}`)).team); } catch (e) { flash('#teamMsg', e.message, true); }
}
function drawTeam(team) {
  const me = info.me?.username?.toLowerCase();
  $('#team').replaceChildren(...team.map((m) => {
    const self = m.username.toLowerCase() === me;
    const canRemove = m.role !== 'owner' && (isOwner() || self);
    return el('li', {},
      el('span', { class: 'tav', text: avatarEmoji(m.avatar) }),
      el('span', { class: 'tname' }, el('b', { text: m.displayName }), el('small', { text: ` @${m.username}` })),
      el('span', { class: `role ${m.role}`, text: m.role }),
      canRemove && el('button', { type: 'button', class: 'icon-btn danger', 'aria-label': self ? 'Leave this planet' : `Remove ${m.username}`, title: self ? 'Leave' : 'Remove', onclick: async () => {
        if (!confirm(self ? 'Leave this planet\'s team?' : `Remove @${m.username} from the team?`)) return;
        try {
          const r = await api('DELETE', `/api/studio/${slug}/members/${encodeURIComponent(m.username)}`);
          if (self) { location.href = '/account#planets'; return; }
          drawTeam(r.team);
        } catch (e) { flash('#teamMsg', e.message, true); }
      } }, icon('close')));
  }));
}
$('#teamForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = $('#teamName').value.trim().replace(/^@/, '');
  if (!username) return;
  try {
    drawTeam((await api('POST', `/api/studio/${slug}/members`, { username, role: 'editor' })).team);
    $('#teamName').value = '';
    flash('#teamMsg', `@${username} can now edit this planet.`);
  } catch (err) { flash('#teamMsg', err.message, true); }
});

// ---- publish / undo ----------------------------------------------------------------------------------------
$('#publishBtn').addEventListener('click', async () => {
  await save();
  if ($('#saveChip').classList.contains('error')) return;
  $('#publishBtn').disabled = true;
  try {
    const r = await api('POST', `/api/studio/${slug}/publish`);
    load(r.draft, false, { keepHistory: true });
    flash('#footMsg', 'Published! Visitors see your changes now.');
    if (!$('[data-pane=settings]').hidden) loadVersions();
  } catch (e) { problem(e.message); chip('draft'); }
});
$('#discardBtn').addEventListener('click', async () => {
  if (!confirm('Go back to your published planet? (You can still undo this.)')) return;
  stopPlacing();
  clearTimeout(saveTimer); dirty = false;
  if (saving) await saving;
  try {
    const r = await api('POST', `/api/studio/${slug}/discard`);
    load(r.draft, false, { keepHistory: true });
    flash('#footMsg', 'Back to your published planet.');
  } catch (e) { problem(e.message); }
});

// ---- loading -------------------------------------------------------------------------------------------------------
function load(d, changes, { keepHistory = false } = {}) {
  stopPlacing();
  draft = structuredClone(d);
  draft.socials = { ...Object.fromEntries(SOCIALS.map((k) => [k, ''])), ...draft.socials };
  draft.merch = { storeUrl: draft.merch?.storeUrl || '', items: Array.isArray(draft.merch?.items) ? draft.merch.items : [] };
  draft.interests = Array.isArray(draft.interests) ? draft.interests : [];
  draft.galaxy = draft.galaxy || '';
  hasChanges = changes;
  fillForm();
  problem('');
  chip(hasChanges ? 'draft' : 'live');
  rebuild3D();
  if (keepHistory) remember(null); else resetHistory();
}
/** Put the draft into every box on every tab. */
function fillForm() {
  drawDecorPane();
  drawIdentity();
  $('#nameInput').value = draft.name;
  $('#taglineInput').value = draft.tagline;
  $('#aboutInput').value = draft.about;
  $('#twitchInput').value = draft.twitch;
  $('#discordInput').value = draft.discord;
  $$('[data-social]').forEach((i) => { i.value = draft.socials[i.dataset.social] || ''; });
  syncControls($('#studio'), draft.world);
  drawBuildings();
  drawShop();
  drawFindMe();
  refreshTitle();
}

function gate(kind, text) {
  $('#editor').hidden = true;
  $('#gate').hidden = false;
  $('#saveChip').hidden = true;
  const set = (emoji, title, body, href, label) => {
    $('#gateEmoji').replaceChildren(icon(emoji)); $('#gateTitle').textContent = title; $('#gateText').textContent = body;
    $('#gateLink').href = href; $('#gateLink').textContent = label;
  };
  if (kind === 'signin') set('lock', 'Please sign in', 'Sign in to edit your planet.', `/account?next=${encodeURIComponent(location.pathname)}`, 'Sign in');
  else if (kind === 'missing') set('planet', 'This planet isn\'t yours', 'There\'s no planet here, or you\'re not on its team.', '/account#planets', 'My planets');
  else if (kind === 'lost') set('lock', 'Signed out', 'You were signed out, or you\'re no longer on this planet\'s team.', `/account?next=${encodeURIComponent(location.pathname)}`, 'Sign in again');
  else set('brush', 'Studio unavailable', text || 'Try again in a minute.', '/account#planets', 'My planets');
}

async function start() {
  if (!slug) return gate('missing');
  try {
    info = await api('GET', `/api/studio/${slug}/draft`);
    const team = await api('GET', `/api/studio/${slug}`).catch(() => null);
    info.me = team?.me || null;
  } catch (e) {
    if (e.status === 401) return gate('signin');
    if (e.status === 404) return gate('missing');
    return gate('error', e.message);
  }
  $('#gate').hidden = true;
  $('#editor').hidden = false;
  $('#historyBtns').hidden = false;
  $('#previewBtn').href = `/p/${slug}?preview=1`;
  if (info.draft.invalid) problem('Something in your draft needs fixing before you can publish. Check each tab.');
  load(info.draft, info.hasChanges);
}

// ---- go ---------------------------------------------------------------------------------------------------------------
if (webglAvailable()) {
  try {
    document.body.classList.add('webgl');
    world = createWorld($('#world'), { mode: 'visit', onSelect: selectBuilding, onReady: () => $('#loading').classList.add('done') });
    const shift = () => world.setShift(wide() ? 210 : 0, wide() ? 0 : innerHeight * 0.2);
    shift();
    addEventListener('resize', shift);
  } catch (e) {
    console.error('The 3D planet could not start', e);
    world = null;
    $('#world').replaceChildren();
  }
}
if (!world) { $('#loading').classList.add('done'); $('#hint').textContent = 'Your browser can\'t show 3D planets, but you can still edit yours.'; }
start();
