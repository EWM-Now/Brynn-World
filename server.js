// Brynn.World server: public site, public JSON endpoints, and a password-protected
// admin API where the Twitch and Discord credentials are entered.
// Secrets never leave the server: the browser only ever sees masked values.

import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---- tiny .env loader (no dependency) ------------------------------------
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data'); // point at a persistent volume in production
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const CACHE_MS = 60_000;
const ANNOUNCE_POLL_MS = 120_000;

// ---- settings store ------------------------------------------------------
const SECRET_FIELDS = { twitch: ['clientSecret'], discord: ['botToken', 'webhookUrl'] };

const DEFAULTS = {
  site: {
    displayName: 'Brynn',
    tagline: 'Worlds & Wonders',
    about: 'Cozy streams, big adventures, and a community that feels like home. Grab a snack and come explore new worlds with me.',
    socials: { youtube: '', tiktok: '', instagram: '', x: '' },
  },
  twitch: { channel: '', clientId: '', clientSecret: '' },
  discord: {
    guildId: '', inviteUrl: '', botToken: '', webhookUrl: '',
    liveAnnounce: false,
    liveMessage: '✨ {name} is LIVE: **{title}** — come hang out! {url}',
  },
  merch: { storeUrl: '', items: [] }, // items: [{ name, price, image, url }]
  state: { lastAnnouncedStreamId: '' },
};

function deepMerge(base, over) {
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(over || {})) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object') out[k] = deepMerge(out[k], v);
    else if (k in out) out[k] = v;
  }
  return out;
}

function loadSettings() {
  try { return deepMerge(DEFAULTS, JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'))); }
  catch { return structuredClone(DEFAULTS); }
}
function saveSettings(s) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(s, null, 2), { mode: 0o600 });
  clearCaches();
}
let settings = loadSettings();

const mask = (v) => (v ? `••••${String(v).slice(-4)}` : '');
function maskedSettings() {
  const s = structuredClone(settings);
  delete s.state;
  for (const [section, fields] of Object.entries(SECRET_FIELDS)) {
    for (const f of fields) { s[section][`${f}Set`] = Boolean(s[section][f]); s[section][f] = mask(s[section][f]); }
  }
  return s;
}

// ---- tiny cache ----------------------------------------------------------
const cache = new Map();
async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < CACHE_MS) return hit.v;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  return v;
}
function clearCaches() { cache.clear(); twitchToken = null; }

// ---- Twitch Helix API ----------------------------------------------------
// App access token (client-credentials flow): enough for all public channel data.
let twitchToken = null;
async function getTwitchToken() {
  const { clientId, clientSecret } = settings.twitch;
  if (twitchToken && twitchToken.exp > Date.now() + 60_000) return twitchToken.value;
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }),
  });
  if (!res.ok) throw new Error(`Twitch auth failed (${res.status}): check the Client ID and Client Secret`);
  const j = await res.json();
  twitchToken = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return twitchToken.value;
}

async function helix(pathAndQuery, { allow404 = false } = {}) {
  const token = await getTwitchToken();
  const res = await fetch(`https://api.twitch.tv/helix/${pathAndQuery}`, {
    headers: { 'Client-Id': settings.twitch.clientId, Authorization: `Bearer ${token}` },
  });
  if (allow404 && res.status === 404) return { data: [] };
  if (res.status === 401) twitchToken = null;
  if (!res.ok) throw new Error(`Twitch API ${pathAndQuery.split('?')[0]} failed (${res.status})`);
  return res.json();
}

const twitchConfigured = () => Boolean(settings.twitch.channel && settings.twitch.clientId && settings.twitch.clientSecret);

