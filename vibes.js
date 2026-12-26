/* RUBIX "vibes": small touches that make the app feel alive (demo first).
   - a light buzz on taps (Android phones that allow it)
   - confetti in the sport's colours when a result is confirmed or items go live
   - scores flip when they change */
(function () {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buzz = (ms) => { try { if (!calm && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('.btn, .tabbar button, .tabbar a, .fchip, [data-act="score"], [data-act="point"]');
    if (b) buzz(8);
  }, true);

  function confetti() {
    if (calm) return;
    const cs = getComputedStyle(document.documentElement);
    const cols = [cs.getPropertyValue('--vibe').trim() || '#C8F03C', cs.getPropertyValue('--vibe-2').trim() || '#E2733D', '#ffffff', '#0B3D2E'];
    const c = document.createElement('canvas'); c.className = 'vibe-confetti';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr; document.body.appendChild(c);
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    const P = Array.from({ length: 110 }, () => ({
      x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .55,
      vx: (Math.random() - .5) * 11, vy: -Math.random() * 14 - 6, r: Math.random() * 6 + 4,
      a: Math.random() * 6.28, va: (Math.random() - .5) * .4, col: cols[(Math.random() * cols.length) | 0]
    }));
    let t = 0;
    (function tick() {
      t++; g.clearRect(0, 0, innerWidth, innerHeight);
      P.forEach(p => { p.vy += .42; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.col; g.globalAlpha = Math.max(0, 1 - t / 110);
        g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore(); });
      if (t < 110) requestAnimationFrame(tick); else c.remove();
    })();
    buzz([12, 40, 12]);
  }
  window.vibeConfetti = confetti;

  // celebrate the moments that matter
  const _toast = window.toast;
  if (typeof _toast === 'function') {
    window.toast = function (msg, kind) {
      const r = _toast.apply(this, arguments);
      if (kind === 'ok' && /confirmed|live in the shop|you won|approved|published/i.test(String(msg))) confetti();
      return r;
    };
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && /^\s*confirm result\s*$/i.test(b.textContent)) setTimeout(confetti, 250);
  });

  // scores flip when the number changes
  const seen = new WeakMap();
  new MutationObserver(() => {
    document.querySelectorAll('.sb b, .sb .sb__pts, .sb .sb__g').forEach(el => {
      const v = el.textContent;
      if (seen.has(el) && seen.get(el) !== v) { el.classList.remove('vibe-flip'); void el.offsetWidth; el.classList.add('vibe-flip'); }
      seen.set(el, v);
    });
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
})();
