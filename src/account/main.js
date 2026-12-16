// /account: sign in (Twitch first, then Discord, then email), finish a new account, or edit your profile.
import '../shared/polyfills.js';
import { $, $$, el } from '../shared/dom.js';
import { AVATARS, avatarEmoji } from '../shared/avatars.js';
import { planetIcon } from '../world/icon.js';

const params = new URLSearchParams(location.search);
const next = /^\/(?![/\\])/.test(params.get('next') || '') ? params.get('next') : '';
const PROVIDER_NAMES = { twitch: 'Twitch', discord: 'Discord' };

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: res.status, data });
  return data;
}

function showOnly(id) {
  $('#loadingText').hidden = true;
  for (const v of $$('main > section')) v.hidden = v.id !== id;
}
function problem(text) {
  const p = $('#problem');
  p.textContent = text || '';
  p.hidden = !text;
}
const say = (form, text, ok = false) => { const m = $('[data-msg]', form); if (m) { m.textContent = text; m.className = `msg ${ok ? 'ok' : 'err'}`; } };
const goNext = (url) => { location.href = url || next || '/'; };

// ---- the picture picker ------------------------------------------------------------
function avatarPicker(box, selected) {
  box.replaceChildren(...Object.entries(AVATARS).map(([key, emoji]) => el('button', {
    type: 'button', class: `avatar-opt${key === selected ? ' on' : ''}`, 'data-key': key, 'aria-label': key, 'aria-pressed': String(key === selected), text: emoji,
    onclick: (e) => {
      $$('.avatar-opt', box).forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); });
    },
  })));
}
const pickedAvatar = (form) => $('.avatar-opt.on', form)?.dataset.key || 'star';
const randomAvatar = () => { const k = Object.keys(AVATARS); return k[Math.floor(Math.random() * k.length)]; };

// ---- signed out ------------------------------------------------------------------------
let emailMode = 'login';
function setEmailMode(mode) {
  emailMode = mode;
  const form = $('#emailForm');
  $$('.tab', $('#emailBox')).forEach((t) => t.classList.toggle('active', t.dataset.mode === mode));
  $('.signup-only', form).hidden = mode !== 'signup';
  form.password.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  $('#emailSubmit').textContent = mode === 'signup' ? 'Create my account' : 'Sign in';
}

function showSignin(me) {
  showOnly('viewSignin');
  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  $('#goTwitch').href = `/auth/twitch${q}`;
  $('#goDiscord').href = `/auth/discord${q}`;
  $('#goTwitch').hidden = !me.providers.twitch;
  $('#goDiscord').hidden = !me.providers.discord;
  $('#providersOff').hidden = me.providers.twitch || me.providers.discord;
  if (!me.providers.twitch && !me.providers.discord) $('#emailBox').open = true;
  $('#closedNote').hidden = me.signupsOpen;
  $$('.tab[data-mode="signup"]').forEach((t) => { t.hidden = !me.signupsOpen; });
  avatarPicker($('[data-avatars]', $('#emailForm')), randomAvatar());
}

$$('#emailBox .tab').forEach((t) => t.addEventListener('click', () => setEmailMode(t.dataset.mode)));
$('#emailForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  problem('');
  const body = { email: f.email.value.trim(), password: f.password.value };
  if (emailMode === 'signup') {
    if (!f.ageConfirmed.checked) return problem('You need to be 13 or older to make an account.');
    Object.assign(body, { username: f.username.value.trim(), avatar: pickedAvatar(f), ageConfirmed: true });
  }
  const btn = $('#emailSubmit');
  btn.disabled = true;
  try {
    await api('POST', `/api/auth/${emailMode}`, body);
    goNext(next || '/account');
  } catch (err) { problem(err.message); btn.disabled = false; }
});

