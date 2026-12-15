// The admin page: sign in, tabs, the overview, saving, connection tests and merch products.
import { $, $$, el } from '../shared/dom.js';
import { STYLES, TERRAIN, THINGS, DEFAULT_WORLD } from '../world/catalog.js';
import { avatarEmoji } from '../shared/avatars.js';
import { icon } from '../shared/icons.js';

const form = $('#settingsForm');
let dirty = false;
let current = null; // last settings from the server (secrets masked)
let access = null;  // who's signed in here: { role: 'owner' | 'editor', via: 'password' | 'account', user }
const isOwner = () => access?.role === 'owner';

// ---- helpers -------------------------------------------------------------------
function show(node, text, kind = '') { node.textContent = text; node.className = `result ${kind}`; }

async function api(method, url, body) {
  const res = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/admin/login' && url !== '/api/admin/whoami') { showLogin(); throw new Error('Please sign in again.'); }
  if (!res.ok) throw new Error(data.error || `Something went wrong (${res.status})`);
  return data;
}

const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function setPath(obj, path, val) {
  const keys = path.split('.'), last = keys.pop();
  keys.reduce((o, k) => (o[k] ??= {}), obj)[last] = val;
}

function setDirty(v) {
  dirty = v;
  $('#saveBtn').disabled = !v;
  if (v) show($('#saveMsg'), 'You have unsaved changes');
}

// ---- tabs (remembered in the address, e.g. /admin/#twitch) -----------------------
function openTab(name) {
  if (!$(`.page[data-page="${name}"]`) || (!isOwner() && $(`[data-tab="${name}"][data-owner-only]`))) name = 'overview';
  $$('.page').forEach((p) => p.classList.toggle('active', p.dataset.page === name));
  $$('.tabs-nav a').forEach((a) => a.classList.toggle('active', a.dataset.tab === name));
  window.scrollTo({ top: 0 });
}
addEventListener('hashchange', () => openTab(location.hash.slice(1)));

// ---- overview + status dots ------------------------------------------------------
const styleName = (id) => STYLES.find((x) => x.id === id)?.name || id;
const countOn = (w, kind) => THINGS.filter((t) => t.kind === kind && w.things[t.id]).length;

function renderPlanet(w) {
  const terrain = TERRAIN.filter((t) => w.terrain[t.id]).map((t) => `${t.emoji} ${t.name}`);
  const things = THINGS.filter((t) => w.things[t.id]).map((t) => `${t.emoji} ${t.name}`);
  $('#planetSummary').replaceChildren(
    el('p', {}, el('b', { text: 'Style: ' }), styleName(w.style)),
    el('p', {}, el('b', { text: 'Terrain: ' }), terrain.join(' · ') || 'bare rock'),
    el('p', {}, el('b', { text: 'On the planet: ' }), things.join(' · ') || 'nothing yet'),
  );
}

function statusOf(s) {
  const socials = Object.values(s.site.socials).filter(Boolean).length;
  return [
    { tab: 'site', title: 'Site', on: true, state: `${s.site.displayName}.World`, detail: `${socials} social link${socials === 1 ? '' : 's'}` },
    { tab: 'twitch', title: 'Twitch', on: Boolean(s.twitch.channel && s.twitch.clientId && s.twitch.clientSecretSet),
      state: s.twitch.clientSecretSet ? 'Set up' : 'Not set up', detail: s.twitch.channel ? `twitch.tv/${s.twitch.channel}` : 'Needed for the live stream' },
    { tab: 'discord', title: 'Discord', on: Boolean(s.discord.inviteUrl || s.discord.guildId),
      state: s.discord.inviteUrl || s.discord.guildId ? 'Set up' : 'Not set up',
      detail: [s.discord.guildId && 'online list', s.discord.botTokenSet && 'bot'].filter(Boolean).join(' + ') || 'Invite link only' },
    { tab: 'discord', title: '"I\'m live!" posts', on: Boolean(s.discord.liveAnnounce && s.discord.webhookUrlSet),
      state: s.discord.liveAnnounce && s.discord.webhookUrlSet ? 'On' : 'Off', detail: 'Posts in Discord when Brynn goes live' },
    { tab: 'merch', title: 'Merch', on: s.merch.items.length > 0,
      state: s.merch.items.length ? `${s.merch.items.length} product${s.merch.items.length === 1 ? '' : 's'}` : 'No products yet', detail: 'Shown in the Merch Shop' },
    { tab: 'planet', title: 'Planet', on: true, state: `${styleName(s.world.style)} style`,
      detail: `${countOn(s.world, 'building')} buildings · ${countOn(s.world, 'extra')} extras` },
  ];
}

