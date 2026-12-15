// "Continue with Twitch" and "Continue with Discord".
//
// Standard OAuth 2 sign-in: the visitor is sent to Twitch/Discord, approves, and comes back with a
// one-time code that the server swaps for their account id and name. We only ask for the basic
// identity (no email, no chat, no servers), use it once, and throw the access token away: no
// Twitch or Discord tokens are ever stored. The app keys stay on the server (admin page).
import crypto from 'node:crypto';
import express from 'express';
import { FETCH_TIMEOUT_MS } from './config.js';
import * as db from './db.js';
import * as settings from './settings.js';
import { FLAGSHIP } from './planets.js';
import {
  currentUser, startSession, setPending, setCookie, clearCookie, readCookie, sealed, unseal, signupsOpen, ipBlocked, ipHit, wrap,
} from './accounts.js';

const STATE_COOKIE = 'bw_oauth';

const PROVIDERS = {
  twitch: {
    name: 'Twitch',
    keys: () => ({ id: settings.get().twitch.clientId, secret: settings.get().twitch.clientSecret }),
    authorize: 'https://id.twitch.tv/oauth2/authorize',
    scope: '', // no extra permissions: just "who is this?"
    token: 'https://id.twitch.tv/oauth2/token',
    async profile(accessToken, clientId) {
      const r = await getJSON('https://api.twitch.tv/helix/users', { Authorization: `Bearer ${accessToken}`, 'Client-Id': clientId });
      const u = r.data?.[0];
      if (!u?.id) throw new Error('Twitch didn\'t say who you are.');
      return { id: String(u.id), username: u.login, displayName: u.display_name || u.login };
    },
    revoke: (token, keys) => post('https://id.twitch.tv/oauth2/revoke', { client_id: keys.id, token }),
  },
  discord: {
    name: 'Discord',
    keys: () => ({ id: settings.get().discord.clientId, secret: settings.get().discord.clientSecret }),
    authorize: 'https://discord.com/oauth2/authorize',
    scope: 'identify',
    token: 'https://discord.com/api/oauth2/token',
    async profile(accessToken) {
      const u = await getJSON('https://discord.com/api/users/@me', { Authorization: `Bearer ${accessToken}` });
      if (!u?.id) throw new Error('Discord didn\'t say who you are.');
      return { id: String(u.id), username: u.username, displayName: u.global_name || u.username };
    },
    revoke: (token, keys) => post('https://discord.com/api/oauth2/token/revoke', { client_id: keys.id, client_secret: keys.secret, token }),
  },
};

async function post(url, form) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  return res;
}
async function getJSON(url, headers) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

/** The address Twitch/Discord send people back to. It must match what's saved in their developer console. */
export function callbackUrl(req, provider) {
  const base = process.env.PUBLIC_URL ? process.env.PUBLIC_URL.replace(/\/+$/, '') : `${req.protocol}://${req.get('host')}`;
  return `${base}/auth/${provider}/callback`;
}

