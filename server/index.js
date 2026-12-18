// Brynn.World server: the public site, its JSON endpoints, and the password-protected admin API.
// Secrets never leave the server: the admin page only ever sees masked values.
import express from 'express';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import { PORT, ROOT, ADMIN_PASSWORD, SESSION_SECRET_SET, SETTINGS_FILE, DATA_DIR, ENVIRONMENT, VOLUME_PATH } from './config.js';
import * as db from './db.js';
import { migrateUp } from './migrate.js';
import * as planets from './planets.js';
import * as settings from './settings.js';
import * as twitch from './twitch.js';
import * as discord from './discord.js';
import { cached, clearCache } from './cache.js';
import { login, logout } from './auth.js';
import * as accounts from './accounts.js';
import * as oauth from './oauth.js';
import * as roles from './roles.js';
import * as create from './create.js';
import * as studio from './studio.js';
import * as mission from './mission.js';
import * as universe from './universe.js';
import { loadReserved } from './reserved.js';
import { startAnnouncer } from './announcer.js';

settings.onChange(clearCache);
settings.onChange(() => planets.scheduleSync(settings)); // keep the database copy of Brynn.World up to date

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind the host's HTTPS proxy: real client IPs + secure cookies
app.use(compression());
app.use(express.json({ limit: '200kb' })); // room for restoring a backup file

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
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
// A planet's public data: name, text, links, merch and its design.
async function sendPlanet(res, slug) {
  const p = await planets.getPublicPlanet(slug, settings);
  if (!p) return res.status(404).json({ error: 'There\'s no planet here (yet).' });
  res.set('Cache-Control', 'public, max-age=30');
  res.json(p);
}
const planetDown = (res) => (e) => {
  console.warn('[planets]', e.message);
  res.status(503).json({ error: 'Couldn\'t reach this planet right now. Try again in a minute.' });
};
app.get('/api/planets/:slug', (req, res) => sendPlanet(res, req.params.slug).catch(planetDown(res)));
// The original address: whichever planet this domain belongs to (brynn.online → Brynn.World).
app.get('/api/public/site', async (req, res) => sendPlanet(res, await planets.planetForHost(req.hostname)).catch(planetDown(res)));

// Twitch and Discord for a planet. Brynn.World uses its full settings (bot token, server ID);
// other planets use their public channel name / invite link with the site's Twitch app keys.
async function feedConfig(slug) {
  if (slug === planets.FLAGSHIP) {
    const s = settings.get();
    return { twitch: twitch.configured() && s.twitch.channel, discord: discord.configured() && s.discord };
  }
  const p = await planets.getPublicPlanet(slug, settings);
  if (!p) return null;
  return { twitch: twitch.appConfigured() && p.twitchChannel, discord: p.discordInvite && { inviteUrl: p.discordInvite } };
}
function feed(name, run) {
  return async (req, res) => {
    const slug = req.params.slug ? String(req.params.slug).toLowerCase() : await planets.planetForHost(req.hostname);
    const cfg = await feedConfig(slug).catch(() => null);
    if (!cfg) return res.status(404).json({ error: 'There\'s no planet here (yet).' });
    const target = cfg[name.toLowerCase()];
    if (!target) return res.json({ configured: false });
    try {
      res.set('Cache-Control', 'public, max-age=30');
      res.json(await cached(`${name}:${slug}`, () => run(target)));
    } catch (e) {
      console.warn(`[${name}:${slug}]`, e.message);
      res.status(502).json({ configured: true, error: `${name} is unavailable right now`,
        ...(name === 'Twitch' ? { channel: target } : { invite: target.inviteUrl }) });
    }
  };
}
const twitchFeed = feed('Twitch', (channel) => twitch.getChannel(channel));
const discordFeed = feed('Discord', (cfg) => discord.getServer(cfg));
app.get('/api/public/twitch', twitchFeed);
app.get('/api/public/discord', discordFeed);
app.get('/api/planets/:slug/twitch', twitchFeed);
app.get('/api/planets/:slug/discord', discordFeed);

