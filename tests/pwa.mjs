/* PWA no Android (bloco B2): botão voltar, service worker/offline e tela de erro.
   Usa http://localhost (o service worker não funciona por file://). */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withBrowser, SENHAS, REPO_ROOT } from './lib/harness.mjs';
import { serve } from './lib/server.mjs';

const VERSION = readFileSync(join(REPO_ROOT, 'sw.js'), 'utf8').match(/const VERSION = '([^']+)'/)[1];
const PRECACHE_LEN = readFileSync(join(REPO_ROOT, 'sw.js'), 'utf8').match(/const PRECACHE = \[([\s\S]*?)\]/)[1]
  .split(',').filter((s) => s.trim()).length;
const atRoot = (b) => b.ev(`!(history.state && history.state.tarefinhas)`);

const server = await serve();
try {
  await withBrowser(async (b) => {
    await b.goto(server.url);
    assert.equal(await b.view(), 'view-home');
    assert.equal(await b.ev(`!!document.getElementById('error-fallback')`), false, 'sem tela de erro no uso normal');

    // ---------- B2-01: botão voltar ----------
    await b.card('Laura');
    assert.equal(await b.view(), 'view-unlock');
    await b.back();
    assert.equal(await b.view(), 'view-home', 'voltar na senha -> início');
    assert.ok(await atRoot(b), 'guarda do histórico removida');

    await b.card('Laura'); await b.figs(SENHAS.laura);
    await b.back();
    assert.equal(await b.view(), 'view-home', 'voltar nas tarefas da Laura -> início');

    await b.card('Anna'); await b.figs(SENHAS.anna);
    await b.back();
    assert.equal(await b.view(), 'view-unlock', 'voltar da Anna pede senha');
    assert.match(await b.h1(), /sair/i);
    await b.back();
    assert.equal(await b.view(), 'view-tasks', 'voltar na senha de saída -> tarefas da Anna');
    await b.back(); await b.figs(SENHAS.anna);
    assert.equal(await b.view(), 'view-unlock', 'Anna não sai sozinha nem pelo voltar');
    await b.figs(SENHAS.laura);
    assert.equal(await b.view(), 'view-home');
    assert.ok(await atRoot(b));

    await b.card('Laura'); await b.figs(SENHAS.laura);
    await b.exit();
    assert.ok(await atRoot(b), 'Sair visível também remove a guarda');

    await b.parentLogin();
    assert.equal(await b.view(), 'view-parent');
    await b.click('#new-task-btn'); await b.sleep(150);
    await b.back();
    assert.equal(await b.view(), 'view-parent', 'voltar no formulário -> área parental');
    await b.back();
    assert.equal(await b.view(), 'view-home', 'voltar na área parental -> início');
    assert.ok(await atRoot(b));

    const len0 = await b.ev('history.length');
    for (let i = 0; i < 3; i++) { await b.card('Laura'); await b.figs(SENHAS.laura); await b.back(); }
    assert.ok(await b.ev('history.length') - len0 <= 1, 'histórico não cresce a cada ciclo');

    // ---------- B2-03: instalável ----------
    console.log('  botão "Instalar app" visível (Chrome achou instalável):',
      !(await b.ev(`document.getElementById('install-btn').hidden`)));

    // ---------- B2-02: service worker e offline ----------
    await b.ev('navigator.serviceWorker.ready.then(() => true)');
    await b.sleep(800);
    assert.deepEqual(await b.ev('caches.keys()'), [`tarefinhas-${VERSION}`], 'um cache só, da versão atual');
    const cached = await b.ev(`caches.open('tarefinhas-${VERSION}').then(c => c.keys()).then(k => k.length)`);
    assert.ok(cached >= PRECACHE_LEN, `todos os arquivos no cache (${cached} de ${PRECACHE_LEN})`);

    server.setOnline(false);
    await b.send('Page.reload', {}); await b.sleep(1500);
    assert.equal(await b.view(), 'view-home', 'abre sem internet');
    assert.equal(await b.ev(`document.querySelectorAll('.profile-card').length`), 3);
    server.setOnline(true);

    // ---------- B2-04: tela amigável de erro ----------
    await b.ev(`setTimeout(() => { throw new Error('erro de teste') }, 0)`); await b.sleep(300);
    assert.equal(await b.ev(`!!document.getElementById('error-fallback')`), true, 'tela de erro aparece');

    assert.deepEqual(b.consoleErrors.filter((e) => !/erro de teste/.test(e)), [], 'sem erros no console');
  });
} finally {
  await server.close();
}

console.log('OK — pwa');
