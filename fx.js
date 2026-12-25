// Astronaut Garbage Man: visual effects, all drawn in code (no images, no libraries).
// - particles: one full-screen canvas that only runs while something is flying
// - glow: soft light added on the canvas ("lighter" blending) and in style.css (engine glow, light on the play area)
// - shake: a small shake of the whole screen at big moments (a stop finished, a sticker won)
// - sky: star layers drifting at different speeds behind every screen (parallax), and now and then a shooting star
// Phones get fewer particles and a lighter canvas. "Reduce motion" on the device turns off the shake and the drifting.
// game.js calls FX.*; if this file fails to load, game.js still runs (every call is guarded with FX?.).
const FX = (() => {
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const small = (window.matchMedia?.('(pointer: coarse)').matches) || Math.min(innerWidth, innerHeight) < 600;
  const MAX = small ? 140 : 320; // particles alive at once
  const GOLD = ['#ffcc33', '#fff2a8', '#ffffff'];

  // ---------- particle canvas ----------
  let cv = null, ctx = null, scale = 1, raf = 0, last = 0;
  const parts = [];
  function setup() {
    if (cv) return true;
    cv = document.createElement('canvas');
    cv.id = 'fx';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    ctx = cv.getContext('2d');
    if (!ctx) return false;
    size();
    addEventListener('resize', size);
    return true;
  }
  function size() {
    scale = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    cv.width = Math.round(innerWidth * scale);
    cv.height = Math.round(innerHeight * scale);
  }
  function add(p) {
    if (!setup()) return;
    if (parts.length >= MAX) parts.shift();
    parts.push(p);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const k = p.t / p.life; // 0 to 1 over its life
      ctx.globalAlpha = p.a * (1 - k * k);
      if (p.kind === 'glow') { // a soft round light
        const r = p.r * (0.6 + 0.6 * k);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, p.c); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      } else if (p.kind === 'ring') { // a puff ring that spreads out
        ctx.strokeStyle = p.c;
        ctx.lineWidth = Math.max(1, p.w * (1 - k));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.2 + k), 0, Math.PI * 2); ctx.stroke();
      } else if (p.kind === 'star') { // a little four-point twinkle
        const r = p.r * (1 - k * 0.5);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r); ctx.quadraticCurveTo(p.x, p.y, p.x + r, p.y);
        ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + r); ctx.quadraticCurveTo(p.x, p.y, p.x - r, p.y);
        ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - r); ctx.fill();
      } else { // a round bit
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - k * 0.6), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (parts.length) raf = requestAnimationFrame(frame);
    else { raf = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
  }
  const any = a => a[Math.floor(Math.random() * a.length)];
  const centre = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };

  // A burst of bits flying out from x, y.
  function burst(x, y, o = {}) {
    const n = Math.round((o.n || 18) * (small ? 0.6 : 1) * (reduced() ? 0.5 : 1));
    const colors = o.colors || GOLD, speed = o.speed || 260;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random() * 0.75);
      add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g ?? 520, drag: 0.97,
        r: (o.r || 5) * (0.6 + Math.random() * 0.8), c: any(colors), a: 1, t: 0, life: (o.life || 0.7) * (0.7 + Math.random() * 0.6),
        kind: Math.random() < (o.stars ?? 0.35) ? 'star' : 'dot' });
    }
  }
  function glow(x, y, r = 90, c = 'rgba(255,214,90,.75)', life = 0.45) {
    add({ x, y, vx: 0, vy: 0, g: 0, drag: 1, r, c, a: 1, t: 0, life, kind: 'glow' });
  }
  function ring(x, y, r = 70, c = '#ffffff', life = 0.45) {
    add({ x, y, vx: 0, vy: 0, g: 0, drag: 1, r, w: 6, c, a: 0.9, t: 0, life, kind: 'ring' });
  }

  // The hopper (or the recycler) swallows a piece of trash: a flash of light, a puff ring and a spray of coloured bits.
  function grab(target, color) {
    if (!target) return;
    const { x, y, w } = centre(target);
    const s = Math.max(0.8, Math.min(1.4, w / 120));
    glow(x, y, 110 * s);
    ring(x, y, 80 * s);
    burst(x, y, { n: 30, colors: color ? [color, color, ...GOLD] : GOLD, speed: 340 * s, up: 140, r: 7 * s });
  }
  // Little sparks following something while it flies (a piece of trash, the rocket's exhaust).
  function trail(el, ms = 650, o = {}) {
    if (!el || reduced()) return;
    const end = performance.now() + ms, every = small ? 2 : 1;
    let f = 0;
    const step = () => {
      if (!el.isConnected || performance.now() > end) return;
      if (f++ % every === 0) {
        const r = el.getBoundingClientRect();
        if (r.width) {
          const x = r.left + r.width * (o.fx ?? 0.5), y = r.top + r.height * (o.fy ?? 0.5);
          add({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10, vx: (o.vx || 0) + (Math.random() - 0.5) * 60,
            vy: (Math.random() - 0.5) * 60, g: o.g ?? 0, drag: 0.94, r: (o.r || 4) * (0.6 + Math.random() * 0.8),
            c: any(o.colors || GOLD), a: 0.9, t: 0, life: o.life || 0.45, kind: Math.random() < 0.4 ? 'star' : 'dot' });
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // Fireworks for a big win: bursts around the middle of the screen.
  function fireworks(times = 4) {
    for (let i = 0; i < times; i++) {
      setTimeout(() => {
        const x = innerWidth * (0.2 + Math.random() * 0.6), y = innerHeight * (0.2 + Math.random() * 0.35);
        glow(x, y, 120, 'rgba(255,230,140,.6)', 0.5);
        burst(x, y, { n: 30, colors: any([['#ff5d8f', '#ffcc33', '#fff'], ['#3ecf6e', '#9cf0ff', '#fff'], ['#b98cff', '#ffcc33', '#fff']]),
          speed: 340, g: 260, life: 1.1, stars: 0.5 });
      }, i * 260);
    }
  }

  // ---------- screen shake ----------
  function shake(power = 1) {
    const app = document.getElementById('app');
    if (!app || reduced() || !app.animate) return;
    const d = Math.round(Math.min(innerWidth, innerHeight) * 0.008 * power) + 1; // about 7px on a laptop at full power
    const frames = [0, -1, 0.9, -0.7, 0.5, -0.3, 0.15, 0].map((k, i) => ({
      transform: `translate3d(${(k * d).toFixed(1)}px, ${((i % 2 ? 0.6 : -0.6) * k * d).toFixed(1)}px, 0)` }));
    app.animate(frames, { duration: 380, easing: 'ease-out' });
  }

  // ---------- moving sky ----------
  // Three star layers move left at different speeds, so the near stars pass faster than the far ones.
  // Each layer is one tile wider than the screen and slides by exactly one tile, so the loop has no seam.
  let shootTimer = 0;
  function sky(sceneEl) {
    clearTimeout(shootTimer);
    if (!sceneEl || sceneEl.querySelector(':scope > .fx-sky')) return;
    sceneEl.classList.add('fx-on');
    sceneEl.insertAdjacentHTML('afterbegin', '<div class="fx-sky" aria-hidden="true"><i class="far"></i><i class="mid"></i><i class="near"></i></div>');
    if (reduced()) return;
    const shoot = () => {
      const s = sceneEl.querySelector(':scope > .fx-sky');
      if (!s || !s.isConnected) return;
      const el = document.createElement('b');
      el.className = 'shoot';
      el.style.left = (30 + Math.random() * 65) + '%';
      el.style.top = (Math.random() * 35) + '%';
      s.appendChild(el);
      el.addEventListener('animationend', () => el.remove());
      shootTimer = setTimeout(shoot, 5000 + Math.random() * 7000);
    };
    shootTimer = setTimeout(shoot, 1500 + Math.random() * 3000);
  }

  return { burst, glow, ring, grab, trail, fireworks, shake, sky, get live() { return parts.length; } };
})();
window.FX = FX;
