// Small DOM helpers shared by the site and the admin page.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Build an element. Text always goes in via textContent, so API data can never inject HTML. */
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}

/** Only https links are ever put into the page. */
export const safeUrl = (u) => (/^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : null);

export const fmt = (n) => (n == null ? '—' : new Intl.NumberFormat(undefined, { notation: n > 9999 ? 'compact' : 'standard' }).format(n));

const UNITS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
export function timeAgo(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  for (const [u, n] of UNITS) if (s >= n) return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }).format(-Math.floor(s / n), u);
  return 'just now';
}

export async function getJSON(url) {
  try { return await (await fetch(url)).json(); } catch { return null; }
}
