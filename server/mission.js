// Mission Control (Phase 1, step 10): the staff side of the universe.
//
//   POST /api/reports                    anyone reports a planet (rate-limited; no addresses stored)
//   /api/mission/*                       staff only:
//     GET  overview                      counts for the dashboard
//     GET  reports?status=open           reports, newest first
//     POST reports/:id                   { status: 'actioned' | 'dismissed', note }
//     GET  planets?q=                    find planets
//     POST planets/:slug/suspend         take a planet down { reason }   (one click in the page)
//     POST planets/:slug/restore         put it back
//     GET  users?q=                      find citizens
//     POST users/:username/suspend       pause a citizen { reason, planets } (signs them out everywhere)
//     POST users/:username/restore
//     GET/POST/DELETE reserved[/:name]   names nobody can take
//     GET  audit?planet=&action=&before= the activity log
//     POST planets/:slug/feature         { featured: true | false }  (shown in "Featured")
//     POST planets/:slug/galaxy          { galaxy: 'short-name' | '' }  (staff may use official galaxies)
//     GET  galaxies                      every galaxy, with planet counts
//     POST galaxies                      add one { slug, name, emoji, description, theme, official, sort }
//     POST galaxies/:slug                change one (same fields, not the short name)
//
// Staff = a signed-in citizen with users.is_platform_admin (Brynn's account), or the admin password
// (the site operator). Brynn.World itself and staff accounts can't be taken down from here.
// Every action is written to audit_log. Nothing is deleted.
import crypto from 'node:crypto';
import express from 'express';
import * as db from './db.js';
import { SESSION_SECRET } from './config.js';
import { currentUser, wrap } from './accounts.js';
import { sameOrigin } from './roles.js';
import { adminSession } from './auth.js';
import { FLAGSHIP, SLUG_RE } from './planets.js';
import { loadReserved } from './reserved.js';
import { clip, line } from './validate.js';
import { listGalaxies, cleanGalaxy, GALAXY_SLUG_RE } from './galaxies.js';
import { normalizeWorld } from '../src/world/catalog.js';

export const REPORT_REASONS = {
  spam: 'Spam or scam',
  hateful: 'Hateful or violent',
  sexual: 'Sexual content',
  harassment: 'Bullying or harassment',
  personal: 'Shares someone\'s private info',
  impersonation: 'Pretending to be someone else',
  other: 'Something else',
};

const ipHash = (req) => crypto.createHmac('sha256', SESSION_SECRET).update(`report-ip:${req.ip}`).digest('hex').slice(0, 24);
const needDb = (req, res, next) => (db.configured() ? next() : res.status(503).json({ error: 'This needs the database, which isn\'t connected.' }));
// Requests with a body must be JSON (a plain cross-site form can't send that). Empty ones are fine.
const hasBody = (req) => Boolean(req.headers['content-type']) || Number(req.headers['content-length']) > 0 || Boolean(req.headers['transfer-encoding']);
const jsonOnly = (req, res, next) => (req.method === 'GET' || !hasBody(req) || req.is('application/json') ? next() : res.status(415).json({ error: 'Bad request' }));

// ---- reports from visitors --------------------------------------------------------------------
const reportHits = new Map(); // ip hash -> count this hour
setInterval(() => reportHits.clear(), 3600_000).unref();

