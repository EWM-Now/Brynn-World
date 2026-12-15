// The planet design controls (style buttons and terrain/building checkboxes), shared by the
// Planet Builder (/build) and the Create-your-planet wizard (/create).
import { STYLES, TERRAIN, THINGS } from '../world/catalog.js';
import { $$, el } from '../shared/dom.js';

function check(group, item) {
  const input = el('input', { type: 'checkbox', 'data-group': group, 'data-id': item.id });
  return el('label', { class: 'check' }, input, el('span', { text: `${item.emoji} ${item.name}` }));
}

/**
 * Fill the containers with controls. onChange(patch) gets e.g. { style: 'gothic' } or
 * { terrain: {...} } / { things: {...} } (with getCfg() giving the current planet to change).
 */
export function renderControls({ styles, terrain, buildings, extras }, getCfg, onChange) {
  styles.replaceChildren(...STYLES.map((s) => el('button', {
    type: 'button', class: 'style-btn', role: 'radio', 'data-style': s.id, title: s.name,
    onclick: () => onChange({ style: s.id }),
  }, Object.assign(el('i'), { style: `background: radial-gradient(circle at 35% 30%, ${s.swatch[2]}, ${s.swatch[0]} 55%, ${s.swatch[1]})` }), el('span', { text: s.name }))));
  terrain.replaceChildren(...TERRAIN.map((t) => check('terrain', t)));
  buildings.replaceChildren(...THINGS.filter((t) => t.kind === 'building').map((t) => check('things', t)));
  extras.replaceChildren(...THINGS.filter((t) => t.kind === 'extra').map((t) => check('things', t)));
  for (const box of [terrain, buildings, extras]) {
    $$('input', box).forEach((input) => input.addEventListener('change', () => {
      const cfg = getCfg();
      onChange({ [input.dataset.group]: { ...cfg[input.dataset.group], [input.dataset.id]: input.checked } });
    }));
  }
}

/** Show the planet's current choices in the controls. */
export function syncControls(root, cfg) {
  $$('.style-btn', root).forEach((b) => b.setAttribute('aria-checked', String(b.dataset.style === cfg.style)));
  $$('.check input[data-group]', root).forEach((i) => { i.checked = Boolean(cfg[i.dataset.group][i.dataset.id]); });
}
