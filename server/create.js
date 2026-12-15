// Making a new planet (the /create wizard).
//
//   GET  /api/studio/check-slug?slug=…   is this address free? (anyone)
//   POST /api/studio                     create + publish your planet (signed-in citizens)
//
// The new planet belongs to the signed-in citizen (its owner in planet_members). Everything the
// browser sends is checked again here: the address, the name, the look, the buildings and the
// Twitch/Discord links. Only public names/links are stored, never keys.
import express from 'express';
import * as db from './db.js';
import * as settings from './settings.js';
import { currentUser, wrap } from './accounts.js';
import { sameOrigin } from './roles.js';
import { FLAGSHIP, SLUG_RE } from './planets.js';
import { THINGS, normalizeWorld, buildingsFromWorld } from '../src/world/catalog.js';

export const MAX_PLANETS_PER_CITIZEN = 1; // for now; raise later

// Addresses that belong to the site itself, or would confuse visitors.
const RESERVED = new Set([
  FLAGSHIP, 'admin', 'administrator', 'api', 'app', 'auth', 'account', 'accounts', 'build', 'builder', 'create', 'studio',
  'p', 'u', 'www', 'mail', 'help', 'support', 'about', 'terms', 'privacy', 'legal', 'contact', 'explore', 'universe',
  'mission-control', 'missioncontrol', 'staff', 'mod', 'mods', 'moderator', 'official', 'team', 'security', 'status',
  'check-slug', 'settings', 'login', 'logout', 'signin', 'signup', 'register', 'new', 'null', 'undefined', 'root',
  'system', 'brynn-world', 'brynnworld', 'twitch', 'discord', 'test', 'planet', 'planets', 'home', 'index', 'dist', 'css',
]);
// Words that aren't allowed in a planet's address, name or tagline. The first list is blocked anywhere;
// the second only as a whole word or the start of one (so "Essex", "skills" and "cocktail" are fine).
const BLOCKED_ANYWHERE = ['fuck', 'shit', 'cunt', 'nazi', 'hitler', 'porn', 'nsfw', 'slut', 'whore', 'pussy'];
const BLOCKED_WORD_START = ['sex', 'rape', 'nude', 'kill'];
const BLOCKED_WORD = ['dick', 'cock', 'bitch', 'bitches'];
function hasBlocked(text) {
  const lower = String(text).toLowerCase();
  if (BLOCKED_ANYWHERE.some((w) => lower.replace(/[^a-z]/g, '').includes(w))) return true;
  return lower.split(/[^a-z]+/).filter(Boolean)
    .some((word) => BLOCKED_WORD.includes(word) || BLOCKED_WORD_START.some((w) => word.startsWith(w)));
}

export const planetsOpen = () => settings.get().accounts?.planetsOpen !== false;

/** Why this address can't be used, or null if it's fine (doesn't check whether it's taken). */
export function slugProblem(slug) {
  if (!slug || slug.length < 2) return 'Addresses need at least 2 letters or numbers.';
  if (slug.length > 32) return 'That address is too long (32 at most).';
  if (!SLUG_RE.test(slug)) return 'Use only lowercase letters, numbers and single dashes (not at the start or end).';
  if (RESERVED.has(slug)) return 'That address is reserved. Try another one.';
  if (hasBlocked(slug)) return 'Please pick a different address.';
  return null;
}

async function slugTaken(q, slug) {
  const { rows } = await q.query('select 1 from planets where lower(slug) = $1', [slug]);
  return rows.length > 0;
}

