// Citizen accounts: sign-up, sign-in and the "my account" API.
//
// - Sign-in with Twitch or Discord lives in oauth.js; email + password lives here.
// - Passwords are stored only as scrypt hashes. Sessions are random tokens in an HttpOnly cookie;
//   the database keeps only a SHA-256 of each token, so a leaked database can't be used to sign in.
// - Everyone confirms they are 13 or older when their account is made (no birth date is stored).
import { reservedByStaff } from './reserved.js';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import express from 'express';
import { SESSION_SECRET } from './config.js';
import * as db from './db.js';
import * as settings from './settings.js';
import { FLAGSHIP } from './planets.js';

const scrypt = promisify(crypto.scrypt);

export const SESSION_COOKIE = 'bw_session';
const PENDING_COOKIE = 'bw_pending';
const SESSION_DAYS = 30;
export const USERNAME_RE = /^[A-Za-z0-9_]{3,24}$/;
const EMAIL_RE = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,180}\.[^\s@<>".]{2,24}$/;
export const AVATARS = ['star', 'moon', 'planet', 'rocket', 'comet', 'alien', 'cat', 'fox', 'frog', 'bunny', 'bear', 'ghost', 'flower', 'mushroom', 'crystal', 'sparkles'];
const RESERVED = new Set(['admin', 'administrator', 'mod', 'moderator', 'mods', 'support', 'staff', 'help', 'root', 'system',
  'official', 'universe', 'api', 'www', 'brynn', 'brynnworld', 'brynn_world', 'owner', 'team', 'security', 'null', 'undefined',
  'everyone', 'here', 'twitch', 'discord', 'account', 'login', 'signup', 'settings', 'mission_control', 'missioncontrol']);

// ---- small helpers -------------------------------------------------------------------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest();
const hmac = (s) => crypto.createHmac('sha256', SESSION_SECRET).update(s).digest('base64url');
const clip = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);

export function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
export function setCookie(req, res, name, value, maxAgeSec) {
  const secure = req.secure ? '; Secure' : '';
  res.append('Set-Cookie', `${name}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}${secure}`);
}
export const clearCookie = (req, res, name) => setCookie(req, res, name, '', 0);

/** A small signed, expiring value for a cookie (sign-in state, an account waiting to be finished). */
export function sealed(obj, minutes) {
  const payload = Buffer.from(JSON.stringify({ ...obj, exp: Date.now() + minutes * 60e3 })).toString('base64url');
  return `${payload}.${hmac(payload)}`;
}
export function unseal(tok) {
  const [payload, sig] = String(tok || '').split('.');
  if (!payload || !sig) return null;
  const expected = hmac(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const v = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return v.exp > Date.now() ? v : null;
  } catch { return null; }
}

/** Counts tries per key (an IP address, an email) and says no after too many in the window. */
function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (now - v.t > windowMs) hits.delete(k); }, windowMs).unref();
  return {
    blocked(key) { const h = hits.get(key); return Boolean(h && Date.now() - h.t <= windowMs && h.n >= max); },
    hit(key) {
      const h = hits.get(key);
      if (!h || Date.now() - h.t > windowMs) hits.set(key, { n: 1, t: Date.now() }); else h.n++;
    },
    reset(key) { hits.delete(key); },
  };
}
const perIp = limiter(30, 15 * 60e3);       // sign-in / sign-up attempts from one address
const perEmail = limiter(8, 15 * 60e3);     // wrong passwords for one email
const newAccounts = limiter(5, 60 * 60e3);  // accounts made from one address per hour
export const tooMany = (res) => res.status(429).json({ error: 'Too many tries. Wait a few minutes and try again.' });
export const ipBlocked = (req) => perIp.blocked(req.ip);
export const ipHit = (req) => perIp.hit(req.ip);

