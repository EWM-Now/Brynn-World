// Who may change a planet. Every planet has one owner; the owner can add editors.
//
//   owner  – everything, including keys, sign-in settings, backups and the team
//   editor – the planet's look, text, links and merch (not keys, accounts or backups)
//
// Roles come only from planet_members in the database, looked up from the signed-in citizen's
// session; never from anything the browser sends. Brynn.World also still accepts the old admin
// password, which counts as its owner.
import express from 'express';
import * as db from './db.js';
import { currentUser, wrap } from './accounts.js';
import { FLAGSHIP, SLUG_RE } from './planets.js';
import { adminSession } from './auth.js';
import { normalizeWorld } from '../src/world/catalog.js';

const RANK = { member: 1, editor: 2, owner: 3 };
export const atLeast = (role, min) => (RANK[role] || 0) >= RANK[min];

/** The citizen's role on a planet ({ planetId, slug, name, role }), or null. */
export async function planetRole(userId, slug) {
  if (!userId || !db.configured()) return null;
  const { rows: [r] } = await db.getPool().query(
    `select p.id as planet_id, p.slug, p.name, m.role
       from planets p join planet_members m on m.planet_id = p.id
      where lower(p.slug) = lower($1) and m.user_id = $2 and p.status <> 'suspended'`, [slug, userId]);
  return r ? { planetId: r.planet_id, slug: r.slug, name: r.name, role: r.role } : null;
}

/**
 * Who is asking to manage a planet: { role, via: 'password' | 'account', user }, or null.
 * The admin password only ever opens Brynn.World.
 */
export async function access(req, slug) {
  const user = await currentUser(req);
  if (user) {
    const r = await planetRole(user.id, slug).catch(() => null);
    if (r) return { role: r.role, via: 'account', user, planetId: r.planetId };
  }
  if (slug === FLAGSHIP && adminSession(req)) return { role: 'owner', via: 'password', user: null };
  return null;
}

/** Changes must come from this site's own pages (the account cookie is sent on same-site requests). */
export function sameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.get('origin');
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch { /* bad header */ }
    if (host !== req.get('host')) return res.status(403).json({ error: 'That request came from another website.' });
  }
  next();
}

/** Brynn.World's admin API: needs the admin password, or a signed-in owner/editor of the planet. */
export function requireFlagship(min = 'editor') {
  return wrap(async (req, res, next) => {
    const a = await access(req, FLAGSHIP);
    if (!a) return res.status(401).json({ error: 'Please sign in again.' });
    if (!atLeast(a.role, min)) return res.status(403).json({ error: 'Only the planet\'s owner can do that.' });
    req.access = a;
    next();
  });
}

// ---- /api/studio: your planets and their teams -------------------------------------------
export const router = express.Router();
router.use(sameOrigin);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use((req, res, next) => (db.configured() ? next() : res.status(503).json({ error: 'Planets need the database, which isn\'t connected.' })));

// Planets you can manage.
router.get('/', wrap(async (req, res) => {
  const u = await currentUser(req);
  if (!u) return res.status(401).json({ error: 'Please sign in first.' });
  const { rows } = await db.getPool().query(
    `select p.slug, p.name, p.kind, p.visibility, p.status, m.role, p.appearance_published as world
       from planet_members m join planets p on p.id = m.planet_id
      where m.user_id = $1 and m.role in ('owner', 'editor') order by m.role = 'owner' desc, p.name`, [u.id]);
  // world: the published look, so the account page can draw each planet's icon
  res.json({ planets: rows.map((r) => ({ ...r, world: normalizeWorld(r.world) })) });
}));

// Everything under /:slug needs a role on that planet. Planets you're not on look like they don't exist.
export const onPlanet = (min) => wrap(async (req, res, next) => {
  const slug = String(req.params.slug).toLowerCase();
  if (!SLUG_RE.test(slug)) return res.status(404).json({ error: 'There\'s no planet here.' });
  const a = await access(req, slug);
  if (!a && !(await currentUser(req)) && !(slug === FLAGSHIP && adminSession(req))) return res.status(401).json({ error: 'Please sign in first.' });
  if (!a || !atLeast(a.role, 'editor')) return res.status(404).json({ error: 'There\'s no planet here, or it isn\'t yours.' });
  if (!atLeast(a.role, min)) return res.status(403).json({ error: 'Only the planet\'s owner can do that.' });
  const { rows: [p] } = await db.getPool().query('select id, slug, name, visibility, status from planets where lower(slug) = $1', [slug]);
  if (!p) return res.status(404).json({ error: 'There\'s no planet here.' });
  req.access = a;
  req.planet = p; // every query below uses this id, never one from the request
  next();
});

