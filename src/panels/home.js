// 🏡 Personal Home (Brynn's Cottage): the planet owner's tagline and bio.
import { el, safeUrl, section, title, usable } from './common.js';

export function create(ctx) {
  const s = ctx.site;
  const avatar = el('img', { class: 'about-avatar', alt: '', hidden: true });
  const node = section(ctx,
    el('h2', { text: title(ctx, `🏡 ${s.displayName}'s Cottage`) }),
    avatar,
    el('p', { class: 'tagline', text: s.tagline || '' }),
    el('p', { text: s.about || '' }));
  return {
    node,
    update({ twitch }) {
      const t = usable(twitch);
      if (t && safeUrl(t.avatar)) Object.assign(avatar, { src: t.avatar, hidden: false });
    },
  };
}
