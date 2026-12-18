// /mission-control: the staff page. Reports, planets, citizens, galaxies, reserved names, activity log.
// Every action is checked again on the server (server/mission.js) and logged.
import '../shared/polyfills.js';
import { avatarEmoji } from '../shared/avatars.js';
import { $, $$, el, timeAgo } from '../shared/dom.js';
import { planetPortrait } from '../world/portrait.js';

let reasons = {};
let galaxies = [];   // for the planets' galaxy picker
const STYLES = ['dreamy', 'earth', 'candy', 'frost', 'lava', 'alien', 'woodland', 'tropical', 'gothic', 'celestial', 'cyberpunk'];

async function api(method, url, body) {
  const res = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if ((res.status === 401 || res.status === 403) && url.startsWith('/api/mission')) { showLogin(); throw new Error('Please sign in again.'); }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status });
  return data;
}
const result = (node, text, kind = '') => { node.textContent = text; node.className = `result ${kind}`; };
const when = (iso) => el('time', { datetime: iso, title: new Date(iso).toLocaleString(), text: timeAgo(iso) });
const empty = (text) => el('li', { class: 'mc-empty', text });
const tag = (text, kind = '') => el('span', { class: `tag ${kind}`, text });
const planetLink = (slug, name) => el('a', { href: slug === 'brynn' ? '/' : `/p/${slug}`, target: '_blank', rel: 'noopener', text: name ? `${name}.World` : slug });

// ---- a confirm box with an optional reason -------------------------------------------------
function confirmBox({ title, text, ok = 'Do it', reason = true, planets = false }) {
  const d = $('#confirmDialog'), f = $('#confirmForm');
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  $('#confirmOk').textContent = ok;
  $('#reasonLabel').hidden = !reason;
  $('#alsoPlanetsLabel').hidden = !planets;
  f.reason.value = ''; f.planets.checked = false;
  d.showModal();
  if (reason) f.reason.focus();
  return new Promise((resolve) => {
    d.addEventListener('close', () => resolve(d.returnValue === 'ok' ? { reason: f.reason.value.trim(), planets: f.planets.checked } : null), { once: true });
  });
}

// ---- tabs ----------------------------------------------------------------------------------------------------
const loaders = {};
function openTab(name) {
  if (!$(`.page[data-page="${name}"]`)) name = 'reports';
  $$('.page').forEach((p) => p.classList.toggle('active', p.dataset.page === name));
  $$('.tabs-nav a').forEach((a) => a.classList.toggle('active', a.dataset.tab === name));
  window.scrollTo({ top: 0 });
  loaders[name]?.();
}
addEventListener('hashchange', () => openTab(location.hash.slice(1)));

async function refreshCounts() {
  const o = await api('GET', '/api/mission/overview');
  reasons = o.reasons;
  const n = o.counts.open_reports;
  $('#reportCount').textContent = n; $('#reportCount').hidden = !n;
  return o;
}

