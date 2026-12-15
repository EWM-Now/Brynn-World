// 🏡 Personal Home (Brynn's Cottage): the planet owner's tagline and bio.
import { el, safeUrl, section, title, usable } from './common.js';
import { INTERESTS } from '../shared/interests.js';

const byId = Object.fromEntries(INTERESTS.map((i) => [i.id, i]));

export function create(ctx) {
  const s = ctx.site;
  const avatar = el('img', { class: 'about-avatar', alt: '', hidden: true });
  const node = section(ctx,
    el('h2', { text: title(ctx, `🏡 ${s.displayName}'s Cottage`) }),
    avatar,
    el('p', { class: 'tagline', text: s.tagline || '' }),
    el('p', { text: s.about || '' }),
    (s.galaxy || s.interests?.length > 0) ? el('p', { class: 'planet-tags' },
      s.galaxy && el('span', { class: 'planet-tag galaxy', text: `${s.galaxy.emoji} ${s.galaxy.name}` }),
      ...(s.interests || []).filter((id) => byId[id]).map((id) => el('span', { class: 'planet-tag', text: `${byId[id].emoji} ${byId[id].name}` }))) : null);
  return {
    node,
    update({ twitch }) {
      const t = usable(twitch);
      if (t && safeUrl(t.avatar)) Object.assign(avatar, { src: t.avatar, hidden: false });
    },
  };
}
