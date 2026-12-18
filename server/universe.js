// /api/universe: discovery (Phase 2, step 3). Lists of public planets (featured, new, trending, random,
// by galaxy, by interest, name search) and anonymous visit counting.
//
// Rules:
// - Only published, public planets ever appear (the same rule as the public planet page).
// - Official planets (Brynn.World and other team planets) only appear where staff put them: in
//   "featured" if staff featured them, in their galaxy, and in search. Never in new/trending/random.
// - Visits are anonymous totals: each visitor counts once per planet per day, recognised by a scrambled
//   key that only lives in memory for that day. Nothing about any visitor is written anywhere.
import crypto from 'node:crypto';
import express from 'express';
import * as db from './db.js';
import { SESSION_SECRET } from './config.js';
import { wrap } from './accounts.js';
import { sameOrigin } from './roles.js';
import { SLUG_RE, planetForHost } from './planets.js';
import { listGalaxies, GALAXY_SLUG_RE } from './galaxies.js';
import { line } from './validate.js';
import { normalizeWorld, TYPES } from '../src/world/catalog.js';
import { INTERESTS } from '../src/shared/interests.js';

export const router = express.Router();
router.use((req, res, next) => (db.configured() ? next() : res.status(503).json({ error: 'The universe needs the database, which isn\'t connected.' })));

// ---- small helpers ----------------------------------------------------------------------------------
const LISTS = ['featured', 'new', 'trending', 'random', 'all'];
const INTEREST_IDS = new Set(INTERESTS.map((i) => i.id));
const MAX_LIMIT = 48, MAX_OFFSET = 960;

/** Counts requests per key and says no after `max` in the window (in memory, like the sign-in limits). */
function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (now - v.t > windowMs) hits.delete(k); }, windowMs).unref();
  return (key) => {
    const h = hits.get(key), now = Date.now();
    if (!h || now - h.t > windowMs) { hits.set(key, { n: 1, t: now }); return false; }
    return ++h.n > max;
  };
}
const searchLimited = limiter(90, 60e3);  // list/search requests per address per minute
const visitLimited = limiter(120, 60e3);  // visit pings per address per minute

// A short cache for list answers: the same question within 30 s gets the same answer.
const listCache = new Map();
function fromCache(key, ttl, make) {
  const hit = listCache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.p;
  if (listCache.size > 500) listCache.clear();
  const p = make().catch((e) => { listCache.delete(key); throw e; });
  listCache.set(key, { t: Date.now(), p });
  return p;
}
/** Forget cached answers: called after anything that can change which planets are public (see index.js). */
export const clearDiscoveryCache = () => { listCache.clear(); idCache.clear(); };

/** What a list shows of a planet's look: enough to draw its portrait (no decorations, no welcome text). */
function portraitWorld(raw) {
  const { decor, ...w } = normalizeWorld(raw); // eslint-disable-line no-unused-vars
  if (w.identity) {
    const { mark, arrival } = w.identity;
    w.identity = { ...(mark ? { mark } : {}), ...(arrival ? { arrival } : {}) };
    if (!Object.keys(w.identity).length) delete w.identity;
  }
  return w;
}

// ---- GET /api/universe/planets ----------------------------------------------------------------------
// ?list=featured|new|trending|random|all &galaxy=<slug> (or &open=1: in no galaxy) &interest=<id> &q=<name> &limit=24 &offset=0
router.get('/planets', wrap(async (req, res) => {
  if (searchLimited(req.ip)) return res.status(429).json({ error: 'Slow down a little, space traveller.' });
  const started = process.hrtime.bigint();
  const q = line(req.query.q, 40).toLowerCase();
  const galaxy = GALAXY_SLUG_RE.test(String(req.query.galaxy || '')) ? String(req.query.galaxy) : '';
  const open = !galaxy && req.query.open === '1'; // "open space": planets that aren't in any galaxy
  const interest = INTEREST_IDS.has(String(req.query.interest || '')) ? String(req.query.interest) : '';
  let list = LISTS.includes(req.query.list) ? req.query.list : (q || galaxy || open || interest ? 'all' : 'featured');
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit, 10) || 24));
  const offset = list === 'random' ? 0 : Math.min(MAX_OFFSET, Math.max(0, parseInt(req.query.offset, 10) || 0));
  const key = JSON.stringify([list, galaxy, open, interest, q, limit, offset]);
  const body = await fromCache(key, list === 'random' ? 10e3 : 30e3, () => findPlanets({ list, galaxy, open, interest, q, limit, offset }));
  res.set('Cache-Control', 'public, max-age=30');
  res.set('Server-Timing', `db;dur=${(Number(process.hrtime.bigint() - started) / 1e6).toFixed(1)}`);
  res.json(body);
}));

