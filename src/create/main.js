// /create: the Create-your-planet wizard.
// 1 name + address · 2 style · 3 land & buildings · 4 links + publish.
// Anyone can design; signing in is only needed to publish. The design is kept in this browser
// (so it survives going off to sign in and coming back).
import '../shared/polyfills.js';
import { createWorld, webglAvailable } from '../world/engine.js';
import { DEFAULT_WORLD, normalizeWorld } from '../world/catalog.js';
import { renderControls, syncControls } from '../build/controls.js';
import { $, $$ } from '../shared/dom.js';

const STORE = 'brynnworld:create';
const BUILDER_STORE = 'brynnworld:planet';
const randomSeed = () => Math.floor(Math.random() * 999_999);
const wide = () => innerWidth >= 900;
const slugify = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');

function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }

// ---- the design being made ---------------------------------------------------------
const saved = readJSON(STORE);
const fromBuilder = readJSON(BUILDER_STORE);
const draft = {
  world: normalizeWorld(saved?.world || fromBuilder || { ...DEFAULT_WORLD, seed: randomSeed() }),
  slug: saved?.slug || '', slugEdited: Boolean(saved?.slugEdited),
  tagline: saved?.tagline || '', twitch: saved?.twitch || '', discord: saved?.discord || '',
  step: Number(saved?.step) || 1,
};
if (!draft.slug && draft.world.name) draft.slug = slugify(draft.world.name);
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(draft)); } catch { /* private mode */ } };

let world = null;
let me = null; // /api/me
let slugState = { slug: '', ok: false, problem: '' };

// ---- helpers --------------------------------------------------------------------
async function api(method, url, body) {
  const res = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status, data });
  return data;
}
function problem(text) { $('#problem').textContent = text || ''; $('#problem').hidden = !text; }

function showStep(step) {
  problem('');
  $('#wizLoading').hidden = true;
  $$('.step').forEach((s) => { s.hidden = s.dataset.step !== String(step); });
  const n = Number(step);
  $('#stepsBar').classList.toggle('hide', !n);
  $$('#stepsBar li').forEach((li) => {
    const i = Number(li.dataset.go);
    li.classList.toggle('on', i === n);
    li.classList.toggle('done', n && i < n);
  });
  if (n) { draft.step = n; keep(); }
  $('#wizard').scrollTop = 0;
  if (n === 4) showPublisher();
}

function applyWorld(patch, { rebuild = true } = {}) {
  draft.world = normalizeWorld({ ...draft.world, ...patch });
  keep();
  syncControls($('#wizard'), draft.world);
  const title = draft.world.name || 'My Planet';
  $('#planetTitle').textContent = title;
  document.title = `${title}.World · Create your planet`;
  if (rebuild && world) {
    clearTimeout(applyWorld.t);
    applyWorld.t = setTimeout(() => world.build(draft.world), 90);
  }
}

// ---- step 1: name + address ---------------------------------------------------------
function setSlugMsg(text, kind = '') { const m = $('#slugMsg'); m.textContent = text; m.className = `slug-msg ${kind}`; }

let checkTimer, checkSeq = 0;
function checkSlug() {
  const slug = draft.slug;
  slugState = { slug, ok: false, problem: '' };
  clearTimeout(checkTimer);
  if (!slug) return setSlugMsg('');
  setSlugMsg('Checking…');
  checkTimer = setTimeout(async () => {
    const seq = ++checkSeq;
    try {
      const r = await api('GET', `/api/studio/check-slug?slug=${encodeURIComponent(slug)}`);
      if (seq !== checkSeq) return;
      slugState = { slug, ok: r.ok, problem: r.problem || '' };
      setSlugMsg(r.ok ? '✓ This address is free!' : r.problem, r.ok ? 'ok' : 'bad');
    } catch (e) {
      if (seq === checkSeq) setSlugMsg(e.message, 'bad');
    }
  }, 300);
}

$('#nameInput').addEventListener('input', (e) => {
  applyWorld({ name: e.target.value }, { rebuild: false });
  if (!draft.slugEdited) { draft.slug = slugify(e.target.value); $('#slugInput').value = draft.slug; keep(); checkSlug(); }
});
$('#slugInput').addEventListener('input', (e) => {
  const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (v !== e.target.value) e.target.value = v;
  draft.slug = v;
  draft.slugEdited = v !== '';
  keep();
  checkSlug();
});

