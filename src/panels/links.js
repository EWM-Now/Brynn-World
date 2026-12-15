// 📮 Post Office: every place to find the planet's owner, in one mailbag.
import { el, safeUrl, extLink, section, title, twitchUrl } from './common.js';

const SOCIALS = { youtube: '▶️ YouTube', tiktok: '🎵 TikTok', instagram: '📸 Instagram', x: '✖️ X / Twitter' };

export function create(ctx) {
  const s = ctx.site;
  const links = [
    twitchUrl(s) && extLink(twitchUrl(s), '💜 Twitch'),
    safeUrl(s.discordInvite) && extLink(s.discordInvite, '💬 Discord'),
    ...Object.entries(SOCIALS).map(([k, label]) => safeUrl(s.socials?.[k]) && extLink(s.socials[k], label)),
  ].filter(Boolean);
  const node = section(ctx,
    el('h2', { text: title(ctx, '📮 The Post Office') }),
    el('p', { class: 'sub', text: `Every place to find ${s.displayName}, all in one mailbag.` }),
    el('div', { class: 'socials' }, links.length ? links : el('p', { class: 'empty', text: 'No links added yet.' })));
  return { node, update() {} };
}
