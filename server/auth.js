// Admin sign-in: one password (ADMIN_PASSWORD), a signed httpOnly cookie, and a lockout
// after 10 wrong tries in 15 minutes.
import crypto from 'node:crypto';
import { ADMIN_PASSWORD, SESSION_SECRET } from './config.js';

const COOKIE = 'bw_admin';
const SESSION_HOURS = 12;
const attempts = new Map(); // ip -> { n, t }

const sign = (payload) => crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

function makeSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600e3 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function validSession(tok) {
  const [payload, sig] = String(tok || '').split('.');
  if (!payload || !sig) return false;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}

const readCookie = (req) => (req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).find(([k]) => k === COOKIE)?.[1];

/** Is this browser signed in with the admin password? */
export const adminSession = (req) => validSession(readCookie(req));

export function requireAdmin(req, res, next) {
  if (validSession(readCookie(req))) return next();
  res.status(401).json({ error: 'Please sign in again.' });
}

export function login(req, res) {
  const a = attempts.get(req.ip) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60e3) { a.n = 0; a.t = Date.now(); }
  if (a.n >= 10) return res.status(429).json({ error: 'Too many wrong tries. Wait 15 minutes and try again.' });
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'No admin password is set. Add ADMIN_PASSWORD in Railway → Variables.' });

  if (!crypto.timingSafeEqual(sha(req.body?.password || ''), sha(ADMIN_PASSWORD))) {
    a.n++; attempts.set(req.ip, a);
    return res.status(401).json({ error: 'That password isn\'t right.' });
  }
  attempts.delete(req.ip);
  const secure = req.secure ? '; Secure' : '';
  res.set('Set-Cookie', `${COOKIE}=${makeSession()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS * 3600}${secure}`);
  res.json({ ok: true });
}

export function logout(req, res) {
  res.set('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
  res.json({ ok: true });
}
