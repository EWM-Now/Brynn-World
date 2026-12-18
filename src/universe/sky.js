// The universe's background: a 2D canvas of stars that twinkle gently (still, for people who ask for
// less motion). Redrawn about 12 times a second at most, and not at all while the tab is hidden.

export function startSky(canvas, calm) {
  const ctx = canvas.getContext('2d');
  let stars = [], w = 0, h = 0, dpr = 1, last = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    let seed = 1234567;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const count = Math.min(420, Math.round((w * h) / 3200));
    stars = Array.from({ length: count }, () => ({
      x: rnd() * w, y: rnd() * h, r: rnd() < 0.08 ? 1.6 + rnd() : 0.5 + rnd() * 0.9,
      tint: rnd() < 0.12 ? '#ffd9a8' : rnd() < 0.2 ? '#bfe6ff' : '#fff6e0',
      phase: rnd() * Math.PI * 2, speed: 0.4 + rnd() * 1.4,
    }));
    draw(0);
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.75);
    g.addColorStop(0, '#1d2c6e'); g.addColorStop(0.55, '#121c48'); g.addColorStop(1, '#0a1030');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // two soft nebula clouds
    for (const [x, y, r, c] of [[0.18, 0.25, 0.35, 'rgba(255,154,209,.10)'], [0.82, 0.75, 0.4, 'rgba(69,200,240,.09)']]) {
      const n = ctx.createRadialGradient(w * x, h * y, 0, w * x, h * y, Math.max(w, h) * r);
      n.addColorStop(0, c); n.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = n;
      ctx.fillRect(0, 0, w, h);
    }
    for (const s of stars) {
      ctx.globalAlpha = calm.matches ? 0.8 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(s.phase + t * 0.001 * s.speed));
      ctx.fillStyle = s.tint;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function tick(t) {
    if (!calm.matches && !document.hidden && t - last > 80) { last = t; draw(t); }
    requestAnimationFrame(tick);
  }

  let timer;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(resize, 120); });
  resize();
  requestAnimationFrame(tick);
}