async function getTwitchData() {
  const login = settings.twitch.channel.toLowerCase().trim();
  const users = await helix(`users?login=${encodeURIComponent(login)}`);
  const user = users.data[0];
  if (!user) throw new Error(`Twitch channel "${login}" not found`);
  const id = user.id;

  const [streams, followers, vods, clips, schedule] = await Promise.all([
    helix(`streams?user_id=${id}`),
    helix(`channels/followers?broadcaster_id=${id}&first=1`).catch(() => ({ total: null })),
    helix(`videos?user_id=${id}&type=archive&first=6`).catch(() => ({ data: [] })),
    helix(`clips?broadcaster_id=${id}&first=6&started_at=${new Date(Date.now() - 90 * 864e5).toISOString()}`).catch(() => ({ data: [] })),
    helix(`schedule?broadcaster_id=${id}&first=7`, { allow404: true }).catch(() => ({ data: [] })),
  ]);

  const stream = streams.data[0] || null;
  const thumb = (u, w, h) => (u || '').replace('{width}', w).replace('{height}', h).replace('%{width}', w).replace('%{height}', h);
  return {
    configured: true,
    channel: user.login,
    displayName: user.display_name,
    avatar: user.profile_image_url,
    description: user.description,
    followers: followers.total ?? null,
    live: Boolean(stream),
    stream: stream && {
      id: stream.id, title: stream.title, game: stream.game_name, viewers: stream.viewer_count,
      startedAt: stream.started_at, thumbnail: thumb(stream.thumbnail_url, 640, 360),
    },
    vods: vods.data.map((v) => ({ title: v.title, url: v.url, duration: v.duration, createdAt: v.created_at, views: v.view_count, thumbnail: thumb(v.thumbnail_url, 480, 270) })),
    clips: clips.data.map((c) => ({ title: c.title, url: c.url, views: c.view_count, createdAt: c.created_at, thumbnail: c.thumbnail_url })),
    schedule: (schedule.data?.segments || []).map((s) => ({ title: s.title, start: s.start_time, end: s.end_time, category: s.category?.name || '', canceled: Boolean(s.canceled_until) })),
  };
}

// ---- Discord API ---------------------------------------------------------
const discordConfigured = () => Boolean(settings.discord.guildId || settings.discord.inviteUrl);
const inviteCode = (url) => (url || '').trim().split('/').filter(Boolean).pop() || '';

async function discordFetch(url, withBot) {
  const headers = { 'User-Agent': 'BrynnWorld (https://brynn.world, 1.0)' };
  if (withBot) headers.Authorization = `Bot ${settings.discord.botToken}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Discord ${url.replace('https://discord.com/api/v10/', '')} failed (${res.status})`);
  return res.json();
}

async function getDiscordData() {
  const { guildId, botToken, inviteUrl } = settings.discord;
  const out = { configured: true, name: '', icon: '', members: null, online: null, invite: inviteUrl, onlineSample: [], events: [] };
  const iconUrl = (id, hash) => (hash ? `https://cdn.discordapp.com/icons/${id}/${hash}.png?size=128` : '');

  // 1) Bot token: richest data (exact counts, icon, scheduled events).
  if (guildId && botToken) {
    const g = await discordFetch(`https://discord.com/api/v10/guilds/${guildId}?with_counts=true`, true);
    Object.assign(out, { name: g.name, icon: iconUrl(g.id, g.icon), members: g.approximate_member_count, online: g.approximate_presence_count });
    const ev = await discordFetch(`https://discord.com/api/v10/guilds/${guildId}/scheduled-events`, true).catch(() => []);
    out.events = ev.slice(0, 5).map((e) => ({ name: e.name, start: e.scheduled_start_time, description: e.description || '' }));
  } else if (inviteCode(inviteUrl)) {
    // 2) Public invite lookup: no auth needed, gives member + online counts.
    const inv = await discordFetch(`https://discord.com/api/v10/invites/${inviteCode(inviteUrl)}?with_counts=true`);
    Object.assign(out, { name: inv.guild?.name || '', icon: iconUrl(inv.guild?.id, inv.guild?.icon), members: inv.approximate_member_count, online: inv.approximate_presence_count });
  }
  // 3) Server widget (must be enabled in Server Settings → Widget): online member sample.
  if (guildId) {
    const w = await discordFetch(`https://discord.com/api/guilds/${guildId}/widget.json`).catch(() => null);
    if (w) {
      out.name ||= w.name;
      out.online ??= w.presence_count;
      out.invite ||= w.instant_invite || '';
      out.onlineSample = (w.members || []).slice(0, 12).map((m) => ({ name: m.username, avatar: m.avatar_url, status: m.status }));
    }
  }
  return out;
}

