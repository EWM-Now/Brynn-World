// The Planet Studio (Phase 1, step 9): owners and editors change their planet privately, preview
// it, then publish.
//
//   GET    /api/studio/:slug/draft        the draft (or, with no unpublished changes, the live planet)
//   PUT    /api/studio/:slug/draft        save the draft (editor+; visitors don't see it)
//   POST   /api/studio/:slug/publish      make the draft what visitors see (editor+)
//   POST   /api/studio/:slug/discard      throw the draft away (editor+)
//   GET    /api/studio/:slug/preview      the draft in the shape the planet page reads (editor+)
//   PUT    /api/studio/:slug/visibility   public / private (owner only; takes effect straight away)
//   GET    /api/studio/:slug/versions     past publishes and named layouts (editor+)
//   POST   /api/studio/:slug/versions     save the draft as a named layout (editor+)
//   POST   /api/studio/:slug/versions/:id/restore   copy a version into the draft (editor+; never straight to live)
//   DELETE /api/studio/:slug/versions/:id  remove a named layout (editor+; publish copies are always kept)
//
// Who may do what comes from roles.onPlanet (planet_members in the database), never from the
// browser. Every field is checked here again. Brynn.World isn't edited here: it keeps its admin page.
// Publishing never deletes anything: removed buildings are switched off (active = false).
import express from 'express';
import * as db from './db.js';
import { wrap } from './accounts.js';
import { onPlanet, sameOrigin } from './roles.js';
import { FLAGSHIP, planetState } from './planets.js';
import { hasBlocked, clip, line, twitchChannel, discordInvite, httpsOrEmpty } from './validate.js';
import { cleanInterests, INTERESTS, MAX_INTERESTS } from '../src/shared/interests.js';
import { listGalaxies, galaxyForTeam, GALAXY_SLUG_RE } from './galaxies.js';
import { TYPES, THINGS, PLOTS, plotAt, floats, needsBigPlot, normalizeWorld, withBuildingLook } from '../src/world/catalog.js';

export const MAX_STUDIO_BUILDINGS = 24;
export const MAX_NAMED_LAYOUTS = 10;
const VERSIONS_SHOWN = 30;
const SOCIALS = ['youtube', 'tiktok', 'instagram', 'x'];

class Problem extends Error {
  constructor(message, field) { super(message); this.field = field; }
}

/**
 * Check a whole draft from the browser. Returns the clean draft, or throws a Problem saying what to fix.
 * Shape: { name, world, buildings, tagline, about, socials, twitch, discord, merch, interests, galaxy }
 * (galaxy is a galaxy's short name or ''; drafts saved before galaxies existed have neither, and
 * keep the live planet's.)
 */