async function findPlanets({ list, galaxy, open, interest, q, limit, offset }) {
  const where = [`p.status = 'published'`, `p.visibility = 'public'`];
  const args = [];
  const arg = (v) => { args.push(v); return `$${args.length}`; };
  // Official planets show up only where staff placed them (featured, their galaxy, search).
  if (['new', 'trending', 'random'].includes(list) || (list === 'all' && !galaxy && !q)) where.push(`p.kind <> 'official'`);
  if (list === 'featured') where.push('p.featured_at is not null');
  if (list === 'trending') where.push('p.visits_7d > 0');
  if (galaxy) where.push(`g.slug = ${arg(galaxy)}`);
  if (open) where.push('p.galaxy_id is null');
  if (interest) where.push(`${arg(interest)} = any(p.interests)`);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const a = arg(like);
    where.push(`(lower(p.name) like ${a} or lower(p.slug) like ${a})`);
  }
  const order = {
    featured: 'p.featured_at desc',
    new: 'p.published_at desc nulls last',
    trending: 'p.visits_7d desc, p.published_at desc',
    random: 'random()',
    all: q ? `(lower(p.name) = ${arg(q)}) desc, p.visits_7d desc, p.name` : 'p.featured_at is null, p.visits_7d desc, p.name',
  }[list];
  const pool = db.getPool();
  const { rows } = await pool.query(
    `select p.id, p.slug, p.name, p.kind, p.interests, p.visits_7d, p.featured_at is not null as featured,
            p.published_at, p.appearance_published as world, s.tagline,
            g.slug as galaxy_slug, g.name as galaxy_name, g.emoji as galaxy_emoji
       from planets p
       left join planet_settings s on s.planet_id = p.id
       left join galaxies g on g.id = p.galaxy_id
      where ${where.join(' and ')}
      order by ${order}
      limit ${arg(limit + 1)} offset ${arg(offset)}`, args);
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  // Where each planet's buildings stand (for its portrait): one query for the whole page.
  const ids = page.map((r) => r.id);
  const { rows: blds } = ids.length ? await pool.query(
    `select planet_id, slot, type_id, lat, lon from buildings
      where planet_id = any($1) and active and visibility = 'public' and lat is not null order by sort`, [ids]) : { rows: [] };
  const byPlanet = new Map();
  for (const b of blds) {
    if (!TYPES[b.type_id]) continue;
    if (!byPlanet.has(b.planet_id)) byPlanet.set(b.planet_id, []);
    byPlanet.get(b.planet_id).push({ id: b.slot, type: b.type_id, lat: b.lat, lon: b.lon });
  }
  return {
    list, more,
    planets: page.map((r) => ({
      slug: r.slug, name: r.name, tagline: r.tagline || '', official: r.kind === 'official', featured: r.featured,
      galaxy: r.galaxy_slug ? { slug: r.galaxy_slug, name: r.galaxy_name, emoji: r.galaxy_emoji } : null,
      interests: r.interests || [], visits7d: r.visits_7d, publishedAt: r.published_at,
      world: portraitWorld(r.world), buildings: byPlanet.get(r.id) || [],
    })),
  };
}

// ---- GET /api/universe/galaxies ---------------------------------------------------------------------
// Every galaxy with how many planets it has and a peek at up to 5 of them (for the map), plus
// "open space": the public planets that aren't in any galaxy.
router.get('/galaxies', wrap(async (req, res) => {
  if (searchLimited(req.ip)) return res.status(429).json({ error: 'Slow down a little, space traveller.' });
  const body = await fromCache('galaxies', 60e3, () => galaxyMap(db.getPool()));
  res.set('Cache-Control', 'public, max-age=60');
  res.json(body);
}));