// ---- reports ---------------------------------------------------------------------------------------------------
let rstatus = 'open';
$$('[data-rstatus]').forEach((b) => b.addEventListener('click', () => {
  rstatus = b.dataset.rstatus;
  $$('[data-rstatus]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  loaders.reports();
}));
loaders.reports = async () => {
  const { reports } = await api('GET', `/api/mission/reports?status=${rstatus}`);
  $('#reportList').replaceChildren(...(reports.length ? reports.map((r) => el('li', { class: 'mc-item' },
    el('div', { class: 'mc-main' },
      el('div', { class: 'mc-title' }, r.slug ? planetLink(r.slug, r.planet_name) : tag('planet gone'), ' ', tag(reasons[r.reason] || r.reason, 'warn'),
        r.planet_status === 'suspended' && tag('taken down', 'down'), r.open_for_planet > 1 && tag(`${r.open_for_planet} open reports`, 'warn')),
      r.details && el('p', { class: 'mc-quote', text: r.details }),
      el('p', { class: 'mc-meta' }, 'Reported ', when(r.created_at), ` by ${r.reporter ? `@${r.reporter}` : 'a visitor'}`,
        r.status !== 'open' ? ` · ${r.status === 'actioned' ? 'done' : 'dismissed'}${r.resolved_by ? ` by @${r.resolved_by}` : ''}${r.resolution_note ? `: ${r.resolution_note}` : ''}` : '')),
    r.status === 'open' && el('div', { class: 'mc-actions' },
      r.slug && r.slug !== 'brynn' && r.planet_status !== 'suspended' && el('button', { type: 'button', class: 'btn btn-danger small', onclick: () => takeDown(r.slug, r.planet_name) }, 'Take down'),
      el('button', { type: 'button', class: 'btn btn-ghost small', onclick: () => resolveReport(r, 'actioned') }, '✓ Done'),
      el('button', { type: 'button', class: 'btn btn-ghost small', onclick: () => resolveReport(r, 'dismissed') }, 'Dismiss')))) : [empty(rstatus === 'open' ? 'No open reports. 🎉' : 'Nothing here yet.')]));
  refreshCounts();
};
async function resolveReport(r, status) {
  const c = await confirmBox({ title: status === 'actioned' ? 'Mark as done?' : 'Dismiss this report?', text: 'Add a note if you like.', ok: status === 'actioned' ? 'Done' : 'Dismiss' });
  if (!c) return;
  try { await api('POST', `/api/mission/reports/${r.id}`, { status, note: c.reason }); } catch (e) { alert(e.message); }
  loaders.reports();
}

// ---- planets ---------------------------------------------------------------------------------------------------
async function takeDown(slug, name) {
  const c = await confirmBox({ title: `Take down ${name || slug}.World?`, text: 'Visitors will see "no planet here" and its team can\'t edit it. Its open reports are closed. You can put it back later.', ok: 'Take down' });
  if (!c) return;
  try { await api('POST', `/api/mission/planets/${slug}/suspend`, { reason: c.reason }); } catch (e) { alert(e.message); }
  openTab(location.hash.slice(1) || 'reports');
}
async function restorePlanet(slug, name) {
  const c = await confirmBox({ title: `Put ${name || slug}.World back?`, text: 'It goes back to how it was before it was taken down.', ok: 'Put it back', reason: false });
  if (!c) return;
  try { await api('POST', `/api/mission/planets/${slug}/restore`); } catch (e) { alert(e.message); }
  loaders.planets();
}
function galaxyPicker(p) {
  const pick = el('select', { class: 'mc-pick', 'aria-label': `Galaxy for ${p.name}` },
    el('option', { value: '' }, 'No galaxy'),
    ...galaxies.map((g) => el('option', { value: g.slug, selected: g.slug === p.galaxy }, `${g.name}${g.official ? ' ★' : ''}`)));
  pick.value = p.galaxy || '';
  pick.addEventListener('change', async () => {
    try { await api('POST', `/api/mission/planets/${p.slug}/galaxy`, { galaxy: pick.value }); p.galaxy = pick.value; } catch (e) { alert(e.message); pick.value = p.galaxy || ''; }
  });
  return pick;
}
async function setFeatured(p, featured) {
  try { await api('POST', `/api/mission/planets/${p.slug}/feature`, { featured }); } catch (e) { alert(e.message); }
  loaders.planets();
}
loaders.planets = async () => {
  const q = $('#planetSearch input').value.trim();
  const [{ planets }, g] = await Promise.all([api('GET', `/api/mission/planets?q=${encodeURIComponent(q)}`), api('GET', '/api/mission/galaxies')]);
  galaxies = g.galaxies;
  $('#planetList').replaceChildren(...(planets.length ? planets.map((p) => el('li', { class: `mc-item${p.status === 'suspended' ? ' is-down' : ''}` },
    Object.assign(planetPortrait(p.world, { size: 112 }), { className: 'mc-portrait', title: `${p.name}: how it looks` }),
    el('div', { class: 'mc-main' },
      el('div', { class: 'mc-title' }, planetLink(p.slug, p.name), ' ', el('code', { text: `/p/${p.slug}` }),
        p.status === 'suspended' ? tag('taken down', 'down') : p.visibility === 'private' ? tag('hidden by owner') : tag('public', 'ok'),
        p.kind === 'official' && tag('official'), p.featured_at && tag('★ featured', 'star'), p.open_reports > 0 && tag(`${p.open_reports} open reports`, 'warn')),
      el('p', { class: 'mc-meta' }, p.owner ? `@${p.owner} · ` : '', 'made ', when(p.created_at),
        p.status === 'suspended' ? ` · taken down ${timeAgo(p.suspended_at)}${p.suspended_reason ? `: ${p.suspended_reason}` : ''}` : '')),
    el('div', { class: 'mc-actions' },
      galaxyPicker(p),
      el('button', { type: 'button', class: 'btn btn-ghost small', onclick: () => setFeatured(p, !p.featured_at) }, p.featured_at ? '☆ Unfeature' : '★ Feature'),
      p.slug === 'brynn' ? null : p.status === 'suspended'
        ? el('button', { type: 'button', class: 'btn btn-ghost small', onclick: () => restorePlanet(p.slug, p.name) }, '↩ Put back')
        : el('button', { type: 'button', class: 'btn btn-danger small', onclick: () => takeDown(p.slug, p.name) }, 'Take down')))) : [empty('No planets match.')]));
};
$('#planetSearch').addEventListener('submit', (e) => { e.preventDefault(); loaders.planets(); });

// ---- citizens --------------------------------------------------------------------------------------------------
loaders.citizens = async () => {
  const q = $('#userSearch input').value.trim();
  const { users } = await api('GET', `/api/mission/users?q=${encodeURIComponent(q)}`);
  $('#userList').replaceChildren(...(users.length ? users.map((u) => el('li', { class: `mc-item${u.status === 'suspended' ? ' is-down' : ''}` },
    el('span', { class: 'mc-avatar', text: avatarEmoji(u.avatar) }),
    el('div', { class: 'mc-main' },
      el('div', { class: 'mc-title' }, el('b', { text: u.display_name || u.username }), ` @${u.username} `,
        u.staff && tag('staff', 'ok'), u.status === 'suspended' && tag('paused', 'down')),
      el('p', { class: 'mc-meta' }, 'joined ', when(u.created_at), u.last_login_at ? ` · last sign-in ${timeAgo(u.last_login_at)}` : '',
        u.planets ? ` · owns ${u.planets.split(' ').join(', ')}` : '',
        u.status === 'suspended' && u.suspended_reason ? ` · paused: ${u.suspended_reason}` : '')),
    el('div', { class: 'mc-actions' },
      u.staff ? null : u.status === 'suspended'
        ? el('button', { type: 'button', class: 'btn btn-ghost small', onclick: () => restoreUser(u.username) }, '↩ Unpause')
        : el('button', { type: 'button', class: 'btn btn-danger small', onclick: () => pauseUser(u.username, Boolean(u.planets)) }, '⏸ Pause')))) : [empty('Nobody matches.')]));
};
async function pauseUser(username, hasPlanets) {
  const c = await confirmBox({ title: `Pause @${username}?`, text: 'They\'re signed out everywhere and can\'t sign in until you unpause them.', ok: '⏸ Pause', planets: hasPlanets });
  if (!c) return;
  try { await api('POST', `/api/mission/users/${username}/suspend`, { reason: c.reason, planets: c.planets }); } catch (e) { alert(e.message); }
  loaders.citizens();
}
async function restoreUser(username) {
  const c = await confirmBox({ title: `Unpause @${username}?`, text: 'They can sign in again. Planets you took down stay down until you put them back.', ok: 'Unpause', reason: false });
  if (!c) return;
  try { await api('POST', `/api/mission/users/${username}/restore`); } catch (e) { alert(e.message); }
  loaders.citizens();
}
$('#userSearch').addEventListener('submit', (e) => { e.preventDefault(); loaders.citizens(); });

// ---- galaxies ------------------------------------------------------------------------------------------------------
function galaxyForm(form, g, onSave) {
  const input = (name, attrs) => el('input', { name, autocomplete: 'off', ...attrs });
  form.replaceChildren(
    input('emoji', { value: g?.emoji || '✦', maxlength: 16, 'aria-label': 'Emoji' }),
    input('name', { value: g?.name || '', maxlength: 40, placeholder: 'Name', 'aria-label': 'Name', required: true }),
    g ? el('code', { class: 'gf-slug', text: g.slug })
      : input('slug', { class: 'gf-slug', maxlength: 32, placeholder: 'short-name (for links)', 'aria-label': 'Short name', spellcheck: 'false', autocapitalize: 'none', required: true }),
    input('description', { class: 'wide', value: g?.description || '', maxlength: 200, placeholder: 'One line about it', 'aria-label': 'Description' }),
    el('div', { class: 'gf-row' },
      el('label', { class: 'chk' }, 'Colours ', el('select', { name: 'theme' }, ...STYLES.map((s) => el('option', { value: s, selected: s === (g?.theme || 'dreamy') }, s)))),
      el('label', { class: 'chk' }, 'Order ', input('sort', { type: 'number', value: g?.sort ?? galaxies.length, min: -1000, max: 1000 })),
      el('label', { class: 'chk' }, el('input', { type: 'checkbox', name: 'official', checked: Boolean(g?.official) }), '★ Official (staff only)'),
      el('button', { class: 'btn btn-shop small' }, g ? 'Save' : 'Add galaxy')));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = form.elements;
    const body = { emoji: f.emoji.value, name: f.name.value, description: f.description.value, theme: f.theme.value, sort: Number(f.sort.value), official: f.official.checked };
    if (!g) body.slug = f.slug.value;
    try { await api('POST', g ? `/api/mission/galaxies/${g.slug}` : '/api/mission/galaxies', body); onSave(null, body); } catch (err) { onSave(err); }
  };
}
loaders.galaxies = async () => {
  ({ galaxies } = await api('GET', '/api/mission/galaxies'));
  const done = (err, body) => {
    result($('#galaxyMsg'), err ? `${err.message}` : `Saved ${body.emoji} ${body.name}.`, err ? 'err' : 'ok');
    if (!err) loaders.galaxies();
  };
  $('#galaxyList').replaceChildren(...galaxies.map((g) => {
    const form = el('form', { class: 'galaxy-form' });
    galaxyForm(form, g, done);
    return el('li', { class: 'mc-item' }, el('div', { class: 'mc-main' },
      el('div', { class: 'mc-title' }, el('b', { text: `${g.emoji} ${g.name}` }), ' ', g.official && tag('★ official', 'star'), tag(`${g.planets} public planet${g.planets === 1 ? '' : 's'}`)),
      form));
  }));
  galaxyForm($('#galaxyAdd'), null, done);
};

