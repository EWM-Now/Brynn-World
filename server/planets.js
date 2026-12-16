// Planets in the database (Phase 1, steps 2+).
//
// For now settings.json is still what the site runs on. This file keeps a copy of Brynn's planet in
// the database: it's copied on start and again whenever the admin saves, and the admin Backup tab
// shows whether the copy matches. Setting PLANET_SOURCE=db makes the homepage read the copy instead
// (and fall back to the file if the database has a problem). Nothing here deletes anything.
import crypto from 'node:crypto';
import { getPool, configured as dbConfigured } from './db.js';
import { THINGS, normalizeWorld, buildingsFromWorld, normalizeBuildings } from '../src/world/catalog.js';

export const FLAGSHIP = 'brynn'; // Brynn.World's planet slug
const FLAGSHIP_DOMAINS = ['brynn.online', 'www.brynn.online'];
// Where Brynn.World's homepage data comes from. 'db' (the default since step 3) reads the database
// copy whenever it's known to be up to date; PLANET_SOURCE=file is the emergency switch back.
export const SOURCE = process.env.PLANET_SOURCE === 'file' ? 'file' : 'db';
export const SLUG_RE = /^[a-z0-9](?:-?[a-z0-9]){1,31}$/;

// ---- the public homepage data, in the shape the site already uses ----------------------
/** From settings.json (today's behaviour). */
export function publicSiteFromSettings(s) {
  return {
    ...s.site, twitchChannel: s.twitch.channel, discordInvite: s.discord.inviteUrl, merch: s.merch, world: s.world,
    buildings: normalizeBuildings(buildingsFromWorld(s.world)),
  };
}

/** The same data, read from the database. Null if the planet isn't there or isn't public. */
export async function publicSiteFromDb(slug = FLAGSHIP) {
  const { rows: [p] } = await getPool().query(
    `select id from planets where lower(slug) = lower($1) and status = 'published' and visibility = 'public'`, [slug]);
  return p ? planetState(p.id) : null;
}

/**
 * A planet's published data (what visitors see), whatever its visibility: for the Planet Studio
 * and the public pages. Only public buildings; merch comes from the planet's first shop building.
 */
export async function planetState(planetId, q = getPool()) {
  const { rows: [p] } = await q.query(
    `select p.id, p.name, p.appearance_published, p.interests, s.tagline, s.about, s.socials,
            g.slug as galaxy_slug, g.name as galaxy_name, g.emoji as galaxy_emoji
       from planets p left join planet_settings s on s.planet_id = p.id left join galaxies g on g.id = p.galaxy_id
      where p.id = $1`, [planetId]);
  if (!p) return null;
  const { rows: ints } = await q.query('select provider, public_config from integrations where planet_id = $1', [p.id]);
  const { rows: [shop] } = await q.query(
    `select config_published from buildings where planet_id = $1 and type_id = 'merch'
      order by slot = 'merch' desc, active desc, sort, created_at limit 1`, [p.id]);
  const { rows: blds } = await q.query(
    `select id, slot, type_id, name, lat, lon, rotation, look from buildings
      where planet_id = $1 and active and visibility = 'public' order by sort, created_at`, [p.id]);
  const int = Object.fromEntries(ints.map((r) => [r.provider, r.public_config]));
  return {
    displayName: p.name, tagline: p.tagline ?? '', about: p.about ?? '', socials: p.socials ?? {},
    twitchChannel: int.twitch?.channel ?? '', discordInvite: int.discord?.inviteUrl ?? '',
    merch: { storeUrl: shop?.config_published?.storeUrl ?? '', items: shop?.config_published?.items ?? [] },
    world: normalizeWorld(p.appearance_published),
    buildings: normalizeBuildings(blds.map((b) => ({ id: b.slot || b.id, type: b.type_id, name: b.name, lat: b.lat, lon: b.lon, rotation: b.rotation, look: b.look }))),
    galaxy: p.galaxy_slug ? { slug: p.galaxy_slug, name: p.galaxy_name, emoji: p.galaxy_emoji } : null,
    interests: p.interests ?? [],
  };
}

