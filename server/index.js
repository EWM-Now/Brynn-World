// Brynn.World server: the public site, its JSON endpoints, and the password-protected admin API.
// Secrets never leave the server: the admin page only ever sees masked values.
import express from 'express';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import { PORT, ROOT, ADMIN_PASSWORD, SESSION_SECRET_SET, SETTINGS_FILE, DATA_DIR, ENVIRONMENT, VOLUME_PATH } from './config.js';
import * as db from './db.js';
import * as settings from './settings.js';
import * as twitch from './twitch.js';
import * as discord from './discord.js';
import { cached, clearCache } from './cache.js';
import { requireAdmin, login, logout } from './auth.js';
import { startAnnouncer } from './announcer.js';

settings.onChange(clearCache);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind the host's HTTPS proxy: real client IPs + secure cookies
app.use(compression());
app.use(express.json({ limit: '200kb' })); // room for restoring a backup file

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: https:",                         // Twitch/Discord pictures and merch photos
  "frame-src https://player.twitch.tv https://www.twitch.tv", // the stream player
  "connect-src 'self'",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'",
].join('; ');

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

const friendly = (e) => {
  if (e.name === 'TimeoutError') return 'The service took too long to answer. Try again in a minute.';
  if (e.message === 'fetch failed') return 'Couldn\'t reach the service from the server (network error).';
  return e.message;
};

app.get('/healthz', (req, res) => res.send('ok'));

// ---- public API -----------------------------------------------------------
app.get('/api/public/site', (req, res) => {
  const { site, twitch: t, discord: d, merch, world } = settings.get();
  res.set('Cache-Control', 'public, max-age=30');
  res.json({ ...site, twitchChannel: t.channel, discordInvite: d.inviteUrl, merch, world });
});

function publicFeed(name, isConfigured, fetcher, fallback) {
  return async (req, res) => {
    if (!isConfigured()) return res.json({ configured: false });
    try {
      res.set('Cache-Control', 'public, max-age=30');
      res.json(await cached(name, fetcher));
    } catch (e) {
      console.warn(`[${name}]`, e.message);
      res.status(502).json({ configured: true, error: `${name} is unavailable right now`, ...fallback() });
    }
  };
}
app.get('/api/public/twitch', publicFeed('Twitch', twitch.configured, twitch.getChannel, () => ({ channel: settings.get().twitch.channel })));
app.get('/api/public/discord', publicFeed('Discord', discord.configured, discord.getServer, () => ({ invite: settings.get().discord.inviteUrl })));

// ---- admin API ------------------------------------------------------------
app.post('/api/admin/login', login);
app.post('/api/admin/logout', logout);
app.get('/api/admin/settings', requireAdmin, (req, res) => res.json(settings.masked()));
app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const error = settings.update(req.body);
  if (error) return res.status(400).json({ error });
  res.json(settings.masked());
});

// ---- storage, database and backups (admin → Backup tab) --------------------------
function storageStatus() {
  const inside = (dir, root) => { const rel = path.relative(root, dir); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };
  let savedAt = null;
  try { savedAt = fs.statSync(SETTINGS_FILE).mtime.toISOString(); } catch { /* not saved yet */ }
  // On Railway, files only survive an update if they're on a volume. Locally, the disk keeps them.
  const persistent = ENVIRONMENT === 'local' ? true : Boolean(VOLUME_PATH && inside(path.resolve(DATA_DIR), path.resolve(VOLUME_PATH)));
  return { persistent, dataDir: DATA_DIR, volumePath: VOLUME_PATH, savedAt };
}

app.get('/api/admin/system', requireAdmin, async (req, res) => {
  res.json({ environment: ENVIRONMENT, storage: storageStatus(), database: await db.status() });
});
app.get('/api/admin/backup', requireAdmin, (req, res) => {
  const day = new Date().toISOString().slice(0, 10);
  res.set('Content-Disposition', `attachment; filename="brynn-world-backup-${day}.json"`);
  res.set('Cache-Control', 'no-store');
  res.json(settings.backup());
});
app.post('/api/admin/restore', requireAdmin, (req, res) => {
  const error = settings.restore(req.body);
  if (error) return res.status(400).json({ error });
  res.json(settings.masked());
});

const tests = {
  twitch: async () => {
    if (!twitch.configured()) throw new Error('Fill in the channel name, Client ID and Client Secret first.');
    const d = await twitch.getChannel();
    return `Connected to ${d.displayName}: ${d.live ? 'LIVE right now' : 'offline'} · ${d.followers ?? '?'} followers · ${d.vods.length} past streams · ${d.schedule.length} scheduled.`;
  },
  discord: async () => {
    if (!discord.configured()) throw new Error('Fill in the invite link first.');
    const d = await discord.getServer();
    const extras = [d.onlineSample.length && 'widget on', d.events.length && `${d.events.length} events`].filter(Boolean).join(' · ');
    return `Connected to "${d.name || 'your server'}": ${d.members ?? '?'} members · ${d.online ?? '?'} online${extras ? ` · ${extras}` : ''}.`;
  },
  webhook: async () => {
    if (!settings.get().discord.webhookUrl) throw new Error('Paste a webhook link first.');
    await discord.postWebhook(`👋 Test message from the ${settings.get().site.displayName}.World admin page. Go-live posts will appear here.`);
    return 'Test message posted. Check the Discord channel!';
  },
};
app.post('/api/admin/test/:which', requireAdmin, async (req, res) => {
  const test = tests[req.params.which];
  if (!test) return res.status(404).json({ error: 'Unknown test' });
  clearCache();
  try { res.json({ ok: true, summary: await test() }); }
  catch (e) { res.status(400).json({ ok: false, error: friendly(e) }); }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---- static site ----------------------------------------------------------
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));

// errors (e.g. a malformed JSON body) come back as JSON, never a stack trace
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.warn('[error]', err.message);
  res.status(err.status || 500).json({ error: err.status === 400 ? 'Bad request' : 'Something went wrong' });
});

app.listen(PORT, () => {
  console.log(`Brynn.World running on http://localhost:${PORT}  (admin: /admin)`);
  console.log(`Settings file: ${SETTINGS_FILE}`);
  if (!ADMIN_PASSWORD) console.warn('⚠  ADMIN_PASSWORD is not set: the admin page will refuse sign-ins.');
  const st = storageStatus();
  if (!st.persistent) console.warn(`⚠  Settings are saved in ${st.dataDir}, which is not on a Railway volume: they reset on every deploy.`);
  if (!SESSION_SECRET_SET) console.warn('⚠  SESSION_SECRET is not set: admin sign-ins reset whenever the server restarts.');
  if (!fs.existsSync(path.join(ROOT, 'public/dist/site.js'))) console.warn('⚠  public/dist is missing: run `npm run build`.');
  startAnnouncer();
});