// ---- passwords -------------------------------------------------------------------------
const SCRYPT = { N: 16384, r: 8, p: 1, len: 32 };
export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, SCRYPT.len, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}
// Checked against for unknown emails too, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = await hashPassword(crypto.randomBytes(16).toString('hex'));
export async function checkPassword(pw, stored) {
  const [kind, N, r, p, salt, key] = String(stored || DUMMY_HASH).split('$');
  if (kind !== 'scrypt') return false;
  const want = Buffer.from(key, 'base64');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p, maxmem: 64 * 1024 * 1024 });
  return crypto.timingSafeEqual(got, want) && Boolean(stored);
}
function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 8) return 'Use a password with at least 8 characters.';
  if (pw.length > 200) return 'That password is too long.';
  return null;
}

// ---- usernames -------------------------------------------------------------------------
export function usernameProblem(name) {
  if (!USERNAME_RE.test(name || '')) return 'Usernames are 3–24 letters, numbers or _ (no spaces).';
  if (RESERVED.has(name.toLowerCase()) || reservedByStaff(name)) return 'That username is reserved. Try another one.';
  return null;
}
/** Turn a Twitch/Discord name into a username suggestion that fits the rules. */
export function suggestUsername(raw) {
  let s = String(raw || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 24);
  if (s.length < 3) s = `citizen_${crypto.randomInt(1000, 9999)}`;
  if (RESERVED.has(s.toLowerCase()) || reservedByStaff(s)) s = `${s.slice(0, 19)}_${crypto.randomInt(100, 999)}`;
  return s;
}
async function usernameTaken(q, name, exceptUserId = null) {
  const { rows } = await q.query('select user_id from profiles where lower(username) = lower($1)', [name]);
  return rows.length > 0 && rows[0].user_id !== exceptUserId;
}

// ---- sessions --------------------------------------------------------------------------
/** Sign this person in: a fresh random token in the cookie, its hash in the database. */
export async function startSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const pool = db.getPool();
  await pool.query(
    `insert into sessions (token_hash, user_id, expires_at, ip_hash, user_agent, last_seen_at)
     values ($1, $2, now() + make_interval(days => $3), $4, $5, now())`,
    [sha256(token), userId, SESSION_DAYS, hmac(`ip:${req.ip}`).slice(0, 16), clip(req.get('user-agent'), 200)],
  );
  await pool.query('update users set last_login_at = now() where id = $1', [userId]);
  // Old, expired sessions are tidied away now and then.
  if (Math.random() < 0.05) pool.query('delete from sessions where expires_at < now()').catch(() => {});
  setCookie(req, res, SESSION_COOKIE, token, SESSION_DAYS * 86400);
  clearCookie(req, res, PENDING_COOKIE);
}

/** The signed-in citizen, or null. Never throws (a database problem just means "signed out"). */
export async function currentUser(req) {
  if (req._user !== undefined) return req._user;
  req._user = null;
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || !db.configured()) return null;
  try {
    const pool = db.getPool();
    const { rows: [u] } = await pool.query(
      `select s.id as session_id, s.last_seen_at, u.id, u.email, u.password_hash is not null as has_password,
              u.is_platform_admin, u.created_at, p.username, p.display_name, p.avatar
         from sessions s join users u on u.id = s.user_id left join profiles p on p.user_id = u.id
        where s.token_hash = $1 and s.expires_at > now() and u.status = 'active'`,
      [sha256(token)],
    );
    if (!u) return null;
    // Keep active people signed in: push the expiry forward at most once a day.
    if (!u.last_seen_at || Date.now() - new Date(u.last_seen_at) > 86400e3) {
      pool.query(`update sessions set last_seen_at = now(), expires_at = now() + make_interval(days => $2) where id = $1`,
        [u.session_id, SESSION_DAYS]).catch(() => {});
    }
    req._user = u;
    return u;
  } catch (e) {
    console.warn('[accounts]', e.message);
    return null;
  }
}

// ---- making an account -----------------------------------------------------------------
export const signupsOpen = () => settings.get().accounts?.signupsOpen !== false;
const planetsOpen = () => settings.get().accounts?.planetsOpen !== false;

/**
 * Create a citizen: user + profile (+ the Twitch/Discord identity they signed in with).
 * Returns { id } or { error }.
 */
