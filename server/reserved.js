// Names staff have reserved in Mission Control (the reserved_names table), kept in memory so the
// address and username checks can stay instant. Loaded at start and refreshed after every change.
import * as db from './db.js';

let names = new Set();

export async function loadReserved() {
  if (!db.configured()) return;
  const { rows } = await db.getPool().query('select name from reserved_names');
  names = new Set(rows.map((r) => r.name));
}

/** Has staff reserved this name (as a planet address or username)? */
export const reservedByStaff = (name) => names.has(String(name || '').toLowerCase());