export const publicRouter = express.Router();
publicRouter.post('/api/reports', sameOrigin, needDb, jsonOnly, wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const h = ipHash(req);
  const n = (reportHits.get(h) || 0) + 1;
  reportHits.set(h, n);
  if (n > 5) return res.status(429).json({ error: 'Thanks! We\'ve got your reports. Please wait a while before sending more.' });
  const b = req.body || {};
  const slug = String(b.slug || '').toLowerCase();
  if (!REPORT_REASONS[b.reason]) return res.status(400).json({ error: 'Pick a reason.' });
  const details = clip(b.details, 500);
  const pool = db.getPool();
  const { rows: [p] } = await pool.query(
    `select id from planets where lower(slug) = $1 and status = 'published' and visibility = 'public'`, [SLUG_RE.test(slug) ? slug : '']);
  if (!p) return res.status(404).json({ error: 'There\'s no planet here.' });
  const u = await currentUser(req);
  // The same person reporting the same planet again (while the first is open) just counts once:
  // signed-in people by their account, visitors by their (hashed) address.
  const { rows: [dup] } = await pool.query(
    u ? `select 1 from reports where planet_id = $1 and status = 'open' and reporter_user_id = $2`
      : `select 1 from reports where planet_id = $1 and status = 'open' and reporter_user_id is null and reporter_ip_hash = $2`,
    [p.id, u ? u.id : h]);
  if (!dup) {
    await pool.query(
      `insert into reports (reporter_user_id, target_type, target_id, planet_id, reason, details, reporter_ip_hash)
       values ($1, 'planet', $2, $3, $4, $5, $6)`, [u?.id || null, slug, p.id, b.reason, details, h]);
  }
  res.json({ ok: true });
}));

// ---- staff ---------------------------------------------------------------------------------------------
/** Who is asking, if they're staff: { via, user }. */
export async function staffOf(req) {
  const u = await currentUser(req);
  if (u?.is_platform_admin) return { via: 'account', user: u };
  if (adminSession(req)) return { via: 'password', user: null };
  return null;
}

export const router = express.Router();
router.use(sameOrigin, needDb, jsonOnly);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use(wrap(async (req, res, next) => {
  const s = await staffOf(req);
  if (!s) return res.status((await currentUser(req)) ? 403 : 401).json({ error: 'Mission Control is for staff only.' });
  req.staff = s;
  next();
}));

const audit = (q, req, action, { planetId = null, target = null, meta = {} } = {}) => q.query(
  `insert into audit_log (actor_user_id, planet_id, action, target, meta) values ($1, $2, $3, $4, $5)`,
  [req.staff.user?.id || null, planetId, action, target, { ...meta, via: req.staff.via }]);

router.get('/overview', wrap(async (req, res) => {
  const { rows: [c] } = await db.getPool().query(`select
      (select count(*) from reports where status = 'open')::int as open_reports,
      (select count(*) from planets)::int as planets,
      (select count(*) from planets where status = 'suspended')::int as planets_down,
      (select count(*) from users where status <> 'deleted')::int as citizens,
      (select count(*) from users where status = 'suspended')::int as citizens_paused,
      (select count(*) from reserved_names)::int as reserved`);
  res.json({
    counts: c,
    me: req.staff.user ? { username: req.staff.user.username, via: 'account' } : { username: null, via: 'password' },
    reasons: REPORT_REASONS,
  });
}));