async function galaxyMap(pool) {
  const galaxies = await listGalaxies(pool);
  const { rows } = await pool.query(
    `select slug, name, world, gslug from (
       select p.slug, p.name, p.appearance_published as world, g.slug as gslug,
              row_number() over (partition by p.galaxy_id order by p.featured_at is null, p.visits_7d desc, p.published_at desc) as n
         from planets p left join galaxies g on g.id = p.galaxy_id
        where p.status = 'published' and p.visibility = 'public' and (p.galaxy_id is not null or p.kind <> 'official')) t
      where n <= 5`);
  const { rows: [open] } = await pool.query(
    `select count(*)::int as n from planets
      where status = 'published' and visibility = 'public' and galaxy_id is null and kind <> 'official'`);
  const peek = (g) => rows.filter((r) => r.gslug === g).map((r) => ({ slug: r.slug, name: r.name, world: portraitWorld(r.world) }));
  return {
    galaxies: galaxies.map((g) => ({ ...g, preview: peek(g.slug) })),
    openSpace: { planets: open.n, preview: peek(null) },
  };
}

// ---- POST /api/universe/visit: someone opened a planet ----------------------------------------------
// Counted in memory and written once a minute; each visitor once per planet per day.
let today = '', seen = new Set();
const pending = new Map();           // planet id → visits not yet written
const idCache = new Map();           // slug → { id, t } (only published, public planets)
const MAX_SEEN = 300000;             // memory guard: past this, new visitors aren't counted until tomorrow

async function publicPlanetId(slug) {
  const hit = idCache.get(slug);
  if (hit && Date.now() - hit.t < 5 * 60e3) return hit.id;
  const { rows: [p] } = await db.getPool().query(
    `select id from planets where lower(slug) = $1 and status = 'published' and visibility = 'public'`, [slug]);
  if (idCache.size > 5000) idCache.clear();
  idCache.set(slug, { id: p?.id || null, t: Date.now() });
  return p?.id || null;
}

router.post('/visit', sameOrigin, wrap(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (visitLimited(req.ip)) return res.status(204).end();
  const asked = String(req.body?.slug || '').toLowerCase();
  const slug = asked && SLUG_RE.test(asked) ? asked : await planetForHost(req.hostname);
  if (!slug) return res.status(204).end();
  const id = await publicPlanetId(slug);
  if (!id) return res.status(204).end();
  const day = new Date().toISOString().slice(0, 10);
  if (day !== today) { today = day; seen = new Set(); }
  // a one-way scramble of who + which planet + which day, kept only in memory for today
  const who = crypto.createHmac('sha256', SESSION_SECRET).update(`${day}|${slug}|${req.ip}|${req.get('user-agent') || ''}`).digest('base64url').slice(0, 16);
  if (!seen.has(who) && seen.size < MAX_SEEN) {
    seen.add(who);
    pending.set(id, (pending.get(id) || 0) + 1);
  }
  res.status(204).end();
}));

/** Write the counted visits (once a minute) and refresh the 7-day totals (every 10 minutes). */
export async function flushVisits() {
  if (!db.configured() || !pending.size) return;
  const batch = [...pending]; pending.clear();
  const day = new Date().toISOString().slice(0, 10);
  try {
    await db.getPool().query(
      `insert into planet_visit_days (planet_id, day, visits)
       select unnest($1::uuid[]), $2::date, unnest($3::int[])
       on conflict (planet_id, day) do update set visits = planet_visit_days.visits + excluded.visits`,
      [batch.map(([id]) => id), day, batch.map(([, n]) => n)]);
  } catch (e) {
    for (const [id, n] of batch) pending.set(id, (pending.get(id) || 0) + n); // try again next time
    console.warn('[universe] could not save visits:', e.message);
  }
}
export async function refreshTrending() {
  if (!db.configured()) return;
  try {
    await db.getPool().query(
      `update planets p set visits_7d = t.n
         from (select pl.id, coalesce(sum(v.visits), 0)::int as n
                 from planets pl left join planet_visit_days v on v.planet_id = pl.id and v.day > current_date - 7
                group by pl.id) t
        where t.id = p.id and p.visits_7d is distinct from t.n`);
  } catch (e) { console.warn('[universe] could not refresh trending:', e.message); }
}
export function startVisitCounter() {
  setInterval(flushVisits, 60e3).unref();
  setInterval(refreshTrending, 10 * 60e3).unref();
  setTimeout(refreshTrending, 30e3).unref();
}