// ---- reserved names ----------------------------------------------------------------------------------------------
loaders.reserved = async () => {
  const { reserved } = await api('GET', '/api/mission/reserved');
  $('#reservedList').replaceChildren(...(reserved.length ? reserved.map((r) => el('li', { class: 'mc-item' },
    el('div', { class: 'mc-main' },
      el('div', { class: 'mc-title' }, el('code', { text: r.name })),
      el('p', { class: 'mc-meta' }, r.note ? `${r.note} · ` : '', 'added ', when(r.created_at), r.added_by ? ` by @${r.added_by}` : '')),
    el('div', { class: 'mc-actions' }, el('button', { type: 'button', class: 'btn btn-ghost small', onclick: async () => {
      if (!confirm(`Let people use "${r.name}" again?`)) return;
      try { await api('DELETE', `/api/mission/reserved/${encodeURIComponent(r.name)}`); } catch (e) { alert(e.message); }
      loaders.reserved();
    } }, 'Remove')))) : [empty('No extra names reserved yet.')]));
};
$('#reserveForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    const r = await api('POST', '/api/mission/reserved', { name: f.name.value, note: f.note.value });
    const used = r.inUse ? ` Note: it's already in use (${[r.inUse.planet && `planet /p/${r.inUse.planet}`, r.inUse.username && `username @${r.inUse.username}`].filter(Boolean).join(', ')}), and that stays.` : '';
    result($('#reserveMsg'), `"${f.name.value.trim().toLowerCase()}" is reserved.${used}`, 'ok');
    f.reset();
    loaders.reserved();
  } catch (err) { result($('#reserveMsg'), `${err.message}`, 'err'); }
});

