const $ = (s) => document.querySelector(s);
const form = $('#settingsForm');

function setMsg(node, text, kind = '') { node.textContent = text; node.className = `msg ${kind}`; }

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && url !== '/api/admin/login') showLogin();
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function set(obj, path, val) {
  const keys = path.split('.'); const last = keys.pop();
  keys.reduce((o, k) => (o[k] ??= {}), obj)[last] = val;
}

function fill(s) {
  for (const input of form.querySelectorAll('[name]')) {
    const v = get(s, input.name);
    if (input.type === 'checkbox') input.checked = Boolean(v);
    else if (input.type === 'password') { input.value = ''; input.placeholder = v ? `Saved (${v}). Leave blank to keep.` : input.placeholder; }
    else input.value = v ?? '';
  }
  $('#merchItems').replaceChildren(...(s.merch?.items || []).map(merchRow));
  const tw = s.twitch.channel && s.twitch.clientId && s.twitch.clientSecretSet;
  const dc = s.discord.guildId || s.discord.inviteUrl;
  $('#twitchBadge').textContent = tw ? 'configured' : 'not set up';
  $('#twitchBadge').classList.toggle('on', Boolean(tw));
  $('#discordBadge').textContent = dc ? (s.discord.botTokenSet ? 'configured + bot' : 'configured') : 'not set up';
  $('#discordBadge').classList.toggle('on', Boolean(dc));
}

function collect() {
  const out = {};
  for (const input of form.querySelectorAll('[name]')) {
    set(out, input.name, input.type === 'checkbox' ? input.checked : input.value.trim());
  }
  out.merch.items = [...document.querySelectorAll('.merch-row')].map((row) => Object.fromEntries(
    [...row.querySelectorAll('[data-field]')].map((i) => [i.dataset.field, i.value.trim()]),
  )).filter((it) => it.name);
  return out;
}

// ---- merch product rows ----
function merchRow(item = {}) {
  const row = document.createElement('div');
  row.className = 'merch-row';
  const thumb = document.createElement('div'); thumb.className = 'thumb'; thumb.textContent = '🛍️';
  const showThumb = (url) => {
    thumb.replaceChildren();
    if (/^https:\/\//.test(url)) { const img = document.createElement('img'); img.className = 'thumb'; img.src = url; img.alt = ''; img.onerror = () => { thumb.textContent = '⚠️'; }; thumb.append(img); }
    else thumb.textContent = '🛍️';
  };
  row.append(thumb);
  for (const [field, label, ph] of [['name', 'Product name', 'Cozy Planet Hoodie'], ['price', 'Price', '$45'], ['image', 'Picture link', 'https://…/hoodie.jpg'], ['url', 'Buy link', 'https://…/products/hoodie']]) {
    const l = document.createElement('label'); l.textContent = label;
    const i = document.createElement('input'); i.dataset.field = field; i.placeholder = ph; i.value = item[field] || '';
    if (field === 'image') i.addEventListener('change', () => showThumb(i.value.trim()));
    l.append(i); row.append(l);
  }
  const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'remove'; rm.textContent = 'Remove';
  rm.addEventListener('click', () => row.remove());
  row.append(rm);
  showThumb(item.image || '');
  return row;
}
$('#addMerch').addEventListener('click', () => { const r = merchRow(); $('#merchItems').append(r); r.querySelector('input').focus(); });

function showLogin() { $('#loginPanel').hidden = false; form.hidden = true; $('#logout').hidden = true; }
async function showSettings() {
  const s = await api('GET', '/api/admin/settings');
  fill(s);
  $('#loginPanel').hidden = true; form.hidden = false; $('#logout').hidden = false;
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api('POST', '/api/admin/login', { password: e.target.password.value });
    e.target.reset();
    await showSettings();
  } catch (err) { setMsg($('#loginMsg'), err.message, 'err'); }
});

$('#logout').addEventListener('click', async () => { await api('POST', '/api/admin/logout'); showLogin(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  setMsg($('#saveMsg'), 'Saving…');
  try { fill(await api('PUT', '/api/admin/settings', collect())); setMsg($('#saveMsg'), 'Saved ✓', 'ok'); }
  catch (err) { setMsg($('#saveMsg'), err.message, 'err'); }
});

document.querySelectorAll('[data-test]').forEach((b) => b.addEventListener('click', async () => {
  const which = b.dataset.test;
  const msg = document.querySelector(`[data-msg="${which}"]`);
  setMsg(msg, 'Saving and testing…');
  try {
    fill(await api('PUT', '/api/admin/settings', collect())); // test what's on screen
    const r = await api('POST', `/api/admin/test/${which}`);
    setMsg(msg, r.summary, 'ok');
  } catch (err) { setMsg(msg, err.message, 'err'); }
}));

showSettings().catch(showLogin);