function renderStatus(s) {
  const items = statusOf(s);
  $('#statusGrid').replaceChildren(...items.filter((it) => isOwner() || !$(`[data-tab="${it.tab}"][data-owner-only]`)).map((it) => el('button', { type: 'button', class: 'status-card', onclick: () => { location.hash = it.tab; } },
    el('span', { class: 'title', text: it.title }),
    el('span', { class: `state ${it.on ? 'on' : 'off'}`, text: `${it.on ? '✓' : '○'} ${it.state}` }),
    el('span', { class: 'detail', text: it.detail }))));
  $('[data-dot="twitch"]').classList.toggle('on', items[1].on);
  $('[data-dot="discord"]').classList.toggle('on', items[2].on);
  $('[data-dot="announce"]').classList.toggle('on', items[3].on);
  // Open the how-to guides only while something isn't set up yet.
  $('[data-guide="twitch"]').open = !items[1].on;
  $('[data-guide="discord"]').open = !items[2].on;
  $$('[data-bind="displayName"]').forEach((n) => { n.textContent = s.site.displayName; });
}

// ---- secret fields: never shown, but you can see one is saved and remove it -------
function renderSecret(input, maskedValue) {
  input.value = '';
  delete input.dataset.clear;
  input.placeholder = maskedValue ? 'Saved. Paste a new one to replace it.' : '';
  let note = input.parentElement.querySelector('.secret-saved');
  if (!maskedValue) { note?.remove(); return; }
  if (!note) { note = el('span', { class: 'secret-saved' }); input.after(note); }
  note.replaceChildren(`✓ Saved (${maskedValue})`, el('button', { type: 'button', text: 'Remove', onclick: () => {
    input.dataset.clear = '1';
    note.replaceChildren('Will be removed when you save');
    setDirty(true);
  } }));
}

// ---- merch rows ---------------------------------------------------------------
const MERCH_FIELDS = [['name', 'Product name', 'Cozy Planet Hoodie'], ['price', 'Price', '$45'], ['image', 'Picture link', 'https://…/hoodie.jpg'], ['url', 'Buy link', 'https://…/products/hoodie']];

function merchRow(item = {}) {
  const thumb = el('div', { class: 'thumb' }, icon('bag'));
  const showThumb = (url) => {
    if (!/^https:\/\//.test(url)) { thumb.replaceChildren(icon('bag')); return; }
    thumb.replaceChildren(el('img', { src: url, alt: '', onerror: () => thumb.replaceChildren(icon('flag')) }));
  };
  const row = el('div', { class: 'merch-row' }, thumb,
    ...MERCH_FIELDS.map(([field, label, ph]) => el('label', {}, label,
      el('input', { 'data-field': field, placeholder: ph, value: item[field] || '', onchange: field === 'image' ? (e) => showThumb(e.target.value.trim()) : null }))),
    el('button', { type: 'button', class: 'remove', text: 'Remove', onclick: () => { row.remove(); setDirty(true); } }));
  showThumb(item.image || '');
  return row;
}

$('#addMerch').addEventListener('click', () => {
  const r = merchRow();
  $('#merchItems').append(r);
  r.querySelector('input').focus();
});

// ---- fill & collect --------------------------------------------------------------
function fill(s) {
  current = s;
  for (const input of $$('[name]', form)) {
    const v = getPath(s, input.name);
    if (input.type === 'checkbox') input.checked = Boolean(v);
    else if (input.type === 'password') renderSecret(input, v);
    else input.value = v ?? '';
  }
  $('#merchItems').replaceChildren(...s.merch.items.map(merchRow));
  renderStatus(s);
  renderPlanet(s.world);
  setDirty(false);
}

function collect() {
  const out = {};
  for (const input of $$('[name]', form)) {
    let v = input.type === 'checkbox' ? input.checked : input.value.trim();
    if (input.dataset.clear) v = '__clear__';
    setPath(out, input.name, v);
  }
  out.merch.items = $$('.merch-row').map((row) => Object.fromEntries($$('[data-field]', row).map((i) => [i.dataset.field, i.value.trim()])))
    .filter((it) => it.name);
  return out;
}

async function save() {
  show($('#saveMsg'), 'Saving…');
  $('#saveBtn').disabled = true;
  try {
    fill(await api('PUT', '/api/admin/settings', collect()));
    show($('#saveMsg'), 'Saved ✓ It\'s live on the site now.', 'ok');
    if (isOwner()) renderAccounts();
    return true;
  } catch (err) {
    show($('#saveMsg'), err.message, 'err');
    $('#saveBtn').disabled = false;
    return false;
  }
}

form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
form.addEventListener('input', () => setDirty(true));
addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's' && !form.hidden) { e.preventDefault(); if (dirty) save(); }
});
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