async function createCitizen(req, { email = null, password = null, username, displayName, avatar, identity = null }) {
  if (!signupsOpen()) return { error: 'New accounts are paused right now. Check back soon!' };
  if (newAccounts.blocked(req.ip)) return { error: 'Too many new accounts from here. Try again later.' };
  const problem = usernameProblem(username);
  if (problem) return { error: problem };
  const passwordHash = password ? await hashPassword(password) : null;
  const client = await db.getPool().connect();
  try {
    await client.query('begin');
    if (await usernameTaken(client, username)) { await client.query('rollback'); return { error: 'That username is taken. Try another one.' }; }
    if (email) {
      const { rows } = await client.query('select 1 from users where lower(email) = lower($1)', [email]);
      if (rows.length) { await client.query('rollback'); return { error: 'There\'s already an account with that email. Try signing in.' }; }
    }
    const { rows: [u] } = await client.query(
      `insert into users (email, password_hash, age_confirmed_at) values ($1, $2, now()) returning id`, [email, passwordHash]);
    await client.query(`insert into profiles (user_id, username, display_name, avatar) values ($1, $2, $3, $4)`,
      [u.id, username, displayName || username, AVATARS.includes(avatar) ? avatar : 'star']);
    if (identity) {
      await client.query(
        `insert into auth_identities (user_id, provider, provider_user_id, provider_username, last_used_at) values ($1, $2, $3, $4, now())`,
        [u.id, identity.provider, identity.id, identity.username]);
    }
    await client.query(`insert into audit_log (actor_user_id, action, target, meta) values ($1, 'account.create', $2, $3)`,
      [u.id, `user:${u.id}`, JSON.stringify({ via: identity?.provider || 'email' })]);
    await client.query('commit');
    newAccounts.hit(req.ip);
    return { id: u.id };
  } catch (e) {
    await client.query('rollback').catch(() => {});
    if (e.code === '23505') return { error: 'That username or account is already taken. Try another one.' };
    throw e;
  } finally {
    client.release();
  }
}

// An account started with Twitch/Discord, waiting for its username + 13+ confirmation.
export function setPending(req, res, identity, next) {
  setCookie(req, res, PENDING_COOKIE, sealed({ ...identity, next }, 20), 20 * 60);
}
const readPending = (req) => unseal(readCookie(req, PENDING_COOKIE));

// ---- what the browser sees ---------------------------------------------------------------
async function me(u) {
  const { rows } = await db.getPool().query(
    'select provider, provider_username from auth_identities where user_id = $1 order by created_at', [u.id]);
  return {
    username: u.username,
    displayName: u.display_name || u.username,
    avatar: u.avatar,
    email: u.email || '',
    hasPassword: u.has_password,
    identities: rows.map((r) => ({ provider: r.provider, username: r.provider_username || '' })),
    since: u.created_at,
    staff: Boolean(u.is_platform_admin), // can open Mission Control
  };
}

// ---- the routes ----------------------------------------------------------------------------
export const router = express.Router();
// Express 4 doesn't catch errors from async handlers by itself: pass them on to the error handler below.
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
for (const m of ['get', 'post', 'put', 'delete']) {
  const add = router[m].bind(router);
  router[m] = (path, ...handlers) => add(path, ...handlers.map(wrap));
}

// Every change must come from this site's own pages (stops other websites acting for a visitor).
const OWN = ['/me', '/auth']; // this router is mounted on /api: its checks only cover its own addresses
router.use(OWN, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.get('origin');
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch { /* bad header */ }
    if (host !== req.get('host')) return res.status(403).json({ error: 'That request came from another website.' });
  }
  // Changes must be sent as JSON (plain web forms on other sites can't do that). DELETE has no body.
  if (req.method !== 'DELETE' && !req.is('application/json')) return res.status(415).json({ error: 'Bad request' });
  next();
});
router.use(OWN, (req, res, next) => (db.configured() ? next() : res.status(503).json({ error: 'Accounts aren\'t switched on yet.', available: false })));

