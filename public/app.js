// Brynn.World page logic: loads data from /api/public/* and opens each place's panel.
// The 3D globe (world.js) sends 'world:open' events; this file never touches Three.js.
const $ = (sel) => document.querySelector(sel);
const setText = (sel, v) => { const n = $(sel); if (n) n.textContent = v; };
const fmt = (n) => (n == null ? '—' : Intl.NumberFormat(undefined, { notation: n > 9999 ? 'compact' : 'standard' }).format(n));
const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso)) / 1000;
  for (const [u, n] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (s >= n) return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(-Math.floor(s / n), u);
  }
  return 'just now';
};

// Safe element builder: API text only ever goes in via textContent / attributes.
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
}
const safeUrl = (u) => (/^https:\/\//.test(u || '') ? u : null);
async function getJSON(url) { try { return await (await fetch(url)).json(); } catch { return null; } }

// ---- places → panels ------------------------------------------------------
const PLACE_SECTIONS = {
  theatre: 'live', library: 'vods', townhall: 'community',
  clocktower: 'schedule', cottage: 'about', postoffice: 'links', merch: 'merch',
};
const dialog = $('#placeDialog');
let channel = '';

function openPlace(placeId) {
  const section = PLACE_SECTIONS[placeId];
  if (!section) return;
  dialog.querySelectorAll('section').forEach((s) => s.classList.toggle('active', s.dataset.section === section));
  // Only load the Twitch player while the Theatre is open, so nothing plays in the background.
  if (section === 'live' && channel) {
    $('#player').replaceChildren(el('iframe', {
      src: `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${location.hostname}&autoplay=true&muted=false`,
      allowfullscreen: '', allow: 'autoplay; fullscreen', title: 'Twitch stream',
    }));
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

dialog.addEventListener('close', () => {
  if (channel) $('#player').replaceChildren(el('div', { class: 'player-empty', text: 'The curtain is closed 🎭' }));
  window.dispatchEvent(new CustomEvent('world:closed'));
});
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // click the backdrop
$('#dialogClose').addEventListener('click', () => dialog.close());
window.addEventListener('world:open', (e) => openPlace(e.detail));

// Bottom nav: fly the globe to the place if 3D is running, else open the panel directly.
document.querySelectorAll('.places [data-place]').forEach((b) => b.addEventListener('click', () => {
  if (document.body.classList.contains('webgl')) window.dispatchEvent(new CustomEvent('world:goto', { detail: b.dataset.place }));
  else openPlace(b.dataset.place);
}));

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
  ['vodGrid', 'clipGrid'].forEach((id) => ($('#' + id).hidden = id !== t.dataset.tab));
}));

// ---- data -------------------------------------------------------------------
async function loadSite() {
  const s = await getJSON('/api/public/site');
  if (!s) return;
  document.querySelectorAll('[data-bind]').forEach((n) => { if (s[n.dataset.bind]) n.textContent = s[n.dataset.bind]; });
  document.title = `${s.displayName}.World`;
  channel = s.twitchChannel || '';
  if (channel) {
    $('#ctaTwitch').href = `https://twitch.tv/${encodeURIComponent(channel)}`;
    $('#ctaTwitch').hidden = false;
  }
  if (safeUrl(s.discordInvite)) { $('#dJoin').href = s.discordInvite; $('#dJoin').hidden = false; }

  const labels = { youtube: '▶️ YouTube', tiktok: '🎵 TikTok', instagram: '📸 Instagram', x: '✖️ X / Twitter' };
  const links = [];
  if (channel) links.push(el('a', { href: `https://twitch.tv/${encodeURIComponent(channel)}`, target: '_blank', rel: 'noopener', text: '💜 Twitch' }));
  if (safeUrl(s.discordInvite)) links.push(el('a', { href: s.discordInvite, target: '_blank', rel: 'noopener', text: '💬 Discord' }));
  for (const [k, label] of Object.entries(labels)) {
    if (safeUrl(s.socials?.[k])) links.push(el('a', { href: s.socials[k], target: '_blank', rel: 'noopener', text: label }));
  }
  if (links.length) $('#socials').replaceChildren(...links);

  // Merch Shop
  const merch = s.merch || {};
  if (safeUrl(merch.storeUrl)) { $('#merchStore').href = merch.storeUrl; $('#merchStore').hidden = false; }
  if (merch.items?.length) {
    $('#merchGrid').replaceChildren(...merch.items.map((it) => el('a', { class: 'card merch-card', href: safeUrl(it.url) || safeUrl(merch.storeUrl), target: '_blank', rel: 'noopener' },
      safeUrl(it.image) ? el('img', { src: it.image, alt: it.name, loading: 'lazy' }) : el('div', { class: 'merch-placeholder', text: '🛍️' }),
      el('div', { class: 'meta' }, el('b', { text: it.name }), it.price ? el('span', { class: 'price', text: it.price }) : null))));
  }
}

