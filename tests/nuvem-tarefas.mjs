/* B7-02 / B7-06: tarefas vindas do Firestore (coleção "tarefas", um documento por tarefa).
   Regras no Node (documentos -> lista do app) e o app de verdade com o Firestore de
   mentira de lib/fake-firebase.js. Desde o B7-06 não existe mais data/tarefas.json. */

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withBrowser, SENHAS, REPO_ROOT } from './lib/harness.mjs';
import { loadLogic, eqJSON } from './lib/logic.mjs';
import { catalogoTeste, catalogoTexto, docsDe } from './lib/catalogo.mjs';

const asList = (docs) => Object.entries(docs).map(([id, d]) => ({ ...d, id }));

// ---------- Documentos -> tarefas (Node) ----------
{
  const { Store } = loadLogic();
  const docs = asList(docsDe());
  const total = catalogoTeste().tarefas.filhaAnna.length + catalogoTeste().tarefas.filhaLaura.length;
  assert.equal(docs.length, total, 'um documento por tarefa');

  // A nuvem gera as mesmas tarefas do catálogo de teste, na mesma ordem, em qualquer ordem de chegada
  const s1 = Store.parseCatalog(catalogoTexto());
  const s2 = Store.parseCatalog(Store.catalogFromDocs([...docs].reverse()));
  eqJSON(s2.tasks, s1.tasks, 'mesmas tarefas, mesma ordem (campo "ordem")');
  eqJSON(s2.problems, []);

  // Documento com problema vira aviso, sem derrubar os outros
  const bad = Store.parseCatalog(Store.catalogFromDocs([
    ...docs,
    { id: 'filhaAnna-sem-data', perfil: 'filhaAnna', tipo: 'avulsa', titulo: 'Sem data' },
    { id: 'semperfil-x', titulo: 'Sem perfil', tipo: 'fixa', dias: 'todos' },
  ]));
  assert.equal(bad.tasks.length, total);
  assert.ok(bad.problems.some((p) => p.includes('filhaAnna-sem-data') && p.includes('AAAA-MM-DD')), 'avulsa sem data avisa');
  assert.ok(bad.problems.some((p) => p.includes('sem "perfil"')), 'sem perfil avisa');

  // useCloudTasks: lista vazia do servidor vale; vazia só do cache local não apaga
  const s = Store.load();
  assert.equal(Store.useCloudTasks(s, docs, false), true);
  assert.equal(s.tasks.length, total);
  assert.equal(Store.useCloudTasks(s, [], true), false, 'vazia vinda do cache (offline) não apaga');
  assert.equal(s.tasks.length, total);
  assert.equal(Store.useCloudTasks(s, [], false), true, 'vazia vinda do servidor: o responsável excluiu tudo');
  eqJSON(s.tasks, []);
  assert.equal(s.catalog.status, 'fresh');
  const again = Store.load();
  eqJSON([again.tasks, again.catalog.status], [[], 'cache'], 'a lista vazia também fica guardada');
}

// ---------- O arquivo antigo saiu de vez (B7-06) ----------
{
  assert.equal(existsSync(join(REPO_ROOT, 'data', 'tarefas.json')), false, 'data/tarefas.json removido');
  for (const f of ['js/app.js', 'js/store.js', 'js/cloud.js', 'sw.js', 'index.html']) {
    assert.ok(!/tarefas\.json['"]|TASKS_URL/.test(readFileSync(join(REPO_ROOT, f), 'utf8')), `${f} não busca mais o arquivo`);
  }
}

// ---------- App com o Firestore ----------
const lauraTitles = (b) => b.ev(`[...document.querySelectorAll('#view-tasks .task-title')].map(e => e.textContent)`);

await withBrowser(async (b) => {
  await b.goto();
  await b.sleep(400);

  // B7-06: banco offline ligado, com abas sincronizadas, antes de qualquer leitura
  eqJSON(await b.ev('window.__fakePersistence'), { opts: { synchronizeTabs: true }, before: true }, 'persistência offline ligada primeiro');
  assert.equal(await b.ev('window.__fakeFirestoreCommits || 0'), 0, 'abrir não grava nada (sem importação)');

  // Laura vê as tarefas, na ordem da nuvem
  await b.card('Laura');
  await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-tasks');
  const before = await lauraTitles(b);
  assert.ok(before.includes('Fazer a lição de casa') || before.includes('Ler 15 minutos'));

  // Tempo real: tarefa nova na nuvem aparece sem reabrir
  await b.ev(`window.__fakeFirestore.setDoc('tarefas', 'filhaLaura-piano', { perfil: 'filhaLaura', tipo: 'fixa', dias: 'todos', icone: '🎹', titulo: 'Estudar piano', ordem: 99 })`);
  await b.sleep(250);
  let titles = await lauraTitles(b);
  assert.equal(titles[titles.length - 1], 'Estudar piano', 'tarefa nova aparece na hora, no fim (ordem 99)');

  // Mudança e remoção também chegam sozinhas
  await b.ev(`window.__fakeFirestore.setDoc('tarefas', 'filhaLaura-piano', { perfil: 'filhaLaura', tipo: 'fixa', dias: 'todos', icone: '🎹', titulo: 'Estudar piano 20 min', ordem: 99 })`);
  await b.sleep(250);
  assert.ok((await lauraTitles(b)).includes('Estudar piano 20 min'), 'título mudado na nuvem aparece');
  await b.ev(`window.__fakeFirestore.deleteDoc('tarefas', 'filhaLaura-piano')`);
  await b.sleep(250);
  assert.ok(!(await lauraTitles(b)).some((t) => t.startsWith('Estudar piano')), 'tarefa apagada na nuvem some');
  eqJSON(await lauraTitles(b), before, 'lista volta a ser a de antes');
  await b.exit();

  // Área do responsável diz de onde vêm as tarefas
  await b.parentLogin();
  assert.match(await b.ev(`document.getElementById('catalog-source').textContent`), /ficam na nuvem/);
  await b.exit();
  assert.equal(await b.ev(`JSON.parse(localStorage.getItem('tarefinhas:v1:catalogo')).source`), 'firestore');

  // Nuvem fora do ar / acesso negado: segue com a última lista guardada e avisa o responsável
  await b.ev(`localStorage.setItem('fake-firestore:denied', '1')`);
  await b.reload();
  await b.sleep(300);
  await b.card('Laura');
  await b.figs(SENHAS.laura);
  eqJSON(await lauraTitles(b), before, 'sem acesso à nuvem: mostra a última lista guardada');
  await b.exit();
  await b.parentLogin();
  assert.match(await b.ev(`document.querySelector('#catalog-error')?.textContent || ''`), /Não consegui ler as tarefas da nuvem/);
  await b.exit();
  await b.ev(`localStorage.removeItem('fake-firestore:denied')`);

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — nuvem-tarefas');
