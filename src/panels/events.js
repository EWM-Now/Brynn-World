// 🕰️ Event Center (Brynn's Clock Tower): upcoming streams, in the visitor's own time zone.
import { el, dateTime, section, title, usable } from './common.js';

export function create(ctx) {
  const list = el('ul', { class: 'schedule' }, el('li', { class: 'empty', text: 'No upcoming streams posted yet.' }));
  const node = section(ctx,
    el('h2', { text: title(ctx, '🕰️ The Clock Tower') }),
    el('p', { class: 'sub', text: 'Upcoming streams, in your local time.' }), list);
  return {
    node,
    update({ twitch }) {
      const t = usable(twitch);
      if (!t?.schedule.length) return;
      list.replaceChildren(...t.schedule.map((s) => el('li', { class: s.canceled ? 'canceled' : '' },
        el('div', { class: 'day' }, dateTime(s.start, { weekday: 'long' }), el('small', { text: dateTime(s.start, { month: 'short', day: 'numeric' }) })),
        el('div', {}, el('b', { text: s.title || 'Stream' }), s.category && el('div', { class: 'cat', text: s.category })),
        el('div', { text: dateTime(s.start, { hour: 'numeric', minute: '2-digit' }) }))));
    },
  };
}