async function loadTwitch() {
  const t = await getJSON('/api/public/twitch');
  const status = $('#heroStatus');
  if (!t || !t.configured || t.error) return;
  if (t.avatar) { $('#avatar').src = t.avatar; $('#avatar').hidden = false; }
  if (t.followers != null) { setText('#statFollowers', fmt(t.followers)); $('#followersChip').hidden = false; }

  window.dispatchEvent(new CustomEvent('brynn:live', { detail: t.live }));
  $('#navLive').hidden = !t.live;
  status.classList.toggle('is-live', t.live);
  if (t.live) {
    status.textContent = `🔴 LIVE in the Theatre: ${t.stream.title} · ${fmt(t.stream.viewers)} watching`;
    setText('#liveSub', `Live now: ${t.stream.title} · ${t.stream.game}`);
  } else {
    status.textContent = t.schedule[0]
      ? `Next show: ${new Date(t.schedule[0].start).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}`
      : '';
    setText('#liveSub', 'Offline right now. The player shows recent highlights.');
  }

  if (t.schedule.length) {
    $('#scheduleList').replaceChildren(...t.schedule.map((s) => {
      const d = new Date(s.start);
      return el('li', { class: s.canceled ? 'canceled' : '' },
        el('div', { class: 'day' }, d.toLocaleDateString(undefined, { weekday: 'long' }), el('small', { text: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) })),
        el('div', {}, el('b', { text: s.title || 'Stream' }), s.category ? el('div', { class: 'cat', text: s.category }) : null),
        el('div', { text: d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) }));
    }));
  }

  const card = (item, sub) => el('a', { class: 'card', href: safeUrl(item.url), target: '_blank', rel: 'noopener' },
    el('img', { src: safeUrl(item.thumbnail), alt: '', loading: 'lazy' }),
    el('div', { class: 'meta' }, el('b', { text: item.title }), el('span', { text: sub })));
  if (t.vods.length) $('#vodGrid').replaceChildren(...t.vods.map((v) => card(v, `${timeAgo(v.createdAt)} · ${v.duration}`)));
  if (t.clips.length) $('#clipGrid').replaceChildren(...t.clips.map((c) => card(c, `${fmt(c.views)} views · ${timeAgo(c.createdAt)}`)));
}

async function loadDiscord() {
  const d = await getJSON('/api/public/discord');
  if (!d || !d.configured) return;
  if (safeUrl(d.invite)) { $('#dJoin').href = d.invite; $('#dJoin').hidden = false; }
  if (d.error) return;
  if (d.name) setText('#dName', d.name);
  if (safeUrl(d.icon)) { $('#dIcon').src = d.icon; $('#dIcon').hidden = false; }
  setText('#dCounts', [d.members != null && `${fmt(d.members)} members`, d.online != null && `${fmt(d.online)} online now`].filter(Boolean).join(' · ') || 'Come say hi!');
  $('#dOnline').replaceChildren(...d.onlineSample.filter((m) => safeUrl(m.avatar)).map((m) => el('img', { src: m.avatar, alt: m.name, title: m.name, loading: 'lazy' })));
  if (d.events.length) {
    $('#dEvents').replaceChildren(el('div', { class: 'events' },
      el('h3', { text: 'Upcoming town events' }),
      ...d.events.map((e) => el('div', {}, el('small', { text: new Date(e.start).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }), el('div', { text: e.name })))));
  }
}

loadSite().then(() => Promise.all([loadTwitch(), loadDiscord()]));
setInterval(loadTwitch, 120_000);
