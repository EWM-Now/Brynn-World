// Environment and constants. Values come from the host's variables (Railway) or a local .env file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// tiny .env loader, so local development needs no extra package
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export const PORT = Number(process.env.PORT) || 3000;
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
export const SESSION_SECRET_SET = Boolean(process.env.SESSION_SECRET);
export const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data'); // a persistent volume in production
export const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
// Railway sets these: which environment this is (production / staging) and where a volume is mounted.
export const ENVIRONMENT = process.env.RAILWAY_ENVIRONMENT_NAME || (process.env.RAILWAY_ENVIRONMENT_ID ? 'railway' : 'local');
export const VOLUME_PATH = process.env.RAILWAY_VOLUME_MOUNT_PATH || '';

export const CACHE_MS = 60_000;          // how long Twitch/Discord answers are reused
export const ANNOUNCE_POLL_MS = 120_000; // how often the go-live announcer checks Twitch
export const FETCH_TIMEOUT_MS = 8_000;   // give up on a slow outside API after this long
