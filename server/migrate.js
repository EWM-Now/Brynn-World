// Database migrations: numbered SQL files in migrations/ (NNN_name.up.sql + NNN_name.down.sql).
// Each runs once, inside a transaction, and is recorded in schema_migrations. A lock stops two
// servers from migrating at the same time. The server runs `up` on start; undo by hand:
//
//   npm run migrate            apply anything new
//   npm run migrate:down       undo the newest one
//   npm run migrate:status     list what's applied
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT } from './config.js';
import { getPool } from './db.js';

const DIR = path.join(ROOT, 'migrations');
const LOCK_ID = 7_402_113; // any fixed number: the advisory lock for migrations

function files() {
  return fs.readdirSync(DIR)
    .map((f) => f.match(/^(\d{3})_([a-z0-9_]+)\.up\.sql$/))
    .filter(Boolean)
    .map(([file, num, name]) => {
      const sql = fs.readFileSync(path.join(DIR, file), 'utf8');
      const down = path.join(DIR, `${num}_${name}.down.sql`);
      return {
        id: `${num}_${name}`, sql,
        down: fs.existsSync(down) ? fs.readFileSync(down, 'utf8') : null,
        checksum: crypto.createHash('sha256').update(sql).digest('hex').slice(0, 16),
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

async function withLock(fn) {
  const client = await getPool().connect();
  try {
    await client.query('select pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(`create table if not exists schema_migrations (
      id text primary key, checksum text not null, applied_at timestamptz not null default now())`);
    return await fn(client);
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK_ID]).catch(() => {});
    client.release();
  }
}

const applied = async (client) => new Map((await client.query('select id, checksum from schema_migrations')).rows.map((r) => [r.id, r.checksum]));

/** Apply every migration that hasn't run yet. Returns the ids applied. */
export function migrateUp(log = console.log) {
  return withLock(async (client) => {
    const done = await applied(client);
    const ran = [];
    for (const m of files()) {
      if (done.has(m.id)) {
        if (done.get(m.id) !== m.checksum) log(`[migrate] ⚠ ${m.id} was edited after it ran. Add a new migration instead of editing old ones.`);
        continue;
      }
      await client.query('begin');
      try {
        await client.query(m.sql);
        await client.query('insert into schema_migrations (id, checksum) values ($1, $2)', [m.id, m.checksum]);
        await client.query('commit');
      } catch (e) {
        await client.query('rollback');
        throw new Error(`Migration ${m.id} failed (nothing from it was kept): ${e.message}`);
      }
      log(`[migrate] applied ${m.id}`);
      ran.push(m.id);
    }
    return ran;
  });
}

/** Undo the newest applied migration. */
export function migrateDown(log = console.log) {
  return withLock(async (client) => {
    const { rows } = await client.query('select id from schema_migrations order by id desc limit 1');
    if (!rows.length) { log('[migrate] nothing to undo'); return null; }
    const m = files().find((f) => f.id === rows[0].id);
    if (!m?.down) throw new Error(`No down file for ${rows[0].id}`);
    await client.query('begin');
    try {
      await client.query(m.down);
      await client.query('delete from schema_migrations where id = $1', [m.id]);
      await client.query('commit');
    } catch (e) { await client.query('rollback'); throw e; }
    log(`[migrate] undid ${m.id}`);
    return m.id;
  });
}

/** Which migrations exist and which have run. */
export function migrationStatus() {
  return withLock(async (client) => {
    const done = await applied(client);
    return files().map((m) => ({ id: m.id, applied: done.has(m.id) }));
  });
}

// Command line: node server/migrate.js up|down|status
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const cmd = process.argv[2] || 'up';
  const run = { up: migrateUp, down: migrateDown, status: migrationStatus }[cmd];
  if (!run) { console.error('Use: up, down or status'); process.exit(1); }
  run()
    .then((r) => { if (cmd === 'status') console.table(r); else if (cmd === 'up' && !r.length) console.log('[migrate] already up to date'); })
    .catch((e) => { console.error(e.message); process.exitCode = 1; })
    .finally(() => getPool().end());
}