async function postDiscordWebhook(content) {
  const res = await fetch(settings.discord.webhookUrl, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, username: `${settings.site.displayName}.World`, allowed_mentions: { parse: ['everyone'] } }),
  });
  if (!res.ok) throw new Error(`Discord webhook failed (${res.status})`);
}

// ---- go-live announcer: posts to Discord once per new Twitch stream -------
async function checkGoLive() {
  const d = settings.discord;
  if (!d.liveAnnounce || !d.webhookUrl || !twitchConfigured()) return;
  try {
    const login = settings.twitch.channel.toLowerCase().trim();
    const s = (await helix(`streams?user_login=${encodeURIComponent(login)}`)).data[0];
    if (s && s.id !== settings.state.lastAnnouncedStreamId) {
      const msg = d.liveMessage.replaceAll('{name}', s.user_name).replaceAll('{title}', s.title)
        .replaceAll('{game}', s.game_name).replaceAll('{url}', `https://twitch.tv/${login}`);
      await postDiscordWebhook(msg);
      settings.state.lastAnnouncedStreamId = s.id;
      saveSettings(settings);
      console.log(`[announce] posted go-live for stream ${s.id}`);
    }
  } catch (e) { console.warn('[announce]', e.message); }
}
setInterval(checkGoLive, ANNOUNCE_POLL_MS).unref();

// ---- admin auth (signed, httpOnly cookie) --------------------------------
const sign = (payload) => crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
function makeSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 12 * 3600e3 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
function validSession(tok) {
  if (!tok || !tok.includes('.')) return false;
  const [payload, sig] = tok.split('.');
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}
const getCookie = (req, name) => (req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).find(([k]) => k === name)?.[1];

function requireAdmin(req, res, next) {
  if (validSession(getCookie(req, 'bw_admin'))) return next();
  res.status(401).json({ error: 'Not signed in' });
}

const loginAttempts = new Map(); // ip -> { n, t }

// ---- app -----------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind the host's HTTPS proxy: real client IPs + secure cookies
app.use(express.json({ limit: '50kb' }));
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' });
  next();
});

app.get('/healthz', (req, res) => res.send('ok'));

// Public endpoints
app.get('/api/public/site', (req, res) => {
  const { site, twitch, discord } = settings;
  res.json({ ...site, twitchChannel: twitch.channel, discordInvite: discord.inviteUrl, merch: settings.merch });
});

app.get('/api/public/twitch', async (req, res) => {
  if (!twitchConfigured()) return res.json({ configured: false, channel: settings.twitch.channel });
  try { res.json(await cached('twitch', getTwitchData)); }
  catch (e) { console.warn('[twitch]', e.message); res.status(502).json({ configured: true, error: 'Twitch is unavailable right now', channel: settings.twitch.channel }); }
});

app.get('/api/public/discord', async (req, res) => {
  if (!discordConfigured()) return res.json({ configured: false });
  try { res.json(await cached('discord', getDiscordData)); }
  catch (e) { console.warn('[discord]', e.message); res.status(502).json({ configured: true, error: 'Discord is unavailable right now', invite: settings.discord.inviteUrl }); }
});

// Admin endpoints
// Merch is shown publicly, so keep it tidy: https links only, short text, at most 24 products.
const httpsOrEmpty = (u) => (/^https:\/\/[^\s"'<>]+$/.test(String(u || '').trim()) ? String(u).trim() : '');
function cleanMerch(m = {}) {
  const items = (Array.isArray(m.items) ? m.items : []).slice(0, 24).map((it) => ({
    name: String(it?.name || '').trim().slice(0, 80),
    price: String(it?.price || '').trim().slice(0, 20),
    image: httpsOrEmpty(it?.image),
    url: httpsOrEmpty(it?.url),
  })).filter((it) => it.name);
  return { storeUrl: httpsOrEmpty(m.storeUrl), items };
}
const friendly = (e) => (e.message === 'fetch failed' ? 'Could not reach the service from this server (network error).' : e.message);
app.post('/api/admin/login', (req, res) => {
  const ip = req.ip;
  const a = loginAttempts.get(ip) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60e3) { a.n = 0; a.t = Date.now(); }
  if (a.n >= 10) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'ADMIN_PASSWORD is not set on the server.' });

  const given = crypto.createHash('sha256').update(String(req.body?.password || '')).digest();
  const real = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  if (!crypto.timingSafeEqual(given, real)) { a.n++; loginAttempts.set(ip, a); return res.status(401).json({ error: 'Wrong password' }); }

  loginAttempts.delete(ip);
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.set('Set-Cookie', `bw_admin=${makeSession()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${secure}`);
  res.json({ ok: true });
});

