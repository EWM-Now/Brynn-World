// Discord: server name and counts, online members, events, and webhook posts.
// Works with just an invite link; a Server ID, the server widget and a bot token each add more.
import { FETCH_TIMEOUT_MS } from './config.js';
import * as settings from './settings.js';

const API = 'https://discord.com/api/v10';
const cfg = () => settings.get().discord;
export const configured = () => Boolean(cfg().guildId || cfg().inviteUrl);
const inviteCode = (url) => (url || '').trim().replace(/[?#].*$/, '').split('/').filter(Boolean).pop() || '';
const iconUrl = (id, hash) => (id && hash ? `https://cdn.discordapp.com/icons/${id}/${hash}.png?size=128` : '');

async function call(url, withBot = false) {
  const headers = { 'User-Agent': 'BrynnWorld (website, 1.0)' };
  if (withBot) headers.Authorization = `Bot ${cfg().botToken}`;
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (res.status === 401 && withBot) throw new Error('Discord didn\'t accept the bot token. Reset it in the Discord developer portal and paste the new one.');
  if (res.status === 403 && withBot) throw new Error('The bot isn\'t in the server yet. Use the OAuth2 invite link to add it.');
  if (res.status === 404 && url.includes('/invites/')) throw new Error('That invite link doesn\'t work. Make a new one set to "Never expire".');
  if (!res.ok) throw new Error(`Discord request failed (${res.status})`);
  return res.json();
}

export async function getServer() {
  const { guildId, botToken, inviteUrl } = cfg();
  const out = { configured: true, name: '', icon: '', members: null, online: null, invite: inviteUrl, onlineSample: [], events: [] };

  if (guildId && botToken) {
    // Bot token: exact counts, icon, and scheduled events.
    const g = await call(`${API}/guilds/${guildId}?with_counts=true`, true);
    Object.assign(out, { name: g.name, icon: iconUrl(g.id, g.icon), members: g.approximate_member_count, online: g.approximate_presence_count });
    const events = await call(`${API}/guilds/${guildId}/scheduled-events`, true).catch(() => []);
    out.events = events.slice(0, 5).map((e) => ({ name: e.name, start: e.scheduled_start_time }));
  } else if (inviteCode(inviteUrl)) {
    // Invite link: no key needed, gives name, icon and counts.
    const inv = await call(`${API}/invites/${inviteCode(inviteUrl)}?with_counts=true`);
    Object.assign(out, { name: inv.guild?.name || '', icon: iconUrl(inv.guild?.id, inv.guild?.icon), members: inv.approximate_member_count, online: inv.approximate_presence_count });
  }

  if (guildId) {
    // Server widget (only if turned on in Discord): a sample of who's online.
    const w = await call(`${API}/guilds/${guildId}/widget.json`).catch(() => null);
    if (w) {
      out.name ||= w.name;
      out.online ??= w.presence_count;
      out.invite ||= w.instant_invite || '';
      out.onlineSample = (w.members || []).slice(0, 12).map((m) => ({ name: m.username, avatar: m.avatar_url }));
    }
  }
  return out;
}

export async function postWebhook(content) {
  const res = await fetch(cfg().webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, username: `${settings.get().site.displayName}.World`, allowed_mentions: { parse: ['everyone'] } }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (res.status === 404) throw new Error('That webhook no longer exists. Make a new one in the Discord channel\'s settings.');
  if (!res.ok) throw new Error(`Discord webhook failed (${res.status})`);
}
