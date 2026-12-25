/* App instalável: service worker (offline) e botão "Instalar app" (B2-03).
   Script clássico, carregado depois de app.js. */
(function () {
  'use strict';

  // O service worker só existe em contexto seguro (https ou localhost).
  // Aberto direto pelo arquivo (file://) o app funciona normal, só não fica offline.
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) =>
        console.warn('[Tarefinhas] Service worker não registrado', err));
    });
  }

  // O botão só aparece quando o Chrome avisa que dá para instalar.
  const button = document.getElementById('install-btn');
  let installPrompt = null;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    button.hidden = false;
  });

  button.addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch (_) { /* ignorado */ }
    installPrompt = null;
    button.hidden = true;
  });

  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    button.hidden = true;
  });
})();
