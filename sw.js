/* ============================================================
   Service worker: deixa o app funcionando offline e como app (B2-02).

   Estratégia: "cache primeiro, verifica atualização uma vez por dia".
   O app abre na hora, direto do cache, sem buscar nada na rede. Só ao
   abrir a página (navegação) é que, em segundo plano, ele confere se
   faz mais de 1 dia desde a última checagem; se fizer, baixa os
   arquivos de novo e atualiza o cache para a próxima abertura.

   IMPORTANTE ao publicar mudanças:
   - Editou arquivos existentes? Aumente VERSION (e APP_VERSION em
     js/version.js, que aparece no rodapé; o teste confere as duas).
     O navegador percebe que o sw.js mudou, instala o cache novo e a próxima abertura já
     usa a versão nova. (Sem aumentar, a checagem diária pega sozinha
     em até 1 dia.)
   - Criou um arquivo NOVO que o app precisa? Coloque-o em PRECACHE
     e aumente VERSION.

   Exceção: data/tarefas.json (as tarefas) é "rede primeiro". Editou
   só esse arquivo? NÃO precisa mexer em VERSION: o app busca o arquivo
   novo a cada abertura e guarda a cópia para quando estiver offline.
   ============================================================ */

const VERSION = 'v25';
const CACHE_PREFIX = 'tarefinhas-';
const CACHE = CACHE_PREFIX + VERSION;
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // não verifica de novo antes de 1 dia
const LAST_CHECK_KEY = new Request('__sw-last-check__');
const DATA_PATH = '/data/tarefas.json';
const DATA_TIMEOUT_MS = 4000; // internet ruim: desiste e usa a cópia guardada

const PRECACHE = [
  './',
  'index.html',
  'css/style.css',
  'js/version.js',
  'js/util.js',
  'js/store.js',
  'js/tasks.js',
  'js/game.js',
  'js/confetti.js',
  'js/cloud.js',
  'js/firebase-config.js',
  'vendor/firebase/firebase-app-compat.js',
  'vendor/firebase/firebase-auth-compat.js',
  'vendor/firebase/firebase-firestore-compat.js',
  'js/app.js',
  'js/pwa.js',
  'data/tarefas.json',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // no-store: garante que o cache novo não seja montado com cópias velhas do cache HTTP
      .then((cache) => cache.addAll(PRECACHE.map((path) => new Request(path, { cache: 'no-store' }))))
      .then(() => markChecked())
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function markChecked() {
  const cache = await caches.open(CACHE);
  await cache.put(LAST_CHECK_KEY, new Response(String(Date.now())));
}

// Se faz mais de 1 dia desde a última checagem, baixa PRECACHE de novo por trás
// dos panos (não atrasa nem interfere na tela que já está aberta).
async function maybeCheckForUpdate() {
  const cache = await caches.open(CACHE);
  const marker = await cache.match(LAST_CHECK_KEY);
  const last = marker ? Number(await marker.text()) : 0;
  if (Date.now() - last < CHECK_INTERVAL_MS) return;

  await markChecked();
  await Promise.all(PRECACHE.map(async (path) => {
    try {
      const res = await fetch(path, { cache: 'no-store' });
      if (res && res.ok) await cache.put(path, res);
    } catch (_) { /* sem internet agora: tenta nas próximas aberturas */ }
  }));
}

// As tarefas mudam sem nova versão do app: tenta a rede primeiro e guarda a resposta;
// sem internet (ou demorando demais), devolve a última cópia guardada.
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([
      fetch(req, { cache: 'no-store' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), DATA_TIMEOUT_MS)),
    ]);
    if (res && res.ok) await cache.put(req, res.clone());
    return res;
  } catch (err) {
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (url.pathname.endsWith(DATA_PATH)) {
    event.respondWith(networkFirst(req));
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) {
        // Só checa atualização ao abrir/recarregar a página, não a cada arquivo.
        if (req.mode === 'navigate') event.waitUntil(maybeCheckForUpdate());
        return cached;
      }
      // Nada em cache (arquivo novo desde a última visita): busca na rede.
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : undefined));
    }),
  );
});
