/* Tarefas vindas da nuvem, no navegador: lista na área do responsável, atrasadas
   (B6-01, RF10), mudança na nuvem com o app aberto ou entre uma abertura e outra,
   aviso de itens ignorados, nuvem vazia e aparelho sem Firestore (só leitura). */

import assert from 'node:assert/strict';
import { withBrowser, SENHAS } from './lib/harness.mjs';
import { catalogoTeste } from './lib/catalogo.mjs';

const rowCount = (b) => b.ev(`document.querySelectorAll('#manage-tasks .row').length`);
const titles = (b) => b.ev(`[...document.querySelectorAll('#view-tasks .task-title')].map(e => e.textContent)`);
const tap = (b, title) => b.ev(`[...document.querySelectorAll('#view-tasks .task')]
  .find(e => e.textContent.includes(${JSON.stringify(title)})).querySelector('.task-check').click()`);

await withBrowser(async (b) => {
  await b.goto();

  // B6-01: aviso da atrasada
  await b.card('Laura'); await b.figs(SENHAS.laura);
  await b.click('.task.overdue .task-check'); await b.sleep(100);
  assert.equal(await b.toast(), 'Essa tarefa está atrasada. Procure o papai ou a mamãe.');
  assert.equal(await b.ev(`document.querySelectorAll('.task.overdue.done').length`), 0, 'continua atrasada');
  await b.exit();

  // Área do responsável: lista da nuvem, com criar/editar/excluir (B7-04)
  await b.parentLogin();
  assert.equal(await rowCount(b), catalogoTeste().tarefas.filhaAnna.length, 'lista as tarefas da Anna');
  assert.match(await b.ev(`document.querySelector('#manage-tasks').textContent`), /ficam na nuvem/);
  assert.ok(await b.ev(`!!document.querySelector('#catalog-when')`), 'mostra quando a lista foi atualizada');
  assert.ok(await b.ev(`!!document.querySelector('#new-task-btn')`));
  assert.equal(await b.ev(`!!document.querySelector('#catalog-problems, #catalog-error')`), false);
  assert.ok(await b.ev(`[...document.querySelectorAll('#manage-tasks .task-id')].some(e => e.textContent === 'filhaAnna-dentes')`), 'mostra o id');
  assert.ok(await b.cleanText(), 'sem "null" na área do responsável');

  // Concluir à força a atrasada (RF10)
  const overdueCard = `[...document.querySelectorAll('.card')].find(c=>c.textContent.includes('Tarefas atrasadas'))`;
  assert.match(await b.ev(`${overdueCard}.textContent`), /Devolver o livro/);
  assert.equal(await b.ev(`!!${overdueCard}.querySelector('.btn.danger')`), false);
  await b.ev(`${overdueCard}.querySelector('.row .btn.primary').click()`); await b.sleep(150);
  assert.match(await b.toast(), /marcada como feita/);
  assert.match(await b.ev(`${overdueCard}.textContent`), /Nenhuma tarefa atrasada/);
  await b.exit();

  // Anna marca duas tarefas
  await b.card('Anna'); await b.figs(SENHAS.anna);
  await tap(b, 'Escovar os dentes'); await b.sleep(100);
  await tap(b, 'Arrumar a cama'); await b.sleep(100);
  assert.equal(await b.ev(`document.querySelectorAll('#view-tasks .task.done').length`), 2);
  assert.equal('tasks' in (await b.stored()), false, 'tarefas não vão para o localStorage do estado');
  await b.exit();

  // A lista muda na nuvem (outro aparelho): título editado, "cama" sai, tarefa nova entra
  const novo = catalogoTeste();
  novo.tarefas.filhaAnna = novo.tarefas.filhaAnna.filter((t) => t.id !== 'filhaAnna-cama');
  novo.tarefas.filhaAnna[0].titulo = 'Escovar os dentinhos';
  novo.tarefas.filhaAnna.push({ id: 'filhaAnna-fruta', icone: '🍎', titulo: 'Comer uma fruta' });
  await b.setCatalog(novo);
  await b.reload();
  await b.card('Anna'); await b.figs(SENHAS.anna);
  const t1 = await titles(b);
  assert.ok(t1.includes('Escovar os dentinhos') && t1.includes('Comer uma fruta'), 'abre com a lista nova');
  assert.equal(t1.includes('Arrumar a cama'), false, 'tarefa tirada some');
  assert.equal(await b.ev(`[...document.querySelectorAll('#view-tasks .task.done')].map(e=>e.textContent).join()`).then((s) => s.includes('dentinhos')), true,
    'marcação continua (mesmo id)');
  assert.equal(Object.keys((await b.stored()).completions).some((k) => k.startsWith('filhaAnna-cama')), false, 'marcação órfã limpa');
  await b.exit();

  // Com o app aberto, sem recarregar: chega sozinha
  novo.tarefas.filhaAnna.push({ id: 'filhaAnna-agua', icone: '💧', titulo: 'Beber água' });
  await b.setCatalog(novo);
  await b.sleep(300);
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.ok((await titles(b)).includes('Beber água'), 'atualiza em tempo real');
  await b.exit();

  // Itens com erro na nuvem: os outros continuam e o responsável vê o aviso
  novo.tarefas.filhaAnna.push({ id: 'filhaAnna-ruim', titulo: 'Dia errado', dias: ['segunda'] });
  novo.tarefas.filhaIsabela = [{ id: 'filhaIsabela-x', titulo: 'Da Isabela', dias: 'todos' }];
  await b.setCatalog(novo);
  await b.sleep(300);
  await b.parentLogin();
  const problems = await b.ev(`document.querySelector('#catalog-problems')?.textContent || ''`);
  assert.match(problems, /2 itens da lista foram ignorados/);
  assert.match(problems, /filhaAnna-ruim/);
  assert.match(problems, /minijogo/);
  await b.exit();
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.ok((await titles(b)).includes('Beber água'), 'item ruim não derruba os outros');
  await b.exit();

  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

// Nuvem sem nenhuma tarefa: o app abre normal, e a primeira tarefa chega sozinha
await withBrowser(async (b) => {
  await b.goto();
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.equal(await b.view(), 'view-tasks');
  assert.match(await b.ev(`document.querySelector('#view-tasks .empty')?.textContent || ''`), /Nenhuma tarefa para hoje/);
  assert.ok(await b.cleanText());
  await b.setCatalog(catalogoTeste());
  await b.sleep(300);
  await b.exit();
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.ok((await titles(b)).includes('Ler 15 minutos'));

  // Excluir tudo na nuvem esvazia a lista (não fica a cópia antiga)
  await b.exit();
  await b.setCatalog(null);
  await b.sleep(300);
  await b.card('Laura'); await b.figs(SENHAS.laura);
  assert.deepEqual(await titles(b), []);
  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
}, { catalogo: null });

// Navegador sem Firestore: mostra a última lista guardada, só para leitura
await withBrowser(async (b) => {
  await b.goto();
  await b.sleep(300); // a lista chega e fica guardada no aparelho
  await b.ev(`localStorage.setItem('fake-firestore:off', '1')`);
  await b.reload();
  await b.card('Anna'); await b.figs(SENHAS.anna);
  assert.ok((await titles(b)).includes('Escovar os dentes'), 'usa a lista guardada');
  await b.exit();
  await b.parentLogin();
  assert.match(await b.ev(`document.querySelector('#manage-tasks').textContent`), /precisa estar conectado à conta da família/, 'explica por que não dá para editar');
  assert.equal(await b.ev(`!!document.querySelector('#new-task-btn, #manage-tasks .btn-sq')`), false, 'sem criar/editar/excluir');
  assert.deepEqual(b.consoleErrors, [], 'sem erros no console');
});

console.log('OK — area-tarefas');
