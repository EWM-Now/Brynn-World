// 📚 Library: past streams and top clips from Twitch.
import { el, fmt, timeAgo, card, section, title, usable } from './common.js';

export function create(ctx) {
  const vods = el('div', { class: 'grid' }, el('p', { class: 'empty', text: 'The shelves are empty for now.' }));
  const clips = el('div', { class: 'grid', hidden: true }, el('p', { class: 'empty', text: 'No clips yet.' }));
  const tabs = [['Past streams', vods], ['Top clips', clips]].map(([label, grid], i) => el('button', {
    role: 'tab', class: `tab${i === 0 ? ' active' : ''}`, text: label,
    onclick: (e) => {
      tabs.forEach((t) => t.classList.toggle('active', t === e.currentTarget));
      vods.hidden = grid !== vods;
      clips.hidden = grid !== clips;
    },
  }));
  const node = section(ctx,
    el('h2', { text: title(ctx, '📚 The Library') }),
    el('p', { class: 'sub', text: 'Every past adventure, shelved and ready to rewatch.' }),
    el('div', { class: 'tabs', role: 'tablist' }, tabs), vods, clips);
  return {
    node,
    update({ twitch }) {
      const t = usable(twitch);
      if (!t) return;
      if (t.vods.length) vods.replaceChildren(...t.vods.map((v) => card(v, `${timeAgo(v.createdAt)} · ${v.duration}`)));
      if (t.clips.length) clips.replaceChildren(...t.clips.map((c) => card(c, `${fmt(c.views)} views · ${timeAgo(c.createdAt)}`)));
    },
  };
}
