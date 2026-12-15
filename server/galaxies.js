// Galaxies (Phase 2, step 1): the big neighbourhoods of the universe. Staff make and edit them in
// Mission Control; planet owners pick one of the open (non-official) ones in their Planet Studio.
import { STYLES } from '../src/world/catalog.js';
import { hasBlocked, clip, line } from './validate.js';

export const GALAXY_SLUG_RE = /^[a-z0-9](?:-?[a-z0-9]){1,31}$/;
const STYLE_IDS = new Set(STYLES.map((s) => s.id));

/** All galaxies, in order, with how many public planets each has. */
export async function listGalaxies(q) {
  const { rows } = await q.query(
    `select g.slug, g.name, g.emoji, g.description, g.theme, g.is_official as official, g.sort,
            (select count(*) from planets p where p.galaxy_id = g.id and p.status = 'published' and p.visibility = 'public')::int as planets
       from galaxies g order by g.sort, g.name`);
  return rows;
}

/**
 * Which galaxy a planet may be put in by its own team: an open galaxy, none (''), or the one it's
 * already in (an official galaxy only staff can put it in). Returns the galaxy id or null; throws
 * an Error with a friendly message if the choice isn't allowed.
 */
export async function galaxyForTeam(q, planetId, slug) {
  if (!slug) return null;
  const { rows: [g] } = await q.query(
    `select g.id, g.is_official, (p.galaxy_id = g.id) as current
       from galaxies g left join planets p on p.id = $2 where g.slug = $1`, [String(slug), planetId]);
  if (!g) throw new Error('That galaxy doesn\'t exist any more. Pick another one.');
  if (g.is_official && !g.current) throw new Error('Only the Brynn.World team can put planets in that galaxy.');
  return g.id;
}

/** Check a galaxy from Mission Control. Returns { slug, name, emoji, description, theme, official, sort }. */
export function cleanGalaxy(b, { slugFixed } = {}) {
  const g = b && typeof b === 'object' ? b : {};
  const out = {
    name: line(g.name, 40),
    emoji: [...line(g.emoji, 16)].slice(0, 4).join('') || '🌌',
    description: clip(g.description, 200),
    theme: STYLE_IDS.has(g.theme) ? g.theme : 'dreamy',
    official: Boolean(g.official),
    sort: Math.max(-1000, Math.min(1000, Math.round(Number(g.sort) || 0))),
  };
  if (!slugFixed) {
    out.slug = String(g.slug || '').toLowerCase().trim();
    if (!GALAXY_SLUG_RE.test(out.slug)) throw new Error('The short name should be 2–32 letters, numbers or dashes.');
  }
  if (out.name.length < 2) throw new Error('Give the galaxy a name.');
  if (hasBlocked(out.name) || hasBlocked(out.description)) throw new Error('Please change the wording.');
  return out;
}