export function providersReady() {
  const s = settings.get();
  return { twitch: Boolean(s.twitch.clientId && s.twitch.clientSecret), discord: Boolean(s.discord.clientId && s.discord.clientSecret) };
}

router.get('/me', async (req, res) => {
  const u = await currentUser(req);
  if (u) return res.json({ available: true, signedIn: true, user: await me(u), providers: providersReady(), planetsOpen: planetsOpen() });
  const pending = readPending(req);
  res.json({
    available: true, signedIn: false, signupsOpen: signupsOpen(), planetsOpen: planetsOpen(), providers: providersReady(), avatars: AVATARS,
    pending: pending ? { provider: pending.provider, username: suggestUsername(pending.username), displayName: clip(pending.displayName, 40) } : null,
  });
});

router.post('/auth/signup', async (req, res) => {
  if (ipBlocked(req)) return tooMany(res);
  ipHit(req);
  const b = req.body || {};
  const email = clip(b.email, 254).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email doesn\'t look right.' });
  const pwProblem = passwordProblem(b.password);
  if (pwProblem) return res.status(400).json({ error: pwProblem });
  if (b.ageConfirmed !== true) return res.status(400).json({ error: 'You need to be 13 or older to make an account.' });
  const r = await createCitizen(req, { email, password: b.password, username: clip(b.username, 24), displayName: clip(b.displayName, 40), avatar: b.avatar });
  if (r.error) return res.status(400).json({ error: r.error });
  await startSession(req, res, r.id);
  res.json({ ok: true });
});

router.post('/auth/login', async (req, res) => {
  const b = req.body || {};
  const email = clip(b.email, 254).toLowerCase();
  if (ipBlocked(req) || perEmail.blocked(email)) return tooMany(res);
  ipHit(req);
  const { rows: [u] } = await db.getPool().query(`select id, password_hash, status from users where lower(email) = $1`, [email]);
  const ok = await checkPassword(String(b.password || ''), u?.password_hash);
  if (!ok || u.status !== 'active') {
    perEmail.hit(email);
    return res.status(401).json({ error: u && u.status !== 'active' ? 'This account is paused.' : 'That email and password don\'t match.' });
  }
  perEmail.reset(email);
  await startSession(req, res, u.id);
  res.json({ ok: true });
});

// Finish an account started with Twitch/Discord: pick a username and confirm 13+.
router.post('/auth/finish', async (req, res) => {
  if (ipBlocked(req)) return tooMany(res);
  ipHit(req);
  const pending = readPending(req);
  if (!pending) return res.status(400).json({ error: 'That took a little too long. Please sign in again.' });
  const b = req.body || {};
  if (b.ageConfirmed !== true) return res.status(400).json({ error: 'You need to be 13 or older to make an account.' });
  const r = await createCitizen(req, {
    username: clip(b.username, 24), displayName: clip(b.displayName, 40), avatar: b.avatar,
    identity: { provider: pending.provider, id: pending.id, username: pending.username },
  });
  if (r.error) return res.status(400).json({ error: r.error });
  await startSession(req, res, r.id);
  res.json({ ok: true, next: pending.next || '/account' });
});

router.post('/auth/cancel', (req, res) => { clearCookie(req, res, PENDING_COOKIE); res.json({ ok: true }); });

router.post('/auth/logout', async (req, res) => {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await db.getPool().query('delete from sessions where token_hash = $1', [sha256(token)]).catch(() => {});
  clearCookie(req, res, SESSION_COOKIE);
  res.json({ ok: true });
});

// Everything below needs a signed-in citizen.
async function signedIn(req, res, next) {
  if (await currentUser(req)) return next();
  res.status(401).json({ error: 'Please sign in first.' });
}