export function cleanDraft(input) {
  const d = input && typeof input === 'object' ? input : {};

  const name = line(d.name, 24);
  if (name.length < 2) throw new Problem('Give your planet a name (at least 2 letters).', 'name');
  if (hasBlocked(name)) throw new Problem('Please pick a different name.', 'name');
  const tagline = line(d.tagline, 80);
  if (hasBlocked(tagline)) throw new Problem('Please change the tagline.', 'tagline');
  const about = clip(d.about, 1000);
  if (hasBlocked(about)) throw new Problem('Please change the About text.', 'about');
  const socials = Object.fromEntries(SOCIALS.map((k) => [k, httpsOrEmpty(d.socials?.[k])]));
  const twitch = twitchChannel(d.twitch);
  const discord = discordInvite(d.discord);
  if (discord === null) throw new Problem('The Discord invite should look like https://discord.gg/abc123', 'discord');
  const merchIn = d.merch && typeof d.merch === 'object' ? d.merch : {};
  const merch = {
    storeUrl: httpsOrEmpty(merchIn.storeUrl),
    items: (Array.isArray(merchIn.items) ? merchIn.items : []).slice(0, 24).map((it) => ({
      name: line(it?.name, 80), price: line(it?.price, 20), image: httpsOrEmpty(it?.image), url: httpsOrEmpty(it?.url),
    })).filter((it) => it.name),
  };
  if (merch.items.some((it) => hasBlocked(it.name))) throw new Problem('Please rename one of the shop items.', 'merch');

  // Buildings: known types only, each placed building on its own preset plot (big ones on big plots),
  // floating things once each.
  const list = Array.isArray(d.buildings) ? d.buildings : [];
  if (list.length > MAX_STUDIO_BUILDINGS) throw new Problem(`A planet can have up to ${MAX_STUDIO_BUILDINGS} buildings.`, 'buildings');
  const ID_RE = /^[a-z0-9](?:-?[a-z0-9]){0,39}$/;
  const asked = new Set(list.map((b) => String(b?.id ?? '').toLowerCase()).filter((id) => ID_RE.test(id)));
  const ids = new Set(), plots = new Set(), floaters = new Set();
  const buildings = [];
  for (const b of list) {
    const type = TYPES[b?.type];
    if (!type) throw new Problem('One of the buildings isn\'t a kind we know.', 'buildings');
    // Keep the building's id (it's how the planet page and publishing recognise it); make one up if needed.
    let id = String(b.id ?? '').toLowerCase();
    if (!ID_RE.test(id) || ids.has(id)) {
      id = type.id;
      for (let n = 2; ids.has(id) || asked.has(id); n++) id = `${type.id}-${n}`;
    }
    ids.add(id);
    const bname = line(b.name, 40) || type.name;
    if (hasBlocked(bname)) throw new Problem(`Please rename "${bname.slice(0, 20)}".`, 'buildings');
    let lat = null, lon = null;
    if (floats(type.id)) {
      if (floaters.has(type.id)) throw new Problem(`Only one ${type.name} each.`, 'buildings');
      floaters.add(type.id);
    } else {
      const plot = PLOTS.find((p) => p.id === b.plot) || plotAt(b.lat, b.lon);
      if (!plot) throw new Problem(`Pick a spot for ${bname}.`, 'buildings');
      if (plots.has(plot.id)) throw new Problem(`Two buildings are on ${plot.name}. Move one of them.`, 'buildings');
      if (needsBigPlot(type.id) && !plot.big) throw new Problem(`${bname} is too big for ${plot.name}. Pick a big spot.`, 'buildings');
      plots.add(plot.id);
      ({ lat, lon } = plot);
    }
    const rot = Number(b.rotation);
    const rotation = Number.isFinite(rot) ? Math.round(((rot % 360) + 540) % 360 - 180) : 0;
    buildings.push({ id, type: type.id, name: bname, lat, lon, rotation, ...withBuildingLook(type.id, b.look) });
  }
  if (buildings.filter((b) => b.type === 'plaza').length > 1) throw new Problem('A planet can only have one Town Square.', 'buildings');

  // The look. Which catalog things are "on" just mirrors the building list.
  const has = new Set(buildings.map((b) => b.type));
  const world = normalizeWorld({ ...d.world, name, things: Object.fromEntries(THINGS.map((t) => [t.id, has.has(t.id)])) });
  // Identity (P6): the welcome is public text, so it gets the same word check as names; the arrival
  // spot must be one of this planet's own standing buildings, otherwise it's dropped.
  if (world.identity?.welcome && hasBlocked(world.identity.welcome)) throw new Problem('Please reword the welcome message.', 'identity');
  if (world.identity?.arrival && !buildings.some((b) => b.id === world.identity.arrival && b.lat !== null)) {
    delete world.identity.arrival;
    if (!Object.keys(world.identity).length) delete world.identity;
  }

  const out = { name, world, buildings, tagline, about, socials, twitch, discord, merch };
  if (d.interests !== undefined) out.interests = cleanInterests(d.interests);
  if (d.galaxy !== undefined) {
    out.galaxy = String(d.galaxy ?? '').toLowerCase();
    if (out.galaxy && !GALAXY_SLUG_RE.test(out.galaxy)) throw new Problem('Pick a galaxy from the list.', 'galaxy');
  }
  return out;
}

