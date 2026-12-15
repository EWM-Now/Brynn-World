// Twitch Helix API, using an app access token (client-credentials flow).
// That's enough for all public channel data, so Brynn never has to log in through the site.
import { FETCH_TIMEOUT_MS } from './config.js';
import * as settings from './settings.js';

let token = null; // { value, exp, clientId }
settings.onChange(() => { token = null; });

const cfg = () => settings.get().twitch;
export const configured = () => Boolean(cfg().channel && cfg().clientId && cfg().clientSecret);
/** The app keys are set, so any planet's public Twitch channel can be read. */
export const appConfigured = () => Boolean(cfg().clientId && cfg().clientSecret);

async function getToken() {
  const { clientId, clientSecret } = cfg();
  if (token && token.clientId === clientId && token.exp > Date.now() + 60_000) return token.value;
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error('Twitch didn\'t accept the Client ID / Client Secret. Copy them again from dev.twitch.tv (a new secret replaces the old one).');
  const j = await res.json();
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000, clientId };
  return token.value;
}

async function helix(pathAndQuery, { allow404 = false } = {}) {
  const res = await fetch(`https://api.twitch.tv/helix/${pathAndQuery}`, {
    headers: { 'Client-Id': cfg().clientId, Authorization: `Bearer ${await getToken()}` },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (allow404 && res.status === 404) return { data: [] };
  if (res.status === 401) token = null;
  if (!res.ok) throw new Error(`Twitch ${pathAndQuery.split('?')[0]} failed (${res.status})`);
  return res.json();
}

const thumb = (u, w, h) => (u || '').replace(/%?\{width\}/, w).replace(/%?\{height\}/, h);

/** Everything the site shows: profile, live status, followers, VODs, clips and schedule. */
export async function getChannel(login = cfg().channel) {
  const user = (await helix(`users?login=${encodeURIComponent(login)}`)).data[0];
  if (!user) throw new Error(`There's no Twitch channel called "${login}". Check the spelling of the channel name.`);
  const id = user.id;
  const since = new Date(Date.now() - 90 * 864e5).toISOString();

  const [streams, followers, vods, clips, schedule] = await Promise.all([
    helix(`streams?user_id=${id}`),
    helix(`channels/followers?broadcaster_id=${id}&first=1`).catch(() => ({ total: null })),
    helix(`videos?user_id=${id}&type=archive&first=6`).catch(() => ({ data: [] })),
    helix(`clips?broadcaster_id=${id}&first=6&started_at=${since}`).catch(() => ({ data: [] })),
    helix(`schedule?broadcaster_id=${id}&first=7`, { allow404: true }).catch(() => ({ data: [] })),
  ]);

  const stream = streams.data[0] || null;
  return {
    configured: true,
    channel: user.login,
    displayName: user.display_name,
    avatar: user.profile_image_url,
    followers: followers.total ?? null,
    live: Boolean(stream),
    stream: stream && { id: stream.id, title: stream.title, game: stream.game_name, viewers: stream.viewer_count, startedAt: stream.started_at },
    vods: vods.data.map((v) => ({ title: v.title, url: v.url, duration: v.duration, createdAt: v.created_at, thumbnail: thumb(v.thumbnail_url, 480, 270) })),
    clips: clips.data.map((c) => ({ title: c.title, url: c.url, views: c.view_count, createdAt: c.created_at, thumbnail: c.thumbnail_url })),
    schedule: (schedule.data?.segments || []).map((s) => ({ title: s.title, start: s.start_time, category: s.category?.name || '', canceled: Boolean(s.canceled_until) })),
  };
}

/** Just the live stream (for the go-live announcer), or null when offline. */
export async function getLiveStream() {
  return (await helix(`streams?user_login=${encodeURIComponent(cfg().channel)}`)).data[0] || null;
}
