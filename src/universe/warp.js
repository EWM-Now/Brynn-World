// Travelling to a planet: stars stretch into streaks for a moment, the screen flashes, and the planet's
// normal page loads underneath (so a warp can never break a planet page). The address gets '#warp',
// which makes the planet page's stylesheet start with the same flash and fade it away (world.css,
// '.warp-in:target'): from its very first frame, before any script runs.
// With less motion asked for, it just goes there.

/** Where a planet lives. */
export const planetHref = (slug) => `/p/${encodeURIComponent(slug)}`;

export function warpTo(href, canvas, calm) {
  if (calm || !canvas?.getContext) { location.assign(href); return; }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = innerWidth, h = innerHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.hidden = false;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = w / 2, cy = h / 2, reach = Math.hypot(w, h) / 2;
  const streaks = Array.from({ length: 220 }, () => ({ a: Math.random() * Math.PI * 2, d: 0.05 + Math.random() * 0.9, s: 0.6 + Math.random() * 0.8 }));
  const DURATION = 750;
  let start = 0, gone = false;
  const leave = () => { if (!gone) { gone = true; location.assign(`${href}#warp`); } };
  setTimeout(leave, DURATION + 400); // even if frames stall (a busy phone), still go

  function frame(t) {
    if (!start) start = t;
    const k = Math.min(1, (t - start) / DURATION);
    const speed = k * k;
    ctx.fillStyle = `rgba(10,16,48,${0.25 + 0.5 * k})`;
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    for (const s of streaks) {
      const from = (s.d + speed * s.s * 0.9) % 1.2;
      const len = 0.02 + speed * 0.35 * s.s;
      const r0 = from * reach, r1 = (from + len) * reach;
      ctx.strokeStyle = `rgba(255,246,224,${0.35 + 0.65 * k})`;
      ctx.lineWidth = 1 + 2 * k * s.s;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0);
      ctx.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1);
      ctx.stroke();
    }
    if (k > 0.7) { // the flash
      ctx.fillStyle = `rgba(255,246,224,${(k - 0.7) / 0.3})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (k < 1) requestAnimationFrame(frame);
    else leave();
  }
  requestAnimationFrame(frame);
}
