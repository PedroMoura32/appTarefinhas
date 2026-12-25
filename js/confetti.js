/* Confete curto ao marcar uma tarefa (B5-02). Só enfeite: sem pontos nem placar.
   Desenha num <canvas> por cima de tudo, que não recebe toques e some sozinho.
   Com "reduzir movimento" ligado no aparelho, não mostra nada. */
const Confetti = (() => {
  'use strict';

  const COLORS = ['#ff7a59', '#2fbf71', '#ffd166', '#7c9cff', '#ff8fb1', '#9b5de5'];
  const DURATION_MS = 1300;
  const GRAVITY = 0.32;

  let canvas = null;
  let particles = [];
  let frame = null;

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function ensureCanvas() {
    if (canvas) return canvas;
    canvas = document.createElement('canvas');
    canvas.id = 'confetti';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50;';
    document.body.appendChild(canvas);
    return canvas;
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = null;
    particles = [];
    if (canvas) { canvas.remove(); canvas = null; }
  }

  function tick(now) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    particles = particles.filter((p) => now - p.born < DURATION_MS);
    for (const p of particles) {
      const life = (now - p.born) / DURATION_MS;
      p.vy += GRAVITY;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.spin += p.vspin;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - life * life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (particles.length) frame = requestAnimationFrame(tick);
    else stop();
  }

  /**
   * Solta confete a partir de (x, y), em pixels da tela.
   * count: quantidade de pedacinhos (o "tudo feito" usa mais).
   */
  function burst(x, y, count = 40) {
    if (reducedMotion()) return false;
    ensureCanvas();
    resize();
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
      const speed = 6 + Math.random() * 7;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 7 + Math.random() * 6,
        spin: Math.random() * Math.PI,
        vspin: (Math.random() - 0.5) * 0.4,
        color: COLORS[i % COLORS.length],
        born: now,
      });
    }
    canvas.dataset.count = String(particles.length);
    if (!frame) frame = requestAnimationFrame(tick);
    return true;
  }

  return { burst, stop };
})();
