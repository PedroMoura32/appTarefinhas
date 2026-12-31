/* PWA no Android (bloco B2): botão voltar, service worker/offline e tela de erro.
   Usa o servidor local do harness (o service worker não funciona por file://). */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withBrowser, SENHAS, REPO_ROOT } from './lib/harness.mjs';

const VERSION = readFileSync(join(REPO_ROOT, 'sw.js'), 'utf8').match(/const VERSION = '([^']+)'/)[1];
const PRECACHE_LEN = readFileSync(join(REPO_ROOT, 'sw.js'), 'utf8').match(/const PRECACHE = \[([\s\S]*?)\]/)[1]
  .split(',').filter((s) => s.trim()).length;
const atRoot = (b) => b.ev(`!(history.state && history.state.tarefinhas)`);

{
  await withBrowser(async (b) => {
    const { server } = b;
    await b.goto();
    assert.equal(await b.view(), 'view-home');
    assert.equal(await b.ev(`!!document.getElementById('error-fallback')`), false, 'sem tela de erro no uso normal');

    // ---------- B6-05: rodapé com copyright e a versão (igual à do sw.js) ----------
    const APP_VERSION = readFileSync(join(REPO_ROOT, 'js', 'version.js'), 'utf8').match(/const APP_VERSION = '([^']+)'/)[1];
    assert.equal(APP_VERSION, VERSION, 'js/version.js e sw.js com a mesma versão');
    assert.equal(await b.ev(`document.querySelector('#view-home .app-footer').textContent.replace(/\\s+/g, ' ').trim()`),
      `© ${new Date().getFullYear()} Pedro Moura · Tarefinhas ${VERSION}`, 'rodapé na tela inicial');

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
    await b.click('#manage-profiles .edit-profile'); await b.sleep(150);
    assert.equal(await b.view(), 'view-profile');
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

    assert.ok(await b.ev(`caches.open('tarefinhas-${VERSION}').then(c => c.match('data/tarefas.json')).then(r => !!r)`),
      'data/tarefas.json no cache do service worker');

    server.setOnline(false);
    await b.send('Page.reload', {}); await b.sleep(1500);
    assert.equal(await b.view(), 'view-home', 'abre sem internet');
    assert.equal(await b.ev(`document.querySelectorAll('.profile-card').length`), 4);
    await b.card('Laura'); await b.figs(SENHAS.laura);
    assert.ok(await b.ev(`document.querySelectorAll('#view-tasks .task').length`) > 0, 'tarefas aparecem sem internet');
    await b.exit();

    // Offline sem a cópia do localStorage: o service worker entrega o data/tarefas.json guardado
    await b.ev(`localStorage.removeItem('tarefinhas:v1:catalogo')`);
    await b.send('Page.reload', {}); await b.sleep(1500);
    await b.card('Laura'); await b.figs(SENHAS.laura);
    assert.ok(await b.ev(`document.querySelectorAll('#view-tasks .task').length`) > 0, 'service worker serve as tarefas offline');
    await b.exit();
    server.setOnline(true);

    // Tarefas são "rede primeiro": mudança no arquivo aparece sem subir VERSION
    const novo = JSON.parse(await (await fetch(server.url + 'data/tarefas.json')).text());
    novo.tarefas.filhaLaura.push({ id: 'filhaLaura-novidade', icone: '🎉', titulo: 'Tarefa nova sem VERSION' });
    b.setCatalog(novo);
    await b.send('Page.reload', {}); await b.sleep(1500);
    await b.card('Laura'); await b.figs(SENHAS.laura);
    assert.ok(await b.ev(`[...document.querySelectorAll('#view-tasks .task-title')].some(e => e.textContent === 'Tarefa nova sem VERSION')`),
      'arquivo novo chega mesmo com o app no cache');
    await b.exit();

    // ---------- B2-04: tela amigável de erro ----------
    await b.ev(`setTimeout(() => { throw new Error('erro de teste') }, 0)`); await b.sleep(300);
    assert.equal(await b.ev(`!!document.getElementById('error-fallback')`), true, 'tela de erro aparece');

    assert.deepEqual(b.consoleErrors.filter((e) => !/erro de teste/.test(e)), [], 'sem erros no console');
  });
}

console.log('OK — pwa');