// When a planet is published, hidden, taken down, featured, moved to a galaxy or deleted, the
// universe's lists forget their cached answers straight away (instead of up to a minute later).
const CHANGES_PUBLIC = /^\/api\/(?:studio\/[^/]+\/(?:publish|visibility)|mission\/|me\/delete|admin\/)/;
app.use((req, res, next) => {
  if (req.method !== 'GET' && CHANGES_PUBLIC.test(req.path)) res.on('finish', () => { if (res.statusCode < 400) universe.clearDiscoveryCache(); });
  next();
});

// ---- citizen accounts (sign-in with Twitch, Discord or email) ---------------------
app.use('/api', accounts.router);
app.use('/api/studio', create.router); // check-slug + make a planet (before the /:slug routes)
app.use('/api/studio', studio.router); // drafts, preview, publish, visibility
app.use('/api/studio', roles.router);
app.use(mission.publicRouter);              // POST /api/reports
app.use('/api/universe', universe.router);   // discovery lists + anonymous visit counting
app.use('/api/mission', mission.router);     // Mission Control (staff only)
app.use(oauth.router);

// ---- admin API ------------------------------------------------------------
// Brynn.World's admin page also opens at /studio/brynn for her signed-in account (owner) and any
// editors she adds. Editors can change the look, text, links and merch; only the owner (or the admin
// password) can change keys, sign-in settings and backups.
const owner = roles.requireFlagship('owner');
const editor = roles.requireFlagship('editor');
app.use('/api/admin', roles.sameOrigin);
app.post('/api/admin/login', login);
app.post('/api/admin/logout', logout);
app.get('/api/admin/whoami', editor, (req, res) => {
  const a = req.access;
  res.set('Cache-Control', 'no-store');
  res.json({ role: a.role, via: a.via, user: a.user ? { username: a.user.username, displayName: a.user.display_name || a.user.username, avatar: a.user.avatar } : null });
});
app.get('/api/admin/settings', editor, (req, res) => res.json(settings.masked()));
app.put('/api/admin/settings', editor, (req, res) => {
  const b = req.body || {};
  const body = req.access.role === 'owner' ? b : { site: b.site, merch: b.merch, world: b.world }; // editors: no keys or sign-in settings
  const error = settings.update(body);
  if (error) return res.status(400).json({ error });
  if (req.access.user && db.configured()) {
    db.getPool().query(
      `insert into audit_log (actor_user_id, planet_id, action, meta)
       select $1, id, 'planet.settings_saved', $2 from planets where lower(slug) = $3`,
      [req.access.user.id, { sections: Object.keys(body).filter((k) => body[k] !== undefined) }, planets.FLAGSHIP]).catch(() => {});
  }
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

app.get('/api/admin/system', owner, async (req, res) => {
  const database = await db.status();
  let copy = null;
  if (database.ok) {
    const st = planets.syncState();
    const cmp = st.ready ? await planets.compareFlagship(settings.get()).catch((e) => ({ matches: false, reason: e.message })) : { matches: false, reason: 'Setting up the database…' };
    copy = { ...st, ...cmp, source: planets.SOURCE };
  }
  res.json({ environment: ENVIRONMENT, storage: storageStatus(), database, copy });
});
app.get('/api/admin/backup', owner, (req, res) => {
  const day = new Date().toISOString().slice(0, 10);
  res.set('Content-Disposition', `attachment; filename="brynn-world-backup-${day}.json"`);
  res.set('Cache-Control', 'no-store');
  res.json(settings.backup());
});
app.post('/api/admin/restore', owner, (req, res) => {
  const error = settings.restore(req.body);
  if (error) return res.status(400).json({ error });
  res.json(settings.masked());
});

// Accounts tab: how many citizens, and the sign-in return addresses to paste into Twitch/Discord.
app.get('/api/admin/accounts', owner, async (req, res) => {
  res.json({
    stats: await accounts.stats(),
    providers: accounts.providersReady(),
    callbacks: { twitch: oauth.callbackUrl(req, 'twitch'), discord: oauth.callbackUrl(req, 'discord') },
  });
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
app.post('/api/admin/test/:which', owner, async (req, res) => {
  const test = tests[req.params.which];
  if (!test) return res.status(404).json({ error: 'Unknown test' });
  clearCache();
  try { res.json({ ok: true, summary: await test() }); }
  catch (e) { res.status(400).json({ ok: false, error: friendly(e) }); }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---- static site ----------------------------------------------------------
// Pages are sent with every script and style link stamped with this build's id (site.js?v=abc123),
// and browsers are told to check for a new page every time. So after an update every visitor gets
// the new files: an old cached copy of the code can never be mixed with a new page.
let BUILD_ID = String(Date.now());
try { BUILD_ID = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/dist/build.json'), 'utf8')).id; } catch { /* dev without a build */ }
const pages = new Map();
function page(file) {
  return (req, res, next) => {
    let html = pages.get(file);
    if (!html) {
      try { html = fs.readFileSync(path.join(ROOT, 'public', file), 'utf8'); } catch (e) { return next(e); }
      html = html.replace(/((?:src|href)="\/(?:dist|css)\/[^"?]+\.(?:js|css))"/g, `$1?v=${BUILD_ID}"`);
      pages.set(file, html);
    }
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(html);
  };
}
app.get(['/', '/index.html'], page('index.html'));
app.get(['/build', '/build/', '/build/index.html'], page('build/index.html'));
app.get(['/admin', '/admin/', '/admin/index.html'], page('admin/index.html'));
app.get(['/account', '/account/', '/account/index.html'], page('account/index.html'));
app.get(['/create', '/create/', '/create/index.html'], page('create/index.html'));
app.get(['/mission-control', '/mission-control/'], page('mission/index.html'));
// The universe map (one page; the script picks the view from the address)
app.get(['/universe', '/universe/', '/universe/list', '/universe/open'], page('universe/index.html'));
app.get(['/universe/g/:slug', '/universe/g/:slug/'], (req, res, next) => (/^[a-z0-9-]{2,32}$/.test(req.params.slug) ? page('universe/index.html')(req, res, next) : next()));

// Terms and Privacy. Kept in server/legal/ and filled in with the contact email from the admin page.
const LEGAL_UPDATED = '18 December 2026'; // change when the wording of either page changes
const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function legalPage(file) {
  const raw = fs.readFileSync(path.join(ROOT, 'server/legal', file), 'utf8').replace(/((?:src|href)="\/(?:dist|css)\/[^"?]+\.(?:js|css))"/g, `$1?v=${BUILD_ID}"`);
  return (req, res) => {
    const email = settings.get().legal?.contactEmail;
    const contact = email
      ? `by email at <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`
      : 'through the 🚩 Report button on any planet';
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(raw.replaceAll('{{CONTACT}}', contact).replaceAll('{{UPDATED}}', LEGAL_UPDATED));
  };
}
app.get(['/terms', '/terms/'], legalPage('terms.html'));
app.get(['/privacy', '/privacy/'], legalPage('privacy.html'));
// Planet Studio. Brynn.World's studio is its admin page; other planets use the studio page.
app.get(['/studio', '/studio/'], (req, res) => res.redirect(302, '/account#planets'));
app.get(['/studio/:slug', '/studio/:slug/'], (req, res, next) => (req.params.slug.toLowerCase() === planets.FLAGSHIP ? page('admin/index.html') : page('studio/index.html'))(req, res, next));
// /p/<planet> is the same page as the homepage; the page reads the planet name from the address.
app.get(['/p/:slug', '/p/:slug/'], (req, res, next) => (planets.SLUG_RE.test(req.params.slug.toLowerCase()) ? page('index.html')(req, res, next) : next()));
app.use(express.static(path.join(ROOT, 'public'), {
  extensions: ['html'],
  setHeaders(res, file) { // shared code chunks have their content in their name, so they never change
    if (file.includes(`${path.sep}dist${path.sep}chunks${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    else if (file.endsWith('.woff2')) res.set('Cache-Control', 'public, max-age=2592000'); // fonts: 30 days
  },
}));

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
  universe.startVisitCounter();
  if (db.configured()) {
    // Create/upgrade the database tables, then copy Brynn.World in. Runs after the site is already
    // up, and a problem here never stops the site: it keeps running from settings.json.
    migrateUp()
      .then(() => { planets.markReady(); planets.scheduleSync(settings); return loadReserved(); })
      .catch((e) => console.warn('[db] setup failed, the site keeps using settings.json:', e.message));
  }
});

// On shutdown (a new deploy), write the visits counted in the last minute before stopping.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, () => {
    const stop = () => process.exit(0);
    setTimeout(stop, 3000).unref();
    universe.flushVisits().finally(stop);
  });
}
