// The PostgreSQL database (Railway's Postgres add-on). Optional for now: the site still runs from
// settings.json, and this only connects when DATABASE_URL is set. Later phases store planets and
// accounts here (see docs/UNIVERSE_PLAN.md).
import pg from 'pg';

const url = process.env.DATABASE_URL || '';
let pool = null;

export const configured = () => Boolean(url);

/** The shared connection pool, created on first use. */
export function getPool() {
  if (!url) throw new Error('DATABASE_URL is not set');
  if (!pool) {
    // Railway's private network (*.railway.internal) needs no TLS; its public proxy URL does.
    const internal = /\.railway\.internal[:/]|@(localhost|127\.0\.0\.1)[:/]/.test(url);
    pool = new pg.Pool({
      connectionString: url,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30_000,
      ssl: internal || /sslmode=disable/.test(url) ? false : { rejectUnauthorized: false },
    });
    pool.on('error', (e) => console.warn('[db]', e.message)); // a dropped idle connection must not crash the server
  }
  return pool;
}

/** For the admin page: is the database reachable? Never throws. */
export async function status() {
  if (!url) return { configured: false };
  try {
    const { rows } = await getPool().query('select version() as v, current_database() as db');
    return { configured: true, ok: true, version: rows[0].v.match(/PostgreSQL [\d.]+/)?.[0] || 'PostgreSQL', name: rows[0].db };
  } catch (e) {
    return { configured: true, ok: false, error: e.code === 'ENOTFOUND' ? 'The database address could not be found.' : e.message };
  }
}