// ---- finishing a Twitch/Discord account ---------------------------------------------------
function showFinish(pending) {
  showOnly('viewFinish');
  const f = $('#finishForm');
  $('#finishSub').textContent = `You signed in with ${PROVIDER_NAMES[pending.provider] || pending.provider}. Pick your citizen name.`;
  f.username.value = pending.username || '';
  f.displayName.value = pending.displayName || '';
  avatarPicker($('[data-avatars]', f), randomAvatar());
}
$('#finishForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  problem('');
  if (!f.ageConfirmed.checked) return problem('You need to be 13 or older to make an account.');
  const btn = $('button[type=submit]', f);
  btn.disabled = true;
  try {
    const r = await api('POST', '/api/auth/finish', {
      username: f.username.value.trim(), displayName: f.displayName.value.trim(), avatar: pickedAvatar(f), ageConfirmed: true,
    });
    goNext(next || r.next || '/account');
  } catch (err) { problem(err.message); btn.disabled = false; }
});
$('#finishCancel').addEventListener('click', async () => {
  await api('POST', '/api/auth/cancel', {}).catch(() => {});
  location.href = '/account';
});

// ---- signed in ------------------------------------------------------------------------------
function showMe(user, providers) {
  showOnly('viewMe');
  $('#missionLink').hidden = !user.staff;
  $('#meAvatar').textContent = avatarEmoji(user.avatar);
  $('#meName').textContent = user.displayName;
  $('#meUser').textContent = `@${user.username}`;
  const pf = $('#profileForm');
  pf.username.value = user.username;
  pf.displayName.value = user.displayName;
  avatarPicker($('[data-avatars]', pf), user.avatar);

  const has = (p) => user.identities.find((i) => i.provider === p);
  const ways = $('#ways');
  ways.replaceChildren(...['twitch', 'discord'].map((p) => {
    const id = has(p);
    const action = id
      ? el('button', { type: 'button', class: 'link-btn', text: 'Disconnect', onclick: () => disconnect(p) })
      : providers[p] ? el('a', { class: 'link-btn', href: `/auth/${p}?next=/account`, text: 'Connect' }) : el('span', { class: 'fine', text: 'Not available yet' });
    return el('li', { class: `way way-${p}` },
      el('span', { class: 'way-name', text: PROVIDER_NAMES[p] }),
      el('span', { class: 'way-who', text: id ? (id.username ? `Connected as ${id.username}` : 'Connected') : 'Not connected' }),
      action);
  }), el('li', { class: 'way way-email' },
    el('span', { class: 'way-name', text: 'Email' }),
    el('span', { class: 'way-who', text: user.hasPassword ? user.email : 'Not set up' }),
    el('span')));

  const pw = $('#passwordForm');
  pw.email.value = user.email;
  $('.current-only', pw).hidden = !user.hasPassword;
  $('#passwordSummary').textContent = user.hasPassword ? 'Change email or password' : 'Add an email and password';
  const del = $('#deleteForm');
  $('.current-only', del).hidden = !user.hasPassword;
  del.confirm.placeholder = user.username;
  signedInAs.username = user.username;
}
const signedInAs = { username: '' }; // for the delete check

// Planets you own or help run, each with a way into its studio.
async function showPlanets() {
  let list = [];
  try { list = (await api('GET', '/api/studio')).planets; } catch { /* none, or no database */ }
  const ownsPersonal = list.some((p) => p.role === 'owner' && p.kind === 'personal');
  $('#planetsBox').hidden = false;
  $('#planetList').replaceChildren(...[...list.map((p) => el('li', { class: 'way planet-row' },
    p.world && Object.assign(planetIcon(p.world, 80), { className: 'planet-icon' }),
    el('span', { class: 'way-name', text: p.role === 'owner' ? 'Owner' : 'Editor' }),
    el('a', { class: 'planet-name', href: p.slug === 'brynn' ? '/' : `/p/${p.slug}`, text: `${p.name}.World` }),
    p.status === 'suspended' ? el('span', { class: 'hidden-tag', text: 'taken down' })
      : p.visibility === 'private' && el('span', { class: 'hidden-tag', text: 'hidden' }),
    p.status === 'suspended'
      ? el('span', { class: 'hidden-tag', text: 'Contact the team' })
      : el('a', { class: 'btn small', href: `/studio/${p.slug}`, text: 'Open studio' }))),
  ownsPersonal ? null : el('li', { class: 'way planet-row create-row' },
    el('span', { class: 'way-name', text: 'New' }),
    el('span', { class: 'planet-name', text: 'Make your own planet' }),
    el('a', { class: 'btn btn-shop small', href: '/create', text: 'Create' }))].filter(Boolean));
  if (list.length && location.hash === '#planets') $('#planets').scrollIntoView();
  // Deleting the account deletes the planets it owns: say which.
  const owned = list.filter((p) => p.role === 'owner' && p.kind === 'personal').map((p) => `${p.name}.World`);
  $('#deleteWarn').textContent = `This can't be undone. Your profile and ways to sign in are deleted for good${owned.length ? `, and so is ${owned.join(' and ')}` : ''}.`;
}

