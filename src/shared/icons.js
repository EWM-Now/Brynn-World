// The Brynn.World icon set ("Pocket Planets"): small chunky line drawings, drawn for this site.
// 24×24, rounded strokes in the current text colour, with a soft filled accent here and there.
// Use icon('star') for an <svg> element, or iconSvg('star') for its markup in static HTML.
// The markup below is fixed text written here, never anything a visitor typed.

const P = {
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5"/><circle cx="12" cy="12" r="6.6"/>',
  user: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/>',
  planet: '<circle cx="12" cy="12" r="6.5"/><path d="M5.7 13.6C2.6 15.8 1.6 17.8 2.4 18.7c1.4 1.5 7.6-1 13.8-5.6s9.4-9.3 8-10.8c-.8-.9-3 0-5.8 1.8" /><path class="fill" d="M9 9.5a3.5 3.5 0 0 1 3.5-2"/>',
  star: '<path class="fill" d="m12 2.8 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z"/>',
  sparkle: '<path class="fill" d="M12 3c.8 4.2 2.8 6.2 7 7-4.2.8-6.2 2.8-7 7-.8-4.2-2.8-6.2-7-7 4.2-.8 6.2-2.8 7-7Z"/><path d="M19 16.5v4M17 18.5h4"/>',
  flag: '<path d="M5 21V3.5"/><path class="fill" d="M5 4c3-1.6 5.5 1.6 8.5 0S18 3 19 3.5v9c-1 .6-3 1.6-5.5.5S8 12 5 13.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  theatre: '<rect x="3" y="4.5" width="18" height="12.5" rx="2.5"/><path class="fill" d="m10 8 5 2.8-5 2.7Z"/><path d="M8 21h8M12 17v4"/>',
  library: '<path d="M4 20V5.5M8.5 20V5.5"/><path d="m12.5 6.8 3.6-1.5 4.4 13.4-3.7 1.5Z"/><path d="M3 20.5h18"/><path class="fill" d="M4 9h4.5v3H4z"/>',
  townhall: '<path class="fill" d="M3 9 12 3.5 21 9Z"/><path d="M3 9h18M5.5 9.5v8.5M10 9.5v8.5M14 9.5v8.5M18.5 9.5v8.5M3 20.5h18"/>',
  clocktower: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2.2"/>',
  cottage: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path class="fill" d="M12 18s-3.2-2-3.2-4.1A1.7 1.7 0 0 1 12 13a1.7 1.7 0 0 1 3.2.9C15.2 16 12 18 12 18Z"/>',
  postoffice: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m3.5 7 8.5 6.5L20.5 7"/>',
  merch: '<path d="M5 8h14l-1.2 12.5H6.2Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  plaza: '<path d="M4 20.5h16M6 20.5c0-3 2.5-4.5 6-4.5s6 1.5 6 4.5"/><path d="M12 16V8"/><path class="fill" d="M12 8c-2 0-3.5-1.3-3.5-3 2 .2 3 1 3.5 3 .5-2 1.5-2.8 3.5-3 0 1.7-1.5 3-3.5 3Z"/>',
  lighthouse: '<path d="m9 20.5 1-12h4l1 12M7.5 20.5h9M9.5 8.5h5L12 4.5Z"/><path class="fill" d="M9.5 13h5l.3 3.5H9.2Z"/><path d="M4 6.5l2.5 1M20 6.5l-2.5 1"/>',
  windmill: '<path d="m9.5 21 1.2-9h2.6l1.2 9"/><path d="M12 9.5 6 3.5M12 9.5l6-6M12 9.5 6.5 15M12 9.5l5.5 5.5"/><circle class="fill" cx="12" cy="9.5" r="1.6"/>',
  rocket: '<path d="M12 2.8c3.5 2.5 5 6.2 4.2 11.2H7.8C7 9 8.5 5.3 12 2.8Z"/><circle class="fill" cx="12" cy="9" r="1.8"/><path d="M8 13.5 5 16.5l3 .5M16 13.5l3 3-3 .5M10 17.5l2 3.7 2-3.7"/>',
  crystals: '<path class="fill" d="m8 21-3-8 3-6 3 6Z"/><path d="m14.5 21-2.5-6.5 2.5-11 3.5 11Z"/>',
  flower: '<circle class="fill" cx="12" cy="9" r="2.2"/><path d="M12 6.8a2.6 2.6 0 1 1 2.2 1.1M14.2 9.6a2.6 2.6 0 1 1-1.1 2.2M10.9 11a2.6 2.6 0 1 1-2.1-1.4M9.8 8a2.6 2.6 0 1 1 2.2-1.2"/><path d="M12 11.5v9.5M12 17c2-.2 3.5-1.5 4-3.5"/>',
  mushroom: '<path class="fill" d="M3.5 12a8.5 6.5 0 0 1 17 0Z"/><path d="M9.5 12v6.5a2.5 2.5 0 0 0 5 0V12"/>',
  balloon: '<path d="M12 3a6 6 0 0 1 6 6.5c0 3.5-3 6.5-6 7.5-3-1-6-4-6-7.5A6 6 0 0 1 12 3Z"/><path d="M10.5 17h3l-.5 2h-2ZM11 19l-.5 2.5M13 19l.5 2.5"/>',
  brush: '<path d="M14 4.5 19.5 10 11 18.5 5.5 13Z"/><path class="fill" d="M5.5 13 11 18.5c-1.5 2-4.5 2.5-7 2 .5-1.8 0-4.5 1.5-7.5Z"/>',
  pencil: '<path d="m15.5 4.5 4 4L8.5 19.5l-5 1 1-5Z"/><path d="m13 7 4 4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle class="fill" cx="12" cy="12" r="3"/>',
  undo: '<path d="M8.5 5.5 4 10l4.5 4.5"/><path d="M4.5 10H14a5.5 5.5 0 0 1 0 11h-3"/>',
  redo: '<path d="M15.5 5.5 20 10l-4.5 4.5"/><path d="M19.5 10H10a5.5 5.5 0 0 0 0 11h3"/>',
  move: '<path d="M12 3v18M3 12h18"/><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  turnLeft: '<path d="M4.5 8.5a8.5 8.5 0 1 1-.5 6"/><path d="M4.5 3.5v5h5"/>',
  turnRight: '<path d="M19.5 8.5a8.5 8.5 0 1 0 .5 6"/><path d="M19.5 3.5v5h-5"/>',
  history: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/><path d="M12 8v4.5l3 2"/>',
  save: '<path d="M5 4h11l3 3v13H5Z"/><path class="fill" d="M8 4h7v5H8Z"/><path d="M8 14h8v6H8Z"/>',
  bag: '<path d="M5 8h14l-1.2 12.5H6.2Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  house: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  heart: '<path class="fill" d="M12 20s-8-4.8-8-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.2C20 15.2 12 20 12 20Z"/>',
  arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle class="fill" cx="9" cy="9" r="1.4"/><circle class="fill" cx="15" cy="15" r="1.4"/><circle class="fill" cx="15" cy="9" r="1.4"/><circle class="fill" cx="9" cy="15" r="1.4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5Z"/>',
  moon: '<path class="fill" d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z"/>',
  users: '<circle cx="9" cy="9" r="3.5"/><path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M15.5 5.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.7.8 2.9 2.6 3.5 5.2"/>',
  lifebuoy: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="m6 6 3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  live: '<circle class="fill" cx="12" cy="12" r="3.5"/><path d="M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16"/>',
};

/** Which icon each building or extra uses (by catalog type id). */
export const TYPE_ICON = {
  theatre: 'theatre', library: 'library', townhall: 'townhall', clocktower: 'clocktower', cottage: 'cottage',
  postoffice: 'postoffice', merch: 'merch', plaza: 'plaza', lighthouse: 'lighthouse', windmill: 'windmill',
  rocket: 'rocket', crystals: 'crystals', flag: 'flower', mushrooms: 'mushroom', balloon: 'balloon', stardust: 'sparkle',
};

const STYLE = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';

/** The icon's markup, for static HTML. */
export const iconSvg = (name) => `<svg class="icon" viewBox="0 0 24 24" ${STYLE} aria-hidden="true">${P[name] || P.star}</svg>`;

/** The icon as an element. Decorative (hidden from screen readers) unless a label is given. */
export function icon(name, label) {
  const holder = document.createElement('span');
  holder.innerHTML = iconSvg(name); // fixed markup from this file only
  const svg = holder.firstChild;
  if (label) { svg.removeAttribute('aria-hidden'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); }
  return svg;
}

export const ICON_NAMES = Object.keys(P);