// ---- activity log --------------------------------------------------------------------------------------------------
const ACTIONS = {
  'planet.create': 'made the planet', 'planet.publish': 'published changes', 'planet.draft_discarded': 'threw away a draft',
  'planet.layout_saved': 'saved a layout', 'planet.layout_removed': 'removed a layout', 'planet.version_restored': 'loaded an old version into the draft',
  'planet.visibility': 'changed who can visit', 'planet.settings_saved': 'saved settings', 'planet.copied_from_settings': 'copied Brynn.World into the database',
  'team.add': 'added to the team', 'team.remove': 'removed from the team',
  'mission.planet_suspend': 'took a planet down', 'mission.planet_restore': '↩ put a planet back',
  'mission.user_suspend': '⏸ paused a citizen', 'mission.user_restore': '↩ unpaused a citizen',
  'mission.report_actioned': 'closed a report (done)', 'mission.report_dismissed': 'dismissed a report',
  'mission.reserve_add': 'reserved a name', 'mission.reserve_remove': 'un-reserved a name',
  'mission.planet_feature': '★ featured a planet', 'mission.planet_unfeature': 'un-featured a planet',
  'mission.planet_galaxy': 'moved a planet to a galaxy', 'mission.galaxy_add': 'added a galaxy', 'mission.galaxy_edit': 'changed a galaxy',
};
function metaText(a) {
  const m = a.meta || {};
  const bits = [];
  if (a.target) bits.push(a.target);
  if (m.username) bits.push(`@${m.username}`);
  if (m.visibility) bits.push(m.visibility);
  if (m.galaxy !== undefined && a.action === 'mission.planet_galaxy') bits.push(m.galaxy ? `→ ${m.galaxy}` : '→ no galaxy');
  if (m.name && a.action.startsWith('mission.galaxy')) bits.push(m.name);
  if (m.reason) bits.push(`"${m.reason}"`);
  if (Array.isArray(m.planets) && m.planets.length) bits.push(`and planets ${m.planets.join(', ')}`);
  return bits.join(' · ');
}
let auditBefore = null;
async function loadAudit(more = false) {
  const f = $('#auditFilter');
  const qs = new URLSearchParams({ planet: f.planet.value.trim(), action: f.action.value, ...(more && auditBefore ? { before: auditBefore } : {}) });
  const { entries, more: next } = await api('GET', `/api/mission/audit?${qs}`);
  auditBefore = next;
  const rows = entries.map((a) => el('li', { class: 'mc-item' },
    el('div', { class: 'mc-main' },
      el('div', { class: 'mc-title' },
        el('b', { text: a.actor ? `@${a.actor}` : a.meta?.via === 'password' ? 'Admin (password)' : 'The site' }), ` ${ACTIONS[a.action] || a.action} `,
        a.planet && planetLink(a.planet)),
      el('p', { class: 'mc-meta' }, when(a.created_at), metaText(a) ? ` · ${metaText(a)}` : ''))));
  if (more) $('#auditList').append(...rows);
  else $('#auditList').replaceChildren(...(rows.length ? rows : [empty('Nothing yet.')]));
  $('#auditMore').hidden = !next;
}
loaders.activity = () => loadAudit();
$('#auditFilter').addEventListener('submit', (e) => { e.preventDefault(); loadAudit(); });
$('#auditMore').addEventListener('click', () => loadAudit(true));