// Reports
router.get('/reports', wrap(async (req, res) => {
  const status = ['open', 'actioned', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
  const { rows } = await db.getPool().query(
    `select r.id, r.reason, r.details, r.status, r.created_at, r.resolved_at, r.resolution_note, r.target_id,
            p.slug, p.name as planet_name, p.status as planet_status, p.visibility,
            rp.username as reporter, sp.username as resolved_by,
            (select count(*) from reports r2 where r2.planet_id = r.planet_id and r2.status = 'open')::int as open_for_planet
       from reports r left join planets p on p.id = r.planet_id
       left join profiles rp on rp.user_id = r.reporter_user_id left join profiles sp on sp.user_id = r.resolved_by
      where r.status = $1 order by r.created_at desc limit 200`, [status]);
  res.json({ reports: rows });
}));

router.post('/reports/:id', wrap(async (req, res) => {
  const status = req.body?.status;
  if (!['actioned', 'dismissed'].includes(status)) return res.status(400).json({ error: 'Pick done or dismiss.' });
  if (!/^[0-9a-f-]{36}$/.test(req.params.id)) return res.status(404).json({ error: 'No such report.' });
  const pool = db.getPool();
  const { rows: [r] } = await pool.query(
    `update reports set status = $2, resolved_at = now(), resolved_by = $3, resolution_note = $4
      where id = $1 returning planet_id, target_id`, [req.params.id, status, req.staff.user?.id || null, line(req.body?.note, 300)]);
  if (!r) return res.status(404).json({ error: 'No such report.' });
  await audit(pool, req, `mission.report_${status}`, { planetId: r.planet_id, target: r.target_id });
  res.json({ ok: true });
}));

// Planets
router.get('/planets', wrap(async (req, res) => {
  const q = line(req.query.q, 40).toLowerCase();
  const { rows } = await db.getPool().query(
    `select p.slug, p.name, p.kind, p.visibility, p.status, p.created_at, p.published_at, p.suspended_at, p.suspended_reason,
            p.featured_at, g.slug as galaxy, p.appearance_published as world,
            o.username as owner, (select count(*) from reports r where r.planet_id = p.id and r.status = 'open')::int as open_reports
       from planets p left join profiles o on o.user_id = p.owner_user_id left join galaxies g on g.id = p.galaxy_id
      where $1 = '' or lower(p.slug) like '%' || $1 || '%' or lower(p.name) like '%' || $1 || '%' or lower(o.username) like '%' || $1 || '%'
      order by p.status = 'suspended' desc, open_reports desc, p.created_at desc limit 100`, [q]);
  // world: the published look, for each planet's portrait
  res.json({ planets: rows.map((r) => ({ ...r, world: normalizeWorld(r.world) })) });
}));

async function planetBySlug(slug) {
  slug = String(slug).toLowerCase();
  if (!SLUG_RE.test(slug)) return null;
  const { rows: [p] } = await db.getPool().query('select id, slug, status, published_at from planets where lower(slug) = $1', [slug]);
  return p || null;
}

router.post('/planets/:slug/suspend', wrap(async (req, res) => {
  const p = await planetBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'No such planet.' });
  if (p.slug === FLAGSHIP) return res.status(400).json({ error: 'Brynn.World can\'t be taken down from here.' });
  const reason = line(req.body?.reason, 300);
  const client = await db.getPool().connect();
  try {
    await client.query('begin');
    await client.query(`update planets set status = 'suspended', suspended_at = now(), suspended_reason = $2, updated_at = now() where id = $1`, [p.id, reason]);
    // Its open reports are dealt with.
    await client.query(`update reports set status = 'actioned', resolved_at = now(), resolved_by = $2, resolution_note = 'Planet taken down'
                         where planet_id = $1 and status = 'open'`, [p.id, req.staff.user?.id || null]);
    await audit(client, req, 'mission.planet_suspend', { planetId: p.id, target: p.slug, meta: { reason } });
    await client.query('commit');
  } catch (e) { await client.query('rollback').catch(() => {}); throw e; } finally { client.release(); }
  res.json({ ok: true, status: 'suspended' });
}));

router.post('/planets/:slug/restore', wrap(async (req, res) => {
  const p = await planetBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'No such planet.' });
  if (p.status !== 'suspended') return res.status(400).json({ error: 'That planet isn\'t taken down.' });
  const status = p.published_at ? 'published' : 'draft';
  const pool = db.getPool();
  await pool.query(`update planets set status = $2, suspended_at = null, suspended_reason = '', updated_at = now() where id = $1`, [p.id, status]);
  await audit(pool, req, 'mission.planet_restore', { planetId: p.id, target: p.slug });
  res.json({ ok: true, status });
}));

router.post('/planets/:slug/feature', wrap(async (req, res) => {
  const p = await planetBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'No such planet.' });
  const featured = req.body?.featured === true;
  const pool = db.getPool();
  const { rows: [r] } = await pool.query(
    `update planets set featured_at = case when $2 then coalesce(featured_at, now()) else null end where id = $1 returning featured_at`,
    [p.id, featured]);
  await audit(pool, req, featured ? 'mission.planet_feature' : 'mission.planet_unfeature', { planetId: p.id, target: p.slug });
  res.json({ ok: true, featuredAt: r.featured_at });
}));

router.post('/planets/:slug/galaxy', wrap(async (req, res) => {
  const p = await planetBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'No such planet.' });
  const slug = String(req.body?.galaxy ?? '').toLowerCase();
  const pool = db.getPool();
  let galaxyId = null;
  if (slug) {
    const { rows: [g] } = await pool.query('select id from galaxies where slug = $1', [GALAXY_SLUG_RE.test(slug) ? slug : '']);
    if (!g) return res.status(400).json({ error: 'No such galaxy.' });
    galaxyId = g.id;
  }
  await pool.query('update planets set galaxy_id = $2 where id = $1', [p.id, galaxyId]);
  await audit(pool, req, 'mission.planet_galaxy', { planetId: p.id, target: p.slug, meta: { galaxy: slug } });
  res.json({ ok: true, galaxy: slug });
}));

