// 🏛️ Community Center (Brynn's Town Hall): the planet's Discord server.
import { el, fmt, safeUrl, dateTime, section, title, setLink } from './common.js';

export function create(ctx) {
  const icon = el('img', { alt: '', hidden: true });
  const name = el('h3', { text: 'The Discord' });
  const counts = el('p', { class: 'sub', text: 'Come say hi!' });
  const join = el('a', { class: 'btn btn-discord', href: '#', hidden: true, target: '_blank', rel: 'noopener', text: 'Join the Discord' });
  setLink(join, ctx.site.discordInvite);
  const online = el('div', { class: 'avatars' });
  const events = el('div');

  const node = section(ctx,
    el('h2', { text: title(ctx, '🏛️ Town Hall') }),
    el('p', { class: 'sub', text: 'Where the whole town hangs out between streams.' }),
    el('div', { class: 'discord-card' },
      el('div', { class: 'discord-head' }, icon, el('div', {}, name, counts), join),
      online, events));
  return {
    node,
    update({ discord: d }) {
      if (!d?.configured) return;
      if (safeUrl(d.invite)) setLink(join, d.invite);
      if (d.error) return;
      if (d.name) name.textContent = d.name;
      if (safeUrl(d.icon)) Object.assign(icon, { src: d.icon, hidden: false });
      counts.textContent = [d.members != null && `${fmt(d.members)} members`, d.online != null && `${fmt(d.online)} online now`].filter(Boolean).join(' · ') || 'Come say hi!';
      online.replaceChildren(...d.onlineSample.filter((m) => safeUrl(m.avatar)).map((m) => el('img', { src: m.avatar, alt: m.name, title: m.name, loading: 'lazy' })));
      if (d.events.length) {
        events.replaceChildren(el('div', { class: 'events' }, el('h3', { text: 'Upcoming town events' }),
          ...d.events.map((e) => el('div', {},
            el('small', { text: dateTime(e.start, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) }),
            el('div', { text: e.name })))));
      }
    },
  };
}