/** Fill in interests / galaxy from the live planet where a draft doesn't have them. */
async function withDiscovery(draft, planetId, q) {
  if (draft.interests !== undefined && draft.galaxy !== undefined) return draft;
  const s = await planetState(planetId, q);
  return { ...draft, interests: draft.interests ?? s.interests, galaxy: draft.galaxy ?? (s.galaxy?.slug || '') };
}

/** May this planet's team choose that galaxy? Throws a Problem if not; returns the galaxy id or null. */
async function checkGalaxy(q, planetId, slug) {
  try { return await galaxyForTeam(q, planetId, slug); } catch (e) { throw new Problem(e.message, 'galaxy'); }
}

/** The live (published) planet, in the draft's shape. */
async function publishedDraft(planetId, q) {
  const s = await planetState(planetId, q);
  return {
    name: s.displayName, world: s.world, buildings: s.buildings, tagline: s.tagline, about: s.about,
    socials: Object.fromEntries(SOCIALS.map((k) => [k, s.socials?.[k] || ''])),
    twitch: s.twitchChannel, discord: s.discordInvite, merch: s.merch,
    interests: s.interests, galaxy: s.galaxy?.slug || '',
  };
}

/** The draft as stored (re-checked, so an old draft can't sneak anything past newer rules), or null. */
function storedDraft(raw) {
  if (!raw) return null;
  try { return cleanDraft(raw); } catch { return { ...raw, invalid: true }; }
}

export const router = express.Router();
router.use(sameOrigin);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.use((req, res, next) => (db.configured() ? next() : res.status(503).json({ error: 'Planets need the database, which isn\'t connected.' })));

// Brynn.World is edited on its admin page, not here.
const notFlagship = (req, res, next) => (req.planet.slug === FLAGSHIP
  ? res.status(400).json({ error: 'Brynn.World is edited on its admin page.' }) : next());
const jsonOnly = (req, res, next) => (req.is('application/json') ? next() : res.status(415).json({ error: 'Bad request' }));

async function audit(q, req, action, meta = {}) {
  await q.query(`insert into audit_log (actor_user_id, planet_id, action, meta) values ($1, $2, $3, $4)`,
    [req.access.user?.id || null, req.planet.id, action, { ...meta, via: req.access.via }]);
}

router.get('/:slug/draft', onPlanet('editor'), notFlagship, wrap(async (req, res) => {
  const pool = db.getPool();
  const { rows: [p] } = await pool.query(
    `select p.draft, p.draft_updated_at, p.published_at, p.visits_7d, pr.username as draft_by
       from planets p left join profiles pr on pr.user_id = p.draft_updated_by where p.id = $1`, [req.planet.id]);
  const stored = storedDraft(p.draft);
  const draft = stored && !stored.invalid ? await withDiscovery(stored, req.planet.id, pool) : stored;
  res.json({
    planet: { slug: req.planet.slug, name: req.planet.name, visibility: req.planet.visibility, status: req.planet.status, publishedAt: p.published_at, visits7d: p.visits_7d },
    role: req.access.role,
    draft: draft || await publishedDraft(req.planet.id, pool),
    hasChanges: Boolean(draft),
    draftUpdatedAt: p.draft_updated_at, draftBy: p.draft_by,
    plots: PLOTS, limits: { buildings: MAX_STUDIO_BUILDINGS, interests: MAX_INTERESTS },
    interests: INTERESTS,
    galaxies: (await listGalaxies(pool)).map(({ slug, name, emoji, description, official }) => ({ slug, name, emoji, description, official })),
  });
}));

