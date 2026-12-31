/* B7-02: tarefas vindas do Firestore (coleção "tarefas", um documento por tarefa).
   Regras no Node (conversão arquivo <-> documentos) e o app de verdade com o
   Firestore de mentira de lib/fake-firebase.js (withBrowser(..., { firestore: true })). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { loadLogic, eqJSON } from './lib/logic.mjs';
import { catalogoTeste, catalogoTexto } from './lib/catalogo.mjs';

// ---------- Conversão (Node) ----------
{
  const { Store } = loadLogic();
  const text = catalogoTexto();
  const docs = Store.docsFromCatalog(text);
  const total = catalogoTeste().tarefas.filhaAnna.length + catalogoTeste().tarefas.filhaLaura.length;
  assert.equal(docs.length, total, 'um documento por tarefa');
  const licao = docs.find((d) => d.id === 'filhaLaura-licao');
  eqJSON(licao, { id: 'filhaLaura-licao', perfil: 'filhaLaura', tipo: 'fixa', ordem: 1, icone: '📚', titulo: 'Fazer a lição de casa', dias: 'seg-sex' },
    'mesmos campos e mesmo id; tipo e ordem a mais');
  const plantinha = docs.find((d) => d.id === 'filhaAnna-plantinha');
  assert.equal(plantinha.tipo, 'avulsa');
  assert.ok(plantinha.inicio && plantinha.fim && !('dias' in plantinha));

  // Ida e volta: a nuvem gera exatamente as mesmas tarefas do arquivo, na mesma ordem
  const s1 = Store.parseCatalog(text);
  const shuffled = [...docs].reverse();
  const s2 = Store.parseCatalog(Store.catalogFromDocs(shuffled));
  eqJSON(s2.tasks, s1.tasks, 'tarefas da nuvem iguais às do arquivo, mesma ordem');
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
}

// ---------- App com o Firestore ----------
const lauraTitles = (b) => b.ev(`[...document.querySelectorAll('#view-tasks .task-title')].map(e => e.textContent)`);

await withBrowser(async (b) => {
  await b.goto();
  await b.sleep(400);

  // Primeira abertura logada: nuvem vazia -> importa o data/tarefas.json uma vez
  let db = await b.ev('window.__fakeFirestore.dump()');
  const total = catalogoTeste().tarefas.filhaAnna.length + catalogoTeste().tarefas.filhaLaura.length;
  assert.equal(Object.keys(db.tarefas || {}).length, total, 'todas as tarefas importadas');
  assert.equal(db.meta.importacao.total, total, 'marca da importação gravada');
  assert.equal(db.meta.importacao.origem, 'data/tarefas.json');
  assert.equal(db.tarefas['filhaLaura-licao'].perfil, 'filhaLaura');
  assert.equal(await b.ev('window.__fakeFirestoreCommits'), 1, 'importou num único lote');

  // Laura vê as tarefas, na ordem do arquivo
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
  assert.match(await b.ev(`document.getElementById('catalog-source').textContent`), /vêm da nuvem \(Firestore\)/);

  // Reabrir: não importa de novo, e o data/tarefas.json não é mais lido
  b.setCatalog({ tarefas: { filhaAnna: [{ id: 'filhaAnna-so-no-arquivo', titulo: 'Só no arquivo', dias: 'todos' }], filhaLaura: [] } });
  await b.reload();
  await b.sleep(400);
  assert.equal(await b.ev('window.__fakeFirestoreCommits || 0'), 0, 'reabrir não importa de novo');
  const ids = await b.ev(`JSON.parse(localStorage.getItem('tarefinhas:v1:catalogo')).text`);
  assert.ok(!ids.includes('filhaAnna-so-no-arquivo'), 'mudança no arquivo não entra mais: a lista vem da nuvem');
  assert.equal(await b.ev(`JSON.parse(localStorage.getItem('tarefinhas:v1:catalogo')).source`), 'firestore');

  // Apagar tudo na nuvem com a marca presente não traz o arquivo de volta
  await b.ev(`(() => { const d = window.__fakeFirestore.dump(); d.tarefas = {}; window.__fakeFirestore.reset(d); })()`);
  await b.sleep(300);
  assert.equal(await b.ev('window.__fakeFirestoreCommits || 0'), 0, 'sem reimportação');

  // Nuvem fora do ar / acesso negado: segue com a última lista guardada
  await b.ev(`localStorage.setItem('fake-firestore:denied', '1')`);
  await b.reload();
  await b.sleep(300);
  await b.card('Laura');
  await b.figs(SENHAS.laura);
  eqJSON(await lauraTitles(b), before, 'sem acesso à nuvem: mostra a última lista guardada');

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, { firestore: true });

console.log('OK — nuvem-tarefas');