// "Test connection": saves what's on screen first, then asks the server to try it.
$$('[data-test]').forEach((btn) => btn.addEventListener('click', async () => {
  const out = $(`[data-result="${btn.dataset.test}"]`);
  btn.disabled = true;
  show(out, 'Testing…');
  try {
    if (dirty && !(await save())) throw new Error('Fix the problem above, then test again.');
    show(out, `${(await api('POST', `/api/admin/test/${btn.dataset.test}`)).summary}`, 'ok');
  } catch (err) { show(out, `${err.message}`, 'err'); }
  btn.disabled = false;
}));

// ---- sign in / out ---------------------------------------------------------------
async function showLogin() {
  $('#loginPanel').hidden = false;
  form.hidden = true;
  $('#logout').hidden = true;
  $('#who').hidden = true;
  $('#accountSignin').href = `/account?next=${encodeURIComponent(location.pathname)}`;
  // Signed in with an account that isn't on this planet's team: say so, instead of a bare password box.
  try {
    const me = await (await fetch('/api/me')).json();
    const note = $('#notOnTeam');
    if (me.signedIn) {
      note.textContent = `You're signed in as @${me.user.username}, but that account isn't on this planet's team. Ask the owner to add you on the Team tab.`;
      note.hidden = false;
      $('#accountSignin').hidden = true;
    } else if (!me.available) $('#accountSignin').hidden = true;
  } catch { $('#accountSignin').hidden = true; }
}

$('#resetPlanet').addEventListener('click', async () => {
  if (!window.confirm('Put the original planet back on the homepage?')) return;
  try {
    const s = await api('PUT', '/api/admin/settings', { world: DEFAULT_WORLD });
    current.world = s.world;
    renderPlanet(s.world); renderStatus(current);
    show($('#planetMsg'), 'The original planet is back.', 'ok');
  } catch (err) { show($('#planetMsg'), `${err.message}`, 'err'); }
});

// ---- backup & storage -------------------------------------------------------------
const ago = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
// A status card: the icon is picked from the old emoji the callers pass (✅ ⚠️ ❌ ⏳ ○ 🧭 👥).
const SYS_ICON = { '✅': 'check', '⚠️': 'flag', '❌': 'close', '⏳': 'clocktower', '○': 'eye', '🧭': 'globe', '👥': 'users' };
const sysCard = (ok, mark, title, text) => el('div', { class: 'status-card static' },
  el('span', { class: 'title' }, icon(SYS_ICON[mark] || 'star'), ` ${title}`), el('span', { class: `state ${ok ? 'on' : 'off'}`, text }));

async function renderSystem() {
  try {
    const s = await api('GET', '/api/admin/system');
    const { storage: st, database: d } = s;
    $('#systemGrid').replaceChildren(
      sysCard(true, '🧭', 'Environment', s.environment === 'local' ? 'Running on this computer' : `Railway: ${s.environment}`),
      sysCard(st.persistent, st.persistent ? '✅' : '⚠️', 'Settings storage',
        st.persistent ? `Kept safely${st.savedAt ? ` · last saved ${ago(st.savedAt)}` : ''}`
          : 'NOT kept between updates! Download a backup now, then add a volume (see the guide).'),
      sysCard(d.ok, d.ok ? '✅' : d.configured ? '❌' : '⏳', 'Database',
        d.ok ? `Connected · ${d.version}` : d.configured ? `Can't connect: ${d.error}` : 'Not added yet (needed for the next phase)'),
    );
    const c = s.copy;
    if (c) {
      $('#systemGrid').append(sysCard(c.matches, c.matches ? '✅' : c.error ? '❌' : '⏳', 'Brynn.World in the database',
        c.matches ? `Copied and matches the live site${c.lastCopiedAt ? ` · updated ${ago(c.lastCopiedAt)}` : ''}${c.source === 'db' ? ' · the site reads from here' : ''}`
          : c.error ? `Copy failed: ${c.error}` : c.reason || 'Copying…'));
    }
    const dot = $('[data-dot="backup"]');
    if (dot) dot.className = `dot ${st.persistent ? 'on' : 'warn'}`;
  } catch (err) { $('#systemGrid').replaceChildren(el('p', { class: 'result err', text: err.message })); }
}

$('#restoreFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!window.confirm(`Restore the backup from ${data.exportedAt ? new Date(data.exportedAt).toLocaleString() : 'this file'}? This replaces your current settings.`)) return;
    fill(await api('POST', '/api/admin/restore', data));
    renderSystem();
    show($('#backupMsg'), 'Restored! Check the Twitch and Discord tabs in case a key needs pasting again.', 'ok');
  } catch (err) { show($('#backupMsg'), `${err instanceof SyntaxError ? 'That file isn\'t a backup file.' : err.message}`, 'err'); }
});