// Only send people back to a page on this site.
const safeNext = (n) => (typeof n === 'string' && /^\/(?![/\\])[\w\-./?=&#%]*$/.test(n) ? n.slice(0, 200) : '/account');
const back = (res, next, problem) => res.redirect(303, `/account?${new URLSearchParams({ ...(problem ? { problem } : {}), ...(next && next !== '/account' ? { next } : {}) })}`);

export const router = express.Router();

// Step 1: send the visitor to Twitch/Discord.
router.get('/auth/:provider', (req, res) => {
  const p = PROVIDERS[req.params.provider];
  if (!p) return res.status(404).send('Not found');
  const next = safeNext(req.query.next);
  const keys = p.keys();
  if (!db.configured() || !keys.id || !keys.secret) return back(res, next, `${p.name} sign-in isn't set up yet.`);
  const state = crypto.randomBytes(24).toString('base64url');
  setCookie(req, res, STATE_COOKIE, sealed({ state, provider: req.params.provider, next }, 10), 600);
  const url = new URL(p.authorize);
  url.search = new URLSearchParams({
    client_id: keys.id, redirect_uri: callbackUrl(req, req.params.provider), response_type: 'code', scope: p.scope, state,
    ...(req.params.provider === 'discord' ? { prompt: 'none' } : {}),
  });
  res.set('Cache-Control', 'no-store');
  res.redirect(302, url.toString());
});

// Step 2: they come back with a code. Swap it for who they are, then sign them in.
router.get('/auth/:provider/callback', wrap(async (req, res) => {
  const name = req.params.provider;
  const p = PROVIDERS[name];
  if (!p) return res.status(404).send('Not found');
  res.set('Cache-Control', 'no-store');
  const saved = unseal(readCookie(req, STATE_COOKIE));
  clearCookie(req, res, STATE_COOKIE);
  const next = safeNext(saved?.next);
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');
  if (req.query.error) return back(res, next, req.query.error === 'access_denied' ? `${p.name} sign-in was cancelled.` : `${p.name} said no. Try again.`);
  // The state must match the one we set in this browser a moment ago (stops forged sign-in links).
  if (!saved || saved.provider !== name || !code || state.length !== saved.state.length
      || !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved.state))) {
    return back(res, next, 'That sign-in link expired. Please try again.');
  }
  if (ipBlocked(req)) return back(res, next, 'Too many tries. Wait a few minutes and try again.');
  ipHit(req);

  const keys = p.keys();
  let who;
  try {
    const tr = await post(p.token, {
      client_id: keys.id, client_secret: keys.secret, code, grant_type: 'authorization_code', redirect_uri: callbackUrl(req, name),
    });
    const tok = await tr.json().catch(() => ({}));
    if (!tr.ok || !tok.access_token) throw new Error(`token exchange failed (${tr.status})`);
    try { who = await p.profile(tok.access_token, keys.id); }
    finally { p.revoke(tok.access_token, keys).catch(() => {}); } // we never keep it
  } catch (e) {
    console.warn(`[oauth:${name}]`, e.message);
    return back(res, next, `Couldn't finish signing in with ${p.name}. Try again in a minute.`);
  }

  const pool = db.getPool();
  const { rows: [found] } = await pool.query(
    `select i.user_id, u.status from auth_identities i join users u on u.id = i.user_id where i.provider = $1 and i.provider_user_id = $2`,
    [name, who.id]);
  const me = await currentUser(req);

  // Signed in already: this connects another way to sign in to the same account.
  if (me) {
    if (found && found.user_id !== me.id) return back(res, next, `That ${p.name} account is already connected to a different citizen.`);
    if (found) {
      await pool.query('update auth_identities set provider_username = $3, last_used_at = now() where provider = $1 and provider_user_id = $2', [name, who.id, who.username]);
    } else {
      await pool.query(`delete from auth_identities where user_id = $1 and provider = $2`, [me.id, name]); // one of each per account
      await pool.query(`insert into auth_identities (user_id, provider, provider_user_id, provider_username, last_used_at) values ($1, $2, $3, $4, now())`,
        [me.id, name, who.id, who.username]);
    }
    return res.redirect(303, next);
  }

  // Seen before: sign straight in.
  if (found) {
    if (found.status !== 'active') return back(res, next, 'This account is paused.');
    await pool.query('update auth_identities set provider_username = $3, last_used_at = now() where provider = $1 and provider_user_id = $2', [name, who.id, who.username]);
    await startSession(req, res, found.user_id);
    return res.redirect(303, next);
  }

  // Brynn herself: her Twitch account (the channel set in the admin page) opens the account that owns
  // Brynn.World, the first time only (before anything else is connected to it).
  if (name === 'twitch' && who.username && who.username.toLowerCase() === settings.get().twitch.channel) {
    const { rows: [owner] } = await pool.query(
      `select u.id from profiles p join users u on u.id = p.user_id
        where lower(p.username) = $1 and u.status = 'active'
          and not exists (select 1 from auth_identities i where i.user_id = u.id)`, [FLAGSHIP]);
    if (owner) {
      await pool.query(`insert into auth_identities (user_id, provider, provider_user_id, provider_username, last_used_at) values ($1, 'twitch', $2, $3, now())`,
        [owner.id, who.id, who.username]);
      await pool.query(`insert into audit_log (actor_user_id, action, target, meta) values ($1, 'account.link_owner', $2, '{}')`, [owner.id, `user:${owner.id}`]);
      await startSession(req, res, owner.id);
      return res.redirect(303, next);
    }
  }

  // New here: pick a username and confirm 13+ on the account page.
  if (!signupsOpen()) return back(res, next, 'New accounts are paused right now. Check back soon!');
  setPending(req, res, { provider: name, id: who.id, username: who.username, displayName: who.displayName }, next);
  res.redirect(303, `/account?${new URLSearchParams({ finish: '1', ...(next !== '/account' ? { next } : {}) })}`);
}));

router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.warn('[oauth]', err.message);
  back(res, '/account', 'Something went wrong while signing in. Try again in a minute.');
});