async function team(planetId) {
  const { rows } = await db.getPool().query(
    `select pr.username, pr.display_name, pr.avatar, m.role, m.created_at
       from planet_members m join profiles pr on pr.user_id = m.user_id
      where m.planet_id = $1 order by m.role = 'owner' desc, m.created_at`, [planetId]);
  return rows.map((r) => ({ username: r.username, displayName: r.display_name || r.username, avatar: r.avatar, role: r.role, since: r.created_at }));
}
const audit = (req, action, meta) => db.getPool().query(
  `insert into audit_log (actor_user_id, planet_id, action, meta) values ($1, $2, $3, $4)`,
  [req.access.user?.id || null, req.planet.id, action, { ...meta, via: req.access.via }]).catch((e) => console.warn('[audit]', e.message));

router.get('/:slug', onPlanet('editor'), wrap(async (req, res) => {
  const { id, ...planet } = req.planet;
  res.json({
    planet, role: req.access.role, via: req.access.via,
    me: req.access.user ? { username: req.access.user.username } : null,
    team: await team(id),
  });
}));

// Owner adds an editor by username.
router.post('/:slug/members', onPlanet('owner'), wrap(async (req, res) => {
  const username = String(req.body?.username || '').trim().replace(/^@/, '');
  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return res.status(400).json({ error: 'That isn\'t a username.' });
  const role = req.body?.role === 'editor' ? 'editor' : null;
  if (!role) return res.status(400).json({ error: 'Pick a role.' });
  const pool = db.getPool();
  const { rows: [u] } = await pool.query(
    `select pr.user_id from profiles pr join users u on u.id = pr.user_id where lower(pr.username) = lower($1) and u.status = 'active'`, [username]);
  if (!u) return res.status(404).json({ error: `Nobody is called @${username}. They need to make an account first.` });
  const { rows: [existing] } = await pool.query('select role from planet_members where planet_id = $1 and user_id = $2', [req.planet.id, u.user_id]);
  if (existing?.role === 'owner') return res.status(400).json({ error: 'That\'s the owner.' });
  await pool.query(
    `insert into planet_members (planet_id, user_id, role) values ($1, $2, $3)
     on conflict (planet_id, user_id) do update set role = excluded.role`, [req.planet.id, u.user_id, role]);
  audit(req, 'team.add', { username, role });
  res.json({ team: await team(req.planet.id) });
}));

// Owner removes someone; an editor can remove themselves (leave). The owner can't be removed.
router.delete('/:slug/members/:username', onPlanet('editor'), wrap(async (req, res) => {
  const username = String(req.params.username);
  const self = req.access.user && req.access.user.username.toLowerCase() === username.toLowerCase();
  if (!self && !atLeast(req.access.role, 'owner')) return res.status(403).json({ error: 'Only the planet\'s owner can do that.' });
  const pool = db.getPool();
  const { rows: [m] } = await pool.query(
    `select m.user_id, m.role from planet_members m join profiles pr on pr.user_id = m.user_id
      where m.planet_id = $1 and lower(pr.username) = lower($2)`, [req.planet.id, username]);
  if (!m) return res.status(404).json({ error: 'They aren\'t on the team.' });
  if (m.role === 'owner') return res.status(400).json({ error: 'The owner can\'t be removed.' });
  await pool.query('delete from planet_members where planet_id = $1 and user_id = $2', [req.planet.id, m.user_id]);
  audit(req, 'team.remove', { username });
  res.json({ team: await team(req.planet.id) });
}));

router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.warn('[studio]', err.message);
  res.status(500).json({ error: 'Something went wrong. Try again in a minute.' });
});
