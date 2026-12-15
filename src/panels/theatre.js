// 🎭 Theatre: the planet's Twitch stream. The player only exists while the panel is open,
// so nothing plays in the background.
import { el, fmt, section, title, twitchUrl, setLink, usable } from './common.js';

export function create(ctx) {
  const channel = ctx.site.twitchChannel || '';
  const sub = el('p', { class: 'sub', text: `${ctx.site.displayName}'s stream plays here.` });
  const player = el('div', { class: 'player' }, el('div', { class: 'player-empty', text: 'The stage is dark for now. Check back soon!' }));
  const followers = el('b', { text: '—' });
  const chip = el('span', { class: 'chip', hidden: true }, '💜 ', followers, ' followers');
  const watch = el('a', { class: 'btn btn-twitch', href: '#', hidden: true, target: '_blank', rel: 'noopener', text: 'Watch on Twitch' });
  setLink(watch, twitchUrl(ctx.site));

  const node = section(ctx, el('h2', { text: title(ctx, '🎭 The Theatre') }), sub, player, el('div', { class: 'row' }, chip, watch));
  return {
    node,
    update({ twitch }) {
      const t = usable(twitch);
      if (!t) return;
      if (t.followers != null) { followers.textContent = fmt(t.followers); chip.hidden = false; }
      sub.textContent = t.live ? `Live now: ${t.stream.title} · ${t.stream.game}` : 'Offline right now. The player shows recent highlights.';
    },
    open() {
      if (!channel) return;
      player.replaceChildren(el('iframe', {
        src: `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${location.hostname}&autoplay=true`,
        allowfullscreen: true, allow: 'autoplay; fullscreen', title: 'Twitch stream',
      }));
    },
    close() {
      if (channel) player.replaceChildren(el('div', { class: 'player-empty', text: 'The curtain is closed 🎭' }));
    },
  };
}