router.put('/me', signedIn, async (req, res) => {
  const u = req._user;
  const b = req.body || {};
  const username = b.username === undefined ? u.username : clip(b.username, 24);
  if (username !== u.username) {
    if (u.username.toLowerCase() === FLAGSHIP) return res.status(400).json({ error: 'This username owns Brynn.World, so it can\'t be changed.' });
    const problem = usernameProblem(username);
    if (problem) return res.status(400).json({ error: problem });
    if (await usernameTaken(db.getPool(), username, u.id)) return res.status(400).json({ error: 'That username is taken. Try another one.' });
  }
  const displayName = b.displayName === undefined ? u.display_name : clip(b.displayName, 40) || username;
  const avatar = AVATARS.includes(b.avatar) ? b.avatar : u.avatar;
  try {
    await db.getPool().query(`update profiles set username = $2, display_name = $3, avatar = $4, updated_at = now() where user_id = $1`,
      [u.id, username, displayName, avatar]);
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: 'That username is taken. Try another one.' });
    throw e;
  }
  req._user = undefined;
  res.json({ ok: true, user: await me(await currentUser(req)) });
});

// Add (or change) an email + password, so the account can also be opened without Twitch/Discord.
router.put('/me/password', signedIn, async (req, res) => {
  if (ipBlocked(req)) return tooMany(res);
  ipHit(req);
  const u = req._user;
  const b = req.body || {};
  if (u.has_password) {
    const { rows: [row] } = await db.getPool().query('select password_hash from users where id = $1', [u.id]);
    if (!(await checkPassword(String(b.currentPassword || ''), row.password_hash))) return res.status(401).json({ error: 'Your current password isn\'t right.' });
  }
  const email = b.email === undefined ? u.email : clip(b.email, 254).toLowerCase();
  if (!email || !EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email doesn\'t look right.' });
  const pwProblem = passwordProblem(b.password);
  if (pwProblem) return res.status(400).json({ error: pwProblem });
  try {
    await db.getPool().query('update users set email = $2, password_hash = $3, updated_at = now() where id = $1', [u.id, email, await hashPassword(b.password)]);
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: 'Another account already uses that email.' });
    throw e;
  }
  // Every other device gets signed out when the password changes.
  await db.getPool().query('delete from sessions where user_id = $1 and id <> $2', [u.id, u.session_id]);
  req._user = undefined;
  res.json({ ok: true, user: await me(await currentUser(req)) });
});

// Disconnect Twitch or Discord, as long as another way to sign in is left.
router.delete('/me/identities/:provider', signedIn, async (req, res) => {
  const u = req._user;
  const pool = db.getPool();
  const { rows } = await pool.query('select provider from auth_identities where user_id = $1', [u.id]);
  if (!rows.some((r) => r.provider === req.params.provider)) return res.status(404).json({ error: 'That account isn\'t connected.' });
  if (rows.length <= 1 && !u.has_password) {
    return res.status(400).json({ error: 'This is your only way to sign in. Add an email and password first.' });
  }
  await pool.query('delete from auth_identities where user_id = $1 and provider = $2', [u.id, req.params.provider]);
  res.json({ ok: true, user: await me(u) });
});