router.put('/:slug/draft', onPlanet('editor'), notFlagship, jsonOnly, wrap(async (req, res) => {
  let draft;
  try {
    draft = await withDiscovery(cleanDraft(req.body?.draft), req.planet.id, db.getPool());
    await checkGalaxy(db.getPool(), req.planet.id, draft.galaxy);
  } catch (e) {
    if (e instanceof Problem) return res.status(400).json({ error: e.message, field: e.field });
    throw e;
  }
  const { rows: [r] } = await db.getPool().query(
    `update planets set draft = $2, draft_updated_at = now(), draft_updated_by = $3 where id = $1 returning draft_updated_at`,
    [req.planet.id, draft, req.access.user?.id || null]);
  res.json({ ok: true, draft, hasChanges: true, draftUpdatedAt: r.draft_updated_at });
}));

router.post('/:slug/discard', onPlanet('editor'), notFlagship, wrap(async (req, res) => {
  const pool = db.getPool();
  await pool.query(`update planets set draft = null, draft_updated_at = null, draft_updated_by = null where id = $1`, [req.planet.id]);
  await audit(pool, req, 'planet.draft_discarded');
  res.json({ ok: true, hasChanges: false, draft: await publishedDraft(req.planet.id, pool) });
}));

router.get('/:slug/preview', onPlanet('editor'), wrap(async (req, res) => {
  const pool = db.getPool();
  if (req.planet.slug === FLAGSHIP) return res.status(400).json({ error: 'Brynn.World is edited on its admin page.' });
  const { rows: [p] } = await pool.query('select draft from planets where id = $1', [req.planet.id]);
  const d = storedDraft(p.draft);
  const draft = d && !d.invalid ? await withDiscovery(d, req.planet.id, pool) : await publishedDraft(req.planet.id, pool);
  const { rows: [g] } = await pool.query('select slug, name, emoji from galaxies where slug = $1', [draft.galaxy || '']);
  res.json({
    slug: req.planet.slug, preview: true,
    displayName: draft.name, tagline: draft.tagline, about: draft.about, socials: draft.socials,
    twitchChannel: draft.twitch, discordInvite: draft.discord, merch: draft.merch,
    world: draft.world, buildings: draft.buildings, interests: draft.interests, galaxy: g || null,
  });
}));