// Galaxies. Never deleted from here (planets point at them); rename or move them instead.
router.get('/galaxies', wrap(async (req, res) => {
  res.json({ galaxies: await listGalaxies(db.getPool()) });
}));

router.post('/galaxies', wrap(async (req, res) => {
  let g;
  try { g = cleanGalaxy(req.body); } catch (e) { return res.status(400).json({ error: e.message }); }
  const pool = db.getPool();
  const { rowCount } = await pool.query(
    `insert into galaxies (slug, name, emoji, description, theme, is_official, sort) values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (slug) do nothing`, [g.slug, g.name, g.emoji, g.description, g.theme, g.official, g.sort]);
  if (!rowCount) return res.status(400).json({ error: 'There\'s already a galaxy with that short name.' });
  await audit(pool, req, 'mission.galaxy_add', { target: g.slug, meta: { name: g.name, official: g.official } });
  res.json({ ok: true });
}));

router.post('/galaxies/:slug', wrap(async (req, res) => {
  const slug = String(req.params.slug).toLowerCase();
  let g;
  try { g = cleanGalaxy(req.body, { slugFixed: true }); } catch (e) { return res.status(400).json({ error: e.message }); }
  const pool = db.getPool();
  const { rowCount } = await pool.query(
    `update galaxies set name = $2, emoji = $3, description = $4, theme = $5, is_official = $6, sort = $7 where slug = $1`,
    [GALAXY_SLUG_RE.test(slug) ? slug : '', g.name, g.emoji, g.description, g.theme, g.official, g.sort]);
  if (!rowCount) return res.status(404).json({ error: 'No such galaxy.' });
  await audit(pool, req, 'mission.galaxy_edit', { target: slug, meta: { name: g.name, official: g.official } });
  res.json({ ok: true });
}));

// Citizens. Emails are never shown here: staff see usernames only.
router.get('/users', wrap(async (req, res) => {
  const q = line(req.query.q, 40).toLowerCase();
  const { rows } = await db.getPool().query(
    `select pr.username, pr.display_name, pr.avatar, u.status, u.is_platform_admin as staff, u.created_at, u.last_login_at,
            u.suspended_at, u.suspended_reason,
            (select string_agg(p.slug, ' ' order by p.created_at) from planet_members m join planets p on p.id = m.planet_id
              where m.user_id = u.id and m.role = 'owner') as planets
       from users u join profiles pr on pr.user_id = u.id
      where u.status <> 'deleted' and ($1 = '' or lower(pr.username) like '%' || $1 || '%' or lower(pr.display_name) like '%' || $1 || '%')
      order by u.status = 'suspended' desc, u.created_at desc limit 100`, [q]);
  res.json({ users: rows });
}));

async function userByName(username) {
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return null;
  const { rows: [u] } = await db.getPool().query(
    `select u.id, u.status, u.is_platform_admin, pr.username from users u join profiles pr on pr.user_id = u.id
      where lower(pr.username) = lower($1)`, [username]);
  return u || null;
}