// ---- sign in / out --------------------------------------------------------------------------------------------------
async function showLogin() {
  $('#loginPanel').hidden = false;
  $('#app').hidden = true;
  $('#logout').hidden = true;
  $('#who').hidden = true;
  try {
    const me = await (await fetch('/api/me')).json();
    if (me.signedIn) { $('#notStaff').textContent = `You're signed in as @${me.user.username}, but that account isn't staff.`; $('#notStaff').hidden = false; }
  } catch { /* no accounts: password only */ }
}
let via = null;
async function showApp() {
  let o;
  try { o = await refreshCounts(); } catch (e) {
    if (e.status) { showLogin(); result($('#loginMsg'), e.message, 'err'); }
    return;
  }
  via = o.me.via;
  $('#loginPanel').hidden = true;
  $('#app').hidden = false;
  $('#logout').hidden = false;
  $('#who').textContent = o.me.username ? `@${o.me.username} · staff` : 'admin (password)';
  $('#who').hidden = false;
  openTab(location.hash.slice(1));
}
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/admin/login', { password: e.target.password.value });
    e.target.reset();
    showApp();
  } catch (err) { result($('#loginMsg'), err.message, 'err'); }
});
$('#logout').addEventListener('click', async () => {
  await api('POST', via === 'account' ? '/api/auth/logout' : '/api/admin/logout').catch(() => {});
  location.reload();
});

showApp();