router.post('/:slug/publish', onPlanet('editor'), notFlagship, wrap(async (req, res) => {
  const client = await db.getPool().connect();
  try {
    await client.query('begin');
    const { rows: [p] } = await client.query('select draft from planets where id = $1 for update', [req.planet.id]);
    if (!p.draft) { await client.query('rollback'); return res.status(400).json({ error: 'There are no changes to publish.' }); }
    let d, galaxyId;
    try {
      d = await withDiscovery(cleanDraft(p.draft), req.planet.id, client);
      galaxyId = await checkGalaxy(client, req.planet.id, d.galaxy);
    } catch (e) {
      await client.query('rollback');
      if (e instanceof Problem) return res.status(400).json({ error: e.message, field: e.field });
      throw e;
    }
    const userId = req.access.user?.id || null;

    await client.query(
      `update planets set name = $2, appearance_published = $3, appearance_draft = $3, draft = null, draft_updated_at = null,
              draft_updated_by = null, published_at = now(), updated_at = now(), interests = $4, galaxy_id = $5
        where id = $1`, [req.planet.id, d.name, d.world, d.interests, galaxyId]);
    await client.query(
      `insert into planet_settings (planet_id, tagline, about, socials) values ($1, $2, $3, $4)
       on conflict (planet_id) do update set tagline = excluded.tagline, about = excluded.about, socials = excluded.socials, updated_at = now()`,
      [req.planet.id, d.tagline, d.about, d.socials]);
    // Twitch / Discord: public channel name and invite link only. Removing one keeps the row, emptied.
    for (const [provider, cfg, on] of [['twitch', { channel: d.twitch }, d.twitch], ['discord', { inviteUrl: d.discord }, d.discord]]) {
      await client.query(
        `insert into integrations (planet_id, provider, public_config, status, connected_by_user_id) values ($1, $2, $3, $4, $5)
         on conflict (planet_id, provider) do update set public_config = excluded.public_config, status = excluded.status,
           connected_by_user_id = coalesce(excluded.connected_by_user_id, integrations.connected_by_user_id), updated_at = now()`,
        [req.planet.id, provider, cfg, on ? 'active' : 'disconnected', userId]);
    }
    for (const t of THINGS) {
      await client.query(`insert into building_types (id, category, name) values ($1, $2, $3) on conflict (id) do nothing`, [t.id, t.kind, t.name]);
    }
    // Buildings: matched by their id (the slot). Ones no longer in the list are switched off, not deleted.
    for (const [i, b] of d.buildings.entries()) {
      const config = b.type === 'merch' ? d.merch : {};
      await client.query(
        `insert into buildings (planet_id, type_id, slot, name, lat, lon, rotation, config_published, config_draft, active, sort, look)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $8, true, $9, $10)
         on conflict (planet_id, slot) do update set type_id = excluded.type_id, name = excluded.name, lat = excluded.lat,
           lon = excluded.lon, rotation = excluded.rotation, config_published = excluded.config_published,
           config_draft = excluded.config_draft, active = true, sort = excluded.sort, look = excluded.look, updated_at = now()`,
        [req.planet.id, b.type, b.id, b.name, b.lat, b.lon, b.rotation, config, i, b.look ?? null]);
    }
    await client.query(
      `update buildings set active = false, updated_at = now() where planet_id = $1 and active and not (slot = any($2::text[]))`,
      [req.planet.id, d.buildings.map((b) => b.id)]);
    // Keep a copy of what just went live (history: restore it later into the draft).
    await client.query(`insert into planet_versions (planet_id, kind, snapshot, created_by) values ($1, 'publish', $2, $3)`,
      [req.planet.id, d, userId]);
    await audit(client, req, 'planet.publish', { name: d.name, buildings: d.buildings.length, style: d.world.style, galaxy: d.galaxy, interests: d.interests });
    await client.query('commit');
    res.json({ ok: true, hasChanges: false, draft: await publishedDraft(req.planet.id, db.getPool()), url: `/p/${req.planet.slug}` });
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}));

// ---- versions: past publishes and named layouts --------------------------------------------------------
const summary = (snap) => ({
  style: snap?.world?.style || '', buildings: Array.isArray(snap?.buildings) ? snap.buildings.length : 0, planetName: snap?.name || '',
});
async function listVersions(q, planetId) {
  const { rows } = await q.query(
    `(select v.id, v.kind, v.name, v.snapshot, v.created_at, pr.username from planet_versions v
        left join profiles pr on pr.user_id = v.created_by where v.planet_id = $1 and v.kind = 'named' order by v.created_at desc)
     union all
     (select v.id, v.kind, v.name, v.snapshot, v.created_at, pr.username from planet_versions v
        left join profiles pr on pr.user_id = v.created_by where v.planet_id = $1 and v.kind = 'publish' order by v.created_at desc limit $2)`,
    [planetId, VERSIONS_SHOWN]);
  const out = rows.map((r) => ({ id: String(r.id), kind: r.kind, name: r.name, createdAt: r.created_at, by: r.username || null, ...summary(r.snapshot) }));
  return { named: out.filter((v) => v.kind === 'named'), published: out.filter((v) => v.kind === 'publish'), maxNamed: MAX_NAMED_LAYOUTS };
}
const VERSION_ID_RE = /^[1-9][0-9]{0,15}$/;

router.get('/:slug/versions', onPlanet('editor'), notFlagship, wrap(async (req, res) => {
  res.json(await listVersions(db.getPool(), req.planet.id));
}));

router.post('/:slug/versions', onPlanet('editor'), notFlagship, jsonOnly, wrap(async (req, res) => {
  const name = line(req.body?.name, 40);
  if (name.length < 1) return res.status(400).json({ error: 'Give the layout a name.' });
  if (hasBlocked(name)) return res.status(400).json({ error: 'Please pick a different name.' });
  const client = await db.getPool().connect();
  try {
    await client.query('begin');
    const { rows: [p] } = await client.query('select draft from planets where id = $1 for update', [req.planet.id]);
    const { rows: [c] } = await client.query(`select count(*)::int as n from planet_versions where planet_id = $1 and kind = 'named'`, [req.planet.id]);
    if (c.n >= MAX_NAMED_LAYOUTS) {
      await client.query('rollback');
      return res.status(400).json({ error: `You can keep up to ${MAX_NAMED_LAYOUTS} named layouts. Remove one first.` });
    }
    const stored = storedDraft(p.draft);
    const snap = stored && !stored.invalid ? await withDiscovery(stored, req.planet.id, client) : await publishedDraft(req.planet.id, client);
    await client.query(`insert into planet_versions (planet_id, kind, name, snapshot, created_by) values ($1, 'named', $2, $3, $4)`,
      [req.planet.id, name, snap, req.access.user?.id || null]);
    await audit(client, req, 'planet.layout_saved', { name });
    await client.query('commit');
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  res.json({ ok: true, ...(await listVersions(db.getPool(), req.planet.id)) });
}));

router.post('/:slug/versions/:id/restore', onPlanet('editor'), notFlagship, wrap(async (req, res) => {
  if (!VERSION_ID_RE.test(req.params.id)) return res.status(404).json({ error: 'That version isn\'t here any more.' });
  const pool = db.getPool();
  const { rows: [v] } = await pool.query('select kind, name, snapshot, created_at from planet_versions where id = $1 and planet_id = $2', [req.params.id, req.planet.id]);
  if (!v) return res.status(404).json({ error: 'That version isn\'t here any more.' });
  let draft, note = '';
  try {
    // Checked again with today's rules (an old copy can't bring back something no longer allowed).
    draft = await withDiscovery(cleanDraft(v.snapshot), req.planet.id, pool);
  } catch (e) {
    if (e instanceof Problem) return res.status(400).json({ error: `That version can't be used any more: ${e.message}` });
    throw e;
  }
  try { await checkGalaxy(pool, req.planet.id, draft.galaxy); } catch {
    // The galaxy it was in is gone or not open to this planet now: keep the current one.
    const live = await publishedDraft(req.planet.id, pool);
    draft.galaxy = live.galaxy; note = 'Its galaxy isn\'t available now, so your current galaxy was kept.';
  }
  const { rows: [r] } = await pool.query(
    `update planets set draft = $2, draft_updated_at = now(), draft_updated_by = $3 where id = $1 returning draft_updated_at`,
    [req.planet.id, draft, req.access.user?.id || null]);
  await audit(pool, req, 'planet.version_restored', { version: req.params.id, kind: v.kind });
  res.json({ ok: true, draft, hasChanges: true, draftUpdatedAt: r.draft_updated_at, note });
}));

router.delete('/:slug/versions/:id', onPlanet('editor'), notFlagship, wrap(async (req, res) => {
  if (!VERSION_ID_RE.test(req.params.id)) return res.status(404).json({ error: 'That layout isn\'t here any more.' });
  const pool = db.getPool();
  const { rowCount } = await pool.query(`delete from planet_versions where id = $1 and planet_id = $2 and kind = 'named'`, [req.params.id, req.planet.id]);
  if (!rowCount) return res.status(404).json({ error: 'Only named layouts can be removed. Published versions are always kept.' });
  await audit(pool, req, 'planet.layout_removed', { version: req.params.id });
  res.json({ ok: true, ...(await listVersions(pool, req.planet.id)) });
}));

router.put('/:slug/visibility', onPlanet('owner'), notFlagship, jsonOnly, wrap(async (req, res) => {
  const visibility = req.body?.visibility;
  if (!['public', 'private'].includes(visibility)) return res.status(400).json({ error: 'Pick public or private.' });
  const pool = db.getPool();
  await pool.query('update planets set visibility = $2, updated_at = now() where id = $1', [req.planet.id, visibility]);
  await audit(pool, req, 'planet.visibility', { visibility });
  res.json({ ok: true, visibility });
}));

router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.warn('[studio]', err.message);
  res.status(500).json({ error: 'Something went wrong. Try again in a minute.' });
});
