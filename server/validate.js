// Checks shared by the planet-making wizard and the Planet Studio. Everything a browser sends goes
// through these before it's stored: only public names and links, never keys.

// Words that aren't allowed in a planet's address, name, tagline or building names. The first list is
// blocked anywhere; the others only as a whole word or the start of one (so "Essex", "skills" and
// "cocktail" are fine).
const BLOCKED_ANYWHERE = ['fuck', 'shit', 'cunt', 'nazi', 'hitler', 'porn', 'nsfw', 'slut', 'whore', 'pussy'];
const BLOCKED_WORD_START = ['sex', 'rape', 'nude', 'kill'];
const BLOCKED_WORD = ['dick', 'cock', 'bitch', 'bitches'];
export function hasBlocked(text) {
  const lower = String(text).toLowerCase();
  if (BLOCKED_ANYWHERE.some((w) => lower.replace(/[^a-z]/g, '').includes(w))) return true;
  return lower.split(/[^a-z]+/).filter(Boolean)
    .some((word) => BLOCKED_WORD.includes(word) || BLOCKED_WORD_START.some((w) => word.startsWith(w)));
}

/** Plain text: no control characters or angle brackets, trimmed, at most max characters. */
export const clip = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
/** One line of plain text. */
export const line = (v, max) => clip(String(v ?? '').replace(/\n/g, ' '), max);

/** A Twitch channel name (a pasted twitch.tv link works too). */
export const twitchChannel = (v) => String(v ?? '').trim().slice(0, 100).replace(/^.*twitch\.tv\//i, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 25);

/** A public Discord invite link, '' for none, or null if it isn't one. */
export function discordInvite(v) {
  let s = String(v ?? '').trim().slice(0, 200);
  if (!s) return '';
  if (!/^https?:\/\//.test(s)) s = `https://${s}`;
  return /^https:\/\/(discord\.gg|(www\.)?discord\.com\/invite)\/[A-Za-z0-9-]{2,40}\/?$/.test(s) ? s : null;
}

/** An https:// link, or '' if it isn't one. */
export const httpsOrEmpty = (u) => {
  const s = String(u ?? '').trim().slice(0, 500);
  return /^https:\/\/[^\s"'<>]+$/.test(s) ? s : '';
};
