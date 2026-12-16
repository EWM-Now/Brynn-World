// The planet design controls (style buttons and terrain/building checkboxes), shared by the
// Planet Builder (/build) and the Create-your-planet wizard (/create).
import { STYLES, TERRAIN, THINGS, LOOK, lookOf } from '../world/catalog.js';
import { $$, el } from '../shared/dom.js';

function check(group, item) {
  const input = el('input', { type: 'checkbox', 'data-group': group, 'data-id': item.id });
  return el('label', { class: 'check' }, input, el('span', { text: item.name }));
}

/**
 * Fill the containers with controls. onChange(patch) gets e.g. { style: 'gothic' } or
 * { terrain: {...} } / { things: {...} } (with getCfg() giving the current planet to change).
 */
export function renderControls({ styles, terrain, buildings, extras }, getCfg, onChange) {
  styles.replaceChildren(...STYLES.map((s) => el('button', {
    type: 'button', class: 'style-btn', role: 'radio', 'data-style': s.id, title: s.full || s.name,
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

/**
 * Sky, water and weather choices (Personalization P3): one row of small buttons per choice.
 * onChange gets { look: {...} }.
 */
export function renderLook(box, getCfg, onChange) {
  box.replaceChildren(...LOOK.map((l) => el('div', { class: 'look-row', role: 'radiogroup', 'aria-label': l.name },
    el('span', { class: 'look-name', text: l.name }),
    el('div', { class: 'look-opts' }, ...l.options.map(([id, name]) => el('button', {
      type: 'button', role: 'radio', class: 'look-opt', 'data-look': l.id, 'data-val': id, 'aria-checked': 'false',
      onclick: () => onChange({ look: { ...lookOf(getCfg()), [l.id]: id } }),
    }, name))))));
}

/** Show the planet's current choices in the controls. */
export function syncControls(root, cfg) {
  const look = lookOf(cfg);
  $$('.look-opt', root).forEach((b) => b.setAttribute('aria-checked', String(look[b.dataset.look] === b.dataset.val)));
  $$('.style-btn', root).forEach((b) => b.setAttribute('aria-checked', String(b.dataset.style === cfg.style)));
  $$('.check input[data-group]', root).forEach((i) => { i.checked = Boolean(cfg[i.dataset.group][i.dataset.id]); });
}