async function disconnect(provider) {
  if (!confirm(`Disconnect ${PROVIDER_NAMES[provider]}? You won't be able to sign in with it until you connect it again.`)) return;
  problem('');
  try {
    const r = await api('DELETE', `/api/me/identities/${provider}`);
    const me = await api('GET', '/api/me');
    showMe(r.user, me.providers);
  } catch (err) { problem(err.message); }
}

$('#profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  say(f, 'Saving…', true);
  try {
    const r = await api('PUT', '/api/me', { username: f.username.value.trim(), displayName: f.displayName.value.trim(), avatar: pickedAvatar(f) });
    $('#meAvatar').textContent = avatarEmoji(r.user.avatar);
    $('#meName').textContent = r.user.displayName;
    $('#meUser').textContent = `@${r.user.username}`;
    say(f, 'Saved ✓', true);
  } catch (err) { say(f, err.message); }
});

$('#passwordForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  say(f, 'Saving…', true);
  try {
    const r = await api('PUT', '/api/me/password', { email: f.email.value.trim(), password: f.password.value, currentPassword: f.currentPassword.value });
    f.password.value = '';
    f.currentPassword.value = '';
    const me = await api('GET', '/api/me');
    showMe(r.user, me.providers);
    $('#passwordBox').open = true;
    say(f, 'Saved ✓ Other devices were signed out.', true);
  } catch (err) { say(f, err.message); }
});

$('#deleteForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  if (f.confirm.value.trim().replace(/^@/, '').toLowerCase() !== signedInAs.username.toLowerCase()) return say(f, `Type ${signedInAs.username} to confirm.`);
  if (!window.confirm('Last check: delete your account and your planet for good?')) return;
  say(f, 'Deleting…', true);
  try {
    await api('POST', '/api/me/delete', { confirm: f.confirm.value, password: f.password.value });
    document.querySelector('main').replaceChildren(Object.assign(document.createElement('section'), {
      innerHTML: '<h1>Your account is deleted</h1><p class="sub">Thanks for visiting the universe. You can make a new account any time.</p><p><a class="btn btn-ghost" href="/">Back to Brynn.World</a></p>',
    }));
  } catch (err) { say(f, err.message); }
});

$('#signOut').addEventListener('click', async () => {
  await api('POST', '/api/auth/logout', {}).catch(() => {});
  location.href = '/';
});

// ---- start ------------------------------------------------------------------------------------
async function start() {
  if (params.get('problem')) problem(params.get('problem'));
  let me;
  try { me = await api('GET', '/api/me'); } catch (err) {
    if (err.status === 503) return showOnly('viewOff');
    $('#loadingText').textContent = 'Couldn\'t load your account. Check your connection and refresh.';
    return;
  }
  if (me.signedIn) { showMe(me.user, me.providers); return showPlanets(); }
  if (me.pending) return showFinish(me.pending);
  if (params.get('mode') === 'signup' && me.signupsOpen) { $('#emailBox').open = true; setEmailMode('signup'); }
  showSignin(me);
}
start();