// ---- your data -----------------------------------------------------------------------------
// Download everything the site keeps about you, as a JSON file. (Password hashes and session
// tokens are left out: they're only useful to an attacker.)
router.get('/me/export', signedIn, async (req, res) => {
  const u = req._user;
  const pool = db.getPool();
  const one = async (sql, args) => (await pool.query(sql, args)).rows;
  const [account] = await one(
    `select u.email, u.status, u.age_confirmed_at, u.created_at, u.last_login_at, u.password_hash is not null as has_password,
            p.username, p.display_name, p.avatar, p.bio, p.created_at as profile_created_at
       from users u join profiles p on p.user_id = u.id where u.id = $1`, [u.id]);
  const data = {
    kind: 'brynn-world-my-data', exportedAt: new Date().toISOString(),
    account,
    signInWith: await one('select provider, provider_username, created_at, last_used_at from auth_identities where user_id = $1', [u.id]),
    sessions: await one('select created_at, last_seen_at, expires_at, user_agent from sessions where user_id = $1 order by created_at', [u.id]),
    planets: await one(
      `select p.slug, p.name, m.role, p.visibility, p.status, p.created_at, p.published_at, s.tagline, s.about, s.socials,
              p.appearance_published as look, p.draft as unpublished_draft,
              (select json_agg(json_build_object('name', b.name, 'type', b.type_id, 'active', b.active, 'shop', b.config_published) order by b.sort)
                 from buildings b where b.planet_id = p.id) as buildings,
              (select json_object_agg(i.provider, i.public_config) from integrations i where i.planet_id = p.id) as links
         from planet_members m join planets p on p.id = m.planet_id left join planet_settings s on s.planet_id = p.id
        where m.user_id = $1 order by p.created_at`, [u.id]),
    reportsYouSent: await one(
      `select r.reason, r.details, r.status, r.created_at, p.slug as planet from reports r left join planets p on p.id = r.planet_id
        where r.reporter_user_id = $1 order by r.created_at`, [u.id]),
    yourActivity: await one(
      `select a.action, a.target, a.created_at, p.slug as planet from audit_log a left join planets p on p.id = a.planet_id
        where a.actor_user_id = $1 order by a.id`, [u.id]),
  };
  res.set('Content-Disposition', `attachment; filename="brynn-world-${u.username}.json"`);
  res.type('application/json').send(JSON.stringify(data, null, 2));
});

// Delete your account for good: your profile, sign-ins, sessions and the planets you own.
// Reports you sent and the activity log keep the event but lose your name (set to null).
// Brynn.World's own account can't be deleted here (it owns the flagship planet).
router.post('/me/delete', signedIn, async (req, res) => {
  if (ipBlocked(req)) return tooMany(res);
  ipHit(req);
  const u = req._user;
  const b = req.body || {};
  if (u.username.toLowerCase() === FLAGSHIP) return res.status(400).json({ error: 'This account owns Brynn.World, so it can\'t be deleted here.' });
  if (String(b.confirm || '').trim().replace(/^@/, '').toLowerCase() !== u.username.toLowerCase()) {
    return res.status(400).json({ error: `Type your username (${u.username}) to confirm.` });
  }
  const pool = db.getPool();
  if (u.has_password) {
    const { rows: [row] } = await pool.query('select password_hash from users where id = $1', [u.id]);
    if (!(await checkPassword(String(b.password || ''), row.password_hash))) return res.status(401).json({ error: 'Your password isn\'t right.' });
  }
  const client = await pool.connect();
  let planetCount = 0;
  try {
    await client.query('begin');
    const { rows: official } = await client.query(`select slug from planets where owner_user_id = $1 and kind <> 'personal'`, [u.id]);
    if (official.length) {
      await client.query('rollback');
      return res.status(400).json({ error: 'This account owns an official planet, so it can\'t be deleted here. Contact the team.' });
    }
    ({ rowCount: planetCount } = await client.query(`delete from planets where owner_user_id = $1 and kind = 'personal'`, [u.id]));
    await client.query('delete from users where id = $1', [u.id]); // profile, sign-ins, sessions, memberships go with it
    await client.query(`insert into audit_log (action, meta) values ('account.deleted', $1)`, [{ planets: planetCount }]);
    await client.query('commit');
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  clearCookie(req, res, SESSION_COOKIE);
  res.json({ ok: true, planetsDeleted: planetCount });
});

// Errors in the routes above come back as a friendly message, never a stack trace.
router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.warn('[accounts]', err.message);
  res.status(err.status === 400 ? 400 : 500).json({ error: err.status === 400 ? 'Bad request' : 'Something went wrong. Try again in a minute.' });
});

/** How many citizens there are (admin page). */
export async function stats() {
  if (!db.configured()) return { available: false };
  try {
    const { rows: [r] } = await db.getPool().query(
      `select count(*)::int as citizens,
              count(*) filter (where created_at > now() - interval '7 days')::int as new_this_week
         from users where status = 'active'`);
    return { available: true, ...r };
  } catch (e) { return { available: false, error: e.message }; }
}