/**
 * The public data for any planet, by slug. Brynn.World comes from the database copy when that copy
 * is known to be current, and otherwise straight from settings.json, so it can never be missing.
 * Other planets only exist in the database. Null = no such public planet.
 */
export async function getPublicPlanet(slug, settings) {
  slug = String(slug || '').toLowerCase();
  if (slug === FLAGSHIP) {
    if (SOURCE === 'db' && dbConfigured() && copyIsCurrent()) {
      const p = await publicSiteFromDb(FLAGSHIP).catch((e) => { console.warn('[planets] read failed, using settings file:', e.message); return null; });
      if (p) return { slug, ...p };
    }
    return { slug, ...publicSiteFromSettings(settings.get()) };
  }
  if (!SLUG_RE.test(slug) || !dbConfigured() || !state.ready) return null;
  const p = await publicSiteFromDb(slug);
  return p && { slug, ...p };
}

// ---- which planet an address belongs to --------------------------------------------------------
// brynn.online is written into the code, so Brynn's domain keeps working even if the database is
// empty, down or wrong. Other custom domains come from the planet_domains table.
const hostCache = new Map(); // host -> { slug, t }
export async function planetForHost(host) {
  host = String(host || '').toLowerCase().replace(/:\d+$/, '');
  if (FLAGSHIP_DOMAINS.includes(host)) return FLAGSHIP;
  const hit = hostCache.get(host);
  if (hit && Date.now() - hit.t < 60_000) return hit.slug;
  let slug = FLAGSHIP; // no universe homepage yet: every other address shows Brynn.World
  if (dbConfigured() && state.ready) {
    try {
      const { rows: [r] } = await getPool().query(
        `select p.slug from planet_domains d join planets p on p.id = d.planet_id where d.host = $1 and d.verified_at is not null`, [host]);
      if (r) slug = r.slug;
    } catch (e) { console.warn('[planets] domain lookup failed:', e.message); }
  }
  hostCache.set(host, { slug, t: Date.now() });
  return slug;
}

// ---- copying Brynn's planet from settings.json into the database ---------------------------
/** JSON with sorted keys, so two copies of the same data compare equal. */
const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
    : JSON.stringify(v));

const sourceOf = (s) => ({
  site: s.site, world: s.world, merch: s.merch,
  twitch: { channel: s.twitch.channel },
  discord: { inviteUrl: s.discord.inviteUrl, guildId: s.discord.guildId, liveAnnounce: s.discord.liveAnnounce, liveMessage: s.discord.liveMessage },
});

/**
 * Make the database copy of Brynn's planet match settings.json. Safe to run any number of times:
 * it creates what's missing and updates what changed; buildings switched off are marked inactive,
 * never deleted. Secrets (keys, tokens, webhooks) are NOT copied yet: they stay in settings.json.
 */