// ---- accounts -------------------------------------------------------------------------
async function renderAccounts() {
  try {
    const a = await api('GET', '/api/admin/accounts');
    for (const [p, url] of Object.entries(a.callbacks)) $(`[data-callback="${p}"]`).textContent = url;
    const st = a.stats;
    $('#accountsGrid').replaceChildren(
      sysCard(st.available, st.available ? '👥' : '⏳', 'Citizens',
        st.available ? `${st.citizens} account${st.citizens === 1 ? '' : 's'} · ${st.new_this_week} new this week` : 'Needs the database (Backup tab)'),
      sysCard(a.providers.twitch, a.providers.twitch ? '✅' : '○', 'Twitch sign-in',
        a.providers.twitch ? 'Keys saved: add the sign-in address below once' : 'Add the keys on the Twitch tab'),
      sysCard(a.providers.discord, a.providers.discord ? '✅' : '○', 'Discord sign-in',
        a.providers.discord ? 'Keys saved' : 'Optional: add keys below'),
    );
    const dot = $('[data-dot="accounts"]');
    if (dot) dot.className = `dot ${st.available && a.providers.twitch ? 'on' : ''}`;
  } catch (err) { $('#accountsGrid').replaceChildren(el('p', { class: 'result err', text: err.message })); }
}
$$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
  const text = $(`[data-callback="${b.dataset.copy}"]`).textContent;
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied ✓'; } catch { b.textContent = 'Select & copy'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 2000);
}));

async function showApp() {
  access = await api('GET', '/api/admin/whoami');
  applyRole();
  fill(await api('GET', '/api/admin/settings'));
  $('#loginPanel').hidden = true;
  form.hidden = false;
  $('#logout').hidden = false;
  openTab(location.hash.slice(1));
  if (isOwner()) { renderSystem(); renderAccounts(); renderTeam(); }
}

// Editors don't see the owner-only tabs (keys, sign-in settings, team, backups); the server enforces it too.
function applyRole() {
  $$('[data-owner-only]').forEach((a) => { a.hidden = !isOwner(); });
  $('#missionTop').hidden = !isOwner(); // staff page; the server checks again
  const who = $('#who');
  if (access.user) {
    who.textContent = `${avatarEmoji(access.user.avatar)} @${access.user.username} · ${access.role}`;
    who.hidden = false;
  } else who.hidden = true;
}

// ---- team (owner only) -------------------------------------------------------------------
async function renderTeam() {
  try {
    const data = await api('GET', '/api/studio/brynn');
    $('#teamNoDb').hidden = true;
    $('.team-add').hidden = false;
    drawTeam(data.team);
  } catch {
    $('#teamList').replaceChildren();
    $('#teamNoDb').hidden = false;
    $('.team-add').hidden = true;
  }
}
function drawTeam(team) {
  $('#teamList').replaceChildren(...team.map((m) => el('li', { class: 'team-member' },
    el('span', { class: 'team-pic', text: avatarEmoji(m.avatar) }),
    el('span', { class: 'team-name' }, el('b', { text: m.displayName }), el('span', { text: `@${m.username}` })),
    el('span', { class: `role-chip ${m.role}`, text: m.role === 'owner' ? 'Owner' : 'Editor' }),
    m.role === 'owner' ? el('span') : el('button', { type: 'button', class: 'btn btn-ghost small', text: 'Remove', onclick: () => removeMember(m.username) }))));
}
async function removeMember(username) {
  if (!confirm(`Remove @${username} from the team? They won't be able to change the site any more.`)) return;
  try {
    drawTeam((await api('DELETE', `/api/studio/brynn/members/${encodeURIComponent(username)}`)).team);
    show($('#teamMsg'), `Removed @${username}.`, 'ok');
  } catch (err) { show($('#teamMsg'), `${err.message}`, 'err'); }
}
$('#teamAdd').addEventListener('click', async () => {
  const input = $('#teamUsername');
  const username = input.value.trim().replace(/^@/, '');
  if (!username) return;
  try {
    drawTeam((await api('POST', '/api/studio/brynn/members', { username, role: 'editor' })).team);
    input.value = '';
    show($('#teamMsg'), `@${username} is now an editor.`, 'ok');
  } catch (err) { show($('#teamMsg'), `${err.message}`, 'err'); }
});
$('#teamUsername').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#teamAdd').click(); } });

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/admin/login', { password: e.target.password.value });
    e.target.reset();
    await showApp();
  } catch (err) { show($('#loginMsg'), err.message, 'err'); }
});

$('#logout').addEventListener('click', async () => {
  if (dirty && !confirm('You have unsaved changes. Sign out anyway?')) return;
  await api('POST', '/api/admin/logout');
  if (access?.via === 'account') await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
  access = null;
  setDirty(false);
  showLogin();
});

showApp().catch(showLogin);