// Public Twitch channel / Discord invite only. Same rules as the admin page.
const twitchChannel = (v) => String(v ?? '').trim().slice(0, 100).replace(/^.*twitch\.tv\//i, '').replace(/[^a-zA-Z0-9_]/g, '').toLowerCase().slice(0, 25);
function discordInvite(v) {
  let s = String(v ?? '').trim().slice(0, 200);
  if (!s) return '';
  if (!/^https?:\/\//.test(s)) s = `https://${s}`;
  return /^https:\/\/(discord\.gg|(www\.)?discord\.com\/invite)\/[A-Za-z0-9-]{2,40}\/?$/.test(s) ? s : null;
}
const clip = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);

// A small limit on address checks per visitor (they're typed live).
const checks = new Map();
setInterval(() => checks.clear(), 60_000).unref();

export const router = express.Router();
router.use(sameOrigin);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use((req, res, next) => (db.configured() ? next() : res.status(503).json({ error: 'Planets need the database, which isn\'t connected.' })));

router.get('/check-slug', wrap(async (req, res) => {
  const n = (checks.get(req.ip) || 0) + 1;
  checks.set(req.ip, n);
  if (n > 120) return res.status(429).json({ error: 'Slow down a little and try again.' });
  const slug = String(req.query.slug || '').toLowerCase();
  const problem = slugProblem(slug) || ((await slugTaken(db.getPool(), slug)) ? 'Someone already has that address. Try another one.' : null);
  res.json({ slug, ok: !problem, ...(problem ? { problem } : {}) });
}));

router.post('/', wrap(async (req, res) => {
  const u = await currentUser(req);
  if (!u) return res.status(401).json({ error: 'Please sign in to publish your planet.' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'Bad request' });
  if (!planetsOpen()) return res.status(403).json({ error: 'New planets are paused right now. Check back soon!' });

  const b = req.body || {};
  const slug = String(b.slug || '').toLowerCase();
  const slugIssue = slugProblem(slug);
  if (slugIssue) return res.status(400).json({ error: slugIssue, field: 'slug' });
  const name = clip(b.name, 24);
  if (name.length < 2) return res.status(400).json({ error: 'Give your planet a name (at least 2 letters).', field: 'name' });
  if (hasBlocked(name)) return res.status(400).json({ error: 'Please pick a different name.', field: 'name' });
  const tagline = clip(b.tagline, 80);
  if (hasBlocked(tagline)) return res.status(400).json({ error: 'Please change the tagline.', field: 'tagline' });
  const twitch = twitchChannel(b.twitch);
  const discord = discordInvite(b.discord);
  if (discord === null) return res.status(400).json({ error: 'The Discord invite should look like https://discord.gg/abc123', field: 'discord' });
  const world = normalizeWorld({ ...b.world, name });
  const buildings = buildingsFromWorld(world);

  const pool = db.getPool();
  const client = await pool.connect();
  try {
    await client.query('begin');
    // One at a time per citizen, so two quick clicks can't make two planets.
    await client.query('select pg_advisory_xact_lock(7402114, hashtext($1))', [u.id]);
    const { rows: [{ n: owned }] } = await client.query(
      `select count(*)::int as n from planet_members m join planets p on p.id = m.planet_id
        where m.user_id = $1 and m.role = 'owner' and p.kind = 'personal'`, [u.id]);
    if (owned >= MAX_PLANETS_PER_CITIZEN) {
      await client.query('rollback');
      return res.status(400).json({ error: 'You already have a planet. (One each for now!)' });
    }
    if (await slugTaken(client, slug)) {
      await client.query('rollback');
      return res.status(400).json({ error: 'Someone already has that address. Try another one.', field: 'slug' });
    }
    for (const t of THINGS) {
      await client.query(`insert into building_types (id, category, name) values ($1, $2, $3) on conflict (id) do nothing`, [t.id, t.kind, t.name]);
    }
    const { rows: [planet] } = await client.query(
      `insert into planets (slug, name, owner_user_id, kind, visibility, status, appearance_published, appearance_draft, published_at)
       values ($1, $2, $3, 'personal', 'public', 'published', $4, $4, now()) returning id`, [slug, name, u.id, world]);
    await client.query(`insert into planet_members (planet_id, user_id, role) values ($1, $2, 'owner')`, [planet.id, u.id]);
    await client.query(`insert into planet_settings (planet_id, tagline, about, socials) values ($1, $2, '', '{}')`, [planet.id, tagline]);
    if (twitch) await client.query(`insert into integrations (planet_id, provider, public_config, connected_by_user_id) values ($1, 'twitch', $2, $3)`, [planet.id, { channel: twitch }, u.id]);
    if (discord) await client.query(`insert into integrations (planet_id, provider, public_config, connected_by_user_id) values ($1, 'discord', $2, $3)`, [planet.id, { inviteUrl: discord }, u.id]);
    for (const [i, bl] of buildings.entries()) {
      await client.query(
        `insert into buildings (planet_id, type_id, slot, name, lat, lon, rotation, config_published, config_draft, active, sort)
         values ($1, $2, $3, $4, $5, $6, $7, '{}', '{}', true, $8)`,
        [planet.id, bl.type, bl.id, bl.name, bl.lat, bl.lon, bl.rotation, i]);
    }
    await client.query(`insert into audit_log (actor_user_id, planet_id, action, meta) values ($1, $2, 'planet.create', $3)`,
      [u.id, planet.id, { slug, style: world.style, buildings: buildings.length }]);
    await client.query('commit');
    res.json({ ok: true, slug, url: `/p/${slug}` });
  } catch (e) {
    await client.query('rollback').catch(() => {});
    if (e.code === '23505') return res.status(400).json({ error: 'Someone already has that address. Try another one.', field: 'slug' });
    throw e;
  } finally {
    client.release();
  }
}));

router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.warn('[create]', err.message);
  res.status(500).json({ error: 'Something went wrong. Try again in a minute.' });
});
