// 🛍️ Marketplace (Brynn's Merch Shop): products and a link to the full store.
import { el, safeUrl, section, heading, setLink } from './common.js';
import { icon } from '../shared/icons.js';

export function create(ctx) {
  const s = ctx.site;
  const { storeUrl, items = [] } = s.merch || {};
  const store = el('a', { class: 'btn btn-shop', href: '#', hidden: true, target: '_blank', rel: 'noopener', text: 'Visit the full shop →' });
  setLink(store, storeUrl);
  const grid = el('div', { class: 'grid merch-grid' }, items.length
    ? items.map((it) => el('a', { class: 'card merch-card', href: safeUrl(it.url) || safeUrl(storeUrl), target: '_blank', rel: 'noopener' },
      safeUrl(it.image) ? el('img', { src: it.image, alt: it.name, loading: 'lazy' }) : el('div', { class: 'merch-placeholder' }, icon('bag')),
      el('div', { class: 'meta' }, el('b', { text: it.name }), it.price && el('span', { class: 'price', text: it.price }))))
    : el('p', { class: 'empty', text: 'The shop is opening soon!' }));
  const node = section(ctx,
    heading(ctx, 'The Merch Shop'),
    el('p', { class: 'sub', text: `Take a little piece of ${s.displayName}.World home with you.` }),
    grid,
    el('div', { class: 'row' }, el('span'), store));
  return { node, update() {} };
}
