// The admin settings: defaults, loading/saving to disk, validation, and the masked copy the admin page sees.
import fs from 'node:fs';
import { DATA_DIR, SETTINGS_FILE } from './config.js';
import { DEFAULT_WORLD, normalizeWorld } from '../src/world/catalog.js';

// Fields that are never sent back to the browser in full.
const SECRET_FIELDS = { twitch: ['clientSecret'], discord: ['botToken', 'webhookUrl', 'clientSecret'] };

const DEFAULTS = {
  site: {
    displayName: 'Brynn',
    tagline: 'Worlds & Wonders',
    about: 'Cozy streams, big adventures, and a community that feels like home. Grab a snack and come explore new worlds with me.',
    socials: { youtube: '', tiktok: '', instagram: '', x: '' },
  },
  twitch: { channel: '', clientId: '', clientSecret: '' },
  discord: {
    inviteUrl: '', guildId: '', botToken: '', webhookUrl: '',
    clientId: '', clientSecret: '', // a Discord app, only for "Continue with Discord" sign-in
    liveAnnounce: false,
    liveMessage: '✨ {name} is LIVE: **{title}** — come hang out! {url}',
  },
  accounts: { signupsOpen: true, planetsOpen: true }, // can new citizens make accounts / planets?
  legal: { contactEmail: '' }, // shown on /terms and /privacy for questions and deletion requests
  merch: { storeUrl: '', items: [] }, // items: [{ name, price, image, url }]
  world: DEFAULT_WORLD, // the planet: style, terrain and which buildings are on it (see src/world/catalog.js)
  state: { lastAnnouncedStreamId: '' }, // internal, never shown
};

const listeners = new Set();
/** Call fn whenever settings change (used to clear API caches). */
export const onChange = (fn) => listeners.add(fn);

function deepMerge(base, over) {
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(over || {})) {
    if (v === undefined || v === null || !(k in out)) continue;
    const isObj = typeof v === 'object' && !Array.isArray(v);
    out[k] = isObj && typeof out[k] === 'object' ? deepMerge(out[k], v) : v;
  }
  return out;
}

function load() {
  try {
    const saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    return { ...deepMerge(DEFAULTS, saved), world: normalizeWorld(saved.world) };
  } catch { return structuredClone(DEFAULTS); }
}

let current = load();
export const get = () => current;

export function save(next) {
  current = next;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${SETTINGS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(current, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, SETTINGS_FILE); // atomic: a crash mid-write can't corrupt the file
  listeners.forEach((fn) => fn());
}

/** Internal bookkeeping (doesn't need to clear caches). */
export function setState(patch) {
  current.state = { ...current.state, ...patch };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(current, null, 2), { mode: 0o600 });
}

// ---- validation ------------------------------------------------------------
const str = (v, max) => String(v ?? '').trim().slice(0, max);
const httpsOrEmpty = (u) => (/^https:\/\/[^\s"'<>]+$/.test(str(u, 500)) ? str(u, 500) : '');

function clean(s) {
  s.site.displayName = str(s.site.displayName, 40) || DEFAULTS.site.displayName;
  s.site.tagline = str(s.site.tagline, 80);
  s.site.about = str(s.site.about, 2000);
  for (const k of Object.keys(DEFAULTS.site.socials)) s.site.socials[k] = httpsOrEmpty(s.site.socials[k]);

  // Twitch logins are letters, numbers and underscores; accept a pasted twitch.tv link too.
  s.twitch.channel = str(s.twitch.channel, 100).replace(/^.*twitch\.tv\//i, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
  s.twitch.clientId = str(s.twitch.clientId, 100);

  s.discord.inviteUrl = str(s.discord.inviteUrl, 200);
  if (s.discord.inviteUrl && !/^https?:\/\//.test(s.discord.inviteUrl)) s.discord.inviteUrl = `https://${s.discord.inviteUrl}`;
  s.discord.guildId = str(s.discord.guildId, 30).replace(/\D/g, '');
  s.discord.clientId = str(s.discord.clientId, 30).replace(/\D/g, '');
  s.discord.liveAnnounce = Boolean(s.discord.liveAnnounce);
  s.accounts.signupsOpen = s.accounts.signupsOpen !== false && s.accounts.signupsOpen !== 'false';
  s.accounts.planetsOpen = s.accounts.planetsOpen !== false && s.accounts.planetsOpen !== 'false';
  s.discord.liveMessage = str(s.discord.liveMessage, 500) || DEFAULTS.discord.liveMessage;
  const contact = str(s.legal.contactEmail, 254).toLowerCase();
  s.legal.contactEmail = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,180}\.[^\s@<>".]{2,24}$/.test(contact) ? contact : '';

  s.merch = {
    storeUrl: httpsOrEmpty(s.merch.storeUrl),
    items: (Array.isArray(s.merch.items) ? s.merch.items : []).slice(0, 24).map((it) => ({
      name: str(it?.name, 80), price: str(it?.price, 20), image: httpsOrEmpty(it?.image), url: httpsOrEmpty(it?.url),
    })).filter((it) => it.name),
  };
  return s;
}

/**
 * Apply an update from the admin page. Secret fields left blank (or still showing the
 * masked "••••1234" value) keep what's stored; "__clear__" removes them.
 * Returns an error message string, or null on success.
 */
export function update(body = {}) {
  const next = clean(deepMerge(current, { site: body.site, twitch: body.twitch, discord: body.discord, accounts: body.accounts, legal: body.legal, merch: body.merch }));
  next.world = body.world === undefined ? current.world : normalizeWorld(body.world);
  for (const [section, fields] of Object.entries(SECRET_FIELDS)) {
    for (const f of fields) {
      const v = body[section]?.[f];
      if (v === '__clear__') next[section][f] = '';
      else if (!v || String(v).startsWith('••••')) next[section][f] = current[section][f];
      else next[section][f] = str(v, 300);
    }
  }
  if (next.discord.webhookUrl && !/^https:\/\/(canary\.|ptb\.)?(discord\.com|discordapp\.com)\/api\/webhooks\//.test(next.discord.webhookUrl)) {
    return 'The webhook link should start with https://discord.com/api/webhooks/';
  }
  next.state = current.state;
  save(next);
  return null;
}

/** A copy of the settings safe to download as a backup: everything except passwords, keys and webhooks. */
export function backup() {
  const s = structuredClone(current);
  delete s.state;
  for (const [section, fields] of Object.entries(SECRET_FIELDS)) for (const f of fields) delete s[section][f];
  return { kind: 'brynn-world-backup', version: 1, exportedAt: new Date().toISOString(), settings: s };
}

/** Put a backup back. Goes through the same checks as a normal save; stored secrets are kept. */
export function restore(file) {
  if (file?.kind !== 'brynn-world-backup' || typeof file.settings !== 'object' || !file.settings) {
    return 'That file isn\'t a Brynn.World backup.';
  }
  const s = structuredClone(file.settings);
  for (const [section, fields] of Object.entries(SECRET_FIELDS)) for (const f of fields) if (s[section]) delete s[section][f];
  return update({ ...s, world: s.world ?? undefined });
}

const mask = (v) => (v ? `••••${String(v).slice(-4)}` : '');
/** Settings as the admin page sees them: secrets masked, plus "…Set" flags. */
export function masked() {
  const s = structuredClone(current);
  delete s.state;
  for (const [section, fields] of Object.entries(SECRET_FIELDS)) {
    for (const f of fields) { s[section][`${f}Set`] = Boolean(s[section][f]); s[section][f] = mask(s[section][f]); }
  }
  return s;
}
