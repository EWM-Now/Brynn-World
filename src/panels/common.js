// Shared bits for panels.
//
// A panel module exports create(ctx) and returns { node, update(data), open?(), close?() }:
//   ctx.building – the building that was clicked: { id, type, name, emoji, defaultName }
//   ctx.site     – the planet's public data (name, text, links, merch…)
//   update(data) – called at once and whenever the planet's feeds change; data = { site, twitch, discord }
//   open/close   – called as the panel is shown and hidden (e.g. start/stop the stream player)
// Panels only ever put text in with textContent (via el()), and only https links.
import { el, safeUrl } from '../shared/dom.js';
import { icon, TYPE_ICON } from '../shared/icons.js';

export { el, safeUrl };
export { fmt, timeAgo } from '../shared/dom.js';

export const dateTime = (iso, opts) => new Date(iso).toLocaleString(undefined, opts);

/**
 * The panel's title. A building keeps its panel's usual title (e.g. "The Theatre") unless its
 * owner renamed it, in which case its own name is used.
 */
export function title(ctx, usual) {
  const b = ctx.building;
  return b.name && b.name !== b.defaultName ? b.name : usual;
}

/** The panel's heading: the building's drawn icon, then its title. */
export const heading = (ctx, usual) => el('h2', { class: 'panel-title' }, icon(TYPE_ICON[ctx.building.type] || 'star'), el('span', { text: title(ctx, usual) }));

/** The section every panel lives in. */
export const section = (ctx, ...kids) => el('section', { 'data-panel': ctx.building.id }, ...kids);

export const extLink = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', text });

/** A thumbnail card for a video or clip. */
export const card = (item, sub) => el('a', { class: 'card', href: safeUrl(item.url), target: '_blank', rel: 'noopener' },
  el('img', { src: safeUrl(item.thumbnail), alt: '', loading: 'lazy' }),
  el('div', { class: 'meta' }, el('b', { text: item.title }), el('span', { text: sub })));

/** The planet's Twitch page, if it has a channel. */
export const twitchUrl = (site) => (site?.twitchChannel ? `https://twitch.tv/${encodeURIComponent(site.twitchChannel)}` : '');

/** Show a link button (or keep it hidden when there's no safe address). */
export function setLink(a, href) {
  const ok = safeUrl(href);
  if (ok) a.href = ok;
  a.hidden = !ok;
}

/** Usable feed data: configured and no error. */
export const usable = (feed) => (feed?.configured && !feed.error ? feed : null);