export async function syncFlagship(settings) {
  const src = sourceOf(settings);
  const hash = crypto.createHash('sha256').update(stable(src)).digest('hex').slice(0, 24);
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(7402114)'); // one copy at a time
    const { rows: [existing] } = await client.query(`select id, source_hash from planets where lower(slug) = $1`, [FLAGSHIP]);
    if (existing?.source_hash === hash) { await client.query('commit'); return { changed: false }; }

    for (const t of THINGS) {
      await client.query(
        `insert into building_types (id, category, name) values ($1, $2, $3)
         on conflict (id) do update set category = excluded.category, name = excluded.name`, [t.id, t.kind, t.name]);
    }

    // Brynn's account: owns the planet. It has no sign-in of its own yet (the admin password still works).
    let { rows: [owner] } = await client.query(`select user_id as id from profiles where lower(username) = $1`, [FLAGSHIP]);
    if (!owner) {
      ({ rows: [owner] } = await client.query(`insert into users (is_platform_admin) values (true) returning id`));
      await client.query(`insert into profiles (user_id, username, display_name) values ($1, $2, $3)`,
        [owner.id, FLAGSHIP, settings.site.displayName]);
    }

    const world = normalizeWorld(settings.world);
    const { rows: [planet] } = await client.query(
      `insert into planets (slug, name, owner_user_id, kind, visibility, status, appearance_published, appearance_draft, source_hash, published_at)
       values ($1, $2, $3, 'official', 'public', 'published', $4, $4, $5, now())
       on conflict ((lower(slug))) do update set
         name = excluded.name, appearance_published = excluded.appearance_published,
         appearance_draft = excluded.appearance_draft, source_hash = excluded.source_hash, updated_at = now()
       returning id`,
      [FLAGSHIP, settings.site.displayName, owner.id, world, hash]);

    await client.query(`insert into planet_members (planet_id, user_id, role) values ($1, $2, 'owner') on conflict do nothing`, [planet.id, owner.id]);
    for (const host of FLAGSHIP_DOMAINS) {
      await client.query(`insert into planet_domains (host, planet_id, verified_at) values ($1, $2, now()) on conflict (host) do nothing`, [host, planet.id]);
    }
    await client.query(
      `insert into planet_settings (planet_id, tagline, about, socials) values ($1, $2, $3, $4)
       on conflict (planet_id) do update set tagline = excluded.tagline, about = excluded.about, socials = excluded.socials, updated_at = now()`,
      [planet.id, settings.site.tagline, settings.site.about, settings.site.socials]);
    for (const [provider, cfg] of [['twitch', src.twitch], ['discord', src.discord]]) {
      await client.query(
        `insert into integrations (planet_id, provider, public_config, connected_by_user_id) values ($1, $2, $3, $4)
         on conflict (planet_id, provider) do update set public_config = excluded.public_config, updated_at = now()`,
        [planet.id, provider, cfg, owner.id]);
    }

    // Every catalog spot gets a row; the ones switched off in the builder are just inactive.
    for (const [i, t] of THINGS.entries()) {
      const config = { ...(t.place ? { place: t.place } : {}), ...(t.id === 'merch' ? settings.merch : {}) };
      await client.query(
        `insert into buildings (planet_id, type_id, slot, name, lat, lon, config_published, config_draft, active, sort)
         values ($1, $2, $2, $3, $4, $5, $6, $6, $7, $8)
         on conflict (planet_id, slot) do update set
           name = excluded.name, lat = excluded.lat, lon = excluded.lon, config_published = excluded.config_published,
           config_draft = excluded.config_draft, active = excluded.active, sort = excluded.sort, updated_at = now()`,
        [planet.id, t.id, t.name, t.lat ?? null, t.lon ?? null, config, Boolean(world.things[t.id]), i]);
    }

    await client.query(`insert into audit_log (planet_id, action, meta) values ($1, 'planet.copied_from_settings', $2)`,
      [planet.id, { hash, existed: Boolean(existing) }]);
    await client.query('commit');
    return { changed: true, created: !existing };
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Does the database copy give exactly the same homepage data as settings.json? */
export async function compareFlagship(settings) {
  const fromDb = await publicSiteFromDb(FLAGSHIP);
  if (!fromDb) return { matches: false, reason: 'Brynn.World is not in the database yet.' };
  const fromFile = publicSiteFromSettings(settings);
  const diff = Object.keys(fromFile).filter((k) => stable(fromFile[k]) !== stable(fromDb[k]));
  return { matches: diff.length === 0, ...(diff.length ? { reason: `Different: ${diff.join(', ')}` } : {}) };
}

// ---- background keeping-in-sync, with a status for the admin page -------------------------------
const state = { ready: false, lastCopiedAt: null, error: null, pending: 0 };
let queued = null;
/** The database copy has been made, the last copy worked, and no newer save is waiting to be copied. */
const copyIsCurrent = () => state.ready && state.lastCopiedAt && !state.error && state.pending === 0;

/** Copy now (or right after the copy that's running). Never throws; problems go to the status. */
export function scheduleSync(settings) {
  if (!dbConfigured() || !state.ready) return;
  state.pending++;
  queued = (queued || Promise.resolve()).then(async () => {
    try {
      const r = await syncFlagship(settings.get());
      state.error = null;
      state.lastCopiedAt = new Date().toISOString();
      if (r.changed) console.log(`[planets] Brynn.World ${r.created ? 'copied into' : 'updated in'} the database`);
    } catch (e) {
      state.error = e.message;
      console.warn('[planets] copy failed:', e.message);
    } finally {
      state.pending--;
    }
  });
}

export function markReady() { state.ready = true; }
export function syncState() { return { ...state }; }
