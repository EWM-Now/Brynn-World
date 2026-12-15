// The pop-up panels each building opens, and the data that fills them.
// The 3D world sends 'world:open' events; this file never touches Three.js.
import { $, $$, el, safeUrl, fmt, timeAgo, getJSON } from '../shared/dom.js';

const PLACE_SECTIONS = {
  theatre: 'live', library: 'vods', townhall: 'community', clocktower: 'schedule',
  cottage: 'about', postoffice: 'links', merch: 'merch',
};
const SOCIALS = { youtube: '▶️ YouTube', tiktok: '🎵 TikTok', instagram: '📸 Instagram', x: '✖️ X / Twitter' };
const dateTime = (iso, opts) => new Date(iso).toLocaleString(undefined, opts);

const dialog = $('#placeDialog');
// Which planet this page shows: /p/<name> in the address, or (on the homepage) the one this domain belongs to.
export const planetSlug = location.pathname.match(/^\/p\/([a-z0-9-]+)\/?$/i)?.[1]?.toLowerCase() || null;
const api = (what) => (planetSlug ? `/api/planets/${planetSlug}${what ? `/${what}` : ''}` : `/api/public/${what || 'site'}`);
let channel = '';

// ---- opening & closing panels ------------------------------------------------
function playerFrame() {
  return el('iframe', {
    src: `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${location.hostname}&autoplay=true`,
    allowfullscreen: true, allow: 'autoplay; fullscreen', title: 'Twitch stream',
  });
}

export function openPlace(placeId) {
  const section = PLACE_SECTIONS[placeId];
  if (!section) return;
  $$('section', dialog).forEach((s) => s.classList.toggle('active', s.dataset.section === section));
  // The player only exists while the Theatre is open, so nothing plays in the background.
  if (section === 'live' && channel) $('#player').replaceChildren(playerFrame());
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function onClose() {
  if (channel) $('#player').replaceChildren(el('div', { class: 'player-empty', text: 'The curtain is closed 🎭' }));
  window.dispatchEvent(new CustomEvent('world:closed'));
}

export function setupPanels() {
  dialog.addEventListener('close', onClose);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); }); // backdrop click
  $('#dialogClose').addEventListener('click', () => dialog.close());
  window.addEventListener('world:open', (e) => openPlace(e.detail));

  // Bottom bar: fly the globe there if 3D is running, otherwise open the panel directly.
  $$('.places [data-place]').forEach((b) => b.addEventListener('click', () => {
    if (document.body.classList.contains('webgl')) window.dispatchEvent(new CustomEvent('world:goto', { detail: b.dataset.place }));
    else openPlace(b.dataset.place);
  }));

  $$('.tab').forEach((t) => t.addEventListener('click', () => {
    $$('.tab').forEach((x) => x.classList.toggle('active', x === t));
    ['vodGrid', 'clipGrid'].forEach((id) => { $(`#${id}`).hidden = id !== t.dataset.tab; });
  }));
}

// ---- data --------------------------------------------------------------------
const card = (item, sub) => el('a', { class: 'card', href: safeUrl(item.url), target: '_blank', rel: 'noopener' },
  el('img', { src: safeUrl(item.thumbnail), alt: '', loading: 'lazy' }),
  el('div', { class: 'meta' }, el('b', { text: item.title }), el('span', { text: sub })));

const extLink = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', text });

/** Fill in the site text, links and merch. Returns the site settings (or null). */
export async function loadSite() {
  let s = null;
  try {
    const res = await fetch(api(''));
    if (res.status === 404) return { missing: true };
    if (res.status === 503) return { unreachable: true };
    s = await res.json();
  } catch { return null; }
  if (!s || s.error) return null;
  $$('[data-bind]').forEach((n) => { if (s[n.dataset.bind]) n.textContent = s[n.dataset.bind]; });
  document.title = `${s.displayName}.World`;
  channel = s.twitchChannel || '';
  const twitchUrl = channel && `https://twitch.tv/${encodeURIComponent(channel)}`;

  if (twitchUrl) Object.assign($('#ctaTwitch'), { href: twitchUrl, hidden: false });
  if (safeUrl(s.discordInvite)) Object.assign($('#dJoin'), { href: s.discordInvite, hidden: false });

  // Post Office: every link in one place
  const links = [
    twitchUrl && extLink(twitchUrl, '💜 Twitch'),
    safeUrl(s.discordInvite) && extLink(s.discordInvite, '💬 Discord'),
    ...Object.entries(SOCIALS).map(([k, label]) => safeUrl(s.socials?.[k]) && extLink(s.socials[k], label)),
  ].filter(Boolean);
  if (links.length) $('#socials').replaceChildren(...links);

  // Merch Shop
  const { storeUrl, items = [] } = s.merch || {};
  if (safeUrl(storeUrl)) Object.assign($('#merchStore'), { href: storeUrl, hidden: false });
  if (items.length) {
    $('#merchGrid').replaceChildren(...items.map((it) => el('a', { class: 'card merch-card', href: safeUrl(it.url) || safeUrl(storeUrl), target: '_blank', rel: 'noopener' },
      safeUrl(it.image) ? el('img', { src: it.image, alt: it.name, loading: 'lazy' }) : el('div', { class: 'merch-placeholder', text: '🛍️' }),
      el('div', { class: 'meta' }, el('b', { text: it.name }), it.price && el('span', { class: 'price', text: it.price })))));
  }
  return s;
}

