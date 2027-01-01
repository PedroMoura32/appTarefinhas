/* Tema claro/escuro (B6-10). Por padrão segue o tema do aparelho (prefers-color-scheme).
   O botão da tela inicial (🌙 no claro, ☀️ no escuro) troca e guarda a escolha neste
   aparelho (localStorage 'tarefinhas:tema' = 'light' | 'dark'); o CSS lê <html data-theme>.
   Carregado no <head>, antes de desenhar, para não piscar o tema errado ao abrir. */
const Theme = (() => {
  'use strict';
  const KEY = 'tarefinhas:tema';
  const COLORS = { light: '#ffe3ee', dark: '#130e26' }; // barra do sistema (theme-color)
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function saved() {
    try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch (_) { return null; }
  }
  function current() { return saved() || (media && media.matches ? 'dark' : 'light'); }

  function apply() {
    const forced = saved();
    if (forced) document.documentElement.setAttribute('data-theme', forced);
    else document.documentElement.removeAttribute('data-theme');
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', forced ? COLORS[forced] : COLORS[m.media.includes('dark') ? 'dark' : 'light']);
    });
    const btn = document.getElementById('theme-btn');
    if (btn) {
      const dark = current() === 'dark';
      btn.textContent = dark ? '☀️' : '🌙';
      btn.setAttribute('aria-label', dark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro');
    }
  }

  function toggle() {
    try { localStorage.setItem(KEY, current() === 'dark' ? 'light' : 'dark'); } catch (_) { /* sem espaço: troca só agora */ }
    apply();
  }

  apply();
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    const btn = document.getElementById('theme-btn');
    if (btn) btn.addEventListener('click', toggle);
  });
  if (media && media.addEventListener) media.addEventListener('change', apply); // aparelho mudou de tema
  // Trocou o tema em outra aba/janela do app neste aparelho: acompanha.
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) apply(); });

  return { current, toggle, apply };
})();