async function step1Done() {
  if ((draft.world.name || '').trim().length < 2) { problem('Give your planet a name first (at least 2 letters).'); $('#nameInput').focus(); return false; }
  if (!draft.slug) { problem('Pick an address for your planet.'); $('#slugInput').focus(); return false; }
  // Make sure the latest check has finished.
  if (slugState.slug !== draft.slug || (!slugState.ok && !slugState.problem)) {
    try {
      const r = await api('GET', `/api/studio/check-slug?slug=${encodeURIComponent(draft.slug)}`);
      slugState = { slug: draft.slug, ok: r.ok, problem: r.problem || '' };
    } catch (e) { problem(e.message); return false; }
  }
  if (!slugState.ok) { problem(slugState.problem || 'That address can\'t be used.'); $('#slugInput').focus(); return false; }
  return true;
}

// ---- step 4: links + publish --------------------------------------------------------------
for (const [id, key] of [['#taglineInput', 'tagline'], ['#twitchInput', 'twitch'], ['#discordInput', 'discord']]) {
  $(id).addEventListener('input', (e) => { draft[key] = e.target.value; keep(); });
}

function showPublisher() {
  const signedIn = Boolean(me?.signedIn);
  $('#publishBtn').hidden = !signedIn;
  $('#signinBtn').hidden = signedIn;
  $('#signinNote').hidden = signedIn;
  $('#publishWho').textContent = signedIn
    ? `Publishing as @${me.user.username}. Your planet will be at ${location.host}/p/${draft.slug}.`
    : 'Last step: sign in (or make an account) so the planet is yours.';
}

$('#publishBtn').addEventListener('click', async () => {
  const btn = $('#publishBtn');
  btn.disabled = true;
  problem('');
  try {
    const r = await api('POST', '/api/studio', {
      slug: draft.slug, name: draft.world.name, world: draft.world,
      tagline: draft.tagline, twitch: draft.twitch, discord: draft.discord,
    });
    try { localStorage.removeItem(STORE); } catch { /* ignore */ }
    $('#doneUrl').textContent = `${location.host}${r.url}`;
    $('#doneLink').href = r.url;
    showStep('done');
  } catch (e) {
    btn.disabled = false;
    if (e.data?.field === 'slug' || e.data?.field === 'name') {
      showStep(1);
      problem(e.message);
      checkSlug();
    } else problem(e.message);
  }
});

// ---- moving between steps -------------------------------------------------------------------
$$('[data-next]').forEach((b) => b.addEventListener('click', async () => {
  if (draft.step === 1 && !(await step1Done())) return;
  showStep(draft.step + 1);
}));
$$('[data-back]').forEach((b) => b.addEventListener('click', () => showStep(draft.step - 1)));
$$('#stepsBar li').forEach((li) => li.addEventListener('click', () => { if (li.classList.contains('done')) showStep(Number(li.dataset.go)); }));
$('#rerollBtn').addEventListener('click', () => applyWorld({ seed: randomSeed() }));

// ---- start ------------------------------------------------------------------------------------
renderControls({ styles: $('#styles'), terrain: $('#terrainChecks'), buildings: $('#buildingChecks'), extras: $('#extraChecks') },
  () => draft.world, (patch) => applyWorld(patch));
$('#slugPre').textContent = `${location.host}/p/`;
$('#nameInput').value = draft.world.name;
$('#slugInput').value = draft.slug;
$('#taglineInput').value = draft.tagline;
$('#twitchInput').value = draft.twitch;
$('#discordInput').value = draft.discord;
applyWorld({}, { rebuild: false });
start(); // ask the server who's here before building the 3D planet (which takes a moment)

if (webglAvailable()) {
  try {
    document.body.classList.add('webgl');
    world = createWorld($('#world'), { mode: 'visit', onReady: () => $('#loading').classList.add('done') });
    world.build(draft.world);
    const shift = () => world.setShift(wide() ? 190 : 0, wide() ? 0 : innerHeight * 0.2);
    shift();
    addEventListener('resize', shift);
  } catch (e) {
    console.error('The 3D planet could not start', e);
    world = null;
    $('#world').replaceChildren();
  }
}
if (!world) { $('#loading').classList.add('done'); $('#hint').textContent = 'Your browser can\'t show 3D planets, but you can still make one.'; }

async function start() {
  try { me = await api('GET', '/api/me'); } catch (e) {
    if (e.status === 503) return showStep('closed');
    me = null;
  }
  if (me && me.planetsOpen === false) return showStep('closed');
  if (me?.signedIn) {
    const mine = await api('GET', '/api/studio').then((r) => r.planets).catch(() => []);
    const own = mine.find((p) => p.role === 'owner' && p.kind === 'personal');
    if (own) {
      $('#haveText').textContent = `${own.name}.World is yours. Everyone gets one planet for now.`;
      $('#haveLink').href = `/studio/${own.slug}`;
      $('#haveLink').textContent = '🛠️ Edit my planet';
      return showStep('have');
    }
  }
  showStep(Math.min(4, Math.max(1, draft.step)));
  if (draft.slug) checkSlug();
}