/** Hide bottom-bar buttons for buildings that aren't on the planet. */
export function showPlaces(has) {
  $$('.places [data-place]').forEach((b) => { b.hidden = !has(b.dataset.place); });
}

async function loadTwitch() {
  const t = await getJSON(api('twitch'));
  if (!t?.configured || t.error) return;
  const status = $('#heroStatus');

  if (t.avatar) Object.assign($('#avatar'), { src: t.avatar, hidden: false });
  if (t.followers != null) { $('#statFollowers').textContent = fmt(t.followers); $('#followersChip').hidden = false; }

  window.dispatchEvent(new CustomEvent('brynn:live', { detail: t.live }));
  $('#navLive').hidden = !t.live;
  status.classList.toggle('is-live', t.live);
  if (t.live) {
    status.textContent = `🔴 LIVE in the Theatre: ${t.stream.title} · ${fmt(t.stream.viewers)} watching`;
    $('#liveSub').textContent = `Live now: ${t.stream.title} · ${t.stream.game}`;
  } else {
    const next = t.schedule.find((s) => !s.canceled);
    status.textContent = next ? `Next show: ${dateTime(next.start, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}` : '';
    $('#liveSub').textContent = 'Offline right now. The player shows recent highlights.';
  }

  if (t.schedule.length) {
    $('#scheduleList').replaceChildren(...t.schedule.map((s) => el('li', { class: s.canceled ? 'canceled' : '' },
      el('div', { class: 'day' }, dateTime(s.start, { weekday: 'long' }), el('small', { text: dateTime(s.start, { month: 'short', day: 'numeric' }) })),
      el('div', {}, el('b', { text: s.title || 'Stream' }), s.category && el('div', { class: 'cat', text: s.category })),
      el('div', { text: dateTime(s.start, { hour: 'numeric', minute: '2-digit' }) }))));
  }
  if (t.vods.length) $('#vodGrid').replaceChildren(...t.vods.map((v) => card(v, `${timeAgo(v.createdAt)} · ${v.duration}`)));
  if (t.clips.length) $('#clipGrid').replaceChildren(...t.clips.map((c) => card(c, `${fmt(c.views)} views · ${timeAgo(c.createdAt)}`)));
}

async function loadDiscord() {
  const d = await getJSON(api('discord'));
  if (!d?.configured) return;
  if (safeUrl(d.invite)) Object.assign($('#dJoin'), { href: d.invite, hidden: false });
  if (d.error) return;
  if (d.name) $('#dName').textContent = d.name;
  if (safeUrl(d.icon)) Object.assign($('#dIcon'), { src: d.icon, hidden: false });
  $('#dCounts').textContent = [d.members != null && `${fmt(d.members)} members`, d.online != null && `${fmt(d.online)} online now`].filter(Boolean).join(' · ') || 'Come say hi!';
  $('#dOnline').replaceChildren(...d.onlineSample.filter((m) => safeUrl(m.avatar)).map((m) => el('img', { src: m.avatar, alt: m.name, title: m.name, loading: 'lazy' })));
  if (d.events.length) {
    $('#dEvents').replaceChildren(el('div', { class: 'events' }, el('h3', { text: 'Upcoming town events' }),
      ...d.events.map((e) => el('div', {}, el('small', { text: dateTime(e.start, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }), el('div', { text: e.name })))));
  }
}

/** Twitch + Discord (after loadSite). Twitch refreshes every 2 minutes while the tab is visible. */
export async function loadFeeds() {
  await Promise.all([loadTwitch(), loadDiscord()]);
  setInterval(() => { if (!document.hidden) loadTwitch(); }, 120_000);
}
