// /studio/<planet>: the Planet Studio. Owners and editors change their planet here.
// Every change is saved as a private draft (visitors don't see it) until someone presses Publish.
// The server checks everything again; this page only helps people get it right first time.
import '../shared/polyfills.js';
import { createWorld, webglAvailable } from '../world/engine.js';
import { THINGS, TYPES, PLOTS, plotAt, floats, needsBigPlot, normalizeWorld } from '../world/catalog.js';
import { renderControls, syncControls } from '../build/controls.js';
import { avatarEmoji } from '../shared/avatars.js';
import { $, $$, el } from '../shared/dom.js';
import { icon, TYPE_ICON } from '../shared/icons.js';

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
  const text = { saving: 'Saving…', draft: '● Not published yet', live: '✓ Published', error: '⚠ Not saved' }[state];
  c.textContent = text; c.className = `chip ${state}`;
  $('#publishBtn').disabled = state === 'live' || state === 'saving';
  $('#discardBtn').disabled = state === 'live';
}

// ---- saving the draft --------------------------------------------------------------------
let saveTimer = null, saving = null, dirty = false;
function changed({ rebuild = true } = {}) {
  dirty = true;
  chip('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 700);
  if (rebuild) rebuild3D();
  refreshTitle();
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
$('#rerollBtn').addEventListener('click', () => { draft.world = { ...draft.world, seed: randomSeed() }; changed(); });
$('#nameInput').addEventListener('input', (e) => { draft.name = e.target.value; draft.world = { ...draft.world, name: e.target.value.trim().slice(0, 24) }; changed({ rebuild: false }); });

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

function drawBuildings() {
  const taken = (b) => takenPlots(b);
  $('#blist').replaceChildren(...draft.buildings.map((b) => {
    const type = TYPES[b.type];
    const name = el('input', { value: b.name, maxlength: 40, 'aria-label': `${type.name} name` });
    name.addEventListener('input', () => { b.name = name.value; changed({ rebuild: false }); });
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
    return el('li', { class: 'brow' },
      el('span', { class: 'bemoji', title: type.name }, icon(TYPE_ICON[type.id] || 'star')),
      el('div', { class: 'bmain' }, name, where),
      el('div', { class: 'bbtns' },
        !floats(b.type) && el('button', { type: 'button', class: 'icon-btn', title: 'Turn left', 'aria-label': `Turn ${b.name} left`, onclick: turn(-45) }, '↺'),
        !floats(b.type) && el('button', { type: 'button', class: 'icon-btn', title: 'Turn right', 'aria-label': `Turn ${b.name} right`, onclick: turn(45) }, '↻'),
        el('button', { type: 'button', class: 'icon-btn danger', title: 'Take away', 'aria-label': `Take away ${b.name}`, onclick: () => {
          draft.buildings = draft.buildings.filter((x) => x !== b); drawBuildings(); changed();
        } }, icon('close'))));
  }));
  drawAddOptions();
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
const bindText = (sel, key) => $(sel).addEventListener('input', (e) => { draft[key] = e.target.value; changed({ rebuild: false }); });
bindText('#taglineInput', 'tagline');
bindText('#aboutInput', 'about');
bindText('#twitchInput', 'twitch');
bindText('#discordInput', 'discord');
$$('[data-social]').forEach((i) => i.addEventListener('input', () => { draft.socials = { ...draft.socials, [i.dataset.social]: i.value }; changed({ rebuild: false }); }));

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
$('#storeInput').addEventListener('input', (e) => { draft.merch = { ...draft.merch, storeUrl: e.target.value }; changed({ rebuild: false }); });
function drawShop() {
  const hasShop = draft.buildings.some((b) => b.type === 'merch');
  $('#shopNote').textContent = hasShop ? 'These show in your Merch Shop building.'
    : 'Add a Merch Shop on the Buildings tab so visitors can find these.';
  $('#storeInput').value = draft.merch.storeUrl || '';
  $('#ilist').replaceChildren(...draft.merch.items.map((it, i) => {
    const field = (key, label, attrs = {}) => {
      const input = el('input', { value: it[key] || '', placeholder: label, 'aria-label': label, autocomplete: 'off', ...attrs });
      input.addEventListener('input', () => { it[key] = input.value; changed({ rebuild: false }); });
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
  $$('#visBox input').forEach((r) => { r.checked = r.value === info.planet.visibility; r.disabled = !isOwner(); });
  $('#visNote').textContent = isOwner() ? 'This changes straight away (no need to publish).' : 'Only the owner can change this.';
  $('#teamForm').hidden = !isOwner();
  loadTeam();
}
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
    load(r.draft, false);
    flash('#footMsg', 'Published! Visitors see your changes now.');
  } catch (e) { problem(e.message); chip('draft'); }
});
$('#discardBtn').addEventListener('click', async () => {
  if (!confirm('Undo every change since you last published?')) return;
  clearTimeout(saveTimer); dirty = false;
  if (saving) await saving;
  try {
    const r = await api('POST', `/api/studio/${slug}/discard`);
    load(r.draft, false);
    flash('#footMsg', 'Back to your published planet.');
  } catch (e) { problem(e.message); }
});

// ---- loading -------------------------------------------------------------------------------------------------------
function load(d, changes) {
  draft = structuredClone(d);
  draft.socials = { ...Object.fromEntries(SOCIALS.map((k) => [k, ''])), ...draft.socials };
  draft.merch = { storeUrl: draft.merch?.storeUrl || '', items: Array.isArray(draft.merch?.items) ? draft.merch.items : [] };
  draft.interests = Array.isArray(draft.interests) ? draft.interests : [];
  draft.galaxy = draft.galaxy || '';
  hasChanges = changes;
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
  problem('');
  chip(hasChanges ? 'draft' : 'live');
  rebuild3D();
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
  $('#previewBtn').href = `/p/${slug}?preview=1`;
  if (info.draft.invalid) problem('Something in your draft needs fixing before you can publish. Check each tab.');
  load(info.draft, info.hasChanges);
}

// ---- go ---------------------------------------------------------------------------------------------------------------
if (webglAvailable()) {
  try {
    document.body.classList.add('webgl');
    world = createWorld($('#world'), { mode: 'visit', onReady: () => $('#loading').classList.add('done') });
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