router.post('/users/:username/suspend', wrap(async (req, res) => {
  const u = await userByName(req.params.username);
  if (!u || u.status === 'deleted') return res.status(404).json({ error: 'Nobody has that username.' });
  if (u.is_platform_admin || u.username.toLowerCase() === FLAGSHIP) return res.status(400).json({ error: 'Staff accounts can\'t be paused from here.' });
  const reason = line(req.body?.reason, 300);
  const alsoPlanets = req.body?.planets === true;
  const client = await db.getPool().connect();
  let planets = [];
  try {
    await client.query('begin');
    await client.query(`update users set status = 'suspended', suspended_at = now(), suspended_reason = $2, updated_at = now() where id = $1`, [u.id, reason]);
    await client.query('delete from sessions where user_id = $1', [u.id]); // signed out everywhere
    if (alsoPlanets) {
      ({ rows: planets } = await client.query(
        `update planets set status = 'suspended', suspended_at = now(), suspended_reason = $2, updated_at = now()
          where owner_user_id = $1 and status <> 'suspended' and lower(slug) <> $3 returning id, slug`, [u.id, reason, FLAGSHIP]));
      for (const p of planets) await audit(client, req, 'mission.planet_suspend', { planetId: p.id, target: p.slug, meta: { reason, withOwner: u.username } });
    }
    await audit(client, req, 'mission.user_suspend', { target: u.username, meta: { reason, planets: planets.map((p) => p.slug) } });
    await client.query('commit');
  } catch (e) { await client.query('rollback').catch(() => {}); throw e; } finally { client.release(); }
  res.json({ ok: true, planets: planets.map((p) => p.slug) });
}));

router.post('/users/:username/restore', wrap(async (req, res) => {
  const u = await userByName(req.params.username);
  if (!u || u.status !== 'suspended') return res.status(400).json({ error: 'That citizen isn\'t paused.' });
  const pool = db.getPool();
  await pool.query(`update users set status = 'active', suspended_at = null, suspended_reason = '', updated_at = now() where id = $1`, [u.id]);
  await audit(pool, req, 'mission.user_restore', { target: u.username });
  res.json({ ok: true });
}));

// Reserved names
router.get('/reserved', wrap(async (req, res) => {
  const { rows } = await db.getPool().query(
    `select r.name, r.note, r.created_at, pr.username as added_by from reserved_names r
       left join profiles pr on pr.user_id = r.created_by order by r.name`);
  res.json({ reserved: rows });
}));
router.post('/reserved', wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,32}$/.test(name)) return res.status(400).json({ error: 'Use 2–32 letters, numbers, - or _.' });
  const pool = db.getPool();
  const { rowCount } = await pool.query(`insert into reserved_names (name, note, created_by) values ($1, $2, $3) on conflict (name) do nothing`,
    [name, line(req.body?.note, 200), req.staff.user?.id || null]);
  if (!rowCount) return res.status(400).json({ error: 'That name is already reserved.' });
  await audit(pool, req, 'mission.reserve_add', { target: name });
  await loadReserved();
  // Already in use? Reserving doesn't take it away; staff are told so.
  const { rows: [used] } = await pool.query(
    `select (select slug from planets where lower(slug) = $1) as planet, (select username from profiles where lower(username) = $1) as username`, [name]);
  res.json({ ok: true, inUse: used.planet || used.username ? { planet: used.planet, username: used.username } : null });
}));
router.delete('/reserved/:name', wrap(async (req, res) => {
  const pool = db.getPool();
  const { rowCount } = await pool.query('delete from reserved_names where name = $1', [String(req.params.name).toLowerCase()]);
  if (!rowCount) return res.status(404).json({ error: 'That name isn\'t reserved.' });
  await audit(pool, req, 'mission.reserve_remove', { target: String(req.params.name).toLowerCase() });
  await loadReserved();
  res.json({ ok: true });
}));

// Activity log
router.get('/audit', wrap(async (req, res) => {
  const planet = line(req.query.planet, 32).toLowerCase();
  const action = line(req.query.action, 40).toLowerCase().replace(/[^a-z_.]/g, '');
  const before = /^\d{1,18}$/.test(req.query.before || '') ? req.query.before : null;
  const { rows } = await db.getPool().query(
    `select a.id, a.action, a.target, a.meta, a.created_at, pr.username as actor, p.slug as planet
       from audit_log a left join profiles pr on pr.user_id = a.actor_user_id left join planets p on p.id = a.planet_id
      where ($1 = '' or lower(p.slug) = $1) and ($2 = '' or a.action like $2 || '%') and ($3::bigint is null or a.id < $3::bigint)
      order by a.id desc limit 50`, [planet, action, before]);
  res.json({ entries: rows, more: rows.length === 50 ? rows[rows.length - 1].id : null });
}));

router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.warn('[mission]', err.message);
  res.status(500).json({ error: 'Something went wrong. Try again in a minute.' });
});