app.post('/api/admin/logout', (req, res) => {
  res.set('Set-Cookie', 'bw_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/admin/settings', requireAdmin, (req, res) => res.json(maskedSettings()));

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const body = req.body || {};
  const next = deepMerge(settings, { site: body.site, twitch: body.twitch, discord: body.discord, merch: body.merch });
  next.merch = cleanMerch(next.merch);
  // Secret fields: blank or still-masked means "keep what's stored"; "__clear__" removes it.
  for (const [section, fields] of Object.entries(SECRET_FIELDS)) {
    for (const f of fields) {
      const v = body[section]?.[f];
      if (v === '__clear__') next[section][f] = '';
      else if (!v || String(v).startsWith('••••')) next[section][f] = settings[section][f];
      else next[section][f] = String(v).trim();
    }
  }
  if (next.discord.webhookUrl && !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(next.discord.webhookUrl)) {
    return res.status(400).json({ error: 'Webhook URL must start with https://discord.com/api/webhooks/' });
  }
  next.state = settings.state;
  settings = next;
  saveSettings(settings);
  res.json(maskedSettings());
});

app.post('/api/admin/test/twitch', requireAdmin, async (req, res) => {
  if (!twitchConfigured()) return res.status(400).json({ ok: false, error: 'Fill in channel, Client ID and Client Secret first.' });
  try { clearCaches(); const d = await getTwitchData(); res.json({ ok: true, summary: `Connected to ${d.displayName}: ${d.live ? 'LIVE now' : 'offline'}, ${d.followers ?? '?'} followers, ${d.vods.length} VODs, ${d.schedule.length} scheduled streams.` }); }
  catch (e) { res.status(400).json({ ok: false, error: friendly(e) }); }
});

app.post('/api/admin/test/discord', requireAdmin, async (req, res) => {
  if (!discordConfigured()) return res.status(400).json({ ok: false, error: 'Fill in a Server ID or invite link first.' });
  try { clearCaches(); const d = await getDiscordData(); res.json({ ok: true, summary: `Connected to "${d.name || 'server'}": ${d.members ?? '?'} members, ${d.online ?? '?'} online.` }); }
  catch (e) { res.status(400).json({ ok: false, error: friendly(e) }); }
});

app.post('/api/admin/test/webhook', requireAdmin, async (req, res) => {
  if (!settings.discord.webhookUrl) return res.status(400).json({ ok: false, error: 'Save a webhook URL first.' });
  try { await postDiscordWebhook(`👋 Test message from the ${settings.site.displayName}.World admin panel.`); res.json({ ok: true, summary: 'Test message posted to Discord.' }); }
  catch (e) { res.status(400).json({ ok: false, error: friendly(e) }); }
});

// Static site (+ Three.js for the 3D globe, served from node_modules)
app.use('/vendor/three/build', express.static(path.join(__dirname, 'node_modules/three/build'), { maxAge: '7d' }));
app.use('/vendor/three/addons', express.static(path.join(__dirname, 'node_modules/three/examples/jsm'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public/admin/index.html')));

app.listen(PORT, () => {
  console.log(`Brynn.World running on http://localhost:${PORT}  (admin: /admin)`);
  if (!ADMIN_PASSWORD) console.warn('⚠  ADMIN_PASSWORD is not set: the admin panel will refuse logins.');
  if (!process.env.SESSION_SECRET) console.warn('⚠  SESSION_SECRET is not set: admin logins reset whenever the server restarts.');
  console.log(`Settings file: ${SETTINGS_FILE}`);
});
