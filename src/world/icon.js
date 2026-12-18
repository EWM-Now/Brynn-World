// A planet's icon (Personalization P6): its portrait (portrait.js), small, with the owner's symbol.
// Used as the browser-tab icon on the planet's page and in the Studio, and on the account page.
import { planetPortrait } from './portrait.js';

/** Draw the icon of `world` (and its buildings, if known) on a new square canvas `size` pixels wide. */
export const planetIcon = (world, size = 128, buildings = null) => planetPortrait(world, { size, buildings });

/** Use the planet's icon as this page's browser-tab icon. */
export function setTabIcon(world, buildings = null) {
  try {
    const url = planetIcon(world, 64, buildings).toDataURL('image/png');
    let link = document.querySelector('link[rel="icon"]');
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.append(link); }
    link.type = 'image/png'; link.href = url;
  } catch { /* keep the usual icon */ }
}
